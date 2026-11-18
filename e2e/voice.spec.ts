import { expect, openApp, test } from './fixtures'

// A stand-in for the browser's speech recognizer: on start it "hears" a sentence, in two parts.
const FAKE_SPEECH = (said: string) => `
  class FakeRecognition {
    constructor() { this.onresult = null; this.onend = null; this.onerror = null }
    start() {
      const words = ${JSON.stringify(said)}
      const half = words.slice(0, 30)
      setTimeout(() => this.onresult && this.onresult({ resultIndex: 0, results: { length: 1, 0: { isFinal: false, length: 1, 0: { transcript: half } } } }), 50)
      setTimeout(() => this.onresult && this.onresult({ resultIndex: 0, results: { length: 1, 0: { isFinal: true, length: 1, 0: { transcript: words } } } }), 150)
    }
    stop() { setTimeout(() => this.onend && this.onend(), 20) }
    abort() {}
  }
  window.SpeechRecognition = FakeRecognition
  window.webkitSpeechRecognition = FakeRecognition
`

test.describe('speak an assignment', () => {
  test('talk through an assignment and it is added with its requirements and shows in the list', async ({ page }) => {
    await page.addInitScript(FAKE_SPEECH('For chemistry I have a lab report due Friday. It needs to be at least five pages and include a graph of our data. It should take about two hours'))
    await openApp(page)
    await page.getByRole('link', { name: 'Speak a new assignment' }).click()
    const panel = page.getByRole('region', { name: 'Speak an assignment' })
    await panel.getByRole('button', { name: 'Start talking' }).click()
    await expect(panel.getByText('Listening…')).toBeVisible()
    await expect(panel).toContainText('include a graph of our data')
    await panel.getByRole('button', { name: 'Done, add it' }).click()

    const added = panel.getByRole('status', { name: 'Added assignment' })
    await expect(added).toContainText('Chemistry')
    await expect(added).toContainText('due Fri') // fixture date is Tue Nov 10, so Friday is Nov 13
    await expect(added).toContainText('about 120 min')
    await expect(added.getByRole('listitem').first()).toContainText('at least five pages')

    await page.goto('./#/school')
    await expect(page.getByRole('button', { name: /^Lab report/i }).first()).toBeVisible()
  })

  test('typing works too, and Edit opens the assignment', async ({ page }) => {
    await openApp(page, '#/school/voice')
    const panel = page.getByRole('region', { name: 'Speak an assignment' })
    await panel.getByLabel('Or type or paste it').fill('AP Lit essay draft due tomorrow at 8am, 1000 words, MLA format')
    await panel.getByRole('button', { name: 'Add from text' }).click()
    const added = panel.getByRole('status', { name: 'Added assignment' })
    await expect(added).toContainText('AP Lit')
    await expect(added).toContainText('due tomorrow 8 am')
    await added.getByRole('button', { name: 'Edit' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit assignment' })
    await expect(dialog.getByLabel('Title')).not.toHaveValue('')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await added.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByText('Removed.')).toBeVisible()
  })

  test('quick actions can open it', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Control+k')
    await page.getByRole('combobox').fill('speak')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('region', { name: 'Speak an assignment' })).toBeVisible()
  })
})
