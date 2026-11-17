import { useEffect, useState } from 'react'
import { api, isJoined, syncScores, type Board } from '../../net/academy'

const CACHE = 'studyboard-academy-rank'
interface Cached { week: string; rank: number; total: number; xp: number }
const readCache = (): Cached | null => { try { return JSON.parse(localStorage.getItem(CACHE) ?? 'null') } catch { return null } }

/** Today: your place on the school board this week. Shown only after you have joined; nothing is fetched otherwise. */
export function AcademyTile() {
  const joined = isJoined()
  const [data, setData] = useState<Cached | null>(() => (joined ? readCache() : null))
  useEffect(() => {
    if (!joined) return
    let alive = true
    void (async () => {
      await syncScores()
      try {
        const b = await api<Board>('GET', '/leaderboard?scope=school')
        if (!alive || !b.me) return
        const next = { week: b.week, rank: b.me.rank, total: Math.max(b.rows.length, b.me.rank), xp: b.me.xp }
        setData(next)
        try { localStorage.setItem(CACHE, JSON.stringify(next)) } catch { /* ignore */ }
      } catch { /* offline: keep the cached rank */ }
    })()
    return () => { alive = false }
  }, [joined])
  if (!joined || !data) return null
  return (
    <section className="tile span-6" aria-label="Academy this week">
      <h2>Academy this week</h2>
      <div className="statline"><span className="wide stat">#{data.rank}</span><span className="mono">of {data.total} · {data.xp} XP</span></div>
      <p className="sub"><a href="#/insights/academy">See the leaderboard</a>. Everyone starts fresh on Monday.</p>
    </section>
  )
}
