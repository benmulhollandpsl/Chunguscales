import { useMemo, useState } from 'react'
import { CLEFS, EXERCISES, INSTRUMENTS, type Clef } from '../music/exercises'
import { ALL_SCALES, getScale, scaleLabel } from '../music/scales'
import { pcName } from '../music/spell'
import {
  DEFAULT_ROUTINE,
  type Note,
  type RoutineDone,
  type RoutineItem,
  type TempoRecord,
} from '../practice/extras'
import { useAppearance, type Appearance } from '../appearance'
import { byDay, byScale, fmtMinutes, today, type Entry } from '../practice/log'

export type Pick = { scaleId?: number; keyPc?: number; kind?: string }

type Props = {
  log: Entry[]
  routineItems: RoutineItem[]
  setRoutineItems: (r: RoutineItem[]) => void
  routineDone: RoutineDone
  setRoutineDone: (r: RoutineDone) => void
  tempos: TempoRecord[]
  notes: Note[]
  setNotes: (n: Note[]) => void
  suggestion: { scaleId: number; keyPc: number }
  instId: string
  setInstId: (id: string) => void
  clefPref: Clef | 'auto'
  setClefPref: (c: Clef | 'auto') => void
  advanced: boolean
  setAdvanced: (on: boolean) => void
  onPick: (p: Pick) => void
  onOpenScales: () => void
  onOpenFish: () => void
  onOpenStylo: () => void
  onOpenEdo: () => void
  exportAll: () => string
  importAll: (text: string) => boolean
  clearAll: () => void
}

type Tab = 'today' | 'calendar' | 'scales' | 'tempos' | 'notes' | 'settings'
const TABS: { id: Tab; name: string }[] = [
  { id: 'today', name: 'Today' },
  { id: 'calendar', name: 'Calendar' },
  { id: 'scales', name: 'Scales' },
  { id: 'tempos', name: 'Tempos' },
  { id: 'notes', name: 'Notes' },
  { id: 'settings', name: 'Settings' },
]

