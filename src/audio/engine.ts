// Web Audio: a small reed-ish synth, a click, a lookahead metronome, a drone and
// pitch detection for the tuner.

let ctx: AudioContext | null = null
export const audio = (): AudioContext => {
  if (!ctx) ctx = new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

export const midiToHz = (m: number, a4 = 440) => a4 * Math.pow(2, (m - 69) / 12)

/** Schedule one synth note; returns its gain node so it can be cut off. */
export const playNote = (dest: AudioNode, midi: number, when: number, dur: number, a4 = 440) => {
  const c = audio()
  const f = midiToHz(midi, a4)
  const g = c.createGain()
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = Math.min(4200, f * 6)
  lp.Q.value = 1.2
  const o1 = c.createOscillator()
  const o2 = c.createOscillator()
  o1.type = 'sawtooth'
  o2.type = 'square'
  o1.frequency.value = f
  o2.frequency.value = f * 1.003
  const mix = c.createGain()
  mix.gain.value = 0.5
  o1.connect(lp)
  o2.connect(mix).connect(lp)
  lp.connect(g).connect(dest)
  const end = when + dur
  g.gain.setValueAtTime(0, when)
  g.gain.linearRampToValueAtTime(0.22, when + 0.02)
  g.gain.setTargetAtTime(0.16, when + 0.02, 0.08)
  g.gain.setValueAtTime(0.16, Math.max(when + 0.03, end - 0.03))
  g.gain.linearRampToValueAtTime(0, end)
  for (const o of [o1, o2]) {
    o.start(when)
    o.stop(end + 0.05)
  }
}

export const click = (dest: AudioNode, when: number, accent: boolean) => {
  const c = audio()
  const o = c.createOscillator()
  const g = c.createGain()
  o.frequency.value = accent ? 1760 : 1180
  g.gain.setValueAtTime(0.0001, when)
  g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.3, when + 0.002)
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05)
  o.connect(g).connect(dest)
  o.start(when)
  o.stop(when + 0.06)
}

export type Playback = { stop: () => void; startTime: number; noteDur: number }

/** Play a list of MIDI notes as eighth notes at `bpm` (quarter = bpm). */
export const playSequence = (midis: number[], bpm: number, withClick: boolean, a4 = 440): Playback => {
  const c = audio()
  const bus = c.createGain()
  bus.connect(c.destination)
  const noteDur = 30 / bpm
  const startTime = c.currentTime + 0.12
  midis.forEach((m, i) => playNote(bus, m, startTime + i * noteDur, noteDur * 0.92, a4))
  if (withClick) {
    for (let i = 0; i < midis.length; i += 2) click(bus, startTime + i * noteDur, i % 8 === 0)
  }
  return {
    startTime,
    noteDur,
    stop: () => {
      bus.gain.setTargetAtTime(0, c.currentTime, 0.01)
      setTimeout(() => bus.disconnect(), 200)
    },
  }
}

/** Lookahead metronome. onBeat is called (roughly in time) for the visual pulse. */
export class Metronome {
  bpm = 100
  beats = 4
  subdivide = 1
  private timer: number | null = null
  private next = 0
  private count = 0
  private bus: GainNode | null = null
  onBeat: (beat: number) => void = () => {}

  get running() {
    return this.timer !== null
  }

  start() {
    const c = audio()
    this.bus = c.createGain()
    this.bus.connect(c.destination)
    this.next = c.currentTime + 0.08
    this.count = 0
    this.timer = window.setInterval(() => this.tick(), 25)
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
    this.bus?.disconnect()
    this.bus = null
  }

  private tick() {
    const c = audio()
    while (this.next < c.currentTime + 0.12) {
      const sub = this.count % this.subdivide
      const beat = Math.floor(this.count / this.subdivide) % this.beats
      if (this.bus) {
        if (sub === 0) click(this.bus, this.next, beat === 0)
        else softTick(this.bus, this.next)
      }
      if (sub === 0) {
        const delay = Math.max(0, (this.next - c.currentTime) * 1000)
        setTimeout(() => this.onBeat(beat), delay)
      }
      this.next += 60 / this.bpm / this.subdivide
      this.count++
    }
  }
}

const softTick = (dest: AudioNode, when: number) => {
  const c = audio()
  const o = c.createOscillator()
  const g = c.createGain()
  o.frequency.value = 900
  g.gain.setValueAtTime(0.0001, when)
  g.gain.exponentialRampToValueAtTime(0.12, when + 0.002)
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.03)
  o.connect(g).connect(dest)
  o.start(when)
  o.stop(when + 0.04)
}

/** A steady reference pitch. */
export const startDrone = (midi: number, a4 = 440, level = 0.12) => {
  const c = audio()
  const g = c.createGain()
  g.gain.setValueAtTime(0, c.currentTime)
  g.gain.linearRampToValueAtTime(level, c.currentTime + 0.3)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 1400
  const oscs = [1, 2].map((h) => {
    const o = c.createOscillator()
    o.type = h === 1 ? 'triangle' : 'sine'
    o.frequency.value = midiToHz(midi, a4) * h
    o.connect(lp)
    o.start()
    return o
  })
  lp.connect(g).connect(c.destination)
  return () => {
    g.gain.setTargetAtTime(0, c.currentTime, 0.05)
    oscs.forEach((o) => o.stop(c.currentTime + 0.4))
  }
}

/**
 * Autocorrelation pitch detector (McLeod-style normalised square difference).
 * Returns frequency in Hz, or null when there is no clear pitch.
 */
export const detectPitch = (buf: Float32Array, sampleRate: number): number | null => {
  const n = buf.length
  let rms = 0
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i]
  rms = Math.sqrt(rms / n)
  if (rms < 0.01) return null
  const maxLag = Math.floor(sampleRate / 50) // lowest pitch ~50 Hz
  const minLag = Math.floor(sampleRate / 1500)
  const nsdf = new Float32Array(maxLag + 1)
  for (let lag = minLag; lag <= maxLag; lag++) {
    let ac = 0
    let m = 0
    for (let i = 0; i + lag < n; i++) {
      ac += buf[i] * buf[i + lag]
      m += buf[i] * buf[i] + buf[i + lag] * buf[i + lag]
    }
    nsdf[lag] = m ? (2 * ac) / m : 0
  }
  // first peak above 0.9 of the highest peak, after the first negative crossing
  let max = 0
  let lag = minLag
  while (lag < maxLag && nsdf[lag] > 0) lag++
  const peaks: number[] = []
  for (; lag < maxLag; lag++) {
    if (nsdf[lag] > nsdf[lag - 1] && nsdf[lag] >= nsdf[lag + 1] && nsdf[lag] > 0) {
      peaks.push(lag)
      max = Math.max(max, nsdf[lag])
    }
  }
  const best = peaks.find((p) => nsdf[p] >= 0.9 * max)
  if (best === undefined || max < 0.6) return null
  const a = nsdf[best - 1]
  const b = nsdf[best]
  const c = nsdf[best + 1]
  const shift = (a - c) / (2 * (a - 2 * b + c) || 1)
  return sampleRate / (best + shift)
}
