import { useEffect, useRef, useState } from 'react'
import { Metronome } from '../audio/engine'
import { useScrollTilt } from './useScrollTilt'

type Props = { bpm: number; setBpm: (n: number) => void; onRunning?: (on: boolean) => void }

export function MetronomePanel({ bpm, setBpm, onRunning }: Props) {
  const met = useRef<Metronome | null>(null)
  if (!met.current) met.current = new Metronome()
  const [running, setRunning] = useState(false)
  const [beats, setBeats] = useState(4)
  const [sub, setSub] = useState(1)
  const [beat, setBeat] = useState(-1)
  const caseRef = useScrollTilt<HTMLDivElement>()
  const taps = useRef<number[]>([])

  useEffect(() => {
    const m = met.current!
    m.bpm = bpm
    m.beats = beats
    m.subdivide = sub
    m.onBeat = setBeat
  }, [bpm, beats, sub])

  useEffect(() => () => met.current?.stop(), [])

  const toggle = () => {
    const m = met.current!
    if (m.running) {
      m.stop()
      setRunning(false)
      onRunning?.(false)
      setBeat(-1)
    } else {
      m.start()
      setRunning(true)
      onRunning?.(true)
    }
  }

  const tap = () => {
    const now = performance.now()
    taps.current = [...taps.current.filter((t) => now - t < 2500), now]
    const t = taps.current
    if (t.length >= 2) {
      const avg = (t[t.length - 1] - t[0]) / (t.length - 1)
      setBpm(Math.round(Math.min(280, Math.max(30, 60000 / avg))))
    }
  }

  return (
    <section className="panel" aria-labelledby="met-h">
      <h2 id="met-h">Metronome</h2>
      <div className="lcd-stage">
        <div ref={caseRef} className={'lcd met-lcd' + (running ? ' running' : '')}>
          <output aria-live="polite">
            <strong>{bpm}</strong> bpm
          </output>
          <div className="dots" aria-hidden>
            {Array.from({ length: beats }, (_, i) => (
              <span key={i} className={(i === beat ? 'lit' : '') + (i === 0 ? ' one' : '')} />
            ))}
          </div>
        </div>
      </div>
      <div className="bpm">
        <button className="round" onClick={() => setBpm(Math.max(30, bpm - 1))} aria-label="Slower">
          −
        </button>
        <input
          type="range"
          min={30}
          max={280}
          value={bpm}
          onChange={(e) => setBpm(+e.target.value)}
          aria-label="Tempo in beats per minute"
        />
        <button className="round" onClick={() => setBpm(Math.min(280, bpm + 1))} aria-label="Faster">
          +
        </button>
      </div>
      <div className="row">
        <button className="primary" onClick={toggle}>
          {running ? 'Stop' : 'Start'}
        </button>
        <button onClick={tap}>Tap tempo</button>
      </div>
      <div className="row">
        <label>
          Beats
          <select value={beats} onChange={(e) => setBeats(+e.target.value)}>
            {[2, 3, 4, 5, 6, 7].map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
        <label>
          Clicks per beat
          <select value={sub} onChange={(e) => setSub(+e.target.value)}>
            <option value={1}>1</option>
            <option value={2}>2 (eighths)</option>
            <option value={3}>3 (triplets)</option>
            <option value={4}>4 (sixteenths)</option>
          </select>
        </label>
      </div>
    </section>
  )
}
