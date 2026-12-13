import { useEffect, useMemo, useRef, useState } from 'react'
import { audio, playSequence, type Playback } from './audio/engine'
import { MetronomePanel } from './components/MetronomePanel'
import { MenuPage, type Pick } from './components/MenuPage'
import { doneCount, usePracticeLog } from './practice/log'
import { DidIt } from './components/DidIt'
import {
  DEFAULT_ROUTINE,
  recordTempo,
  STORE_KEYS,
  suggestNext,
  tempoKey,
  usePersisted,
  type Note as SessionNote,
  type RoutineDone,
  type RoutineItem,
  type TempoRecord,
} from './practice/extras'
import { RuleGrid } from './components/RuleGrid'
import { SheetMusic } from './components/SheetMusic'
import { TunerPanel } from './components/TunerPanel'
import { PrintSheet, printSheet } from './components/PrintSheet'
import './surfaces.css'
import { CONTACT_EMAIL, COPYRIGHT_HOLDER, SUPPORT_LINKS } from './site'
import { BookButton } from './components/BookButton'
import { TunerFish } from './components/TunerFish'
import { Stylophone } from './components/Stylophone'
import { Edo31 } from './components/Edo31'
import {
  buildExercise,
  exercisesFor,
  flatNotes,
  INSTRUMENTS,
  LADDER_STEPS,
  type ExerciseKind,
  type Clef,
} from './music/exercises'
import { GENERAL_RULE, guideFor } from './music/quarterToneGuide'
import {
  ALL_SCALES,
  getScale,
  hasQuarterTones,
  idOf,
  longestHalfStepRun,
  modesOf,
  QUARTER_TONE_PRESETS,
  scaleLabel,
  STEP_NAMES,
  withQuarterTones,
  type Scale,
} from './music/scales'
import chungusLogo from './assets/chungus-logo.svg'
import chungusSprawl from './assets/chungus-sprawl.webp'
import { APP_NAME, taglineFor } from './config'
import { midiName, noteName, pcName } from './music/spell'
import { toMusicXml } from './music/musicxml'
import { saveText } from './music/save'

const load = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem('chunguscales:' + k)
    return v === null ? d : (JSON.parse(v) as T)
  } catch {
    return d
  }
}
const save = (k: string, v: unknown) => {
  try {
    localStorage.setItem('chunguscales:' + k, JSON.stringify(v))
  } catch {
    /* storage unavailable */
  }
}

const idFromHash = () => {
  const m = /^#scale-(\d+)$/.exec(location.hash)
  const id = m ? +m[1] : NaN
  return id >= 1 && id < 4096 && id % 2 === 1 ? id : null
}

const SIZE_FILTERS = [
  { id: 0, name: 'All' },
  { id: 5, name: '5 notes' },
  { id: 6, name: '6' },
  { id: 7, name: '7' },
  { id: 8, name: '8' },
  { id: 9, name: '9+' },
]

