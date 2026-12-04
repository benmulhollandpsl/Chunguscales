import { useEffect, useRef, useState } from 'react'
import { audio, midiToHz } from '../audio/engine'
import { midiName } from '../music/spell'

// A 2-octave stylophone: drag a finger (or the mouse) along the pads like a
// stylus. One voice per finger, gliding between pads like the real thing.

type Sound = { id: string; name: string }
const SOUNDS: Sound[] = [
  { id: 'stylo', name: 'Classic stylophone' },
  { id: 'horn', name: 'Horn' },
  { id: 'reed', name: 'Reed' },
  { id: 'organ', name: 'Organ' },
  { id: 'flute', name: 'Flute (sine)' },
  { id: 'soft', name: 'Soft (triangle)' },
  { id: 'saw', name: 'Bright saw' },
  { id: 'square', name: 'Square chip' },
]

type Voice = { oscs: OscillatorNode[]; gain: GainNode; midi: number; stop: () => void }

const KEYMAP = 'awsedftgyhujkolp;' // computer keys, from the lowest C

const startVoice = (sound: string, midi: number, a4: number, vibrato: boolean, dest: AudioNode): Voice => {
  const c = audio()
  const f = midiToHz(midi, a4)
  const gain = c.createGain()
  const filter = c.createBiquadFilter()
  filter.type = 'lowpass'
  const oscs: OscillatorNode[] = []
  const add = (type: OscillatorType, mult: number, level: number, detune = 0) => {
    const o = c.createOscillator()
    o.type = type
    o.frequency.value = f * mult
    o.detune.value = detune
    const g = c.createGain()
    g.gain.value = level
    o.connect(g).connect(filter)
    oscs.push(o)
  }
  let peak = 0.2
  switch (sound) {
    case 'stylo':
      add('square', 1, 0.5)
      add('sawtooth', 1, 0.3, 4)
      filter.frequency.value = 2400
      filter.Q.value = 4
      peak = 0.16
      break
    case 'horn':
      add('sawtooth', 1, 0.6)
      add('triangle', 1, 0.5, -3)
      filter.frequency.value = Math.min(1800, f * 4)
      filter.Q.value = 0.8
      break
    case 'reed':
      add('square', 1, 0.5)
      add('sawtooth', 2, 0.15)
      filter.frequency.value = Math.min(3200, f * 6)
      filter.Q.value = 2
      peak = 0.16
      break
    case 'organ':
      for (const [m, l] of [[1, 0.6], [2, 0.35], [3, 0.2], [4, 0.15], [6, 0.08]]) add('sine', m, l)
      filter.frequency.value = 6000
      break
    case 'flute':
      add('sine', 1, 0.9)
      add('sine', 2, 0.08)
      filter.frequency.value = 5000
      peak = 0.26
      break
    case 'soft':
      add('triangle', 1, 0.9)
      filter.frequency.value = 4000
      peak = 0.26
      break
    case 'saw':
      add('sawtooth', 1, 0.5)
      add('sawtooth', 1, 0.5, 7)
      filter.frequency.value = 7000
      peak = 0.14
      break
    default:
      add('square', 1, 0.7)
      filter.frequency.value = 8000
      peak = 0.12
  }
  let lfo: OscillatorNode | null = null
  if (vibrato) {
    lfo = c.createOscillator()
    lfo.frequency.value = 5.5
    const depth = c.createGain()
    depth.gain.value = 18 // cents
    lfo.connect(depth)
    oscs.forEach((o) => depth.connect(o.detune))
    lfo.start()
  }
  filter.connect(gain).connect(dest)
  const now = c.currentTime
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(peak, now + 0.012)
  oscs.forEach((o) => o.start(now))
  return {
    oscs,
    gain,
    midi,
    stop: () => {
      const t = c.currentTime
      gain.gain.cancelScheduledValues(t)
      gain.gain.setTargetAtTime(0, t, 0.03)
      oscs.forEach((o) => o.stop(t + 0.25))
      lfo?.stop(t + 0.25)
    },
  }
}

const glide = (v: Voice, midi: number, a4: number, sound: string) => {
  const c = audio()
  const base = midiToHz(midi, a4)
  const mults: Record<string, number[]> = { organ: [1, 2, 3, 4, 6], reed: [1, 2], flute: [1, 2] }
  const m = mults[sound] ?? v.oscs.map(() => 1)
  v.oscs.forEach((o, i) => o.frequency.setTargetAtTime(base * (m[i] ?? 1), c.currentTime, 0.008))
  v.midi = midi
}

