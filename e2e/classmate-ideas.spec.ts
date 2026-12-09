import { expect, openApp, test } from './fixtures'

// The fixture clock is Tue Nov 10 2026, 12:00.
const SHOTS = process.env.SHOTS_DIR

test('log anything: one message becomes food, money, water, a gym set and a journal line', async ({ page }, info) => {
  await openApp(page, '#/map')
  const box = page.getByRole('region', { name: 'Log anything' })
  await box.getByLabel('Log anything').fill('Ate two eggs and toast. Spent 12 on lunch. Drank 3 cups of water. Bench press 185 for 8. Journal: great practice today')
  await box.getByRole('button', { name: 'Log', exact: true }).click()
  const preview = box.getByRole('group', { name: 'Check before saving' })
  await expect(preview).toContainText('Food: 2 × Egg · 144 cal, 12 g; Toast · 80 cal, 3 g')
  await expect(preview).toContainText('Spent $12.00 · Food · Lunch')
  await expect(preview).toContainText('Water: +3 cups (adds this tracker)')
  await expect(preview).toContainText('Gym: Bench press 8 reps at 185')
  await expect(preview).toContainText('Journal: great practice today')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/quicklog-${info.project.name}.png` })
  await preview.getByRole('button', { name: 'Save all' }).click()
  await expect(page.getByText('Saved 6 things.')).toBeVisible()

  await openApp(page, '#/life/food')
  await expect(page.getByRole('region', { name: 'Eaten today' })).toContainText('2 × Egg')
  await openApp(page, '#/life/trackers')
  await expect(page.getByRole('region', { name: 'Water' })).toContainText('3 of 8 cups')
  await openApp(page, '#/life/money')
  await expect(page.getByRole('region', { name: 'Recent' })).toContainText('−$12.00')
  await openApp(page, '#/life/gym')
  await expect(page.getByRole('region', { name: 'Recent workouts' })).toContainText('Bench press')
  await openApp(page, '#/life/journal')
  await expect(page.getByLabel('Today’s journal')).toHaveValue('great practice today')
})

test('food search fills in the numbers', async ({ page }) => {
  await openApp(page, '#/life/food')
  const add = page.getByRole('region', { name: 'Log food' })
  await add.getByLabel('Food').fill('chick')
  await add.getByRole('group', { name: 'Matching foods' }).getByRole('button', { name: /^Chicken breast/ }).click()
  await expect(add.getByLabel('Calories')).toHaveValue('280')
  await expect(add.getByLabel('Protein (g)')).toHaveValue('52')
})

test('import a Cash App export with a summary first', async ({ page }) => {
  await openApp(page, '#/life/money')
  const csv = 'Transaction ID,Date,Transaction Type,Currency,Amount,Fee,Net Amount,Status,Notes,Name of sender/receiver\n' +
    'a1,2026-11-03 14:22:10 MST,Cash Card Debit,USD,-$12.50,$0,-$12.50,CARD CHARGED,,Chipotle\n' +
    'a2,2026-11-04 09:01:00 MST,P2P,USD,$40.00,$0,$40.00,PAYMENT DEPOSITED,Mowing,Jim\n'
  const tile = page.getByRole('region', { name: 'Import from Cash App or a bank' })
  await tile.locator('input[type=file]').setInputFiles({ name: 'cash_app_report.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await expect(tile).toContainText('2 new entries: $12.50 spent, $40.00 in.')
  await tile.getByRole('button', { name: 'Import 2' }).click()
  await expect(page.getByText('Imported 2 entries.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Recent' })).toContainText('Chipotle')
  await tile.locator('input[type=file]').setInputFiles({ name: 'again.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await expect(tile).toContainText('2 already here, skipped.')
})

test('your name shows in the map greeting', async ({ page }) => {
  await openApp(page, '#/settings')
  await page.getByLabel('Your name').fill('Bryan')
  await openApp(page, '#/map')
  await expect(page.getByText('Good afternoon, Bryan')).toBeVisible()
})