const kindName = (k: string) => EXERCISES.find((e) => e.id === k)?.name ?? k
const instName = (id: string) => INSTRUMENTS.find((i) => i.id === id)?.name ?? id
const level = (sec: number) => (sec <= 0 ? 0 : sec < 300 ? 1 : sec < 900 ? 2 : sec < 1800 ? 3 : 4)
const nice = (day: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' }) =>
  new Date(day + 'T12:00').toLocaleDateString(undefined, opts)

/** The ☰ menu: daily routine, calendar, coverage, tempos, notes and settings. */
export function MenuPage(props: Props) {
  const [appearance, setAppearance] = useAppearance()
  const { log, tempos, notes, suggestion, onPick } = props
  const [tab, setTab] = useState<Tab>('today')
  const [day, setDay] = useState(today())
  const [month, setMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [scope, setScope] = useState<'named' | 'all'>('named')
  const [noteText, setNoteText] = useState('')
  const [newItem, setNewItem] = useState('')
  const [msg, setMsg] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importText, setImportText] = useState('')

  const days = useMemo(() => byDay(log), [log])
  const scales = useMemo(() => byScale(log), [log])
  const t = today()

  // streak: consecutive days with practice, ending today (or yesterday if today is empty so far)
  let streak = 0
  {
    const d = new Date()
    if (!days.get(t)) d.setDate(d.getDate() - 1)
    while (days.get(today(d))) {
      streak++
      d.setDate(d.getDate() - 1)
    }
  }
  const weekSec = (() => {
    const d = new Date()
    let sum = 0
    for (let i = 0; i < 7; i++) {
      sum += days.get(today(d)) ?? 0
      d.setDate(d.getDate() - 1)
    }
    return sum
  })()

  // month grid, Monday first
  const monthCells = useMemo(() => {
    const first = new Date(month)
    const lead = (first.getDay() + 6) % 7
    const n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
    const cells: ({ day: string; date: number; sec: number; future: boolean } | null)[] = Array(lead).fill(null)
    for (let i = 1; i <= n; i++) {
      const d = new Date(first.getFullYear(), first.getMonth(), i)
      const k = today(d)
      cells.push({ day: k, date: i, sec: days.get(k) ?? 0, future: k > t })
    }
    return cells
  }, [month, days, t])
  const monthTotal = monthCells.reduce((a, c) => a + (c?.sec ?? 0), 0)
  const monthDays = monthCells.filter((c) => c && c.sec > 0).length

  const done = props.routineDone[t] ?? []
  const toggleDone = (id: string) => {
    const cur = props.routineDone[t] ?? []
    props.setRoutineDone({ ...props.routineDone, [t]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] })
  }

  const addNote = () => {
    const text = noteText.trim()
    if (!text) return
    const now = new Date()
    props.setNotes([...notes, { day: t, time: now.toTimeString().slice(0, 5), text }])
    setNoteText('')
  }

  const universe = scope === 'named' ? ALL_SCALES.filter((s) => s.name) : ALL_SCALES
  const covered = universe.filter((s) => scales.has(s.id)).length
  const sugg = getScale(suggestion.scaleId)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(props.exportAll())
      setMsg('Copied. Paste it somewhere safe as a backup.')
    } catch {
      setMsg('Copy was blocked by the browser.')
    }
  }

  const dayEntries = log.filter((e) => e.day === day).sort((a, b) => b.seconds - a.seconds)
  const dayNotes = notes.filter((n) => n.day === day)
  const dayDone = (props.routineDone[day] ?? []).map((id) => props.routineItems.find((r) => r.id === id)?.label).filter(Boolean)

  return (
    <section className="band log" aria-labelledby="log-h">
      <div className="log-head">
        <h2 id="log-h">Practice</h2>
        <p className="muted">
          <strong className="streak">{streak}</strong> day streak · {fmtMinutes(weekSec)} in the last 7 days
        </p>
      </div>
      <button className="fish-link scales-link" onClick={props.onOpenScales}>
        <strong>Scales</strong>
        <span>Back to the scale generator, sheet music and exercises</span>
      </button>
      <button className="fish-link" onClick={props.onOpenFish}>
        <strong>Catcha later Tuner Fish!</strong>
        <span>Record 8 bars blind, then check your tuning on playback</span>
      </button>
      <button className="fish-link stylo-link" onClick={props.onOpenStylo}>
        <strong>Stylophone</strong>
        <span>A 2-octave keyboard with different sounds, to try ideas by ear</span>
      </button>
      <button className="fish-link edo-link" onClick={props.onOpenEdo}>
        <strong>31-EDO Keyboard</strong>
        <span>31 notes to the octave on hexagon keys: quarter tones and pure thirds by ear</span>
      </button>
      <div className="tabs menu-tabs" role="tablist">
        {TABS.map((x) => (
          <button key={x.id} role="tab" aria-selected={tab === x.id} onClick={() => setTab(x.id)}>
            {x.name}
          </button>
        ))}
      </div>

      {tab === 'today' && (
        <div className="today">
          <h3>Today&rsquo;s routine</h3>
          <ul className="routine">
            {props.routineItems.map((r) => (
              <li key={r.id}>
                <label className="tickrow">
                  <input type="checkbox" checked={done.includes(r.id)} onChange={() => toggleDone(r.id)} />
                  <span>{r.label}</span>
                </label>
                {r.kind && (
                  <button className="go" onClick={() => onPick({ kind: r.kind })}>
                    Go
                  </button>
                )}
                {!DEFAULT_ROUTINE.some((d) => d.id === r.id) && (
                  <button
                    className="go"
                    aria-label={`Remove ${r.label}`}
                    onClick={() => props.setRoutineItems(props.routineItems.filter((x) => x.id !== r.id))}
                  >
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              const label = newItem.trim()
              if (!label) return
              props.setRoutineItems([...props.routineItems, { id: 'c' + Date.now(), label }])
              setNewItem('')
            }}
          >
            <input type="text" value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Add your own item" aria-label="New routine item" />
            <button type="submit">Add</button>
          </form>
          <p className="muted small">
            {done.length} of {props.routineItems.length} done today.
          </p>

          <h3>Suggested next</h3>
          <button className="suggest" onClick={() => onPick({ scaleId: sugg.id, keyPc: suggestion.keyPc })}>
            <strong>
              {pcName(suggestion.keyPc)} {scaleLabel(sugg)}
            </strong>
            <span className="muted">
              {scales.has(sugg.id) ? `last played ${nice(scales.get(sugg.id)!.last, { month: 'short', day: 'numeric' })}` : 'not played yet'}
            </span>
          </button>

          <h3>Quick note</h3>
          <NoteForm value={noteText} setValue={setNoteText} onAdd={addNote} />
          {notes.filter((n) => n.day === t).map((n, i) => (
            <p key={i} className="note-line">
              <span className="muted">{n.time}</span> {n.text}
            </p>
          ))}
        </div>
      )}

      {tab === 'calendar' && (
        <div className="cal-wrap">
          <div>
            <div className="month-head">
              <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month">
                ‹
              </button>
              <strong>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
              <button
                onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                aria-label="Next month"
                disabled={today(new Date(month.getFullYear(), month.getMonth() + 1, 1)) > t}
              >
                ›
              </button>
            </div>
            <div className="month" role="grid" aria-label="Days practiced this month">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                <span key={i} className="dow muted" aria-hidden>
                  {d}
                </span>
              ))}
              {monthCells.map((c, i) =>
                c ? (
                  <button
                    key={c.day}
                    className={`mday l${level(c.sec)}${c.day === t ? ' is-today' : ''}`}
                    aria-pressed={c.day === day}
                    disabled={c.future}
                    aria-label={`${nice(c.day)}: ${c.sec ? fmtMinutes(c.sec) : 'no practice'}`}
                    onClick={() => setDay(c.day)}
                  >
                    {c.date}
                  </button>
                ) : (
                  <span key={'b' + i} />
                ),
              )}
            </div>
            <p className="muted small">
              {monthDays} {monthDays === 1 ? 'day' : 'days'} · {fmtMinutes(monthTotal)} this month
            </p>
          </div>
          <div className="dayview">
            <h3>
              {nice(day)}
              {days.get(day) ? <span className="muted"> · {fmtMinutes(days.get(day)!)}</span> : null}
            </h3>
            {dayDone.length > 0 && <p className="small">Routine: {dayDone.join(', ')}</p>}
            {dayEntries.length ? (
              <ul className="entries">
                {dayEntries.map((e, i) => (
                  <li key={i}>
                    <button onClick={() => onPick({ scaleId: e.scaleId, keyPc: e.keyPc, kind: e.kind })}>
                      <strong>
                        {pcName(e.keyPc)} {scaleLabel(getScale(e.scaleId))}
                        {e.qt ? ' (quarter tones)' : ''}
                      </strong>
                      <span>{kindName(e.kind)}</span>
                      <span className="muted">
                        {fmtMinutes(e.seconds)}
                        {e.plays ? ` · played ${e.plays}×` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Nothing logged. Time counts while you use the page or sound is playing.</p>
            )}
            {dayNotes.map((n, i) => (
              <p key={i} className="note-line">
                <span className="muted">{n.time}</span> {n.text}
              </p>
            ))}
          </div>
        </div>
      )}

      {tab === 'scales' && (
        <div>
          <div className="row coverage">
            <div className="meter" aria-hidden>
              <span style={{ width: `${(100 * covered) / Math.max(1, universe.length)}%` }} />
            </div>
            <span>
              <strong>{covered}</strong> of {universe.length.toLocaleString()} {scope === 'named' ? 'named scales' : 'scales'} practiced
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
                    <button onClick={() => onPick({ scaleId: s.id })}>
                      <span className="tick" aria-hidden>
                        {st ? '✓' : ''}
                      </span>
                      <span className="nm">{scaleLabel(s)}</span>
                      <span className="keys12" aria-label={st ? `${st.keys.size} of 12 keys` : 'not practiced'}>
                        {Array.from({ length: 12 }, (_, k) => (
                          <i key={k} className={st?.keys.has(k) ? 'on' : ''} />
                        ))}
                      </span>
                      <span className="muted when">{st ? `${nice(st.last, { month: 'short', day: 'numeric' })} · ${fmtMinutes(st.seconds)}` : 'not yet'}</span>
                    </button>
                  </li>
                )
              })}
          </ol>
        </div>
      )}

      {tab === 'tempos' && (
        <div>
          <p className="muted small">Your best tempo on each exercise, saved when you play it all the way through.</p>
          {tempos.length ? (
            <ol className="checklist">
              {tempos
                .slice()
                .sort((a, b) => b.day.localeCompare(a.day) || b.bpm - a.bpm)
                .map((r) => (
                  <li key={`${r.inst}|${r.scaleId}|${r.kind}|${r.keyPc}`}>
                    <button className="tempo-row" onClick={() => onPick({ scaleId: r.scaleId, keyPc: r.keyPc, kind: r.kind })}>
                      <strong className="bpm-big">{r.bpm}</strong>
                      <span className="nm">
                        {r.kind === 'slurs' ? '' : pcName(r.keyPc) + ' '}
                        {r.kind === 'slurs' ? 'Lip slurs' : scaleLabel(getScale(r.scaleId))}
                        <span className="muted"> · {kindName(r.kind)}</span>
                      </span>
                      <span className="muted when">{nice(r.day, { month: 'short', day: 'numeric' })}</span>
                    </button>
                  </li>
                ))}
            </ol>
          ) : (
            <p className="muted">No tempos yet. Play an exercise through to the end and it lands here.</p>
          )}
        </div>
      )}

      {tab === 'notes' && (
        <div>
          <NoteForm value={noteText} setValue={setNoteText} onAdd={addNote} />
          {notes.length ? (
            <ol className="notes-list">
              {notes
                .map((n, i) => ({ n, i }))
                .reverse()
                .map(({ n, i }) => (
                  <li key={i}>
                    <span className="muted">
                      {nice(n.day, { month: 'short', day: 'numeric' })} {n.time}
                    </span>
                    <span>{n.text}</span>
                    <button className="go" aria-label="Delete note" onClick={() => props.setNotes(notes.filter((_, j) => j !== i))}>
                      ✕
                    </button>
                  </li>
                ))}
            </ol>
          ) : (
            <p className="muted">One line per session, like &ldquo;chops tired, high C cracked&rdquo;. These can feed the book later.</p>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <div className="settings-panel">
          <label className="stacked">
            Instrument
            <select value={props.instId} onChange={(e) => props.setInstId(e.target.value)}>
              {INSTRUMENTS.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
          <p className="muted small">Music is written in {instName(props.instId)}&rsquo;s key and comfortable range.</p>
          <label className="stacked">
            Clef
            <select value={props.clefPref} onChange={(e) => props.setClefPref(e.target.value as Clef | 'auto')}>
              <option value="auto">
                Instrument&rsquo;s usual ({CLEFS.find((c) => c.id === INSTRUMENTS.find((i) => i.id === props.instId)?.clef)?.name})
              </option>
              {CLEFS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="stacked">
            Appearance
            <select value={appearance} onChange={(e) => setAppearance(e.target.value as Appearance)}>
              <option value="auto">Auto (match my device)</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <label className="switch">
            <input type="checkbox" checked={props.advanced} onChange={(e) => props.setAdvanced(e.target.checked)} />
            <span>Advanced (quarter tones)</span>
          </label>

          <h3>Your data</h3>
          <p className="muted small">Everything here is kept in this browser only.</p>
          <div className="row log-actions">
            <button onClick={copy}>Copy backup</button>
            <button onClick={() => setImporting(!importing)}>Restore from backup</button>
            {confirmClear ? (
              <>
                <span>Delete everything?</span>
                <button
                  className="primary"
                  onClick={() => {
                    props.clearAll()
                    setConfirmClear(false)
                    setMsg('Cleared.')
                  }}
                >
                  Yes, delete
                </button>
                <button onClick={() => setConfirmClear(false)}>Keep it</button>
              </>
            ) : (
              <button onClick={() => setConfirmClear(true)}>Clear all</button>
            )}
          </div>
          {importing && (
            <div className="row">
              <textarea value={importText} onChange={(e) => setImportText(e.target.value)} placeholder="Paste a copied backup here" aria-label="Backup to restore" />
              <button
                onClick={() => {
                  const ok = props.importAll(importText)
                  setMsg(ok ? 'Restored.' : 'That doesn’t look like a Chunguscales backup.')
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
          <p className="muted small" aria-live="polite">
            {msg}
          </p>
        </div>
      )}
    </section>
  )
}

function NoteForm({ value, setValue, onAdd }: { value: string; setValue: (s: string) => void; onAdd: () => void }) {
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault()
        onAdd()
      }}
    >
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="chops tired, high C cracked"
        aria-label="Session note"
        maxLength={200}
      />
      <button type="submit">Save note</button>
    </form>
  )
}
