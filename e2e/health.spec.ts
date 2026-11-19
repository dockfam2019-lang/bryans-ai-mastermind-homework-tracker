import { expect, openApp, test } from './fixtures'

// The fixture clock is Tue Nov 10 2026, 12:00. Sample data has 12 nights (not last night) and 7 workouts.
test.describe('sleep', () => {
  test('log last night in one tap with usual times, then see it in the week', async ({ page }) => {
    await openApp(page, '#/life/sleep')
    const tile = page.getByRole('region', { name: 'Last night' })
    // pre-filled with the typical times from the sample nights
    await expect(tile.getByLabel('Went to bed')).not.toHaveValue('')
    await tile.getByRole('group', { name: 'How rested do you feel?' }).getByRole('button', { name: 'Rested', exact: true }).click()
    await tile.getByRole('button', { name: 'Log last night' }).click()
    await expect(page.getByText(/^Logged \dh/)).toBeVisible()
    await expect(tile.getByRole('button', { name: 'Change' })).toBeVisible()
    await expect(tile).toContainText('rested')
  })

  test('bedtime goal works back from tomorrow\'s first class and follows the settings', async ({ page }) => {
    await openApp(page, '#/life/sleep')
    const goal = page.getByRole('region', { name: 'Bedtime goal' })
    // Wednesday: Algebra II at 9:15, 60 min to get ready, 8 hours: bed 12:15 am, wind down 11:45 pm
    await expect(goal).toContainText('12:15 am')
    await expect(goal).toContainText('Wind down by 11:45 pm')
    await expect(goal).toContainText('Algebra II at 09:15')
    await goal.getByLabel('Sleep (hours)').fill('9')
    await expect(goal).toContainText('11:15 pm')
  })

  test('the Life page links to sleep and gym', async ({ page }) => {
    await openApp(page, '#/life')
    await expect(page.getByRole('region', { name: 'Sleep' })).toContainText('last night not logged')
    await page.getByRole('link', { name: 'Log a workout' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Gym' })).toBeVisible()
  })
})

test.describe('gym', () => {
  test('log a push day with sets; beating a record celebrates it', async ({ page }) => {
    await openApp(page, '#/life/gym')
    const form = page.getByRole('region', { name: 'Log a workout' })
    await form.getByRole('group', { name: 'Split' }).getByRole('button', { name: 'Push' }).click()
    await form.getByLabel('Exercise 1', { exact: true }).fill('Bench press')
    await form.getByLabel('Reps').fill('5')
    await form.getByLabel('Weight (lb)').fill('165')
    await form.getByRole('button', { name: '+ Add set to exercise 1' }).click()
    await expect(form.getByLabel('Reps')).toHaveCount(2)
    await form.getByRole('button', { name: 'Save workout' }).click()
    const party = page.getByRole('status', { name: 'New personal records' })
    await expect(party).toContainText('Bench press: 165 lb × 5')
    await expect(page.getByRole('region', { name: 'Personal records' })).toContainText('165 lb × 5')
    await expect(page.getByRole('region', { name: 'Recent workouts' }).getByRole('listitem').first()).toContainText('Bench press 2×5 @ 165 lb')
  })

  test('repeat the last session of a split, and count it toward the week', async ({ page }) => {
    await openApp(page, '#/life/gym')
    const week = page.getByRole('region', { name: 'This week' })
    const before = Number((await week.locator('.stat').innerText()).split('/')[0].trim())
    const form = page.getByRole('region', { name: 'Log a workout' })
    await form.getByRole('group', { name: 'Split' }).getByRole('button', { name: 'Legs' }).click()
    await form.getByRole('button', { name: /^Repeat last Legs/ }).click()
    await expect(form.getByLabel('Exercise 1', { exact: true })).toHaveValue('Squat')
    await form.getByRole('button', { name: 'Save workout' }).click()
    await expect(week.locator('.stat')).toContainText(String(before + 1))
  })

  test('gym and sleep show in the Insights balance chart', async ({ page }) => {
    await openApp(page, '#/insights')
    const balance = page.getByRole('region', { name: 'Balance of school, hobbies, gym and sleep' })
    await expect(balance).toContainText('Gym')
    await expect(balance).toContainText('Sleep the night before (not part of the bars)')
    await expect(page.getByRole('region', { name: 'Sleep and your days' })).toBeVisible()
  })
})
