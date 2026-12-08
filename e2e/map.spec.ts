import { expect, openApp, test } from './fixtures'

const SHOTS = process.env.SHOTS_DIR

test('the life map shows every area; tap for a summary, tap again to open', async ({ page }, info) => {
  await openApp(page, '#/map')
  const map = page.getByRole('group', { name: /Life map/ })
  for (const area of ['School', 'Money', 'Sleep', 'Hobbies', 'Reading', 'Food', 'Journal', 'Goals']) await expect(map.getByRole('button', { name: new RegExp(`^${area}\\.`) })).toBeVisible()
  // sample hobby and courses hang off their areas
  await expect(map.getByRole('button', { name: /^Guitar\./ })).toBeAttached()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/map-${info.project.name}.png` })

  await map.getByRole('button', { name: /^School\./ }).click()
  const panel = page.getByRole('complementary', { name: 'School summary' })
  await expect(panel).toContainText('assignments open')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/map-selected-${info.project.name}.png` })
  await panel.getByRole('button', { name: 'Sleep' }).click()
  const sleep = page.getByRole('complementary', { name: 'Sleep summary' })
  await expect(sleep).toContainText('Last night not logged')
  // tapping the selected ball again opens its page
  await map.getByRole('button', { name: /^Sleep\./ }).click()
  await expect(page.getByRole('heading', { name: 'Sleep', level: 1 })).toBeVisible()
})

test('the map is the home page, has a list view, and search', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page')
  await page.getByLabel('Find on the map').fill('guit')
  await page.getByLabel('Find on the map').press('Enter')
  await expect(page.getByRole('complementary', { name: 'Guitar summary' })).toBeVisible()
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'List' }).click()
  const money = page.getByRole('region', { name: 'Money' })
  await expect(money).toContainText('left this month')
  await money.getByRole('link', { name: 'Open Money' }).click()
  await expect(page.getByRole('heading', { name: 'Money', level: 1 })).toBeVisible()
})
