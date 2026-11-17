import { expect, openApp, test } from './fixtures'

// Needs the API, so it runs only against `wrangler pages dev` with DEV_LOGIN=1:
//   npm run build && npx wrangler pages dev dist --port 8788   (in one terminal)
//   ACADEMY_URL=http://127.0.0.1:8788 npx playwright test e2e/academy.spec.ts --project=desktop
const url = process.env.ACADEMY_URL
test.skip(!url, 'Set ACADEMY_URL to a server with the Academy API')
test.use({ baseURL: url })

test('join the leaderboard, see yourself, start a class, then leave and delete', async ({ page }) => {
  await page.clock.setSystemTime(new Date()) // the server checks weeks against the real date
  await openApp(page, '#/insights/academy')
  await expect(page.getByText('Shared if you join:')).toBeVisible()
  await page.getByRole('button', { name: 'Test sign-in (this computer only)' }).click()

  const join = page.getByRole('region', { name: 'Join the leaderboard' })
  await join.getByLabel('Display name').fill('Playwright')
  await join.getByLabel('Grade (optional)').selectOption('10')
  await expect(join.getByRole('button', { name: 'Join' })).toBeDisabled()
  await join.getByRole('checkbox').check()
  await join.getByRole('button', { name: 'Join' }).click()

  const board = page.getByRole('region', { name: 'Leaderboard' })
  await expect(board.getByText('Playwright (you)')).toBeVisible()
  await expect(board.getByRole('button', { name: 'Grade 10' })).toBeVisible()

  const classes = page.getByRole('region', { name: 'Your classes' })
  await classes.getByLabel('New class name').fill('Test Class')
  await classes.getByRole('button', { name: 'Start a class' }).click()
  await expect(classes.getByText(/code [A-Z2-9]{6}/)).toBeVisible()
  await board.getByRole('button', { name: 'Test Class' }).click()
  await expect(board.getByText('Playwright (you)')).toBeVisible()

  const account = page.getByRole('region', { name: 'Your Academy account' })
  await account.getByRole('button', { name: 'Leave and delete my data' }).click()
  await account.getByRole('button', { name: 'Yes, leave and delete' }).click()
  await expect(page.getByText('Shared if you join:')).toBeVisible()
})
