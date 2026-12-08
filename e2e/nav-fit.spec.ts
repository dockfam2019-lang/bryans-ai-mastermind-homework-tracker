import { expect, openApp, test } from './fixtures'

test('every nav item, Settings included, fits on screen', async ({ page }) => {
  await openApp(page, '#/map')
  const nav = page.getByRole('navigation', { name: 'Main' })
  const width = page.viewportSize()!.width
  for (const el of await nav.locator('a, button').all()) {
    const box = (await el.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
  }
})
