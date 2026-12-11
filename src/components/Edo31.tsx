import { useEffect, useMemo, useRef, useState } from 'react'
import { audio } from '../audio/engine'
import {
  EDO_SOUNDS,
  guessPitch,
  loadSample,
  saveSample,
  startEdoVoice,
  trimStart,
  type EdoSound,
  type EdoVoice,
  type Sample,
} from '../audio/edoSound'
import { EDO, NAMES, centsOf, edoHz, kindOf, layoutStep, mod, spellings, vsPiano } from '../music/edo31'
import './edo31.css'

// A 31-EDO keyboard: hexagonal keys on an isomorphic layout, so a shape you
// learn (a scale, a chord) is the same shape from every key.

type Labels = 'names' | 'steps' | 'none'
const PIANO = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']

// Computer keys: the four letter/number rows map onto the bottom four hex rows,
// which are staggered almost the same way.
const KEY_ROWS = ['zxcvbnm,./', 'asdfghjkl;', 'qwertyuiop', '1234567890']

const useNarrow = () => {
  const q = '(max-width: 640px)'
  const [narrow, setNarrow] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setNarrow(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return narrow
}

// Pointy-top hexagon, unit radius.
const HEX = Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 180) * (60 * i - 90)
  return `${(Math.cos(a) * 0.94).toFixed(3)},${(Math.sin(a) * 0.94).toFixed(3)}`
}).join(' ')
const W = Math.sqrt(3) // hex width at radius 1

