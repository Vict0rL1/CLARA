/**
 * Sumas sin cifra exacta en el disponible (auditoría del 2026-11-04, §9 R5, pendiente hasta ahora): lo programado no
 * entra en la cota de exactitud, así que 9 008 pagos de X = 10¹² para hoy son datos válidos cuyo total no cabe en un
 * entero exacto. Antes `computeBudget` lanzaba e Inicio caía en «No se pudo abrir esta pantalla»; ahora cada cifra
 * que depende de esa suma es `null` («sin cifra exacta») y nada se recorta, se redondea ni se pone a cero.
 */
import { describe, expect, it } from 'vitest'
import { simulatePurchase } from './affordability'
import { computeBudget } from './budget'
import { heroFigures } from './heroFigures'
import { distributionContext, previewDistribution, proposeDistribution } from './incomeDistribution'
import { allocateToGoal, maxBudgetAllocation, saveGoal } from './operations'
import { isImplausibleAmount, implausibilityRatio } from './plausibility'
import { committedFor } from './periods'
import { planCycle, planUpcoming } from './plans'
import { reviewProposals } from './review'
import { evaluate } from './scenarios'
import { weeklyReview, weekStartOf } from './weeklyReview'
import { whatChanged } from './whatChanged'
import { validateAppData } from '../storage/backup'
import { account, baseData, bill, tx } from '../test/fixtures'
import type { AppData, Goal, Plan } from './types'

const TODAY = '2026-11-04'
const NOW = '2026-11-04T17:00:00.000Z'
const X = 1_000_000_000_000
const anchor = (amountMinor: number, date = '2026-11-03') => ({ amountMinor, date, setAt: `${date}T12:00:00.000Z` })
const ctx = { today: TODAY, now: NOW }
const withHorizon = (d: AppData): AppData => ({ ...d, settings: { ...d.settings, fallbackHorizonDays: 7 } })
/** 9 008 pagos de X para hoy: Σ = 9 008 × 10¹² > 2⁵³ − 1 ≈ 9 007,2 × 10¹². */
const huge = (extra: Partial<AppData> = {}): AppData =>
  withHorizon(baseData({ accounts: [account({ id: 'main', name: 'Principal', anchor: anchor(100000) })], schedules: Array.from({ length: 9008 }, (_, i) => bill(TODAY, X, { id: `p${i}`, name: `Pago ${i}` })), ...extra }))
const goal = (over: Partial<Goal> = {}): Goal => ({ id: 'g', name: 'Viaje', kind: 'goal', targetMinor: 50000, currency: 'CAD', fundedFrom: 'budget', allocations: [], createdAt: NOW, updatedAt: NOW, ...over })

