// Voices for the 31-EDO keyboard: a few synth sounds, plus a user sample that
// is pitch-shifted to each key (by playback speed, like a classic sampler).

import { audio, detectPitch } from './engine'

export type EdoSound = 'soft' | 'horn' | 'organ' | 'can' | 'sample'
export const EDO_SOUNDS: { id: EdoSound; name: string }[] = [
  { id: 'soft', name: 'Soft (triangle)' },
  { id: 'horn', name: 'Horn-ish' },
  { id: 'organ', name: 'Organ' },
  { id: 'can', name: 'Can tap (stand-in)' },
  { id: 'sample', name: 'My sample' },
]

export type EdoVoice = { stop: () => void }

/** A user sample: the audio, the pitch it was recorded at, and how to play it. */
export type Sample = { buffer: AudioBuffer; rootHz: number; name: string }

const noise = (c: AudioContext, seconds: number) => {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return b
}

/**
 * Start one note. `sustain` (for samples) loops the middle of the sample while
 * the key is held; otherwise a sample plays through once, like a struck can.
 */
export const startEdoVoice = (
  sound: EdoSound,
  hz: number,
  dest: AudioNode,
  sample: Sample | null,
  sustain: boolean,
): EdoVoice => {
  const c = audio()
  const now = c.currentTime
  const gain = c.createGain()
  gain.connect(dest)

  if (sound === 'sample' && sample) {
    const src = c.createBufferSource()
    src.buffer = sample.buffer
    src.playbackRate.value = hz / sample.rootHz
    if (sustain) {
      const d = sample.buffer.duration
      src.loop = true
      src.loopStart = d * 0.3
      src.loopEnd = d * 0.8
    }
    src.connect(gain)
    gain.gain.setValueAtTime(0.9, now)
    src.start(now)
    return {
      stop: () => {
        if (!sustain) return // one-shot: let it ring out
        const t = c.currentTime
        gain.gain.cancelScheduledValues(t)
        gain.gain.setTargetAtTime(0, t, 0.04)
        src.stop(t + 0.3)
      },
    }
  }

  if (sound === 'can') {
    // A tinny metal "tink": inharmonic partials over a short fizz, tuned to the key.
    const out = c.createGain()
    out.connect(gain)
    gain.gain.value = 0.5
    for (const [ratio, level, ring] of [[1, 1, 0.9], [2.32, 0.45, 0.5], [4.25, 0.25, 0.3], [6.8, 0.12, 0.18]]) {
      const o = c.createOscillator()
      o.frequency.value = hz * ratio
      const g = c.createGain()
      g.gain.setValueAtTime(0, now)
      g.gain.linearRampToValueAtTime(level * 0.5, now + 0.003)
      g.gain.exponentialRampToValueAtTime(0.0001, now + ring)
      o.connect(g).connect(out)
      o.start(now)
      o.stop(now + ring + 0.05)
    }
    const n = c.createBufferSource()
    n.buffer = noise(c, 0.25)
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 5000
    const ng = c.createGain()
    ng.gain.setValueAtTime(0.25, now)
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.2)
    n.connect(hp).connect(ng).connect(out)
    n.start(now)
    return { stop: () => {} }
  }

  const filter = c.createBiquadFilter()
  filter.type = 'lowpass'
  filter.connect(gain)
  const oscs: OscillatorNode[] = []
  const add = (type: OscillatorType, mult: number, level: number, detune = 0) => {
    const o = c.createOscillator()
    o.type = type
    o.frequency.value = hz * mult
    o.detune.value = detune
    const g = c.createGain()
    g.gain.value = level
    o.connect(g).connect(filter)
    oscs.push(o)
  }
  let peak = 0.22
  if (sound === 'horn') {
    add('sawtooth', 1, 0.6)
    add('triangle', 1, 0.5, -3)
    filter.frequency.value = Math.min(1800, hz * 4)
    filter.Q.value = 0.8
    peak = 0.18
  } else if (sound === 'organ') {
    for (const [m, l] of [[1, 0.6], [2, 0.35], [3, 0.2], [4, 0.15]]) add('sine', m, l)
    filter.frequency.value = 6000
  } else {
    add('triangle', 1, 0.9)
    filter.frequency.value = 4000
    peak = 0.26
  }
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(peak, now + 0.012)
  oscs.forEach((o) => o.start(now))
  return {
    stop: () => {
      const t = c.currentTime
      gain.gain.cancelScheduledValues(t)
      gain.gain.setTargetAtTime(0, t, 0.04)
      oscs.forEach((o) => o.stop(t + 0.3))
    },
  }
}

/** Cut silence off the front of a recording so the sound starts the moment a key is hit. */
export const trimStart = (buf: AudioBuffer): AudioBuffer => {
  const d = buf.getChannelData(0)
  let peak = 0
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]))
  const gate = peak * 0.08
  let start = 0
  while (start < d.length && Math.abs(d[start]) < gate) start++
  start = Math.max(0, start - Math.round(buf.sampleRate * 0.005))
  if (start === 0) return buf
  const c = audio()
  const out = c.createBuffer(buf.numberOfChannels, buf.length - start, buf.sampleRate)
  for (let ch = 0; ch < buf.numberOfChannels; ch++) out.copyToChannel(buf.getChannelData(ch).subarray(start), ch)
  return out
}

/** Guess a sample's pitch from its loudest stretch; null when it has no clear pitch. */
export const guessPitch = (buf: AudioBuffer): number | null => {
  const d = buf.getChannelData(0)
  const size = 4096
  if (d.length < size) return null
  let best = 0
  let bestAt = 0
  for (let i = 0; i + size <= d.length; i += size / 2) {
    let e = 0
    for (let j = i; j < i + size; j += 4) e += d[j] * d[j]
    if (e > best) {
      best = e
      bestAt = i
    }
  }
  return detectPitch(d.slice(bestAt, bestAt + size), buf.sampleRate)
}

// Keep the sample between visits (IndexedDB: localStorage is too small for audio).

const DB = 'chunguscales-edo31'
const open = () =>
  new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('sample')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })

type Stored = { bytes: ArrayBuffer; rootHz: number; name: string }

export const saveSample = async (s: Stored | null) => {
  try {
    const db = await open()
    const tx = db.transaction('sample', 'readwrite')
    if (s) tx.objectStore('sample').put(s, 'current')
    else tx.objectStore('sample').delete('current')
  } catch {
    /* storage unavailable */
  }
}

export const loadSample = async (): Promise<Stored | null> => {
  try {
    const db = await open()
    return await new Promise((res) => {
      const r = db.transaction('sample').objectStore('sample').get('current')
      r.onsuccess = () => res((r.result as Stored) ?? null)
      r.onerror = () => res(null)
    })
  } catch {
    return null
  }
}