export function Edo31({ a4, onBack }: { a4: number; onBack: () => void }) {
  const narrow = useNarrow()
  const cols = narrow ? 8 : 13
  const rows = narrow ? 10 : 8
  const [octave, setOctave] = useState(3) // the bottom-left key is C in this octave
  const [sound, setSound] = useState<EdoSound>('soft')
  const [labels, setLabels] = useState<Labels>('names')
  const [volume, setVolume] = useState(0.8)
  const [held, setHeld] = useState<number[]>([]) // absolute steps from C0
  const [sample, setSample] = useState<Sample | null>(null)
  const [sustain, setSustain] = useState(false)
  const [recording, setRecording] = useState(false)
  const [sampleMsg, setSampleMsg] = useState('')
  const voices = useRef(new Map<string, { v: EdoVoice; abs: number }>())
  const master = useRef<GainNode | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const opts = useRef({ sound, a4, sample, sustain })
  opts.current = { sound, a4, sample, sustain }

  const base = octave * EDO
  const keys = useMemo(() => {
    const out: { row: number; col: number; abs: number; x: number; y: number }[] = []
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const x = W * (col + (row % 2 ? 0.5 : 0)) + W / 2
        const y = 1.5 * (rows - 1 - row) + 1
        out.push({ row, col, abs: base + layoutStep(row, col), x, y })
      }
    return out
  }, [rows, cols, base])
  const vbW = W * (cols + 0.5)
  const vbH = 1.5 * (rows - 1) + 2

  const out = () => {
    if (!master.current) {
      master.current = audio().createGain()
      master.current.connect(audio().destination)
    }
    master.current.gain.value = volume
    return master.current
  }
  useEffect(() => {
    if (master.current) master.current.gain.value = volume
  }, [volume])

  const sync = () => setHeld([...voices.current.values()].map((x) => x.abs))
  const hzOf = (abs: number) => edoHz(mod(abs), Math.floor(abs / EDO), opts.current.a4)

  const press = (id: string, abs: number) => {
    const cur = voices.current.get(id)
    if (cur?.abs === abs) return
    cur?.v.stop()
    const o = opts.current
    const snd = o.sound === 'sample' && !o.sample ? 'can' : o.sound
    voices.current.set(id, { v: startEdoVoice(snd, hzOf(abs), out(), o.sample, o.sustain), abs })
    sync()
  }
  const release = (id: string) => {
    voices.current.get(id)?.v.stop()
    voices.current.delete(id)
    sync()
  }
  const releaseAll = () => {
    voices.current.forEach((x) => x.v.stop())
    voices.current.clear()
    sync()
  }
  useEffect(() => releaseAll, [])
  useEffect(() => releaseAll(), [sound, octave, sustain, rows])

  const keyAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y) as Element | null
    const s = el?.closest<SVGElement>('[data-abs]')?.dataset.abs
    return s ? +s : null
  }
  const onDown = (e: React.PointerEvent) => {
    e.preventDefault()
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    const a = keyAt(e.clientX, e.clientY)
    if (a !== null) press('p' + e.pointerId, a)
  }
  const onMove = (e: React.PointerEvent) => {
    if (!voices.current.has('p' + e.pointerId) && e.buttons === 0) return
    const a = keyAt(e.clientX, e.clientY)
    if (a !== null) press('p' + e.pointerId, a)
  }
  const onUp = (e: React.PointerEvent) => release('p' + e.pointerId)

  useEffect(() => {
    const find = (k: string) => {
      for (let r = 0; r < KEY_ROWS.length; r++) {
        const c = KEY_ROWS[r].indexOf(k)
        if (c >= 0) return base + layoutStep(r, c)
      }
      return null
    }
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest('input,select,textarea')) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault()
        return setOctave((o) => Math.max(1, o - 1))
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault()
        return setOctave((o) => Math.min(5, o + 1))
      }
      const a = find(e.key.toLowerCase())
      if (a !== null) press('k' + e.key.toLowerCase(), a)
    }
    const up = (e: KeyboardEvent) => release('k' + e.key.toLowerCase())
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', releaseAll)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', releaseAll)
    }
  })

  // Sample: load, record, keep ----------------------------------------------

  const loadBytes = async (bytes: ArrayBuffer, name: string, rootHz?: number) => {
    try {
      const decoded = await audio().decodeAudioData(bytes.slice(0))
      const buffer = trimStart(decoded)
      const guess = rootHz ?? guessPitch(buffer)
      const s: Sample = { buffer, rootHz: guess ?? 261.63, name }
      setSample(s)
      setSound('sample')
      setSampleMsg(
        rootHz
          ? ''
          : guess
            ? `Heard a pitch of about ${Math.round(guess)} Hz. Adjust it below if the keys sound out of tune.`
            : 'No clear pitch found, so it plays as middle C. Set its pitch below if you know it.',
      )
      void saveSample({ bytes, rootHz: s.rootHz, name })
    } catch {
      setSampleMsg('That file could not be read as audio. Try a WAV, MP3 or M4A.')
    }
  }
  useEffect(() => {
    void loadSample().then((s) => {
      if (s) void loadBytes(s.bytes, s.name, s.rootHz)
    })
  }, [])

  const onFile = async (f: File | undefined) => {
    if (f) await loadBytes(await f.arrayBuffer(), f.name)
  }
  const toggleRecord = async () => {
    if (rec.current) {
      rec.current.stop()
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      const r = new MediaRecorder(stream)
      const chunks: Blob[] = []
      r.ondataavailable = (e) => chunks.push(e.data)
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        rec.current = null
        setRecording(false)
        const blob = new Blob(chunks, { type: r.mimeType })
        await loadBytes(await blob.arrayBuffer(), 'Recording')
      }
      rec.current = r
      r.start()
      setRecording(true)
      setSampleMsg('Recording… make your sound, then press Stop.')
    } catch {
      setSampleMsg('The microphone is not available here. You can load a sound file instead.')
    }
  }
  const setRoot = (hz: number) => {
    if (!sample || !(hz > 20 && hz < 5000)) return
    const s = { ...sample, rootHz: hz }
    setSample(s)
    void loadSample().then((st) => st && saveSample({ ...st, rootHz: hz }))
  }
  const clearSample = () => {
    setSample(null)
    setSound('soft')
    setSampleMsg('')
    void saveSample(null)
  }

  const nearest = (hz: number) => {
    const fromA4 = Math.round(EDO * Math.log2(hz / a4))
    const abs = 4 * EDO + 23 + fromA4
    return `${NAMES[mod(abs)]}${Math.floor(abs / EDO)}`
  }

  // Readout ------------------------------------------------------------------

  const last = held[held.length - 1]
  const info =
    last === undefined
      ? null
      : (() => {
          const p = vsPiano(last)
          return {
            name: NAMES[mod(last)] + Math.floor(last / EDO),
            also: spellings(last).slice(1, 4).join(', '),
            step: mod(last),
            cents: Math.round(centsOf(last)),
            piano: `${PIANO[p.semitone]} ${p.cents === 0 ? 'exactly' : (p.cents > 0 ? '+' : '−') + Math.abs(p.cents) + '¢'}`,
            hz: hzOf(last).toFixed(1),
          }
        })()

  const label = (abs: number) => (labels === 'names' ? NAMES[mod(abs)] : labels === 'steps' ? String(mod(abs)) : '')
  const lowName = `C${octave}`

  return (
    <main className="edo-page">
      <section className="band fish-head">
        <button className="back" onClick={onBack}>
          ‹ Back to scales
        </button>
        <h1>31-EDO Keyboard</h1>
        <p>
          31 equal steps to the octave, about 39 cents each. Pure-sounding thirds, and real quarter tones to practice against.
        </p>
      </section>

      <section className="band edo-body">
        <div className="edo">
          <div className="edo-top">
            <div className="oct">
              <button className="round" onClick={() => setOctave((o) => Math.max(1, o - 1))} disabled={octave <= 1} aria-label="Octave down">
                −
              </button>
              <span>
                <strong>{lowName}</strong>
                <small>lowest key</small>
              </span>
              <button className="round" onClick={() => setOctave((o) => Math.min(5, o + 1))} disabled={octave >= 5} aria-label="Octave up">
                +
              </button>
            </div>
            <label>
              Sound
              <select value={sound} onChange={(e) => setSound(e.target.value as EdoSound)}>
                {EDO_SOUNDS.map((s) => (
                  <option key={s.id} value={s.id} disabled={s.id === 'sample' && !sample}>
                    {s.id === 'sample' && !sample ? 'My sample (load one below)' : s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Labels
              <select value={labels} onChange={(e) => setLabels(e.target.value as Labels)}>
                <option value="names">Note names</option>
                <option value="steps">Steps (0–30)</option>
                <option value="none">None</option>
              </select>
            </label>
            <label className="vol">
              Volume
              <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(+e.target.value)} />
            </label>
          </div>

          <div className="edo-readout" aria-live="off">
            {info ? (
              <>
                <strong>{info.name}</strong>
                {info.also && <span>also {info.also}</span>}
                <span>step {info.step} · {info.cents}¢ above C</span>
                <span>piano: {info.piano}</span>
                <span>{info.hz} Hz</span>
              </>
            ) : (
              <span className="muted-dark">Press a key to see its name, its cents, and how far it sits from the piano note.</span>
            )}
          </div>

          <svg
            className="hexes"
            viewBox={`0 0 ${vbW} ${vbH}`}
            role="group"
            aria-label="31-EDO keyboard"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onLostPointerCapture={onUp}
            onContextMenu={(e) => e.preventDefault()}
          >
            {keys.map((k) => {
              const on = held.includes(k.abs)
              const isC = mod(k.abs) === 0
              return (
                <g
                  key={`${k.row}-${k.col}`}
                  data-abs={k.abs}
                  className={`hex ${kindOf(k.abs)}${on ? ' on' : ''}${isC ? ' tonic' : ''}`}
                  transform={`translate(${k.x.toFixed(3)} ${k.y.toFixed(3)})`}
                >
                  <polygon points={HEX} />
                  {labels !== 'none' && (
                    <text y="0.12" fontSize={labels === 'names' ? (NAMES[mod(k.abs)].length > 1 ? 0.42 : 0.55) : 0.5}>
                      {label(k.abs)}
                      {isC && labels === 'names' && <tspan fontSize="0.32">{Math.floor(k.abs / EDO)}</tspan>}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>

          <div className="edo-legend" aria-label="Key colors">
            <span><i className="sw natural" />naturals</span>
            <span><i className="sw sharp" />♯</span>
            <span><i className="sw flat" />♭</span>
            <span><i className="sw up" />¼♯ (one step up)</span>
            <span><i className="sw down" />¼♭ (one step down)</span>
          </div>

          <details className="edo-sample" open={!sample}>
            <summary>
              <strong>My sample</strong> {sample ? `· ${sample.name}` : '· play any sound across all 31 steps'}
            </summary>
            <p className="small">
              Record or load a short sound (a tap on a can, a note, a word). Every key plays it sped up or slowed down to its pitch.
            </p>
            <div className="edo-sample-row">
              <button className={recording ? 'primary' : ''} onClick={toggleRecord}>
                {recording ? '■ Stop' : '● Record'}
              </button>
              <label className="file-btn">
                Load a file
                <input type="file" accept="audio/*" onChange={(e) => void onFile(e.target.files?.[0])} />
              </label>
              {sample && (
                <>
                  <label>
                    Its pitch (Hz)
                    <input
                      type="number"
                      min={20}
                      max={5000}
                      step={0.1}
                      value={Math.round(sample.rootHz * 10) / 10}
                      onChange={(e) => setRoot(+e.target.value)}
                    />
                  </label>
                  <span className="small">plays as {nearest(sample.rootHz)} on the keys</span>
                  <label className="switch small">
                    <input type="checkbox" checked={sustain} onChange={(e) => setSustain(e.target.checked)} />
                    <span>Hold to sustain</span>
                  </label>
                  <button onClick={clearSample}>Remove</button>
                </>
              )}
            </div>
            {sampleMsg && <p className="small">{sampleMsg}</p>}
          </details>

          <p className="small edo-help">
            Same shape, any key: one key right is a whole tone (5 steps), up-right is a half step C to D♭ (3), down-right is C to
            C♯ (2), and two rows straight up is one step. Computer keys: the Z, A, Q and number rows play the bottom four rows;
            the arrow keys move the octave.
          </p>
        </div>
      </section>
    </main>
  )
}
