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
  { id: 'meow', name: 'Meow 🐱' },
]

type Voice = { oscs: OscillatorNode[]; gain: GainNode; midi: number; stop: () => void; retrigger?: () => void }

const KEYMAP = 'awsedftgyhujkolp;' // computer keys, from the lowest C

// Seasonal looks. "Auto" follows the calendar: Halloween all of October,
// Thanksgiving all of November, Christmas from December 1 to January 6,
// classic chrome the rest of the year.
type Theme = 'auto' | 'classic' | 'christmas' | 'halloween' | 'thanksgiving' | 'caturday'
const THEMES: { id: Theme; name: string }[] = [
  { id: 'auto', name: 'Auto (by season)' },
  { id: 'classic', name: 'Classic chrome' },
  { id: 'christmas', name: 'Christmas' },
  { id: 'halloween', name: 'Halloween' },
  { id: 'thanksgiving', name: 'Thanksgiving' },
  { id: 'caturday', name: 'Caturday 🐱' },
]
export const seasonFor = (d = new Date()): Exclude<Theme, 'auto'> => {
  const m = d.getMonth() + 1
  const day = d.getDate()
  if (m === 10) return 'halloween'
  if (m === 11) return 'thanksgiving'
  if (m === 12 || (m === 1 && day <= 6)) return 'christmas'
  return 'classic'
}
const THEME_KEY = 'chunguscales:stylo-theme'
const NAMES_KEY = 'chunguscales:stylo-names'

// Sound-effect pads ---------------------------------------------------------

const noiseBuffer = (c: AudioContext, seconds: number) => {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return b
}

/** A shake of sleigh bells: four quick shakes of many small bells, then a shimmer. */
const jingle = (dest: AudioNode) => {
  const c = audio()
  const t0 = c.currentTime + 0.01
  const out = c.createGain()
  out.gain.value = 0.45
  out.connect(dest)
  const strike = (t: number, f: number, level: number, ring: number) => {
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(level, t + 0.002)
    g.gain.exponentialRampToValueAtTime(0.0001, t + ring)
    g.connect(out)
    // small bells ring with clashing, inharmonic partials
    for (const [ratio, lv] of [[1, 1], [1.51, 0.6], [2.13, 0.45], [2.74, 0.3], [3.4, 0.18]]) {
      const o = c.createOscillator()
      o.frequency.value = f * ratio
      o.detune.value = (Math.random() - 0.5) * 20
      const pg = c.createGain()
      pg.gain.value = lv
      o.connect(pg).connect(g)
      o.start(t)
      o.stop(t + ring + 0.05)
    }
  }
  const shakes = 4
  for (let s = 0; s < shakes; s++) {
    const ts = t0 + s * 0.19 + (Math.random() - 0.5) * 0.02
    for (let i = 0; i < 14; i++) {
      const t = ts + Math.random() * 0.09
      strike(t, 2600 + Math.random() * 2600, 0.035 + Math.random() * 0.03, 0.18 + Math.random() * 0.35)
    }
    // the jingle balls rattling inside
    const n = c.createBufferSource()
    n.buffer = noiseBuffer(c, 0.14)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 8500
    bp.Q.value = 0.8
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, ts)
    g.gain.linearRampToValueAtTime(0.16, ts + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, ts + 0.13)
    n.connect(bp).connect(g).connect(out)
    n.start(ts)
  }
  // a shimmering tail after the last shake
  const tail = t0 + shakes * 0.19
  for (let i = 0; i < 10; i++) strike(tail + Math.random() * 0.15, 3000 + Math.random() * 3500, 0.02, 0.9 + Math.random() * 0.6)
}

/** "Ho ho ho!": a deep, jolly voice through 'oh' vowel formants. */
const hoHoHo = (dest: AudioNode) => {
  const c = audio()
  const t0 = c.currentTime + 0.02
  const out = c.createGain()
  out.gain.value = 1.1
  out.connect(dest)
  const syllables: [number, number, number][] = [
    [0, 118, 0.22],
    [0.3, 108, 0.22],
    [0.6, 96, 0.42],
  ]
  for (const [at, pitch, len] of syllables) {
    const t = t0 + at
    // the breathy "h"
    const n = c.createBufferSource()
    n.buffer = noiseBuffer(c, 0.12)
    const hbp = c.createBiquadFilter()
    hbp.type = 'bandpass'
    hbp.frequency.value = 1100
    hbp.Q.value = 0.7
    const hg = c.createGain()
    hg.gain.setValueAtTime(0.0001, t)
    hg.gain.linearRampToValueAtTime(0.12, t + 0.03)
    hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09)
    n.connect(hbp).connect(hg).connect(out)
    n.start(t)
    // the "oh"
    const o = c.createOscillator()
    o.type = 'sawtooth'
    const v = t + 0.05
    o.frequency.setValueAtTime(pitch * 1.06, v)
    o.frequency.exponentialRampToValueAtTime(pitch * 0.9, v + len)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, v)
    g.gain.linearRampToValueAtTime(0.5, v + 0.03)
    g.gain.setValueAtTime(0.5, v + len * 0.6)
    g.gain.exponentialRampToValueAtTime(0.0001, v + len)
    for (const [f, q, lv] of [[500, 5, 1], [850, 6, 0.5], [2500, 9, 0.06]]) {
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = f
      bp.Q.value = q
      const lg = c.createGain()
      lg.gain.value = lv
      o.connect(bp).connect(lg).connect(g)
    }
    g.connect(out)
    o.start(v)
    o.stop(v + len + 0.05)
  }
}

