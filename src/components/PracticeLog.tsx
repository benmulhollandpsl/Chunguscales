import { useMemo, useState } from 'react'
import { EXERCISES } from '../music/exercises'
import { ALL_SCALES, getScale, scaleLabel } from '../music/scales'
import { pcName } from '../music/spell'
import { byDay, byScale, fmtMinutes, today, type Entry } from '../practice/log'

type Props = {
  log: Entry[]
  onPick: (scaleId: number) => void
  onClear: () => void
  onImport: (text: string) => boolean
}

const WEEKS = 26
const kindName = (k: string) => EXERCISES.find((e) => e.id === k)?.name ?? k

/** Calendar (habit) and scale checklist (coverage) views of the practice log. */
export function PracticeLog({ log, onPick, onClear, onImport }: Props) {
  const [tab, setTab] = useState<'calendar' | 'scales'>('calendar')
  const [day, setDay] = useState(today())
  const [scope, setScope] = useState<'named' | 'all'>('named')
  const [msg, setMsg] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importText, setImportText] = useState('')

  const days = useMemo(() => byDay(log), [log])
  const scales = useMemo(() => byScale(log), [log])

  // Calendar: WEEKS columns ending this week, Monday at the top.
  const cells = useMemo(() => {
    const now = new Date()
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const dow = (end.getDay() + 6) % 7
    const start = new Date(end)
    start.setDate(end.getDate() - dow - (WEEKS - 1) * 7)
    const out: { day: string; sec: number; future: boolean; month: number }[] = []
    for (let i = 0; i < WEEKS * 7; i++) {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      const k = today(d)
      out.push({ day: k, sec: days.get(k) ?? 0, future: d > end, month: d.getMonth() })
    }
    return out
  }, [days])

  const level = (sec: number) => (sec <= 0 ? 0 : sec < 300 ? 1 : sec < 900 ? 2 : sec < 1800 ? 3 : 4)
  const totalWeek = cells.slice(-7).reduce((a, c) => a + c.sec, 0)
  let streak = 0
  for (let i = cells.length - 1; i >= 0; i--) {
    if (cells[i].future) continue
    if (cells[i].sec > 0) streak++
    else if (cells[i].day !== today()) break
  }

  const dayEntries = log.filter((e) => e.day === day).sort((a, b) => b.seconds - a.seconds)
  const universe = scope === 'named' ? ALL_SCALES.filter((s) => s.name) : ALL_SCALES
  const done = universe.filter((s) => scales.has(s.id)).length

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(log))
      setMsg('Log copied. Paste it somewhere safe as a backup.')
    } catch {
      setMsg('Copy was blocked by the browser.')
    }
  }

  return (
    <section className="band log" aria-labelledby="log-h">
      <div className="log-head">
        <h2 id="log-h">Practice log</h2>
        <p className="muted">
          This week {fmtMinutes(totalWeek)} · streak {streak} {streak === 1 ? 'day' : 'days'} · kept in this browser
        </p>
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'calendar'} onClick={() => setTab('calendar')}>
          Calendar
        </button>
        <button role="tab" aria-selected={tab === 'scales'} onClick={() => setTab('scales')}>
          Scale checklist
        </button>
      </div>

      {tab === 'calendar' ? (
        <div className="cal-wrap">
          <div className="cal" role="grid" aria-label={`Minutes practised over the last ${WEEKS} weeks`}>
            {cells.map((c) => (
              <button
                key={c.day}
                className={`d l${level(c.sec)}`}
                disabled={c.future}
                aria-pressed={c.day === day}
                title={`${c.day}: ${c.sec ? fmtMinutes(c.sec) : 'no practice'}`}
                aria-label={`${c.day}, ${c.sec ? fmtMinutes(c.sec) : 'no practice'}`}
                onClick={() => setDay(c.day)}
              />
            ))}
          </div>
          <div className="legend muted" aria-hidden>
            Less <span className="d l0" /> <span className="d l1" /> <span className="d l2" /> <span className="d l3" />{' '}
            <span className="d l4" /> More
          </div>
          <div className="dayview">
            <h3>
              {new Date(day + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
              {dayEntries.length > 0 && <span className="muted"> · {fmtMinutes(days.get(day) ?? 0)}</span>}
            </h3>
            {dayEntries.length ? (
              <ul className="entries">
                {dayEntries.map((e, i) => {
                  const s = getScale(e.scaleId)
                  return (
                    <li key={i}>
                      <button onClick={() => onPick(e.scaleId)}>
                        <strong>
                          {pcName(e.keyPc)} {scaleLabel(s)}
                          {e.qt ? ' (quarter tones)' : ''}
                        </strong>
                        <span>{kindName(e.kind)}</span>
                        <span className="muted">
                          {fmtMinutes(e.seconds)}
                          {e.plays ? ` · played ${e.plays}×` : ''}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="muted">Nothing logged this day. Time counts while you use the page or sound is playing.</p>
            )}
          </div>
        </div>
      ) : (
        <div>
          <div className="row coverage">
            <div className="meter" aria-hidden>
              <span style={{ width: `${(100 * done) / Math.max(1, universe.length)}%` }} />
            </div>
            <span>
              <strong>{done}</strong> of {universe.length.toLocaleString()} {scope === 'named' ? 'named scales' : 'scales'} practised
            </span>
            <label>
              Show
              <select value={scope} onChange={(e) => setScope(e.target.value as 'named' | 'all')}>
                <option value="named">Named scales</option>
                <option value="all">All scales</option>
              </select>
            </label>
          </div>
          <ol className="checklist">
            {universe
              .slice()
              .sort((a, b) => (scales.get(b.id)?.last ?? '').localeCompare(scales.get(a.id)?.last ?? '') || a.size - b.size || a.id - b.id)
              .slice(0, 400)
              .map((s) => {
                const st = scales.get(s.id)
                return (
                  <li key={s.id} className={st ? 'done' : ''}>
                    <button onClick={() => onPick(s.id)}>
                      <span className="tick" aria-hidden>
                        {st ? '✓' : ''}
                      </span>
                      <span className="nm">{scaleLabel(s)}</span>
                      <span className="keys12" aria-label={st ? `${st.keys.size} of 12 keys` : 'not practised'}>
                        {Array.from({ length: 12 }, (_, k) => (
                          <i key={k} className={st?.keys.has(k) ? 'on' : ''} />
                        ))}
                      </span>
                      <span className="muted when">{st ? `${st.last.slice(5)} · ${fmtMinutes(st.seconds)}` : 'not yet'}</span>
                    </button>
                  </li>
                )
              })}
          </ol>
        </div>
      )}

      <div className="row log-actions">
        <button onClick={copy}>Copy log (backup)</button>
        <button onClick={() => setImporting(!importing)}>Restore from backup</button>
        {confirmClear ? (
          <>
            <span>Delete the whole log?</span>
            <button
              className="primary"
              onClick={() => {
                onClear()
                setConfirmClear(false)
                setMsg('Log cleared.')
              }}
            >
              Yes, delete
            </button>
            <button onClick={() => setConfirmClear(false)}>Keep it</button>
          </>
        ) : (
          <button onClick={() => setConfirmClear(true)}>Clear log</button>
        )}
        <span className="muted" aria-live="polite">
          {msg}
        </span>
      </div>
      {importing && (
        <div className="row">
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="Paste a copied log here"
            aria-label="Backup to restore"
          />
          <button
            onClick={() => {
              const ok = onImport(importText)
              setMsg(ok ? 'Log restored.' : 'That doesn’t look like a Chunguscales log.')
              if (ok) {
                setImporting(false)
                setImportText('')
              }
            }}
          >
            Restore
          </button>
        </div>
      )}
    </section>
  )
}
