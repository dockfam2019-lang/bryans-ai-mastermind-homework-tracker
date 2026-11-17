import { expect, openApp, test } from './fixtures'

test.describe('today extras', () => {
  test('rings show focus, life and rest, and the Academy card stays hidden until you join', async ({ page }) => {
    await openApp(page)
    const rings = page.getByRole('region', { name: "Today's rings" })
    await expect(rings.getByRole('link', { name: 'Focus' })).toBeVisible()
    await expect(rings.getByRole('link', { name: 'Life' })).toBeVisible()
    await expect(rings).toContainText('log last night') // sample data leaves last night unlogged
    await expect(page.getByRole('region', { name: 'Academy this week' })).toHaveCount(0)
  })

  test('weekly intentions: add, tick off, remove with undo, at most three', async ({ page }) => {
    await openApp(page)
    const tile = page.getByRole('region', { name: "This week's intentions" })
    await expect(tile.getByText('Start the lab report before Thursday')).toBeVisible()
    await tile.getByLabel('New intention').fill('Email Mr. Okafor about the lab')
    await tile.getByRole('button', { name: 'Add' }).click()
    await expect(tile.getByLabel('New intention')).toHaveCount(0) // three is the limit
    await tile.getByRole('button', { name: 'Play guitar four times done' }).click()
    await expect(tile).toContainText('2 of 3 done')
    await tile.getByRole('button', { name: 'Remove Email Mr. Okafor about the lab' }).click()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(tile.getByText('Email Mr. Okafor about the lab')).toBeVisible()
  })
})

test.describe('quick actions', () => {
  test('opens from the top bar, searches, and runs with Enter', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Quick actions' }).click()
    const dialog = page.getByRole('dialog', { name: 'Quick actions' })
    await dialog.getByRole('combobox').fill('gym')
    await expect(dialog.getByRole('option')).toHaveCount(1)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1, name: 'Gym' })).toBeVisible()
  })

  test('Ctrl+K starts focus on an assignment by name', async ({ page }) => {
    await openApp(page, '#/week')
    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog', { name: 'Quick actions' })
    await dialog.getByRole('combobox').fill('focus essay')
    await page.keyboard.press('Enter')
    const dock = page.getByRole('complementary', { name: 'Focus timer' })
    await expect(dock).toContainText('Essay draft 2')
    // background sound can be picked without errors (the fixture fails the test on any console error)
    await dock.getByLabel('Background sound').selectOption('rain')
    await dock.getByRole('button', { name: 'Close' }).click()
  })
})