/** A ghostly shriek: a wailing sawtooth that swoops up and falls away. */
const shriek = (dest: AudioNode) => {
  const c = audio()
  const t = c.currentTime + 0.01
  const o = c.createOscillator()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(700, t)
  o.frequency.exponentialRampToValueAtTime(2100, t + 0.25)
  o.frequency.exponentialRampToValueAtTime(1500, t + 0.7)
  o.frequency.exponentialRampToValueAtTime(500, t + 1.2)
  const lfo = c.createOscillator()
  lfo.frequency.value = 9
  const depth = c.createGain()
  depth.gain.value = 60
  lfo.connect(depth).connect(o.frequency)
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 1800
  bp.Q.value = 1.2
  const g = c.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(0.35, t + 0.06)
  g.gain.setValueAtTime(0.35, t + 0.6)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25)
  o.connect(bp).connect(g).connect(dest)
  const n = c.createBufferSource()
  n.buffer = noiseBuffer(c, 1.2)
  const ng = c.createGain()
  ng.gain.setValueAtTime(0.05, t)
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.1)
  n.connect(bp)
  n.connect(ng).connect(dest)
  ;[o, lfo, n].forEach((x) => x.start(t))
  ;[o, lfo].forEach((x) => x.stop(t + 1.3))
}

/** "Boooo!": a low voice through 'oo' vowel formants, wobbling like a ghost. */
const boo = (dest: AudioNode) => {
  const c = audio()
  const t = c.currentTime + 0.01
  const o = c.createOscillator()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(150, t)
  o.frequency.linearRampToValueAtTime(190, t + 0.35)
  o.frequency.exponentialRampToValueAtTime(95, t + 1.3)
  const lfo = c.createOscillator()
  lfo.frequency.value = 5
  const depth = c.createGain()
  depth.gain.value = 8
  lfo.connect(depth).connect(o.frequency)
  const g = c.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(0.9, t + 0.12)
  g.gain.setValueAtTime(0.9, t + 0.9)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4)
  // a soft "b" thump at the start
  const thump = c.createGain()
  thump.gain.setValueAtTime(0.0001, t)
  for (const [f, q, level] of [[320, 6, 1], [800, 8, 0.35], [2400, 10, 0.05]]) {
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = f
    bp.Q.value = q
    const lv = c.createGain()
    lv.gain.value = level
    o.connect(bp).connect(lv).connect(g)
  }
  g.connect(dest)
  ;[o, lfo].forEach((x) => {
    x.start(t)
    x.stop(t + 1.5)
  })
}

/** A turkey gobble: a fast, warbling throat sound that tumbles downward, twice. */
const gobble = (dest: AudioNode) => {
  const c = audio()
  const t0 = c.currentTime + 0.01
  for (const [at, len] of [[0, 0.55], [0.7, 0.45]]) {
    const t = t0 + at
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(820, t)
    o.frequency.linearRampToValueAtTime(980, t + 0.08)
    o.frequency.exponentialRampToValueAtTime(420, t + len)
    // the "gl-gl-gl" flutter: fast on/off chopping of the sound
    const flutter = c.createOscillator()
    flutter.type = 'square'
    flutter.frequency.setValueAtTime(26, t)
    flutter.frequency.linearRampToValueAtTime(18, t + len)
    const fg = c.createGain()
    fg.gain.value = 0.5
    const amp = c.createGain()
    amp.gain.value = 0.5
    flutter.connect(fg).connect(amp.gain)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1400
    bp.Q.value = 2
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.5, t + 0.03)
    g.gain.setValueAtTime(0.5, t + len * 0.7)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(amp).connect(bp).connect(g).connect(dest)
    ;[o, flutter].forEach((x) => {
      x.start(t)
      x.stop(t + len + 0.05)
    })
  }
}

