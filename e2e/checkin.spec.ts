import { expect, openApp, test } from './fixtures'

test.describe('daily check-in', () => {
  test('opens by itself after the check-in time, saves, and does not ask again today', async ({ page }) => {
    await page.clock.setSystemTime(new Date(2026, 10, 10, 20, 30, 0))
    await openApp(page)
    const dialog = page.getByRole('dialog', { name: "Today's check-in" })
    await expect(dialog).toBeVisible()
    // attendance starts at "on time" on a school day
    await expect(dialog.getByRole('group', { name: 'Devotional' }).getByRole('button', { name: 'On time' })).toHaveAttribute('aria-pressed', 'true')
    await dialog.getByRole('group', { name: 'Devotional' }).getByRole('button', { name: 'Late' }).click()
    await dialog.getByRole('button', { name: 'Good' }).click()
    await dialog.getByRole('button', { name: 'Save check-in' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText(/^Checked in\. \d+ things logged\./)).toBeVisible()
    await expect(page.getByText('Checked in for today.')).toBeVisible()

    await page.reload()
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
    await expect(page.getByRole('dialog', { name: "Today's check-in" })).toBeHidden()
    await page.goto('./#/school/attendance')
    await expect(page.getByRole('group', { name: 'Devotional today' }).getByRole('button', { name: 'Late' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('"Not tonight" stops the prompt for the rest of the day', async ({ page }) => {
    await page.clock.setSystemTime(new Date(2026, 10, 10, 21, 0, 0))
    await openApp(page)
    await page.getByRole('dialog', { name: "Today's check-in" }).getByRole('button', { name: 'Not tonight' }).click()
    await expect(page.getByRole('region', { name: 'Daily check-in' })).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
    await expect(page.getByRole('dialog', { name: "Today's check-in" })).toBeHidden()
  })

  test('a #/checkin link (from the calendar reminder) opens it any time of day', async ({ page }) => {
    await openApp(page, '#/checkin')
    const dialog = page.getByRole('dialog', { name: "Today's check-in" })
    await expect(dialog).toBeVisible()
    await expect(page).toHaveURL(/#\/today$/)
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
  })

  test('settings downloads a daily calendar reminder', async ({ page }) => {
    await openApp(page, '#/settings')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Add daily reminder to my calendar' }).click()
    const file = await download
    expect(file.suggestedFilename()).toBe('studyboard-daily-checkin.ics')
  })
})