describe('disponible sin cifra exacta', () => {
  it('computeBudget no lanza: reservado, disponible, diario y semanal son null; lo demás sigue exacto', () => {
    const d = huge()
    expect(validateAppData(JSON.parse(JSON.stringify(d))).ok).toBe(true)
    const b = computeBudget(d, TODAY)
    expect([b.status, b.reservedTotalMinor, b.availableMinor, b.dailyMinor, b.weeklyMinor, b.goalsExceedMoney]).toEqual(['ok', null, null, null, null, false])
    // Lo que no depende de esa suma sigue con su cifra exacta.
    expect([b.spendableMinor, b.goalsReservedMinor, b.reservedItems.length]).toEqual([100000, 0, 9008])
    expect(heroFigures(d, b, TODAY).availablePct).toBeNull()
  })

  it('«Seguro para gastar»: lo comprometido sin cifra exacta es null; lo que no se resta no hace falta', () => {
    const s = { showOnHome: true, granularity: 'day' as const, subtractScheduled: true, subtractGoalContributions: true, bufferMinor: 0 }
    expect(committedFor(s, null, 0)).toBeNull()
    expect(committedFor({ ...s, subtractScheduled: false }, null, 500)).toBe(500)
    // Cada parte cabe, la suma no: nunca una cifra inexacta.
    expect(committedFor(s, Number.MAX_SAFE_INTEGER - 10, 1000)).toBeNull()
    expect(committedFor({ ...s, bufferMinor: 100 }, 2500, 600)).toBe(3200)
  })

  it('con datos normales, nada cambia', () => {
    const d = withHorizon(baseData({ accounts: [account({ id: 'main', anchor: anchor(100000) })], schedules: [bill(TODAY, 2500, { id: 'luz' })] }))
    const b = computeBudget(d, TODAY)
    expect([b.reservedTotalMinor, b.goalsReservedMinor, b.availableMinor, b.dailyMinor]).toEqual([2500, 0, 97500, 13928])
  })

  it('«¿Me alcanza?», escenarios y «¿Qué cambió?» lo dicen en vez de calcular con una cifra inexacta', () => {
    const d = huge()
    const a = simulatePurchase(d, TODAY, 1000)
    expect([a.availableAfterMinor, a.verdict, a.dailyAfterMinor, a.futureShortfallDate]).toEqual([null, null, null, null])
    expect(evaluate(d, TODAY, []).availableMinor).toBeNull()
    const withHistory: AppData = { ...d, historyStartedAt: '2026-11-01T00:00:00.000Z' }
    expect(whatChanged(withHistory, TODAY, { kind: 'date', date: '2026-11-02' })).toEqual({ status: 'noFigure' })
  })

  it('la revisión de propuestas no simula el disponible y lo dice; el aviso de importe desorbitado no se dispara', () => {
    const d = huge()
    const s = reviewProposals(d, [{ id: 'c', source: 'ai_text', kind: 'expense', amountMinor: 450, date: TODAY, accountId: 'main', categoryId: 'dining' }], TODAY, { now: NOW })
    expect([s.available, s.availableNoFigure, s.reviews[0]!.ok]).toEqual([undefined, true, true])
    expect(isImplausibleAmount(1_000_000_00, null, 'CAD')).toBe(false)
    expect(implausibilityRatio(1_000_000_00, null)).toBeNull()
  })

  it('metas del presupuesto: sin cifra no se puede comprobar el dinero libre, así que no se aparta ni se cambia', () => {
    const g = goal()
    const d = huge({ goals: [g] })
    expect(maxBudgetAllocation(d, g, TODAY)).toBeNull()
    const r = allocateToGoal(d, { goalId: 'g', amountMinor: 1000 }, ctx)
    expect(r.ok ? 'ok' : r.issues.map((i) => i.code)).toEqual(['freeMoneyNoFigure'])
    const ext = goal({ fundedFrom: 'external', allocations: [{ id: 'a', amountMinor: 1000, date: TODAY, createdAt: NOW }] })
    const moved = saveGoal(huge({ goals: [ext] }), { ...ext, fundedFrom: 'budget' }, ctx)
    expect(moved.ok ? 'ok' : moved.issues.map((i) => i.code)).toEqual(['freeMoneyNoFigure'])
  })

  it('distribuir un ingreso: el libre es null y solo se propone lo que no cuesta dinero libre', () => {
    const income = tx({ id: 'in', kind: 'income', amountMinor: 50000, date: TODAY, accountId: 'main', categoryId: 'salary' })
    const d = huge({ transactions: [income], goals: [goal()] })
    const c = distributionContext(d, 'in', TODAY)!
    expect(c.freeMinor).toBeNull()
    expect(proposeDistribution(c, 'goalsFirst').filter((l) => l.kind === 'goal')).toEqual([])
    // Apartar para una meta del presupuesto no se puede comprobar: la vista previa no lo acepta (nada se inventa).
    const p = previewDistribution(d, { distributionId: 'dist', incomeTxId: 'in', lines: [{ kind: 'goal', amountMinor: 1000, goalId: 'g' }] }, ctx)
    expect(p.ok ? 'ok' : p.issues.map((i) => i.code)).toEqual(['freeMoneyNoFigure'])
  })

  it('revisión semanal y pagos pendientes de un plan: el recuento sin total', () => {
    const d = huge()
    const w = weeklyReview(d, weekStartOf(TODAY), TODAY)
    expect(w.observations.find((o) => o.id.startsWith('upcomingPayments'))).toEqual({ id: 'upcomingPaymentsNoFigure', params: { count: 9008 } })
    const plan: Plan = { id: 'pl', kind: 'limit', name: 'Casa', categoryIds: ['utilities'], amountMinor: 100000, currency: 'CAD', periodType: 'month', startDate: '2026-11-01', endDate: '2026-11-30', recurring: true, status: 'active', alertAt80: true, alertAt100: true, createdAt: NOW, updatedAt: NOW }
    const withPlan: AppData = { ...d, plans: [plan], schedules: d.schedules.map((s) => ({ ...s, categoryId: 'utilities' })) }
    const up = planUpcoming(withPlan, plan, planCycle(plan, withPlan.settings, TODAY)!, TODAY)
    expect([up.items.length, up.totalMinor, up.remainingAfterMinor]).toEqual([9008, null, null])
  })
})