/** Chopping on a cutting board: four woody knocks. */
const chop = (dest: AudioNode) => {
  const c = audio()
  const t0 = c.currentTime + 0.01
  for (let i = 0; i < 4; i++) {
    const t = t0 + i * 0.22 + (Math.random() - 0.5) * 0.02
    // the knife hitting wood
    const n = c.createBufferSource()
    n.buffer = noiseBuffer(c, 0.08)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1100 + Math.random() * 300
    bp.Q.value = 1.5
    const ng = c.createGain()
    ng.gain.setValueAtTime(0.7, t)
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.06)
    n.connect(bp).connect(ng).connect(dest)
    n.start(t)
    // the board's hollow thump
    const o = c.createOscillator()
    o.frequency.setValueAtTime(190, t)
    o.frequency.exponentialRampToValueAtTime(90, t + 0.08)
    const og = c.createGain()
    og.gain.setValueAtTime(0.6, t)
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1)
    o.connect(og).connect(dest)
    o.start(t)
    o.stop(t + 0.12)
  }
}

/** One "meow" for the pad, at a cat-sized pitch. */
const meowFx = (dest: AudioNode) => {
  const c = audio()
  const t = c.currentTime + 0.01
  const o = c.createOscillator()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(520, t)
  o.frequency.linearRampToValueAtTime(700, t + 0.15)
  o.frequency.exponentialRampToValueAtTime(430, t + 0.7)
  const f = c.createBiquadFilter()
  f.type = 'lowpass'
  f.Q.value = 8
  f.frequency.setValueAtTime(400, t)
  f.frequency.exponentialRampToValueAtTime(2800, t + 0.12)
  f.frequency.exponentialRampToValueAtTime(1000, t + 0.6)
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(0.35, t + 0.05)
  g.gain.setValueAtTime(0.35, t + 0.45)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75)
  o.connect(f).connect(g).connect(dest)
  o.start(t)
  o.stop(t + 0.8)
}

/** A contented purr: a low rumble that pulses about 25 times a second. */
const purr = (dest: AudioNode) => {
  const c = audio()
  const t = c.currentTime + 0.01
  const len = 2.2
  const n = c.createBufferSource()
  n.buffer = noiseBuffer(c, len)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 380
  const o = c.createOscillator()
  o.type = 'sawtooth'
  o.frequency.value = 52
  const og = c.createGain()
  og.gain.value = 0.25
  const pulse = c.createGain()
  pulse.gain.value = 0.5
  const lfo = c.createOscillator()
  lfo.frequency.value = 25
  const depth = c.createGain()
  depth.gain.value = 0.5
  lfo.connect(depth).connect(pulse.gain)
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(1.4, t + 0.25)
  g.gain.setValueAtTime(1.4, t + len - 0.5)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  // breathing in and out: a slow swell
  const breath = c.createOscillator()
  breath.frequency.value = 0.9
  const bd = c.createGain()
  bd.gain.value = 0.35
  breath.connect(bd).connect(g.gain)
  n.connect(lp)
  o.connect(og).connect(lp)
  lp.connect(pulse).connect(g).connect(dest)
  ;[n, o, lfo, breath].forEach((x) => x.start(t))
  ;[o, lfo, breath].forEach((x) => x.stop(t + len + 0.05))
}

const FX: Record<'christmas' | 'halloween' | 'thanksgiving' | 'caturday', { id: string; label: string; play: (d: AudioNode) => void }[]> = {
  christmas: [
    { id: 'jingle', label: '🔔 Jingle bells', play: jingle },
    { id: 'hohoho', label: '🎅 Ho ho ho!', play: hoHoHo },
  ],
  halloween: [
    { id: 'shriek', label: '😱 Shriek', play: shriek },
    { id: 'boo', label: '👻 Boo!', play: boo },
  ],
  thanksgiving: [
    { id: 'gobble', label: '🦃 Gobble', play: gobble },
    { id: 'chop', label: '🔪 Chop', play: chop },
  ],
  caturday: [
    { id: 'meow', label: '😺 Meow', play: meowFx },
    { id: 'purr', label: '😻 Purr', play: purr },
  ],
}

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
    case 'meow':
      add('sawtooth', 1, 0.6)
      add('square', 1, 0.25, 6)
      filter.Q.value = 7
      peak = 0.22
      break
    default:
      add('square', 1, 0.7)
      filter.frequency.value = 8000
      peak = 0.12
  }
  // "mee-OW": the mouth opens from a hum to "ee" to "ow", and the pitch lifts then settles
  const meow = () => {
    const t = c.currentTime
    filter.frequency.cancelScheduledValues(t)
    filter.frequency.setValueAtTime(380, t)
    filter.frequency.exponentialRampToValueAtTime(2600, t + 0.1)
    filter.frequency.exponentialRampToValueAtTime(1100, t + 0.42)
    oscs.forEach((o) => {
      const f0 = o.frequency.value
      o.frequency.cancelScheduledValues(t)
      o.frequency.setValueAtTime(f0, t)
      o.frequency.linearRampToValueAtTime(f0 * 1.12, t + 0.12)
      o.frequency.linearRampToValueAtTime(f0, t + 0.4)
    })
  }
  if (sound === 'meow') meow()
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
    retrigger: sound === 'meow' ? meow : undefined,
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
  if (v.retrigger) {
    // each new pad gets its own meow
    v.oscs.forEach((o) => {
      o.frequency.cancelScheduledValues(c.currentTime)
      o.frequency.value = base
    })
    v.retrigger()
  } else v.oscs.forEach((o, i) => o.frequency.setTargetAtTime(base * (m[i] ?? 1), c.currentTime, 0.008))
  v.midi = midi
}