export function Stylophone({ a4, onBack }: { a4: number; onBack: () => void }) {
  const [octave, setOctave] = useState(4) // lowest C is C4 (middle C)
  const [sound, setSound] = useState('stylo')
  const [vibrato, setVibrato] = useState(false)
  const [volume, setVolume] = useState(0.8)
  const [held, setHeld] = useState<number[]>([])
  const voices = useRef(new Map<string, Voice>())
  const master = useRef<GainNode | null>(null)
  const opts = useRef({ sound, vibrato, a4 })
  opts.current = { sound, vibrato, a4 }

  const low = 12 * (octave + 1)
  const notes = Array.from({ length: 25 }, (_, i) => low + i)
  const isBlack = (m: number) => [1, 3, 6, 8, 10].includes(m % 12)
  const whites = notes.filter((m) => !isBlack(m))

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

  const sync = () => setHeld([...voices.current.values()].map((v) => v.midi))

  const press = (id: string, midi: number) => {
    const v = voices.current.get(id)
    if (v) {
      if (v.midi !== midi) glide(v, midi, opts.current.a4, opts.current.sound)
    } else {
      voices.current.set(id, startVoice(opts.current.sound, midi, opts.current.a4, opts.current.vibrato, out()))
    }
    sync()
  }
  const release = (id: string) => {
    voices.current.get(id)?.stop()
    voices.current.delete(id)
    sync()
  }
  const releaseAll = () => {
    voices.current.forEach((v) => v.stop())
    voices.current.clear()
    sync()
  }
  useEffect(() => releaseAll, [])
  // a sound or octave change ends held notes so nothing hangs
  useEffect(() => releaseAll(), [sound, vibrato, octave])

  const keyAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null
    const m = el?.closest<HTMLElement>('[data-midi]')?.dataset.midi
    return m ? +m : null
  }

  const onDown = (e: React.PointerEvent) => {
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const m = keyAt(e.clientX, e.clientY)
    if (m !== null) press('p' + e.pointerId, m)
  }
  const onMove = (e: React.PointerEvent) => {
    if (!voices.current.has('p' + e.pointerId) && e.buttons === 0) return
    const m = keyAt(e.clientX, e.clientY)
    // between pads the note holds, like sliding a stylus across the gaps
    if (m !== null) press('p' + e.pointerId, m)
  }
  const onUp = (e: React.PointerEvent) => release('p' + e.pointerId)

  // computer keyboard: a w s e d f t g y h u j k ... from the lowest C
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || (e.target as HTMLElement)?.closest('input,select,textarea')) return
      if (e.key === '-' || e.key === 'z') return setOctave((o) => Math.max(1, o - 1))
      if (e.key === '=' || e.key === '+' || e.key === 'x') return setOctave((o) => Math.min(6, o + 1))
      const i = KEYMAP.indexOf(e.key.toLowerCase())
      if (i >= 0) press('k' + e.key.toLowerCase(), low + i)
    }
    const up = (e: KeyboardEvent) => {
      if (KEYMAP.includes(e.key.toLowerCase())) release('k' + e.key.toLowerCase())
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', releaseAll)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', releaseAll)
    }
  })

  const name = (m: number) => midiName(m).replace(/-?\d+$/, '')

  return (
    <main className="stylo-page">
      <section className="band fish-head">
        <button className="back" onClick={onBack}>
          ‹ Back to scales
        </button>
        <h1>Stylophone</h1>
        <p>Two octaves. Drag a finger along the pads like a stylus. Concert pitch.</p>
      </section>

      <section className="band stylo-body">
        <div className="stylo">
          <div className="stylo-top">
            <div className="oct">
              <button className="round" onClick={() => setOctave((o) => Math.max(1, o - 1))} disabled={octave <= 1} aria-label="Octave down">
                −
              </button>
              <span>
                <strong>
                  C{octave}–C{octave + 2}
                </strong>
                <small>octave</small>
              </span>
              <button className="round" onClick={() => setOctave((o) => Math.min(6, o + 1))} disabled={octave >= 6} aria-label="Octave up">
                +
              </button>
            </div>
            <label>
              Sound
              <select value={sound} onChange={(e) => setSound(e.target.value)}>
                {SOUNDS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="switch small">
              <input type="checkbox" checked={vibrato} onChange={(e) => setVibrato(e.target.checked)} />
              <span>Vibrato</span>
            </label>
            <label className="vol">
              Volume
              <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(+e.target.value)} />
            </label>
            <span className="led" aria-live="off">
              {held.length ? held.map(midiName).join(' ') : ' '}
            </span>
          </div>

          <div
            className="pads"
            role="group"
            aria-label="Stylophone keyboard, two octaves"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onLostPointerCapture={onUp}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="whites">
              {whites.map((m) => (
                <div key={m} data-midi={m} className={'pad white' + (held.includes(m) ? ' on' : '')}>
                  <span>{name(m)}</span>
                </div>
              ))}
            </div>
            <div className="blacks" aria-hidden>
              {whites.slice(0, -1).map((w) =>
                isBlack(w + 1) ? (
                  <div key={w + 1} data-midi={w + 1} className={'pad black' + (held.includes(w + 1) ? ' on' : '')}>
                    <span>{name(w + 1)}</span>
                  </div>
                ) : (
                  <div key={'gap' + w} className="gap" />
                ),
              )}
            </div>
          </div>
          <p className="muted small stylo-help">
            Computer keys: A W S E D F T G Y H U J K… play from the lowest C. Z and X move the octave.
          </p>
        </div>
      </section>
    </main>
  )
}
