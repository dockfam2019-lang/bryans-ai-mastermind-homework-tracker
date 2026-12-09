import { useState } from 'react'
import { repo } from '../../data'
import { formatMoney } from '../../domain/money'
import { importMoneyCsv, type ImportResult } from '../../domain/moneyImport'
import type { MoneyEntry } from '../../domain/types'
import { showToast } from '../../ui/toast'

/** Import from a Cash App or bank CSV export, with a summary before anything is saved. */
export function MoneyImport({ money }: { money: MoneyEntry[] }) {
  const [result, setResult] = useState<ImportResult | null>(null)
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 5_000_000) { showToast('That file is too big to be a statement export.'); return }
    const r = importMoneyCsv(await file.text(), money)
    if (r.error) { showToast(r.error, { ms: 9000 }); return }
    setResult(r)
  }
  async function confirm() {
    if (!result) return
    const ids: string[] = []
    for (const entry of result.entries) ids.push((await repo.money.put(entry)).id)
    showToast(`Imported ${ids.length} ${ids.length === 1 ? 'entry' : 'entries'}.`, { actionLabel: 'Undo', onAction: () => void Promise.all(ids.map((id) => repo.money.remove(id))) })
    setResult(null)
  }
  const spent = result?.entries.filter((e) => e.kind === 'expense').reduce((s, e) => s + e.cents, 0) ?? 0
  const got = result?.entries.filter((e) => e.kind === 'income').reduce((s, e) => s + e.cents, 0) ?? 0
  return (
    <section className="tile span-12" aria-label="Import from Cash App or a bank">
      <h2>Import</h2>
      <p className="sub">In Cash App: Activity › Statements › Export CSV. Most banks have “Download transactions (CSV)”. The file is read on this device and never uploaded.</p>
      <label className="btn ghost filebtn">Choose a CSV file<input type="file" accept=".csv,text/csv" onChange={(e) => void pick(e)} /></label>
      {result && (
        <div className="saving">
          <p><b>{result.entries.length}</b> new {result.entries.length === 1 ? 'entry' : 'entries'}: {formatMoney(spent)} spent, {formatMoney(got)} in.{result.duplicates ? ` ${result.duplicates} already here, skipped.` : ''}{result.skipped ? ` ${result.skipped} failed or unreadable rows skipped.` : ''}</p>
          <ul className="list">{result.entries.slice(0, 5).map((e, i) => <li key={i}><span className="title"><b>{e.note ?? e.category}</b><span className="sub">{e.localDate} · {e.category}</span></span><span className="right">{e.kind === 'expense' ? '−' : '+'}{formatMoney(e.cents)}</span></li>)}</ul>
          {result.entries.length > 5 && <p className="sub">and {result.entries.length - 5} more.</p>}
          <div className="actions">
            <button className="btn" type="button" disabled={result.entries.length === 0} onClick={() => void confirm()}>Import {result.entries.length}</button>
            <button className="btn ghost" type="button" onClick={() => setResult(null)}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  )
}
