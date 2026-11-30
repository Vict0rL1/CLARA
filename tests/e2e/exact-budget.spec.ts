import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { account, baseData, bill } from '../../src/test/fixtures'
import { expectNoHorizontalScroll, go, openApp, openExplain, writeStoredData } from './helpers'

/**
 * Disponible sin cifra exacta (auditoría del 2026-11-04, §9 R5): 9 008 pagos de 10¹² para hoy son datos válidos (lo
 * programado no entra en la cota de exactitud) y su total no cabe en un entero exacto. Antes Inicio caía en «No se
 * pudo abrir esta pantalla»; ahora lo dice y cada pantalla que usa el disponible tampoco inventa una cifra.
 */
const TODAY = '2026-11-04'
const X = 1_000_000_000_000
const SCREEN_FAILED = /No se pudo abrir esta pantalla|This screen could not be opened/
const anchor = (amountMinor: number, date = '2026-11-03') => ({ amountMinor, date, setAt: `${date}T12:00:00.000Z` })
const huge = (): AppData => {
  const d = baseData({
    accounts: [account({ id: 'main', name: 'Principal', anchor: anchor(100000) })],
    schedules: Array.from({ length: 9008 }, (_, i) => bill(TODAY, X, { id: `p${i}`, name: `Pago ${i}` })),
    goals: [{ id: 'g', name: 'Viaje', kind: 'goal', targetMinor: 50000, currency: 'CAD', fundedFrom: 'budget', allocations: [], createdAt: `${TODAY}T12:00:00.000Z`, updatedAt: `${TODAY}T12:00:00.000Z` }],
  })
  return { ...d, settings: { ...d.settings, fallbackHorizonDays: 7 } }
}

test('9 008 pagos de 10¹² hoy: Inicio abre y dice «Sin cifra exacta»; «¿Me alcanza?» y Metas tampoco inventan una cifra', async ({ page }) => {
  await openApp(page, new Date(`${TODAY}T12:00:00-05:00`))
  await expect(page.getByRole('heading', { name: 'Hola, esto es Clara' })).toBeVisible()
  await writeStoredData(page, huge())
  await page.reload()
  await page.getByTestId('available').waitFor({ timeout: 20_000 })

  expect(await page.locator('#main').innerText()).not.toMatch(SCREEN_FAILED)
  await expect(page.getByTestId('available')).toHaveText('Sin cifra exacta')
  const notice = page.getByTestId('available-no-figure')
  await expect(notice).toContainText('«Puedes gastar» no tiene cifra exacta')
  await expect(notice.getByRole('link', { name: 'Revisar pagos programados' })).toHaveAttribute('href', '#/ajustes/programados')
  // Ni barra de porcentaje ni avisos de saldo negativo calculados con una cifra que no existe.
  await expect(page.getByTestId('available-pct')).toHaveCount(0)
  await openExplain(page)
  await expect(page.locator('.calc').getByText('Sin cifra exacta').first()).toBeVisible()
  // La explicación lista 50 pagos y cuenta el resto: 9 008 líneas bloqueaban la pantalla.
  await expect(page.getByTestId('explain-reserved-more')).toHaveText(/^Y 8\D?958 pagos más \(en el calendario\)\.$/)
  await expectNoHorizontalScroll(page, 'Inicio sin cifra exacta')
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])

  await go(page, '/alcanza')
  await page.getByLabel('Precio').fill('10')
  await expect(page.getByTestId('afford-no-figure')).toContainText('Clara no puede decir si te alcanza')
  await expect(page.getByTestId('verdict')).toHaveCount(0)
  expect(await page.locator('#main').innerText()).not.toMatch(SCREEN_FAILED)

  await go(page, '/plan/metas')
  await expect(page.getByTestId('free-to-allocate')).toHaveText('Sin cifra exacta')
  expect(await page.locator('#main').innerText()).not.toMatch(SCREEN_FAILED)
})
