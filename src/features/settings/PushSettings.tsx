import { useState } from 'react'
import { repo } from '../../data'
import { formatTime } from '../../domain/dates'
import { DEFAULT_CHECKIN_TIME } from '../../domain/checkin'
import type { Settings } from '../../domain/types'
import { disablePush, enablePush, pushActive, pushSupport, sendTestPush } from '../../net/push'
import { useLive } from '../../ui/hooks'
import { showToast } from '../../ui/toast'

/** Reminders that arrive even when Studyboard is closed: the evening check-in and wind-down. */
export function PushSettings({ settings }: { settings: Settings }) {
  const courses = useLive(() => repo.courses.all())
  const [on, setOn] = useState(pushActive)
  const [busy, setBusy] = useState(false)
  const support = pushSupport()

  async function turnOn() {
    if (!courses) return
    setBusy(true)
    const r = await enablePush(settings, courses)
    setBusy(false)
    if (r.ok) { setOn(true); showToast('Notifications are on for this device.') } else showToast(r.error, { ms: 9000 })
  }
  async function turnOff() {
    setBusy(true)
    await disablePush()
    setBusy(false); setOn(false)
    showToast('Notifications are off for this device.')
  }
  async function test() {
    setBusy(true)
    try { await sendTestPush(); showToast('Sent. It should arrive in a few seconds.') } catch (e) { showToast(e instanceof Error ? e.message : 'Could not send a test.', { ms: 9000 }) }
    setBusy(false)
  }
  const set = (patch: Partial<Settings>) => void repo.settings.put({ ...settings, ...patch })

  return (
    <div className="field">
      <span className="mono" id="push-label">Notifications when the app is closed</span>
      <div className="seg" role="group" aria-labelledby="push-label">
        <button type="button" aria-pressed={on} disabled={busy || on} onClick={() => void turnOn()}>On</button>
        <button type="button" aria-pressed={!on} disabled={busy || !on} onClick={() => void turnOff()}>Off</button>
      </div>
      <p className="sub">
        Your {formatTime(settings.checkInTime ?? DEFAULT_CHECKIN_TIME)} check-in and your wind-down time arrive on this device even when Studyboard is closed.
        {' '}To do that, the server keeps this device’s push address, time zone and reminder times. Nothing else leaves the device.
      </p>
      {support === 'ios-install' && !on && <p className="sub">On iPhone or iPad: tap Share, then Add to Home Screen, open Studyboard from there, and turn this on. Needs iOS 16.4 or newer.</p>}
      {support === 'denied' && <p className="sub">Notifications are blocked for this site in your browser settings.</p>}
      {on && (
        <>
          <div className="respond" role="group" aria-label="Which reminders">
            <button type="button" aria-pressed={settings.pushCheckIn !== false} onClick={() => set({ pushCheckIn: settings.pushCheckIn === false })}>Evening check-in</button>
            <button type="button" aria-pressed={settings.pushWindDown !== false} onClick={() => set({ pushWindDown: settings.pushWindDown === false })}>Wind-down</button>
          </div>
          <div className="actions"><button className="btn ghost" type="button" disabled={busy} onClick={() => void test()}>Send a test</button></div>
          <p className="sub">The check-in reminder is skipped on days you have already checked in. Wind-down times follow your classes; open the app at least every two weeks to keep them coming.</p>
        </>
      )}
    </div>
  )
}
