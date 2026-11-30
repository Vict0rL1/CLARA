/**
 * "¿Me alcanza?": simula una compra SIN modificar ningún registro.
 *
 *   Disponible después = Disponible − Precio
 *   Diario después     = floor(Disponible después / D)  (0 si ≤ 0)
 *
 * Veredicto:
 *   - 'fits'          Disponible después ≥ la mitad del disponible actual y la
 *                     proyección a 30 días no cae bajo cero.
 *   - 'tight'         Disponible después ≥ 0 pero la compra usa más de la mitad,
 *                     o la proyección a 30 días cae bajo cero después de comprar.
 *   - 'onlyWithBuffer' Solo alcanza si usas tu colchón de seguridad (Clara 2.0 §10).
 *   - 'onlyWithGoals' Solo alcanza si usas el colchón y dinero apartado para metas.
 *   - 'doesNotFit'    Ni con el colchón ni con los apartados alcanza.
 * Sin colchón (0) los veredictos son los de siempre.
 *
 * Sin cifra exacta del disponible (`budget.ts`), no hay «disponible después» ni veredicto: la pantalla lo dice. Las
 * proyecciones siguen, con su propia regla de días exactos.
 */
import { computeBudget, type BudgetResult } from './budget'
import { checkedSubMinor, checkedSumMinor, floorDiv, mulDivFloor } from './money'
import { projectBalance, type ProjectionResult } from './projection'
import type { AppData, LocalDate } from './types'

export type AffordVerdict = 'fits' | 'tight' | 'onlyWithBuffer' | 'onlyWithGoals' | 'doesNotFit'

export interface AffordResult {
  priceMinor: number
  budget: BudgetResult
  verdict: AffordVerdict | null
  /** `null` si el disponible no tiene cifra exacta o la resta no cabe: sin veredicto. */
  availableAfterMinor: number | null
  dailyAfterMinor: number | null
  weeklyAfterMinor: number | null
  projectionBefore: ProjectionResult
  projectionAfter: ProjectionResult
  /** La compra no deja el disponible en negativo, pero la proyección a 30 días sí cae bajo cero. */
  futureShortfallDate: LocalDate | null
  /** La proyección ya caía bajo cero ANTES de la compra (la compra no es la causa). */
  shortfallExistedBefore: boolean
  /** Desde ese día ninguna de las dos proyecciones tiene cifra (fuera del rango exacto): no ver un faltante solo vale hasta el día antes. */
  projectionOutOfRangeFrom: LocalDate | null
  /** Último día con cifra exacta en las dos proyecciones; `null` si alguna no tiene ninguno (auditoría del 2026-11-04, F2). */
  projectionLastExactDate: LocalDate | null
}

export function simulatePurchase(
  data: AppData,
  today: LocalDate,
  priceMinor: number,
  options: { dailySpendMinor?: number } = {},
): AffordResult {
  if (!Number.isSafeInteger(priceMinor) || priceMinor <= 0) throw new Error('El precio debe ser un entero positivo')
  const budget = computeBudget(data, today)
  const availableAfterMinor = budget.availableMinor === null ? null : checkedSubMinor(budget.availableMinor, priceMinor)
  let dailyAfterMinor: number | null = null
  let weeklyAfterMinor: number | null = null
  if (budget.horizon && budget.weeklyDays && availableAfterMinor !== null) {
    dailyAfterMinor = availableAfterMinor > 0 ? floorDiv(availableAfterMinor, budget.horizon.days) : 0
    weeklyAfterMinor = availableAfterMinor > 0 ? mulDivFloor(availableAfterMinor, budget.weeklyDays, budget.horizon.days) : 0
  }

  let verdict: AffordVerdict | null = null
  if (budget.status === 'ok' && availableAfterMinor !== null && budget.availableMinor !== null && budget.goalsReservedMinor !== null) {
    // Sumas comprobadas: con importes extremos «disponible después × 2» o «+ apartados» ya no serían exactos.
    const withBuffer = checkedSumMinor([availableAfterMinor, budget.safetyBufferMinor])
    const withGoals = withBuffer === null ? null : checkedSumMinor([withBuffer, budget.goalsReservedMinor])
    if (availableAfterMinor >= 0) {
      // «después ≥ la mitad del actual» sin multiplicar: después × 2 ≥ actual ⇔ después ≥ actual − después = precio.
      verdict = availableAfterMinor >= priceMinor ? 'fits' : 'tight'
    } else if (budget.safetyBufferMinor > 0 && withBuffer !== null && withBuffer >= 0) {
      verdict = 'onlyWithBuffer'
    } else if (withGoals !== null && withGoals >= 0) {
      verdict = 'onlyWithGoals'
    } else if (withGoals !== null) {
      verdict = 'doesNotFit'
    }
  }

  const dailySpendMinor = options.dailySpendMinor ?? 0
  const projectionBefore = projectBalance(data, today, { dailySpendMinor })
  const projectionAfter = projectBalance(data, today, { dailySpendMinor, extraOutflowTodayMinor: priceMinor })
  const futureShortfallDate =
    availableAfterMinor !== null && availableAfterMinor >= 0 && projectionAfter.firstNegativeDate ? projectionAfter.firstNegativeDate : null
  // Sin cifra desde ese día (fuera del rango exacto): que no se haya visto un faltante solo vale hasta el día antes.
  const projectionOutOfRangeFrom = [projectionBefore.outOfRangeFrom, projectionAfter.outOfRangeFrom].filter((d): d is LocalDate => d !== null).sort()[0] ?? null
  // Último día con cifra en LAS DOS proyecciones; `null` si alguna no tiene ninguno (auditoría del 2026-11-04, F2).
  const projectionLastExactDate = projectionBefore.lastExactDate && projectionAfter.lastExactDate ? (projectionBefore.lastExactDate < projectionAfter.lastExactDate ? projectionBefore.lastExactDate : projectionAfter.lastExactDate) : null
  const shortfallExistedBefore = projectionBefore.firstNegativeDate !== null
  if (verdict === 'fits' && futureShortfallDate) verdict = 'tight'

  return {
    priceMinor,
    budget,
    verdict,
    availableAfterMinor,
    dailyAfterMinor,
    weeklyAfterMinor,
    projectionBefore,
    projectionAfter,
    futureShortfallDate,
    shortfallExistedBefore,
    projectionOutOfRangeFrom,
    projectionLastExactDate,
  }
}
