import { repo } from '../../data'
import { checkInIcs, DEFAULT_CHECKIN_TIME } from '../../domain/checkin'
import type { Settings } from '../../domain/types'
import { showToast } from '../../ui/toast'
import { downloadBlob } from '../insights/recapImage'
import { openCheckIn } from '../checkin/actions'

/** Check-in time, plus a calendar file that makes the phone's own calendar send the daily reminder. */
export function CheckInSettings({ settings }: { settings: Settings }) {
  const time = settings.checkInTime ?? DEFAULT_CHECKIN_TIME
  const setTime = (checkInTime: string) => { if (checkInTime) void repo.settings.put({ ...settings, checkInTime }) }

  function addToCalendar() {
    const appUrl = `${window.location.origin}${window.location.pathname}#/checkin`
    downloadBlob(new Blob([checkInIcs(time, appUrl)], { type: 'text/calendar' }), 'studyboard-daily-checkin.ics')
    showToast('Open the downloaded file to add the daily reminder to your calendar.', { ms: 9000 })
  }

  return (
    <div className="field">
      <label htmlFor="checkin-time" className="mono">Daily check-in</label>
      <input id="checkin-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      <p className="sub">After this time, the app asks how today went: what you finished, hobbies, attendance and mood, on one screen.</p>
      <div className="actions">
        <button className="btn ghost" type="button" onClick={addToCalendar}>Add daily reminder to my calendar</button>
        <button className="btn ghost" type="button" onClick={openCheckIn}>Check in now</button>
      </div>
      <p className="sub">The app can only remind you while it is open. A calendar event reminds you even when it is closed, and tapping its link opens the check-in. If you change the time, add the reminder again and delete the old event.</p>
    </div>
  )
}
