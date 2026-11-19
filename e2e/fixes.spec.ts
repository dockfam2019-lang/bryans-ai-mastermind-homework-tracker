import { expect, openApp, test } from './fixtures'

// Fixture clock: Tue Nov 10 2026. The sample "Unit 5 quiz" is due today at 2:10 pm.
test.describe('fixes', () => {
  test('Today leads with overdue work, with Mark done', async ({ page }) => {
    await page.clock.setSystemTime(new Date(2026, 10, 10, 15, 0, 0))
    await openApp(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('1 thing overdue.')
    const banner = page.getByRole('region', { name: 'Overdue' })
    await expect(banner).toContainText('Unit 5 quiz')
    await banner.getByRole('button', { name: 'Mark done' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing due today.')
  })

  test('quick add understands "tmrw" and keeps a meaningful title', async ({ page }) => {
    await openApp(page, '#/school')
    await page.getByLabel(/quick add/i).first().fill('chem worksheet tmrw')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: /^Chem worksheet/ })).toBeVisible()
  })

  test('week chips stay inside their day column', async ({ page }) => {
    await page.clock.setSystemTime(new Date(2026, 10, 10, 15, 0, 0))
    await openApp(page, '#/week')
    const day = page.getByRole('region', { name: 'Tue 10' })
    const chip = day.locator('.chip.due').first()
    await expect(chip).toContainText('Overdue')
    const [d, c] = [await day.boundingBox(), await chip.boundingBox()]
    expect(c!.x + c!.width).toBeLessThanOrEqual(d!.x + d!.width + 1)
  })

  test('hobby counts name their window on every screen', async ({ page }) => {
    await openApp(page)
    await expect(page.getByRole('region', { name: 'Habits today' })).toContainText(/this week \(Sun to today\) · \d+ in the last 7 days \(Wed to today\)/)
    await openApp(page, '#/insights')
    await expect(page.getByText(/^Guitar: \d+ sessions in the last 7 days \(Wed to today\)/)).toBeVisible()
  })

  test('the Academy tab is hidden until sign-in is set up', async ({ page }) => {
    await openApp(page, '#/insights')
    await expect(page.getByRole('navigation', { name: 'Insights sections' }).getByRole('link', { name: 'Academy' })).toHaveCount(0)
  })
})

test.describe('can I get it all done?', () => {
  test('green with sample data, and names the deadline that does not fit', async ({ page }) => {
    await openApp(page)
    const tile = page.getByRole('region', { name: 'Can I get it all done?' })
    await expect(tile.getByRole('heading', { level: 3 })).toBeVisible()
    await page.goto('./#/school')
    await page.getByLabel(/quick add/i).first().fill('chem poster due tomorrow 9am ~20h')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: /^Poster/ })).toBeVisible()
    await page.goto('./#/today')
    await expect(tile.getByRole('heading', { level: 3 })).toHaveText('Not enough time before tomorrow.')
    await expect(tile).toContainText('Poster needs about')
    await page.goto('./#/week')
    await expect(page.getByRole('status').filter({ hasText: 'Over capacity' })).toContainText('Poster')
    await expect(page.getByRole('img', { name: /^Over capacity:/ }).first()).toBeVisible()
  })
})