export default function App() {
  useEffect(() => {
    document.title = APP_NAME
  }, [])
  const [scaleId, setScaleId] = useState<number>(() => idFromHash() ?? load('scale', 2741))
  const [qt, setQt] = useState<number[] | null>(null)
  const [kind, setKind] = useState<ExerciseKind>(() => load('kind', 'ladderDown'))
  const [keyPc, setKeyPc] = useState<number>(() => load('key', 0))
  const [instId, setInstId] = useState<string>(() => load('inst', 'horn'))
  const [ladderStep, setLadderStep] = useState<number>(() => load('step', 1))
  const [bpm, setBpm] = useState<number>(() => load('bpm', 92))
  const [a4, setA4] = useState<number>(() => load('a4', 440))
  const [advanced, setAdvanced] = useState<boolean>(() => load('advanced', false))
  const [clefPref, setClefPref] = useState<Clef | 'auto'>(() => load('clef', 'auto'))
  const [sizeFilter, setSizeFilter] = useState(0)
  const [smooth, setSmooth] = useState(false)
  const [namedOnly, setNamedOnly] = useState(true)
  const [query, setQuery] = useState('')
  const [withClick, setWithClick] = useState(true)
  const [active, setActive] = useState(-1)
  const [copied, setCopied] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])
  const play = useRef<Playback | null>(null)
  const raf = useRef(0)

  useEffect(() => save('scale', scaleId), [scaleId])
  useEffect(() => save('kind', kind), [kind])
  useEffect(() => save('key', keyPc), [keyPc])
  useEffect(() => save('inst', instId), [instId])
  useEffect(() => save('clef', clefPref), [clefPref])
  useEffect(() => save('step', ladderStep), [ladderStep])
  useEffect(() => save('bpm', bpm), [bpm])
  useEffect(() => save('a4', a4), [a4])
  useEffect(() => save('advanced', advanced), [advanced])

  type View = 'main' | 'fish' | 'stylo' | 'edo'
  const viewOf = (): View =>
    location.hash === '#tuner-fish' ? 'fish' : location.hash === '#stylophone' ? 'stylo' : location.hash === '#edo31' ? 'edo' : 'main'
  const [view, setView] = useState<View>(viewOf)
  useEffect(() => {
    if (view === 'main' && location.hash !== `#scale-${scaleId}`) history.replaceState(null, '', `#scale-${scaleId}`)
  }, [scaleId, view])
  useEffect(() => {
    const on = () => {
      const v = viewOf()
      setView(v)
      if (v !== 'main') return
      const id = idFromHash()
      if (id) choose(id)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  })

  const baseInst = INSTRUMENTS.find((i) => i.id === instId) ?? INSTRUMENTS[0]
  // The clef picked in Settings changes only how the music is written, not the register.
  const inst = useMemo(() => (clefPref === 'auto' ? baseInst : { ...baseInst, clef: clefPref }), [baseInst, clefPref])
  const base = getScale(scaleId)
  const scale: Scale = advanced && qt && qt.length === base.size ? withQuarterTones(base, qt) : base
  const quarter = hasQuarterTones(scale)
  const kindNow: ExerciseKind = exercisesFor(inst).some((e) => e.id === kind) ? kind : 'scale'

  const exercise = useMemo(
    () => buildExercise(scale, kindNow, keyPc, inst, ladderStep),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scaleId, qt, advanced, kindNow, keyPc, instId, ladderStep],
  )
  const [metOn, setMetOn] = useState(false)
  const [tunerOn, setTunerOn] = useState(false)
  const practiceItem = {
    scaleId: base.id,
    qt: quarter ? scale.qt!.join(',') : undefined,
    kind: kindNow,
    keyPc: kindNow === 'slurs' ? 0 : keyPc,
    inst: inst.id,
  }
  const practice = usePracticeLog(practiceItem, active >= 0 || metOn || tunerOn)
  const [routineItems, setRoutineItems] = usePersisted<RoutineItem[]>(STORE_KEYS.routineItems, DEFAULT_ROUTINE)
  const [routineDone, setRoutineDone] = usePersisted<RoutineDone>(STORE_KEYS.routine, {})
  const [tempos, setTempos] = usePersisted<TempoRecord[]>(STORE_KEYS.tempos, [])
  const [sessionNotes, setSessionNotes] = usePersisted<SessionNote[]>(STORE_KEYS.notes, [])
  const [newBest, setNewBest] = useState(false)
  const tempoId = { scaleId: base.id, kind: kindNow, keyPc: kindNow === 'slurs' ? 0 : keyPc, inst: inst.id }
  const best = tempos.find((r) => tempoKey(r) === tempoKey(tempoId))?.bpm
  const suggestion = useMemo(() => suggestNext(practice.log, base.id), [practice.log, base.id])
  const notes = useMemo(() => flatNotes(exercise), [exercise])
  const midis = useMemo(() => notes.map((n) => n.midi), [notes])
  const tonicFlags = useMemo(
    () => notes.map((n) => ((((n.midi - keyPc) % 12) + 12) % 12 === 0 ? true : false)),
    [notes, keyPc],
  )

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return ALL_SCALES.filter(
      (s) =>
        (sizeFilter === 0 || (sizeFilter === 9 ? s.size >= 9 : s.size === sizeFilter)) &&
        (!smooth || longestHalfStepRun(s.steps) < 2) &&
        (!namedOnly || s.name) &&
        (!q || String(s.id).startsWith(q) || s.name?.toLowerCase().includes(q)),
    )
  }, [sizeFilter, smooth, namedOnly, query])

  const stop = () => {
    play.current?.stop()
    play.current = null
    cancelAnimationFrame(raf.current)
    setActive(-1)
  }
  useEffect(() => stop, [])
  useEffect(() => stop(), [exercise])

  const choose = (id: number) => {
    setScaleId(id)
    setQt(null)
  }

  const pick = (p: Pick) => {
    if (view !== 'main') location.hash = `scale-${p.scaleId ?? scaleId}`
    if (p.scaleId !== undefined) choose(p.scaleId)
    if (p.keyPc !== undefined) setKeyPc(p.keyPc)
    if (p.kind) setKind(p.kind as ExerciseKind)
    setMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const start = () => {
    stop()
    const p = playSequence(
      midis.map((m) => m + inst.transpose),
      bpm,
      withClick,
      a4,
    )
    play.current = p
    practice.countPlay()
    const tick = () => {
      raf.current = requestAnimationFrame(tick)
      const i = Math.floor((audio().currentTime - p.startTime) / p.noteDur)
      if (i >= midis.length) {
        // played all the way through: keep it if it's a new best tempo
        const [next, isBest] = recordTempo(tempos, { ...tempoId, bpm })
        if (isBest) {
          setTempos(next)
          setNewBest(true)
          setTimeout(() => setNewBest(false), 4000)
        }
        stop()
      } else setActive(Math.max(0, i))
    }
    raf.current = requestAnimationFrame(tick)
  }

  const step = (dir: number) => {
    const i = list.findIndex((s) => s.id === scaleId)
    const next = list[(i + dir + list.length) % list.length] ?? list[0]
    if (next) choose(next.id)
  }
  const generate = () => {
    if (!list.length) return
    choose(list[Math.floor(Math.random() * list.length)].id)
  }

  const togglePc = (pc: number) => {
    const id = scaleId ^ (1 << pc)
    if (id === 1) return
    choose(id)
  }

  const setDegreeQt = (k: number, v: number) => {
    const cur = qt && qt.length === base.size ? [...qt] : Array(base.size).fill(0)
    cur[k] = v
    setQt(cur)
  }

  const sheetTitle = `${kindNow === 'slurs' ? '' : pcName(keyPc) + ' '}${scaleLabel(scale)} · ${exercise.title}`
  const downloadXml = async () => {
    const title = sheetTitle
    const xml = toMusicXml(exercise, inst, title)
    const name = `chunguscales-${scale.id}-${kindNow}-${inst.id}.musicxml`.replace(/[^a-z0-9.-]+/gi, '-')
    const msg = await saveText(name, xml, 'application/vnd.recordare.musicxml+xml')
    setCopied(msg === 'Downloaded' ? 'MusicXML downloaded' : msg)
    setTimeout(() => setCopied(''), 4000)
  }


  const modes = modesOf(base.id)
  const guide = guideFor(inst.id)
  const preset = QUARTER_TONE_PRESETS.find((p) => idOf(p.pcs) === base.id && qt && p.qt.join() === qt.join())

  return (
    <>
      <header className="band top">
        <div className="brand">
          <img className="logo" src={chungusLogo} alt="" width={145} height={70} />
          <h1>{APP_NAME}</h1>
          <p>{taglineFor(inst.players)}</p>
        </div>
        <button
          className="menu-btn"
          aria-label="Open practice menu"
          aria-expanded={menuOpen}
          aria-controls="drawer"
          onClick={() => setMenuOpen(true)}
        >
          <span aria-hidden>☰</span>
        </button>
      </header>

      {view === 'edo' ? (
        <Edo31
          a4={a4}
          onBack={() => {
            location.hash = `scale-${scaleId}`
            window.scrollTo({ top: 0 })
          }}
        />
      ) : view === 'stylo' ? (
        <Stylophone
          a4={a4}
          onBack={() => {
            location.hash = `scale-${scaleId}`
            window.scrollTo({ top: 0 })
          }}
        />
      ) : view === 'fish' ? (
        <TunerFish
          inst={inst}
          a4={a4}
          quarterTones={advanced}
          bpm={bpm}
          setBpm={setBpm}
          onBack={() => {
            location.hash = `scale-${scaleId}`
            window.scrollTo({ top: 0 })
          }}
        />
      ) : (
      <main>
        <section className="band generator" aria-label="Scale generator">
          <div className="rulehead">
            <div className="number">
              <label htmlFor="sid">Scale number</label>
              <input
                id="sid"
                type="number"
                min={1}
                max={4095}
                step={2}
                value={scaleId}
                onChange={(e) => {
                  const v = Math.round(+e.target.value)
                  if (v >= 1 && v < 4096) choose(v % 2 ? v : v + 1)
                }}
              />
            </div>
            <div className="ident">
              <h2>
                {pcName(keyPc)} {preset ? preset.name : scaleLabel(scale)}
                {quarter && !preset ? ' with quarter tones' : ''}
              </h2>
              <p className="steps">
                {scale.steps.map((s, i) => (
                  <span key={i}>{STEP_NAMES[s] ?? s}</span>
                ))}
                <em>
                  {scale.size} notes · binary {base.id.toString(2).padStart(12, '0').split('').reverse().join('')}
                </em>
              </p>
            </div>
            <div className="gen-buttons">
              <button
                className="to-music"
                onClick={() => document.getElementById('sheet-music')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                title="Jump down to the sheet music"
              >
                ⤵ Music
              </button>
              <button onClick={() => step(-1)} aria-label="Previous scale">
                ‹ Prev
              </button>
              <button className="primary" onClick={generate}>
                Generate
              </button>
              <button
                onClick={() => {
                  choose(suggestion.scaleId)
                  setKeyPc(suggestion.keyPc)
                }}
                title="A scale and key you haven't practiced lately"
              >
                Suggest
              </button>
              <button onClick={() => step(1)} aria-label="Next scale">
                Next ›
              </button>
            </div>
          </div>

          <RuleGrid
            scale={scale}
            keyPc={keyPc}
            midis={midis}
            tonicFlags={tonicFlags}
            activeIndex={active}
            onToggle={togglePc}
          />

          {modes.length > 1 && (
            <div className="modes">
              <span className="label">Modes of this scale</span>
              <div className="chips">
                {modes.map((m, k) => {
                  const s = getScale(m)
                  return (
                    <button key={m} aria-pressed={m === base.id} onClick={() => choose(m)}>
                      {k + 1}. {s.name ?? m}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </section>

        <div className="workspace band">
          <section className="practice" aria-label="Exercise">
            <div className="tabs" role="tablist">
              {exercisesFor(inst).map((e) => (
                <button key={e.id} role="tab" aria-selected={kindNow === e.id} onClick={() => setKind(e.id)}>
                  {e.name}
                </button>
              ))}
            </div>
            <div className="controls">
              {kindNow !== 'slurs' && (
              <div className="keys" role="group" aria-label="Starting key">
                {Array.from({ length: 12 }, (_, pc) => (
                  <button key={pc} aria-pressed={keyPc === pc} onClick={() => setKeyPc(pc)}>
                    {pcName(pc)}
                  </button>
                ))}
              </div>
              )}
              {(kindNow === 'ladderDown' || kind === 'ladderUp') && (
                <label>
                  Step between keys
                  <select value={ladderStep} onChange={(e) => setLadderStep(+e.target.value)}>
                    {LADDER_STEPS.map((s) => (
                      <option key={s.semis} value={s.semis}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <p className="hint">{exercise.hint}</p>
            <div className="playbar">
              <button className="primary" onClick={active >= 0 ? stop : start}>
                {active >= 0 ? 'Stop' : 'Play'}
              </button>
              <DidIt count={doneCount(practice.log, practiceItem)} onDone={practice.markDone} />
              <span>
                ♪ = {bpm * 2} (quarter = {bpm})
              </span>
              <span className={'best' + (newBest ? ' new' : '')} aria-live="polite">
                {newBest ? `New best: ${best}!` : best ? `Best ${best}` : 'No best tempo yet'}
              </span>
              <label className="switch small">
                <input type="checkbox" checked={withClick} onChange={(e) => setWithClick(e.target.checked)} />
                <span>Click</span>
              </label>
              <button onClick={printSheet}>Print</button>
              <button onClick={downloadXml}>Download MusicXML</button>
              <span className="muted" aria-live="polite">
                {copied || `Written pitch for ${inst.name}`}
              </span>
            </div>
            <PrintSheet title={sheetTitle} subtitle={`${inst.name} · written pitch · scale ${scale.id}`}>
              <div className="paper" id="sheet-music">
                <SheetMusic exercise={exercise} clef={inst.clef} activeIndex={active} />
              </div>
            </PrintSheet>

            {advanced && (
              <section className="advanced" aria-labelledby="adv-h">
                <h2 id="adv-h">Quarter tones</h2>
                <p>Raise or lower any degree by a quarter tone, or start from a maqam.</p>
                <div className="chips">
                  {QUARTER_TONE_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      aria-pressed={preset?.name === p.name}
                      title={p.note}
                      onClick={() => {
                        setScaleId(idOf(p.pcs))
                        setQt(p.qt)
                      }}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
                <div className="degrees">
                  {base.pcs.map((pc, k) => {
                    const v = scale.qt?.[k] ?? 0
                    return (
                      <div key={k} className="degree">
                        <span>
                          {k + 1}
                          <small>{pcName(keyPc + pc)}</small>
                        </span>
                        {[-0.5, 0, 0.5].map((x) => (
                          <button
                            key={x}
                            aria-pressed={v === x}
                            disabled={k === 0 && x !== 0}
                            onClick={() => setDegreeQt(k, x)}
                          >
                            {x < 0 ? '−¼' : x > 0 ? '+¼' : '0'}
                          </button>
                        ))}
                      </div>
                    )
                  })}
                </div>
                {quarter && (
                  <>
                    <h3>Tuner targets for this scale</h3>
                    <ul className="targets">
                      {buildExercise(scale, 'scale', keyPc, inst).runs[0].notes.slice(0, scale.size).map((n, i) => {
                        const off = n.midi % 1 ? 50 : 0
                        return (
                          <li key={i} className={off ? 'qt' : ''}>
                            <strong>{noteName(n)}</strong>
                            {off ? `tuner: ${midiName(Math.floor(n.midi))} +50¢ (or ${midiName(Math.ceil(n.midi))} −50¢)` : 'in tune'}
                          </li>
                        )
                      })}
                    </ul>
                  </>
                )}
                <h3>Playing quarter tones{guide ? ` on ${guide.title.toLowerCase()}` : ''}</h3>
                <p>{GENERAL_RULE}</p>
                {guide && (
                  <ul>
                    {guide.tips.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </section>

          <aside className="browser" aria-label="All scales">
            <h2>
              All scales <span className="muted">{list.length.toLocaleString()}</span>
            </h2>
            <input
              type="search"
              placeholder="Search by name or number"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search scales"
            />
            <div className="chips">
              {SIZE_FILTERS.map((f) => (
                <button key={f.id} aria-pressed={sizeFilter === f.id} onClick={() => setSizeFilter(f.id)}>
                  {f.name}
                </button>
              ))}
            </div>
            <label className="switch small">
              <input type="checkbox" checked={smooth} onChange={(e) => setSmooth(e.target.checked)} />
              <span>No chromatic clusters</span>
            </label>
            <label className="switch small">
              <input type="checkbox" checked={namedOnly} onChange={(e) => setNamedOnly(e.target.checked)} />
              <span>Named scales only</span>
            </label>
            <ol className="list">
              {list.slice(0, 600).map((s) => (
                <li key={s.id}>
                  <button aria-current={s.id === scaleId} onClick={() => choose(s.id)}>
                    <span className="num">{s.id}</span>
                    <span className="nm">{s.name ?? s.steps.map((x) => STEP_NAMES[x]).join(' ')}</span>
                  </button>
                </li>
              ))}
              {list.length > 600 && <li className="muted more">Narrow the list to see all {list.length}.</li>}
              {!list.length && <li className="muted more">No scales match.</li>}
            </ol>
          </aside>
        </div>

        <div className="band tools">
          <MetronomePanel bpm={bpm} setBpm={setBpm} onRunning={setMetOn} />
          <TunerPanel inst={inst} a4={a4} setA4={setA4} quarterTones={advanced} onRunning={setTunerOn} />
        </div>

      </main>
      )}

      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden />}
      <aside id="drawer" className={'drawer' + (menuOpen ? ' open' : '')} aria-label="Practice menu" aria-hidden={!menuOpen} inert={!menuOpen}>
        <button className="drawer-close" onClick={() => setMenuOpen(false)} aria-label="Close practice menu">
          ✕
        </button>
        <MenuPage
          log={practice.log}
          routineItems={routineItems}
          setRoutineItems={setRoutineItems}
          routineDone={routineDone}
          setRoutineDone={setRoutineDone}
          tempos={tempos}
          notes={sessionNotes}
          setNotes={setSessionNotes}
          suggestion={suggestion}
          instId={instId}
          setInstId={setInstId}
          clefPref={clefPref}
          setClefPref={setClefPref}
          advanced={advanced}
          setAdvanced={setAdvanced}
          onPick={pick}
          onOpenScales={() => {
            setMenuOpen(false)
            if (view !== 'main') location.hash = `scale-${scaleId}`
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }}
          onOpenFish={() => {
            setMenuOpen(false)
            location.hash = 'tuner-fish'
            window.scrollTo({ top: 0 })
          }}
          onOpenStylo={() => {
            setMenuOpen(false)
            location.hash = 'stylophone'
            window.scrollTo({ top: 0 })
          }}
          onOpenEdo={() => {
            setMenuOpen(false)
            location.hash = 'edo31'
            window.scrollTo({ top: 0 })
          }}
          exportAll={() =>
            JSON.stringify({ v: 2, log: practice.log, routineItems, routineDone, tempos, notes: sessionNotes })
          }
          importAll={(text) => {
            try {
              const v = JSON.parse(text)
              if (Array.isArray(v)) return practice.importJson(text)
              if (!v || v.v !== 2 || !practice.importJson(JSON.stringify(v.log ?? []))) return false
              if (Array.isArray(v.routineItems)) setRoutineItems(v.routineItems)
              if (v.routineDone && typeof v.routineDone === 'object') setRoutineDone(v.routineDone)
              if (Array.isArray(v.tempos)) setTempos(v.tempos)
              if (Array.isArray(v.notes)) setSessionNotes(v.notes)
              return true
            } catch {
              return false
            }
          }}
          clearAll={() => {
            practice.clear()
            setRoutineItems(DEFAULT_ROUTINE)
            setRoutineDone({})
            setTempos([])
            setSessionNotes([])
          }}
        />
        <div className="drawer-foot">
          <BookButton />
          <p className="copy">
            © {Math.max(2026, new Date().getFullYear())} {COPYRIGHT_HOLDER}. All rights reserved.{' '}
            <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Chunguscales')}`}>Leave a comment</a>
          </p>
        </div>
      </aside>
      <figure className="band chungus-break">
        <img src={chungusSprawl} alt="Chungus the cat, sprawled out on her side with her tail in the air" width={900} height={470} loading="lazy" />
        <figcaption>Chungus says: practice a little every day, then have a big sprawl.</figcaption>
      </figure>
      <footer className="site-foot">
        <BookButton />
        <div>
          <h2>Support Chunguscales</h2>
          <p className="fine">
            The app is free. If it helps your practice, these keep it going. Questions, ideas or a bug? Leave a
            comment, Ben reads every one.
          </p>
        </div>
        <div className="foot-buttons">
          {SUPPORT_LINKS.map((l) =>
            l.url ? (
              <a key={l.name} className="foot-btn" href={l.url} target="_blank" rel="noopener">
                {l.name}
                <small>{l.blurb}</small>
              </a>
            ) : (
              <span key={l.name} className="foot-btn soon" title="Link coming soon">
                {l.name}
                <small>Coming soon</small>
              </span>
            ),
          )}
          <a className="foot-btn contact" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Chunguscales')}`}>
            Leave a comment
            <small>Ben reads every one</small>
          </a>
        </div>
        <p className="fine">
          Scales are numbered by their notes: add 2<sup>n</sup> for each note n semitones above the tonic (major = 2741).
          The catalog holds every scale whose biggest gap is a major third or less.
        </p>
        <p className="copy">
          © {Math.max(2026, new Date().getFullYear())} {COPYRIGHT_HOLDER}. All rights reserved.
        </p>
      </footer>
    </>
  )
}
