/**
 * Importes que pueden no tener cifra exacta (`null`: la suma no cabe en un entero exacto; ver `domain/budget.ts`). Se
 * dice «Sin cifra exacta» en vez de un número: nunca se redondea, se recorta ni se pone a cero.
 */
import type { Translator } from '../i18n'
import type { Formatter } from './format'

export function moneyOrNoFigure(fmt: Pick<Formatter, 'money'>, t: Translator['t'], minor: number | null, options?: { sign?: boolean }): string {
  return minor === null ? t('common.noFigure') : fmt.money(minor, options)
}
