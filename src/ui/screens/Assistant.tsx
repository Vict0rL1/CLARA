/**
 * Asistente de registro (§7.3): texto o dictado → vista previa editable → registro todo o nada.
 * El análisis es local salvo que haya un proveedor remoto configurado por variables de entorno
 * (nunca se simula). Ninguna IA calcula ni modifica saldos.
 */
import { activeAccounts, isBudgetAccount } from '../../domain/balances'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createAiProvider, LocalProvider } from '../../domain/aiProvider'
import { gate } from '../../domain/featureGate'
import { DEV_MODE } from './Pro'
import { recordAiUsage, saveConfirmedEntries, type ConfirmedEntry } from '../../domain/assistant'
import { tripAmountFromText } from '../../domain/trips'
import { feeLabel, rateLabel } from '../fxText'
import { parseReceiptText } from '../../domain/receipt'
import { chooseEntries, receiptFromDeviceAi } from '../../domain/deviceAi'
import { base64Blob, compressReceipt, ocrAvailable, recognizeText, type OcrResult } from '../ocr'
import { isNativeIOS, nativeServices } from '../../platform'
import { DeviceAiOutcome, DeviceAssistantNotes, DeviceLineNotes, type AiReceiptNotes } from '../deviceAssistant'
import { useDeviceAssistant } from '../useDeviceAssistant'
import { useNativeServices } from '../useNativeServices'
import { resolveCategories } from '../../domain/categories'
import { newId } from '../../domain/ids'
import { parseMoney, withCurrencyMark, withCurrencyMarks, type ParseMoneyResult } from '../../domain/money'
import type { OriginalAmount, PeriodBudget } from '../../domain/types'
import { countEntries, learnCategories, MAX_PARSER_LINES, type ParsedEntry } from '../../domain/parser'
import { computeBudget } from '../../domain/budget'
import { implausibilityRatio, isImplausibleAmount } from '../../domain/plausibility'
import { lastUsedAccount } from '../../domain/quickEntry'
import type { Issue } from '../../domain/validation'
import { useT, type MessageKey } from '../../i18n'
import { makeContext, useRun, useToday } from '../../state/hooks'
import { useData } from '../../state/store'
import { PrimaryButton, SecondaryButton, TextButton } from '../components/base'
import { Alert, Badge, Card, PageHeader } from '../components/common'
import { MoneyField, Segmented, SelectField, TextAreaField, TextField } from '../components/fields'
import { CategoryPicker } from '../components/CategoryPicker'
import { Icon } from '../components/Icon'
import { useToast } from '../components/toastContext'
import { useFormat } from '../format'
import { accountOptions, categoryLabel, issueMessage } from '../labels'
import { suggestRulesFromCorrections, type RuleSuggestion } from '../../domain/rules'
import { deleteCategoryRules, saveCategoryRules } from '../../domain/operations'
import { reviewProposals } from '../../domain/review'
import { ProposalReviewView } from '../components/ProposalReview'
import { moneyErrorMessage } from '../moneyText'
import { href, useNavigateIfStillHere, withQuery, type Route } from '../router'
import { moneyOrNoFigure } from '../noFigure'

const provider = createAiProvider(import.meta.env as { VITE_AI_ENDPOINT?: string; VITE_AI_KEY?: string })
const localProvider = new LocalProvider()

interface Line {
  id: string
  entry: ParsedEntry
  kind: 'expense' | 'income'
  /** El parser sugirió una transferencia: no se registra hasta cambiar el tipo (G4). */
  review?: 'transfer'
  amountText: string
  categoryId: string
  date: string
  note: string
  /** Foto del recibo (data URL) cuando la línea viene de una foto. */
  receiptUri?: string
  /** La persona decidió vincularla con el pago programado que coincide (revisión). */
  linked?: boolean
  /** Recibo: lo que puso la IA del iPhone (Fase 5), para decirlo en la línea. */
  aiReceipt?: AiReceiptNotes
}

/** Lo dictado detrás de lo que ya había escrito, en una línea nueva (como el dictado de la web). */
function joinDictated(base: string, dictated: string): string {
  if (!dictated) return base
  return base.trim() ? `${base.replace(/\s+$/, '')}\n${dictated}` : dictated
}

/**
 * Texto inicial del importe. Si la persona escribió otra moneda («café USD 10», «coffee 10€»,
 * «EUR ten» en CAD) o el recibo la trae impresa, se deja escrita en el campo con la misma marca que
 * lee `parseMoney`: así el campo explica el error y nada se guarda en la moneda equivocada (AS-01, RT-01).
 */
