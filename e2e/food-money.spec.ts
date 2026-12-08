import { expect, openApp, test } from './fixtures'

// The fixture clock is Tue Nov 10 2026, 12:00 (lunch time).
const SHOTS = process.env.SHOTS_DIR

test.describe('food', () => {
  test('log a food, re-log it in one tap, see totals, and remove it', async ({ page }, info) => {
    await openApp(page, '#/life/food')
    const today = page.getByRole('region', { name: 'Today’s totals' })
    await expect(today).toContainText('Nothing logged yet today.')
    const add = page.getByRole('region', { name: 'Log food' })
    await expect(add.getByRole('group', { name: 'Meal' }).getByRole('button', { name: 'Lunch' })).toHaveAttribute('aria-pressed', 'true')
    await add.getByLabel('Food').fill('Chicken burrito')
    await add.getByLabel('Calories').fill('720')
    await add.getByLabel('Protein (g)').fill('62')
    await add.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(page.getByText('Logged Chicken burrito: 720 cal, 62 g protein.')).toBeVisible()
    await expect(today).toContainText('720')
    await expect(today).toContainText('58 g of protein to go')

    // the food is remembered as a one-tap button
    await add.getByRole('group', { name: 'Meal' }).getByRole('button', { name: 'Snack' }).click()
    await add.getByRole('group', { name: 'Your foods, one tap to log' }).getByRole('button', { name: /Chicken burrito/ }).click()
    await expect(today).toContainText('1,440')
    await expect(today).toContainText('Protein goal reached')
    const eaten = page.getByRole('region', { name: 'Eaten today' })
    await expect(eaten).toContainText('Lunch · 720 cal · 62 g')
    await expect(eaten).toContainText('Snack · 720 cal · 62 g')
    await expect(page.getByRole('region', { name: 'Last 7 days' })).toContainText('1 / 7')
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/food-${info.project.name}.png`, fullPage: true })

    await eaten.getByRole('button', { name: 'Remove Chicken burrito' }).first().click()
    await expect(today).toContainText('720')
    await page.getByRole('button', { name: 'Undo' }).last().click()
    await expect(today).toContainText('1,440')
  })

  test('refuses a food with no numbers and lets you change goals', async ({ page }) => {
    await openApp(page, '#/life/food')
    const add = page.getByRole('region', { name: 'Log food' })
    await add.getByLabel('Food').fill('Water')
    await add.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(page.getByText('Add the calories, the protein, or both.')).toBeVisible()
    const today = page.getByRole('region', { name: 'Today’s totals' })
    await today.getByRole('button', { name: 'Change goals' }).click()
    await today.getByLabel('Protein goal (g)').fill('150')
    await expect(today).toContainText('/ 150 g')
  })
})

test.describe('money', () => {
  test('spend and earn, see what is left, and the category breakdown', async ({ page }, info) => {
    await openApp(page, '#/life/money')
    const month = page.getByRole('region', { name: 'November budget' })
    await expect(month).toContainText('$300')
    const add = page.getByRole('region', { name: 'Add money' })
    await add.getByLabel('Amount ($)').fill('12.50')
    await add.getByLabel('Note (optional)').fill('Chipotle')
    await add.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Spent $12.50 · Food.')).toBeVisible()
    await add.getByRole('group', { name: 'Category' }).getByRole('button', { name: 'Gas' }).click()
    await add.getByLabel('Amount ($)').fill('40')
    await add.getByRole('button', { name: 'Save' }).click()
    await add.getByRole('group', { name: 'Spent or got' }).getByRole('button', { name: 'Got' }).click()
    await add.getByRole('group', { name: 'Category' }).getByRole('button', { name: 'Job' }).click()
    await add.getByLabel('Amount ($)').fill('120')
    await add.getByRole('button', { name: 'Save' }).click()

    await expect(month).toContainText('$247.50')
    await expect(month).toContainText('spent $52.50')
    await expect(month).toContainText('earned $120')
    // Nov 10: 21 days left including today; $247.50 / 21 = $11.78
    await expect(month).toContainText('About $11.78 a day for the next 21 days')
    const where = page.getByRole('region', { name: 'Where it went this month' })
    await expect(where.getByRole('listitem').first()).toContainText('Gas')
    const recent = page.getByRole('region', { name: 'Recent' })
    await expect(recent).toContainText('+$120.00')
    await expect(recent).toContainText('−$12.50')
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/money-${info.project.name}.png`, fullPage: true })

    await add.getByLabel('Amount ($)').fill('abc')
    await add.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Enter an amount like 12 or 4.50.')).toBeVisible()
  })

  test('going over budget says so', async ({ page }) => {
    await openApp(page, '#/life/money')
    const month = page.getByRole('region', { name: 'November budget' })
    await month.getByRole('button', { name: 'Change budget' }).click()
    await month.getByLabel('Monthly budget ($)').fill('50')
    await month.getByRole('button', { name: 'Save' }).click()
    const add = page.getByRole('region', { name: 'Add money' })
    await add.getByLabel('Amount ($)').fill('65')
    await add.getByRole('button', { name: 'Save' }).click()
    await expect(month).toContainText('$15 over')
    await expect(month).toContainText('$15.00 over this month’s budget.')
  })

  test('Life shows food and money tiles that open their pages', async ({ page }, info) => {
    await openApp(page, '#/life')
    await expect(page.getByRole('region', { name: 'Food' })).toContainText('protein today')
    await expect(page.getByRole('region', { name: 'Money' })).toContainText('left this month')
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/life-${info.project.name}.png`, fullPage: true })
    await page.getByRole('region', { name: 'Money' }).getByRole('link', { name: 'Add spending' }).click()
    await expect(page.getByRole('heading', { name: 'Money', level: 1 })).toBeVisible()
  })
})
