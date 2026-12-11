import { useEffect, useRef, useState } from 'react'
import { audio, detectPitch, startDrone } from '../audio/engine'
import type { Instrument } from '../music/exercises'
import { midiName } from '../music/spell'

type Props = {
  inst: Instrument
  a4: number
  setA4: (n: number) => void
  quarterTones: boolean
  onRunning?: (on: boolean) => void
}

const MAX_DRONES = 7

/** Microphone tuner. Shows sounding and written pitch; snaps to quarter tones in Advanced mode. */
export function TunerPanel({ inst, a4, setA4, quarterTones, onRunning }: Props) {
  const [on, setOn] = useState(false)
  const [err, setErr] = useState('')
  const [reading, setReading] = useState<{ midi: number; cents: number; hz: number } | null>(null)
  // Up to MAX_DRONES reference pitches can sound together (written MIDI -> stop fn).
  const [drones, setDrones] = useState<number[]>([])
  const droneStops = useRef(new Map<number, () => void>())
  const stopMic = useRef<(() => void) | null>(null)
  const a4Ref = useRef(a4)
  a4Ref.current = a4
  const qtRef = useRef(quarterTones)
  qtRef.current = quarterTones

  const start = async () => {
    setErr('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
      const c = audio()
      const src = c.createMediaStreamSource(stream)
      const an = c.createAnalyser()
      an.fftSize = 4096
      src.connect(an)
      const buf = new Float32Array(an.fftSize)
      let raf = 0
      let smooth = 0
      const loop = () => {
        an.getFloatTimeDomainData(buf)
        const hz = detectPitch(buf, c.sampleRate)
        if (hz) {
          const exact = 69 + 12 * Math.log2(hz / a4Ref.current)
          smooth = smooth && Math.abs(exact - smooth) < 0.5 ? smooth * 0.7 + exact * 0.3 : exact
          const grid = qtRef.current ? 2 : 1
          const midi = Math.round(smooth * grid) / grid
          setReading({ midi, cents: Math.round((smooth - midi) * 100), hz })
        }
        raf = requestAnimationFrame(loop)
      }
      loop()
      stopMic.current = () => {
        cancelAnimationFrame(raf)
        stream.getTracks().forEach((t) => t.stop())
        src.disconnect()
      }
      setOn(true)
      onRunning?.(true)
    } catch {
      setErr(
        'The microphone is blocked here. Inside Claude’s preview that is expected; on the hosted site your browser will ask for permission. Meanwhile the reference tones below work everywhere.',
      )
    }
  }

  const stop = () => {
    stopMic.current?.()
    setOn(false)
    onRunning?.(false)
    setReading(null)
  }

  useEffect(
    () => () => {
      stopMic.current?.()
      droneStops.current.forEach((stop) => stop())
      droneStops.current.clear()
    },
    [],
  )

  const toggleDrone = (writtenMidi: number) => {
    const stops = droneStops.current
    const stop = stops.get(writtenMidi)
    if (stop) {
      stop()
      stops.delete(writtenMidi)
    } else {
      if (stops.size >= MAX_DRONES) return
      // quieter per voice so a 7-note chord doesn't distort
      stops.set(writtenMidi, startDrone(writtenMidi + inst.transpose, a4, 0.07))
    }
    setDrones([...stops.keys()].sort((x, y) => x - y))
  }

  const stopAllDrones = () => {
    droneStops.current.forEach((stop) => stop())
    droneStops.current.clear()
    setDrones([])
  }

  const cents = reading?.cents ?? 0
  const inTune = reading && Math.abs(cents) <= 5
  // Reference notes: written C..B in the middle of the instrument's range.
  const [octave, setOctave] = useState(0)
  const refBase = Math.ceil(inst.comfyLow / 12) * 12 + 12 * octave

  // Tip the tuner a little as it scrolls past: top edge away when it sits low
  // on the screen, toward you when it sits high.
  const caseRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = caseRef.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const update = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight || 1
      const t = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / (vh / 2)))
      el.style.setProperty('--tilt', `${(t * 9).toFixed(2)}deg`)
      el.style.setProperty('--lift', `${(-t * 8).toFixed(1)}px`)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  return (
    <section className="panel" aria-labelledby="tun-h">
      <h2 id="tun-h">Tuner</h2>
      <div className="tuner-stage">
        <div ref={caseRef} className={'tuner' + (inTune ? ' good' : '')}>
          <div className="needle-track" aria-hidden>
            <span className="zero" />
            <span className="needle" style={{ left: `${50 + Math.max(-50, Math.min(50, cents))}%` }} />
          </div>
          <div className="readout" aria-live="polite">
            {reading ? (
              <>
                <strong>{midiName(reading.midi - inst.transpose)}</strong>
                <span>
                  {cents > 0 ? '+' : ''}
                  {cents} cents · written for {inst.name.split(' (')[0]}
                </span>
                <span className="muted">
                  sounding {midiName(reading.midi)} · {reading.hz.toFixed(1)} Hz
                </span>
              </>
            ) : (
              <span className="muted">{on ? 'Play a long tone…' : 'Start the tuner and play a long tone.'}</span>
            )}
          </div>
        </div>
      </div>
      <div className="row">
        <button className="primary" onClick={on ? stop : start}>
          {on ? 'Stop tuner' : 'Start tuner'}
        </button>
        <label>
          A4 =
          <input
            type="number"
            min={415}
            max={466}
            value={a4}
            onChange={(e) => setA4(Math.min(466, Math.max(415, +e.target.value || 440)))}
          />
          Hz
        </label>
      </div>
      {err && <p className="note">{err}</p>}
      <h3>Drones (written pitch)</h3>
      <p className="muted small">
        Tap up to {MAX_DRONES} notes to sound together.{' '}
        {drones.length > 0 && (
          <>
            {drones.length} of {MAX_DRONES} on: {drones.map((m) => midiName(m)).join(' ')}
          </>
        )}
      </p>
      <div className="row">
        <label>
          Octave
          <select value={octave} onChange={(e) => setOctave(+e.target.value)}>
            <option value={-1}>Low</option>
            <option value={0}>Middle</option>
            <option value={1}>High</option>
          </select>
        </label>
      </div>
      <div className="refs">
        {Array.from({ length: 12 }, (_, i) => refBase + i).map((m) => {
          const on = drones.includes(m)
          return (
            <button
              key={m}
              aria-pressed={on}
              disabled={!on && drones.length >= MAX_DRONES}
              onClick={() => toggleDrone(m)}
            >
              {midiName(m).replace(/-?\d+$/, '')}
            </button>
          )
        })}
      </div>
      {drones.length > 0 && (
        <div className="row">
          <button onClick={stopAllDrones}>Stop all drones</button>
        </div>
      )}
    </section>
  )
}