function initialAmountText(entry: ParsedEntry, fmt: { moneyInput: (minor: number) => string }): string {
  if (entry.amountMinor === null) return ''
  const amount = fmt.moneyInput(entry.amountMinor)
  // QA V2: dos monedas que se contradicen se conservan las dos («USD 10.00 CAD»).
  if (entry.currencyConflict) return withCurrencyMarks(amount, entry.currencyConflict)
  return entry.foreignCurrency ? withCurrencyMark(amount, entry.foreignCurrency) : amount
}

/** Moneda escrita en el campo que no es la del presupuesto, o las dos que se contradicen («USD y CAD»); si no, `undefined`. */
function writtenCurrencyOf(result: ReturnType<typeof parseMoney>, list: (items: readonly string[]) => string): string | undefined {
  if (result.ok) return undefined
  if (result.error === 'currencyConflict') return list([result.found ?? '', result.other ?? ''])
  return result.error === 'currencyMismatch' || result.error === 'unknownCurrency' ? result.found : undefined
}

type SpeechCtor = new () => { lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start: () => void; stop: () => void }

function speechApi(): SpeechCtor | null {
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function Assistant({ route }: { route: Route }) {
  const { t, tn, language } = useT()
  const fmt = useFormat()
  const data = useData()
  const today = useToday()
  const run = useRun()
  const toast = useToast()
  const leave = useNavigateIfStillHere()
  const returnTo = route.query.get('returnTo') || '/'
  const [text, setText] = useState(() => route.query.get('texto') ?? '')
  // «Pegar del atajo» (L3): llega con el texto y `analizar=1`; se analiza al abrir, pero nada se registra sin «Registrar».
  const fromShortcut = route.query.get('origen') === 'atajo'
  const autoAnalyze = useRef(route.query.get('analizar') === '1')
  const [lines, setLines] = useState<Line[] | null>(null)
  const [issues, setIssues] = useState<Issue[]>([])
  const [busy, setBusy] = useState(false)
  // Líneas pegadas por encima del tope: se analizan las primeras y se avisa (F1).
  const [truncated, setTruncated] = useState(0)
  const [listening, setListening] = useState(false)
  const recognizer = useRef<InstanceType<SpeechCtor> | null>(null)
  // En la app de iPhone no se usa el dictado de la web (podría enviar el audio a un servicio): solo el del iPhone, en el
  // teléfono (Fase 5, decisión 187).
  const speech = useMemo(() => (isNativeIOS() ? null : speechApi()), [])
  const native = useNativeServices()
  const device = useDeviceAssistant()
  const [voiceError, setVoiceError] = useState<'busy' | 'noOnDevice' | 'denied' | 'failed' | null>(null)
  const [aiOutcome, setAiOutcome] = useState<'deviceAi' | 'aiFailed' | 'aiFewer' | null>(null)
  const categories = useMemo(() => resolveCategories(data).filter((c) => !c.archived), [data])
  const learned = useMemo(() => learnCategories(data), [data])
  const [accountId, setAccountId] = useState(() => activeAccounts(data.accounts).find((a) => a.id === lastUsedAccount(data, 'expense'))?.id ?? activeAccounts(data.accounts).find(isBudgetAccount)?.id ?? activeAccounts(data.accounts)[0]?.id ?? data.accounts[0]?.id ?? '')

  useEffect(() => () => recognizer.current?.stop(), [])
  const [photoBusy, setPhotoBusy] = useState(false)
  const photoRef = useRef<HTMLInputElement>(null)
  const parseCtx = () => ({ today, currency: data.settings.currency, language, categories: categories.map((c) => ({ id: c.id, kind: c.kind })), learned, rules: data.categoryRules })

  /**
   * La línea de un recibo: el lector de siempre busca total, fecha y comercio en el texto leído. En la app de iPhone,
   * con la IA encendida, lo que el lector no encontró con seguridad lo puede proponer la IA, siempre comprobado contra
   * el texto del recibo (`receiptFromDeviceAi`): el total solo si cita su línea y el importe está en ella.
   */
  const receiptLine = async (receiptUri: string, ocr: OcrResult | null, raw: string): Promise<Line> => {
    const ctx = parseCtx()
    const receipt = ocr ? parseReceiptText(ocr.text, ctx) : null
    const sureTotal = !!receipt && receipt.totalMinor !== null && receipt.amountsMinor.length > 0 && receipt.confidence >= 0.5
    const ai = ocr && ocr.text.trim() && device.aiReady && native.deviceAi && !(sureTotal && receipt?.date && receipt.merchant) ? receiptFromDeviceAi(await native.deviceAi.receipt(ocr.text, today), ocr.text, ctx) : null
    const aiTotal = ai && !sureTotal ? ai : null
    const aiDate = ai?.date && !receipt?.date ? ai.date : undefined
    const aiMerchant = ai?.merchant && !receipt?.merchant ? ai.merchant : undefined
    const totalMinor = aiTotal ? aiTotal.totalMinor : (receipt?.totalMinor ?? null)
    const date = receipt?.date ?? aiDate
    const merchant = receipt?.merchant ?? aiMerchant
    const hints: ParsedEntry['hints'] = []
    if (!ocr) hints.push('ocrUnavailable')
    else if (aiTotal) {
      // El total lo propuso la IA citando su línea: lo dice la nota de la IA en la línea.
    } else if (receipt?.totalMinor === null) hints.push('receiptNoAmount')
    else if (sureTotal) hints.push('receiptTotal')
    else hints.push('receiptLargest')
    if (receipt?.date) hints.push('receiptDate')
    else if (!aiDate) hints.push('assumedToday')
    if (receipt?.merchant) hints.push('receiptMerchant')
    const aiReceipt: AiReceiptNotes = { ...(aiTotal ? { total: aiTotal.fragment } : {}), ...(aiDate ? { date: true } : {}), ...(aiMerchant ? { merchant: true } : {}) }
    const byAi = Object.keys(aiReceipt).length > 0
    const entry: ParsedEntry = {
      kind: 'expense',
      amountMinor: totalMinor,
      description: merchant ?? t('assistant.photoDefaultNote'),
      ...(merchant ? { merchant } : {}),
      ...(receipt?.categoryId ? { categoryId: receipt.categoryId } : {}),
      date: date ?? today,
      confidence: aiTotal ? 0.5 : (receipt?.confidence ?? 0),
      raw,
      hints,
      ...(receipt?.foreignCurrency ? { foreignCurrency: receipt.foreignCurrency } : {}),
      ...(receipt?.currencyConflict ? { currencyConflict: receipt.currencyConflict } : {}),
      ...(byAi ? { suggestedBy: 'deviceAi' as const } : {}),
    }
    return { id: newId(), entry, kind: 'expense', amountText: initialAmountText(entry, fmt), categoryId: entry.categoryId ?? 'other_expense', date: entry.date, note: entry.description, receiptUri, ...(byAi ? { aiReceipt } : {}) }
  }

  /** Foto de un recibo: se comprime, se lee el texto en el dispositivo (si se puede) y se propone UNA línea para revisar. */
  const onPhoto = async (file: File | undefined) => {
    if (photoRef.current) photoRef.current.value = ''
    if (!file || photoBusy) return
    setPhotoBusy(true)
    try {
      const receiptUri = await compressReceipt(file)
      if (!receiptUri) {
        toast({ message: t('assistant.photoTooBig'), tone: 'critical' })
        return
      }
      const ocr = await recognizeText(file, language)
      const line = await receiptLine(receiptUri, ocr, t('assistant.photoRaw', { name: file.name || 'foto' }))
      setLines((ls) => [...(ls ?? []), line])
      setIssues([])
    } catch {
      toast({ message: t('assistant.photoFailed'), tone: 'critical' })
    } finally {
      setPhotoBusy(false)
    }
  }

  /** App de iPhone: la cámara de documentos lee hasta 5 recibos seguidos; cada uno es una línea para revisar. */
  const onScan = async () => {
    const receipts = native.receipts
    const dt = device.text
    if (!receipts || !dt || photoBusy) return
    setPhotoBusy(true)
    try {
      const scan = await receipts.scan(language)
      const added: Line[] = []
      let tooBig = 0
      for (const [i, page] of scan.pages.entries()) {
        const receiptUri = await compressReceipt(base64Blob(page.image, 'image/jpeg'))
        if (!receiptUri) {
          tooBig++
          continue
        }
        added.push(await receiptLine(receiptUri, page.text, t('assistant.photoRaw', { name: dt('device.scan.raw', { n: i + 1 }) })))
      }
      if (added.length) {
        setLines((ls) => [...(ls ?? []), ...added])
        setIssues([])
      }
      if (scan.skipped > 0) toast({ message: dt('device.scan.skipped', { count: scan.skipped }), tone: 'info' })
      if (tooBig > 0) toast({ message: dt('device.scan.tooBig'), tone: 'critical' })
    } catch (error) {
      const reason = (error as { reason?: unknown }).reason
      toast({ message: reason === 'unavailable' ? dt('device.scan.error.unavailable', { photo: t('assistant.photo') }) : reason === 'busy' ? dt('device.scan.error.busy') : dt('device.scan.error.failed'), tone: 'critical' })
    } finally {
      setPhotoBusy(false)
    }
  }

  const analyze = async (input = text) => {
    if (!input.trim()) return
    setBusy(true)
    const remoteGate = gate('aiRemote', data.settings, { today, devMode: DEV_MODE })
    const active = provider.id === 'remote' && remoteGate.allowed ? provider : localProvider
    const ctx = parseCtx()
    // App de iPhone con la IA encendida (y sin proveedor remoto): propone la IA del teléfono y se comprueba todo contra
    // el texto; si falla, tarda o propone menos, el analizador de siempre (Fase 5, decisión 189).
    let entries: ParsedEntry[]
    let outcome: typeof aiOutcome = null
    if (active === localProvider && device.aiReady && native.deviceAi) {
      const chosen = chooseEntries(await native.deviceAi.extract(input, today, categories.map((c) => c.id)), input, ctx)
      entries = chosen.entries
      outcome = chosen.by === 'deviceAi' ? 'deviceAi' : chosen.reason
    } else entries = await active.parseText(input, ctx)
    setAiOutcome(outcome)
    setBusy(false)
    setIssues([])
    const total = countEntries(input)
    setTruncated(total > MAX_PARSER_LINES ? total : 0)
    setLines(
      entries.map((entry) => ({
        id: newId(),
        entry,
        kind: entry.kind === 'transfer' ? 'expense' : entry.kind,
        ...(entry.kind === 'transfer' ? { review: 'transfer' as const } : {}),
        amountText: initialAmountText(entry, fmt),
        categoryId: entry.categoryId ?? (entry.kind === 'income' ? 'salary' : 'other_expense'),
        date: entry.date,
        note: entry.description,
      })),
    )
    if (active.id === 'remote') void run((d, c) => recordAiUsage(d, c))
  }

  useEffect(() => {
    if (!autoAnalyze.current) return
    autoAnalyze.current = false
    void analyze()
    // Solo al abrir: después, la persona decide cuándo volver a analizar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const update = (id: string, patch: Partial<Line>) => setLines((ls) => ls?.map((l) => (l.id === id ? { ...l, ...patch } : l)) ?? null)
  // Fase 3 (decisión 180): con un viaje en curso ese día, una línea escrita en una de sus monedas con tasa se convierte
  // con ESA tasa; si no, el importe se lee como siempre (otra moneda bloquea la línea).
  const amountOf = (l: Line): LineAmount => {
    const a = tripAmountFromText(data, l.amountText, l.date)
    if (a.kind === 'none') return { parsed: a.result }
    return { parsed: { ok: true, minor: a.minor }, ...(a.kind === 'trip' ? { original: a.original, trip: a.trip } : {}) }
  }

  // Revisión única (etapa 2): las mismas comprobaciones que el CSV y el formulario, línea por línea.
  const reviewed = useMemo(() => {
    if (!lines) return null
    return reviewProposals(
      data,
      lines.map((l) => {
        const read = tripAmountFromText(data, l.amountText, l.date)
        const parsed = read.kind === 'none' ? read.result : ({ ok: true, minor: read.minor } as const)
        const written = writtenCurrencyOf(parsed, fmt.list)
        return {
          id: l.id,
          source: l.receiptUri ? ('ai_photo' as const) : ('ai_text' as const),
          kind: l.kind,
          amountMinor: parsed.ok ? parsed.minor : null,
          ...(written ? { writtenCurrency: written } : {}),
          date: l.date,
          accountId,
          categoryId: l.categoryId,
          description: l.entry.description,
          note: l.note.trim() || undefined,
          linkToSchedule: !!l.linked,
        }
      }),
      today,
      // Lo disponible antes/después se simula con la misma operación que al registrar.
      { now: makeContext(data.settings.timeZone).now },
    )
  }, [lines, data, accountId, today, fmt.list])
  const reviewOf = (id: string) => reviewed?.reviews.find((r) => r.id === id)

  const transferRows = lines?.filter((l) => l.review === 'transfer').length ?? 0
  // AS-01: una línea con otra moneda escrita no se registra hasta corregir el importe, salvo que la tasa escrita de un
  // viaje en curso la convierta (Fase 3, decisión 180); nunca se convierte con otra.
  const foreignRows = lines?.filter((l) => !!writtenCurrencyOf(amountOf(l).parsed, fmt.list)).length ?? 0
  const availableMinor = useMemo(() => computeBudget(data, today).availableMinor, [data, today])
  const implausibleTimes = (l: Line): number | null | false => {
    if (l.kind !== 'expense') return false
    const parsed = amountOf(l).parsed
    if (!parsed.ok || !isImplausibleAmount(parsed.minor, availableMinor, data.settings.currency)) return false
    return implausibilityRatio(parsed.minor, availableMinor)
  }

  const confirm = async () => {
    if (!lines?.length || busy || transferRows > 0 || foreignRows > 0) return
    const entries: ConfirmedEntry[] = []
    const errs: Issue[] = []
    lines.forEach((l, i) => {
      const amount = amountOf(l)
      const parsed = amount.parsed
      if (!parsed.ok) {
        const written = writtenCurrencyOf(parsed, fmt.list)
        errs.push(written ? { path: `entries[${i}].amountMinor`, code: 'writtenCurrency', params: { found: written, expected: data.settings.currency } } : { path: `entries[${i}].amountMinor`, code: 'invalidAmount' })
        return
      }
      const match = l.linked ? reviewOf(l.id)?.scheduleMatch : undefined
      entries.push({ id: l.id, kind: l.kind, amountMinor: parsed.minor, ...(amount.original ? { original: amount.original } : {}), date: l.date, accountId, categoryId: l.categoryId, note: l.note.trim() || undefined, merchant: l.entry.merchant, ...(match ? { scheduleId: match.sourceId, occurrenceDate: match.date } : {}), ...(l.receiptUri ? { receiptUri: l.receiptUri, source: 'photo' as const } : { source: fromShortcut ? ('shortcut' as const) : ('ai_text' as const) }) })
    })
    if (errs.length) {
      setIssues(errs)
      return
    }
    // Clara 2.0 §7: si la persona cambió la categoría que se proponía, se OFRECE recordarla (nunca sola).
    const learn = suggestRulesFromCorrections(
      data,
      lines.map((l) => ({ note: l.entry.merchant || l.note, kind: l.kind, categoryId: l.categoryId, previousCategoryId: l.entry.categoryId })),
    )
    setBusy(true)
    const { result, saved } = await run((d, c) => saveConfirmedEntries(d, entries, c))
    setBusy(false)
    if (!result.ok) {
      setIssues(result.issues)
      return
    }
    const recorded = tn('assistant.recorded', entries.length)
    toast({
      message: !saved ? t('save.error.generic') : learn.length === 1 ? t('rules.learn.offer', { saved: recorded, category: categoryLabel(t, learn[0]!.categoryId), pattern: learn[0]!.pattern }) : learn.length > 1 ? t('rules.learn.offerMany', { saved: recorded, count: learn.length }) : recorded,
      tone: saved ? 'good' : 'critical',
      ...(saved && learn.length > 0 ? { action: { label: t('rules.learn.remember'), onClick: () => void rememberRules(learn) } } : {}),
    })
    if (saved) leave(returnTo)
  }

  /** Guarda las reglas que la persona aceptó recordar, todas o ninguna; se pueden deshacer desde el aviso. */
  const rememberRules = async (learn: RuleSuggestion[]) => {
    const drafts = learn.map((s) => ({ id: newId(), ...s }))
    const { result, saved } = await run((d, c) => saveCategoryRules(d, drafts, c))
    if (!result.ok || !saved) return void toast({ message: t(result.ok ? 'save.error.generic' : 'rules.learn.failed'), tone: 'critical' })
    const ids = drafts.map((d) => d.id)
    toast({
      message: drafts.length === 1 ? t('rules.learn.saved', { pattern: drafts[0]!.pattern, category: categoryLabel(t, drafts[0]!.categoryId) }) : t('rules.learn.savedMany', { count: drafts.length }),
      tone: 'good',
      action: { label: t('common.undo'), onClick: () => void run((d, c) => deleteCategoryRules(d, ids, c)) },
    })
  }

  // D8: nivel de la voz (AnalyserNode) y tiempo transcurrido mientras se graba; con
  // `prefers-reduced-motion` una barra fija. Si el navegador no da micrófono, solo el tiempo.
  const [voiceLevel, setVoiceLevel] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const audio = useRef<{ ctx?: AudioContext; stream?: MediaStream; frame: number; timer: number } | null>(null)
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  // El dictado del iPhone no da nivel de voz: barra fija, como con movimiento reducido.
  const staticMeter = reducedMotion || !speech
  const stopMeter = () => {
    const a = audio.current
    if (!a) return
    cancelAnimationFrame(a.frame)
    window.clearInterval(a.timer)
    a.stream?.getTracks().forEach((track) => track.stop())
    void a.ctx?.close()
    audio.current = null
    setVoiceLevel(0)
    setElapsed(0)
  }
  /** `level = false` (dictado del iPhone): solo el tiempo; el micrófono lo usa el iPhone y la web no lo abre. */
  const startMeter = async (level = true) => {
    const started = Date.now()
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500)
    if (!level) {
      audio.current = { frame: 0, timer }
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const ctx = new AudioContext()
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      ctx.createMediaStreamSource(stream).connect(analyser)
      const buffer = new Uint8Array(analyser.fftSize)
      const tick = () => {
        analyser.getByteTimeDomainData(buffer)
        let sum = 0
        for (const v of buffer) sum += (v - 128) * (v - 128)
        setVoiceLevel(Math.min(1, Math.sqrt(sum / buffer.length) / 40))
        if (audio.current) audio.current.frame = requestAnimationFrame(tick)
      }
      audio.current = { ctx, stream, frame: reducedMotion ? 0 : requestAnimationFrame(tick), timer }
    } catch {
      audio.current = null
      window.clearInterval(timer)
    }
  }
  useEffect(() => () => stopMeter(), [])

  const toggleVoice = () => {
    if (!speech) return
    if (listening) {
      recognizer.current?.stop()
      return
    }
    const r = new speech()
    r.lang = { es: 'es-MX', en: 'en-CA', pt: 'pt-BR', fr: 'fr-CA' }[language]
    r.interimResults = false
    r.continuous = false
    r.onresult = (e) => {
      const transcript = Array.from(e.results, (res) => res[0]?.transcript ?? '').join(' ').trim()
      if (transcript) setText((prev) => (prev ? `${prev}\n${transcript}` : transcript))
    }
    r.onend = () => {
      setListening(false)
      stopMeter()
    }
    r.onerror = () => {
      setListening(false)
      stopMeter()
    }
    recognizer.current = r
    setListening(true)
    void startMeter()
    r.start()
  }

  // Dictado del iPhone (Fase 5): lo reconocido aparece mientras se habla; al terminar se analiza (solo vista previa).
  const dictationRun = useRef(0)
  const dictationBase = useRef('')
  const dictating = useRef(false)
  const finishDeviceVoice = (run: number, dictated: string) => {
    if (dictationRun.current !== run) return
    dictationRun.current++
    dictating.current = false
    setListening(false)
    stopMeter()
    const joined = joinDictated(dictationBase.current, dictated)
    setText(joined)
    if (dictated) void analyze(joined)
  }
  const toggleDeviceVoice = async () => {
    const dictation = native.dictation
    const voice = device.voice
    if (!dictation || voice?.available !== true) return
    if (listening) {
      const run = dictationRun.current
      finishDeviceVoice(run, await dictation.stop())
      return
    }
    const run = ++dictationRun.current
    dictationBase.current = text
    setVoiceError(null)
    try {
      await dictation.start(
        voice.locale,
        (partial) => {
          if (dictationRun.current === run) setText(joinDictated(dictationBase.current, partial))
        },
        (dictated) => finishDeviceVoice(run, dictated),
      )
    } catch (error) {
      const reason = (error as { reason?: unknown }).reason
      setVoiceError(reason === 'busy' || reason === 'noOnDevice' || reason === 'denied' ? reason : 'failed')
      return
    }
    if (dictationRun.current !== run) return
    dictating.current = true
    setListening(true)
    void startMeter(false)
  }
  useEffect(
    () => () => {
      if (dictating.current) void nativeServices().dictation?.stop()
    },
    [],
  )

  const level = (c: number) => (c >= 0.7 ? 'high' : c >= 0.4 ? 'medium' : 'low')
  const lineError = (i: number, field: string) => issues.find((x) => x.path === `entries[${i}].${field}`)

  return (
    <div className="stack">
      <PageHeader title={t('assistant.title')} back={{ href: href(returnTo), label: t('common.back') }} />
      <p className="muted">{t('assistant.intro')}</p>
      {fromShortcut && (
        <div data-testid="shortcut-banner">
          <Alert tone="info" icon="sparkles" title={t('assistant.fromShortcut')} />
        </div>
      )}
      <Card>
        <form
          className="form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void analyze()
          }}
        >
          {/* Varias líneas: un <input> convertía los saltos de línea en espacios y perdía movimientos (F1). */}
          <TextAreaField
            label={t('assistant.input')}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault()
                void analyze()
              }
            }}
            placeholder={t('assistant.placeholder')}
            hint={t('assistant.inputHint')}
            rows={Math.min(10, Math.max(4, text.split('\n').length))}
            maxLength={4000}
            autoFocus
            data-testid="assistant-text"
          />
          {truncated > 0 && (
            <p className="note note--box" role="status" data-testid="assistant-truncated">
              {t('assistant.truncated', { max: MAX_PARSER_LINES, count: truncated })}
            </p>
          )}
          <div className="button-row">
            <PrimaryButton type="submit" icon="sparkles" disabled={busy || !text.trim()}>
              {t('assistant.analyze')}
            </PrimaryButton>
            {speech ? (
              <SecondaryButton icon="mic" onClick={toggleVoice} aria-pressed={listening}>
                {listening ? t('assistant.voiceStop') : t('assistant.voice')}
              </SecondaryButton>
            ) : null}
            {device.voice?.available === true && device.text ? (
              <SecondaryButton icon="mic" onClick={() => void toggleDeviceVoice()} aria-pressed={listening} data-testid="device-voice">
                {listening ? t('assistant.voiceStop') : t('assistant.voice')}
              </SecondaryButton>
            ) : null}
            <label className={`btn btn--secondary file-button${photoBusy ? ' is-disabled' : ''}`}>
              <Icon name="camera" size={18} />
              {photoBusy ? t('assistant.photoReading') : t('assistant.photo')}
              <input ref={photoRef} type="file" accept="image/*" capture="environment" className="sr-only" disabled={photoBusy} onChange={(e) => void onPhoto(e.target.files?.[0])} data-testid="photo-input" />
            </label>
            {device.scanner && device.text ? (
              <SecondaryButton icon="receipt" onClick={() => void onScan()} disabled={photoBusy} data-testid="device-scan">
                {device.text('device.scan')}
              </SecondaryButton>
            ) : null}
            <TextButton
              onClick={() => {
                const example = t('assistant.exampleText')
                setText(example)
                void analyze(example)
              }}
            >
              {t('assistant.example')}
            </TextButton>
          </div>
          <p className="note">{provider.id === 'remote' ? t('assistant.remote', { endpoint: (import.meta.env as { VITE_AI_ENDPOINT?: string }).VITE_AI_ENDPOINT ?? '' }) : t('assistant.local')}</p>
          {provider.id === 'remote' && !gate('aiRemote', data.settings, { today, devMode: DEV_MODE }).allowed && <p className="note">{t('assistant.aiLimitReached')}</p>}
          {!speech && !device.active && <p className="note">{t('assistant.voiceUnavailable')}</p>}
          <p className="note">{ocrAvailable() ? t('assistant.photoHint') : t('assistant.photoNoOcr')}</p>
          {listening && (
            <div className="voice-meter" role="status" data-testid="voice-meter">
              <span className="voice-meter__time">{t('assistant.recording', { time: `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}` })}</span>
              <div className="voice-meter__track" role="meter" aria-label={t('assistant.levelAria')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(voiceLevel * 100)}>
                <div className={`voice-meter__bar${staticMeter ? ' voice-meter__bar--static' : ''}`} style={staticMeter ? undefined : { width: `${Math.round(voiceLevel * 100)}%` }} />
              </div>
              {staticMeter && <span className="sr-only">{t('assistant.levelStatic')}</span>}
            </div>
          )}
          {speech && <p className="note">{t('assistant.voiceHint')}</p>}
          <DeviceAssistantNotes device={device} voiceError={voiceError} thinking={busy && device.aiReady} />
        </form>
      </Card>

      {lines && lines.length === 0 && <Alert tone="warning" title={t('assistant.empty')} />}
      {lines && lines.length > 0 && (
        <Card labelledBy="preview-title">
          <h2 id="preview-title" className="card__title">
            {t('assistant.preview', { count: lines.length })}
          </h2>
          <p className="note">{t('assistant.previewHint')}</p>
          <DeviceAiOutcome device={device} outcome={aiOutcome} />
          {reviewed && (
            <p className="note" data-testid="review-summary">
              {reviewed.available && reviewed.available.afterMinor !== reviewed.available.beforeMinor
                ? t('review.summary', { before: fmt.money(reviewed.available.beforeMinor), after: moneyOrNoFigure(fmt, t, reviewed.available.afterMinor) })
                : t('review.summarySame', { amount: moneyOrNoFigure(fmt, t, reviewed.available?.beforeMinor ?? availableMinor) })}
              {reviewed.counts.duplicates > 0 ? ` · ${tn('review.duplicatesCount', reviewed.counts.duplicates)}` : ''}
              {reviewed.counts.scheduleMatches > 0 ? ` · ${tn('review.scheduleCount', reviewed.counts.scheduleMatches)}` : ''}
            </p>
          )}
          {activeAccounts(data.accounts).length > 1 && <SelectField label={t('assistant.account')} value={accountId} onChange={(e) => setAccountId(e.target.value)} options={accountOptions(data.accounts, t)} />}
          <ul className="plain-list assistant__lines" data-testid="assistant-preview">
            {lines.map((l, i) => (
              <li key={l.id} className="assistant__line">
                <div className="assistant__head">
                  {l.receiptUri && <img className="receipt-thumb" src={l.receiptUri} alt={t('assistant.receiptAlt')} />}
                  <span className="muted">«{l.entry.raw}»</span>
                  <Badge tone={level(l.entry.confidence) === 'high' ? 'good' : level(l.entry.confidence) === 'medium' ? 'warning' : 'critical'} icon={level(l.entry.confidence) === 'high' ? 'checkCircle' : 'alert'}>
                    {t('assistant.confidence', { pct: `${fmt.percent(l.entry.confidence)} · ${t(`assistant.confidence.${level(l.entry.confidence)}` as MessageKey)}` })}
                  </Badge>
                </div>
                <Segmented legend={t('fields.kind')} name={`kind-${l.id}`} value={l.kind} onChange={(k) => update(l.id, { kind: k, review: undefined, categoryId: k === 'income' ? 'salary' : 'other_expense' })} options={[{ value: 'expense', label: t('txKind.expense') }, { value: 'income', label: t('txKind.income') }]} />
                <MoneyField label={t('fields.amount')} value={l.amountText} onChange={(v) => update(l.id, { amountText: v })} fmt={fmt} error={lineError(i, 'amountMinor') || writtenCurrencyOf(amountOf(l).parsed, fmt.list) ? (moneyErrorMessage(t, amountOf(l).parsed) ?? t('issue.invalidAmount')) : null} />
                <TripNote line={amountOf(l)} />
                <CategoryPicker label={t('fields.category')} kind={l.kind} data={data} value={l.categoryId} onChange={(id) => update(l.id, { categoryId: id })} keep={l.categoryId} allowNew />
                <TextField label={t('fields.date')} type="date" value={l.date} max={today} onChange={(e) => update(l.id, { date: e.target.value })} error={lineError(i, 'date') ? issueMessage(t, fmt, lineError(i, 'date')!) : undefined} />
                <TextField label={t('fields.noteOptional')} value={l.note} maxLength={120} onChange={(e) => update(l.id, { note: e.target.value })} />
                {implausibleTimes(l) !== false && (
                  <p className="field__error" role="alert" data-testid="assistant-implausible">
                    {implausibleTimes(l) === null ? t('assistant.implausibleNoAvailable') : t('assistant.implausible', { times: implausibleTimes(l) as number })}
                  </p>
                )}
                <ul className="bullets assistant__hints">
                  {l.entry.hints.map((h) => (
                    <li key={h}>{t(`assistant.hint.${h}` as MessageKey)}</li>
                  ))}
                </ul>
                <DeviceLineNotes device={device} entry={l.entry} receipt={l.aiReceipt} />
                {reviewOf(l.id) && <ProposalReviewView review={reviewOf(l.id)!} linked={!!l.linked} onLink={(v) => update(l.id, { linked: v })} returnTo="/asistente" testId={`review-${i}`} />}
                <div className="button-row">
                  <a className="btn btn--ghost btn--small" href={href(withQuery('/movimientos/nuevo', { kind: l.kind, amount: amountOf(l).parsed.ok ? (amountOf(l).parsed as { minor: number }).minor : undefined, date: l.date, note: l.note, category: l.categoryId, account: accountId, returnTo: '/asistente' }))}>
                    {t('assistant.openForm')}
                  </a>
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => setLines((ls) => ls?.filter((x) => x.id !== l.id) ?? null)}>
                    <Icon name="x" size={16} />
                    {t('assistant.remove')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {issues.some((x) => !/^entries\[\d+\]\.(amountMinor|date)$/.test(x.path)) && (
            <Alert tone="critical" title={t('common.fixErrors')} role="alert">
              <ul>
                {issues.map((x, k) => (
                  <li key={k}>
                    {x.path}: {issueMessage(t, fmt, x)}
                  </li>
                ))}
              </ul>
            </Alert>
          )}
          <p className="note">{t('assistant.allOrNothing')}</p>
          <p className="note">{t('assistant.noAi')}</p>
          {transferRows > 0 && (
            <p className="field__error" role="alert" data-testid="assistant-transfer-blocked">
              {t('assistant.transferBlocked')}
            </p>
          )}
          {foreignRows > 0 && (
            <p className="field__error" role="alert" data-testid="assistant-currency-blocked">
              {tn('assistant.currencyBlocked', foreignRows, { currency: data.settings.currency })}
            </p>
          )}
          <PrimaryButton large icon="check" onClick={() => void confirm()} disabled={busy || lines.length === 0 || transferRows > 0 || foreignRows > 0}>
            {tn('assistant.record', lines.length)}
          </PrimaryButton>
        </Card>
      )}
      <p className="note">{t('assistant.usage', { count: data.settings.aiUsage?.month === today.slice(0, 7) ? data.settings.aiUsage.count : 0 })}</p>
    </div>
  )
}

/** El importe de una línea: leído en la moneda del presupuesto o, en un viaje, convertido con su tasa (Fase 3). */
interface LineAmount {
  parsed: ParseMoneyResult
  original?: OriginalAmount
  trip?: PeriodBudget
}

/** Fase 3: la cuenta de una línea convertida con la tasa del viaje, debajo de su importe. */
function TripNote({ line }: { line: LineAmount }) {
  const { t } = useT()
  const fmt = useFormat()
  const today = useToday()
  if (!line.original || !line.trip || !line.parsed.ok) return null
  const o = line.original
  const params = {
    original: fmt.moneyIn(o.amountMinor, o.currency),
    trip: line.trip.name,
    rate: rateLabel(o.rate, fmt.numberLocale),
    date: fmt.date(o.rateDate, { compact: true, today }),
    fee: feeLabel(o.feeBps ?? 0, fmt.numberLocale),
    amount: fmt.money(line.parsed.minor),
  }
  return (
    <p className="note" data-testid="assistant-trip-rate">
      {t(o.feeBps ? 'assistant.tripRateFee' : 'assistant.tripRate', params)}
    </p>
  )
}