export function Stylophone({ a4, onBack }: { a4: number; onBack: () => void }) {
  const [octave, setOctave] = useState(4) // lowest C is C4 (middle C)
  // Note names on the keys (Ben, 2026-12-11): hide them to quiz yourself by ear.
  // The choice is remembered in this browser.
  const [showNames, setShowNames] = useState(() => localStorage.getItem(NAMES_KEY) !== 'off')
  useEffect(() => {
    try {
      localStorage.setItem(NAMES_KEY, showNames ? 'on' : 'off')
    } catch {
      /* storage unavailable */
    }
  }, [showNames])
  const [sound, setSound] = useState('stylo')
  const [vibrato, setVibrato] = useState(false)
  const [volume, setVolume] = useState(0.8)
  const [held, setHeld] = useState<number[]>([])
  const [themePick, setThemePick] = useState<Theme>(() => (localStorage.getItem(THEME_KEY) as Theme) || 'auto')
  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, themePick)
    } catch {
      /* storage unavailable */
    }
  }, [themePick])
  const theme = themePick === 'auto' ? seasonFor() : themePick
  // the cat keyboard meows by default (you can still pick another sound)
  useEffect(() => {
    if (theme === 'caturday') setSound('meow')
  }, [theme])
  const fx = theme === 'classic' ? [] : FX[theme]
  const [fxOn, setFxOn] = useState('')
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
        <h1>Stylophone{theme === 'christmas' ? ' 🎄' : theme === 'halloween' ? ' 🎃' : theme === 'thanksgiving' ? ' 🦃' : theme === 'caturday' ? ' 🐱' : ''}</h1>
        <p>Two octaves. Drag a finger along the pads like a stylus. Concert pitch.</p>
      </section>

      <section className="band stylo-body">
        <div className={'stylo theme-' + theme}>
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
            <label>
              Look
              <select
                value={themePick}
                onChange={(e) => setThemePick(e.target.value as Theme)}
              >
                {THEMES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="switch small">
              <input type="checkbox" checked={vibrato} onChange={(e) => setVibrato(e.target.checked)} />
              <span>Vibrato</span>
            </label>
            <label className="switch small" title={showNames ? 'Hide note names' : 'Show note names'}>
              <input type="checkbox" checked={showNames} onChange={(e) => setShowNames(e.target.checked)} />
              <span>Note names</span>
            </label>
            <label className="vol">
              Volume
              <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(+e.target.value)} />
            </label>
            <span className="led" aria-live="off">
              {held.length ? (showNames ? held.map(midiName).join(' ') : '♪') : ' '}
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
                  {showNames && <span>{name(m)}</span>}
                </div>
              ))}
            </div>
            <div className="blacks" aria-hidden>
              {whites.slice(0, -1).map((w) =>
                isBlack(w + 1) ? (
                  <div key={w + 1} data-midi={w + 1} className={'pad black' + (held.includes(w + 1) ? ' on' : '')}>
                    {showNames && <span>{name(w + 1)}</span>}
                  </div>
                ) : (
                  <div key={'gap' + w} className="gap" />
                ),
              )}
            </div>
          </div>
          {fx.length > 0 && (
            <div className="fx-row">
              {fx.map((f) => (
                <button
                  key={f.id}
                  className={'fx-pad' + (fxOn === f.id ? ' on' : '')}
                  onPointerDown={(e) => {
                    e.preventDefault()
                    f.play(out())
                    setFxOn(f.id)
                    window.setTimeout(() => setFxOn(''), 350)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      f.play(out())
                    }
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
          <p className="muted small stylo-help">
            Computer keys: A W S E D F T G Y H U J K… play from the lowest C. Z and X move the octave.
          </p>
        </div>
      </section>
    </main>
  )
}
