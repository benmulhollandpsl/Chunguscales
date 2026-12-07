import { useEffect, useRef, useState } from 'react'
import { audio, click, detectPitch } from '../audio/engine'
import type { Instrument } from '../music/exercises'
import { midiName } from '../music/spell'

// "Catcha later Tuner Fish!": play 8 bars without looking at a tuner, then
// watch your intonation on the playback.

type Sample = { t: number; midi: number | null } // t = seconds from the downbeat of bar 1
type Phase = 'idle' | 'countin' | 'recording' | 'review' | 'playing'

type Props = {
  inst: Instrument
  a4: number
  quarterTones: boolean
  bpm: number
  setBpm: (n: number) => void
  onBack: () => void
}

const BARS = 8

/** Drop short blips (attacks, clicks, frames that straddle two notes). */
const clean = (raw: Sample[]): Sample[] => {
  // keep a frame only if at least two of its four neighbours sit within 20 cents of it
  return raw.map((s, i) => {
    if (s.midi === null) return s
    const m = s.midi
    const close = [raw[i - 2], raw[i - 1], raw[i + 1], raw[i + 2]].filter(
      (x) => x && x.midi !== null && Math.abs(x.midi - m) < 0.2,
    ).length
    return close >= 2 ? s : { t: s.t, midi: null }
  })
}

export function TunerFish({ inst, a4, quarterTones, bpm, setBpm, onBack }: Props) {
  const [beats, setBeats] = useState(4)
  const [clickRec, setClickRec] = useState(true)
  const [clickPlay, setClickPlay] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [pos, setPos] = useState({ bar: 0, beat: 0 }) // shown while counting in and recording
  const [err, setErr] = useState('')
  const [samples, setSamples] = useState<Sample[]>([])
  const [playT, setPlayT] = useState(-1)
  const buffer = useRef<AudioBuffer | null>(null)
  const offset = useRef(0) // where bar 1 starts inside the recorded audio
  const stopFns = useRef<(() => void)[]>([])
  const graph = useRef<HTMLCanvasElement>(null)

  const beatDur = 60 / bpm
  const total = BARS * beats * beatDur
  const grid = quarterTones ? 2 : 1

  const cleanup = () => {
    stopFns.current.forEach((f) => f())
    stopFns.current = []
  }
  useEffect(() => cleanup, [])

  const go = async () => {
    cleanup()
    setErr('')
    setSamples([])
    buffer.current = null
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
    } catch {
      setErr(
        'The microphone is blocked here. Inside Claude’s preview that is expected; on the hosted site your browser will ask for permission.',
      )
      return
    }
    const c = audio()
    const src = c.createMediaStreamSource(stream)
    const an = c.createAnalyser()
    an.fftSize = 2048
    src.connect(an)
    const bus = c.createGain()
    bus.connect(c.destination)

    const rec = new MediaRecorder(stream)
    const chunks: Blob[] = []
    let recStart = 0
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    rec.onstart = () => (recStart = c.currentTime)

    const t0 = c.currentTime + 0.25 // first count-in click
    const downbeat = t0 + beats * beatDur // bar 1 of the take
    const end = downbeat + total
    for (let i = 0; i < beats; i++) click(bus, t0 + i * beatDur, i === 0)
    if (clickRec) for (let i = 0; i < BARS * beats; i++) click(bus, downbeat + i * beatDur, i % beats === 0)
    rec.start()
    setPhase('countin')

    const buf = new Float32Array(an.fftSize)
    const got: Sample[] = []
    let raf = 0
    const loop = () => {
      const now = c.currentTime
      if (now < downbeat) {
        setPos({ bar: 0, beat: Math.max(0, Math.floor((now - t0) / beatDur)) })
      } else if (now < end) {
        const t = now - downbeat
        setPhase('recording')
        setPos({ bar: Math.floor(t / (beats * beatDur)), beat: Math.floor(t / beatDur) % beats })
        an.getFloatTimeDomainData(buf)
        const hz = detectPitch(buf, c.sampleRate)
        got.push({ t, midi: hz ? 69 + 12 * Math.log2(hz / a4) : null })
      } else {
        finish()
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    const finish = () => {
      cancelAnimationFrame(raf)
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        src.disconnect()
        bus.disconnect()
        try {
          const blob = new Blob(chunks, { type: rec.mimeType })
          buffer.current = await c.decodeAudioData(await blob.arrayBuffer())
          offset.current = Math.max(0, downbeat - recStart)
        } catch {
          buffer.current = null
          setErr('Your browser recorded the take but could not play it back. The intonation graph below still works.')
        }
        setSamples(clean(got))
        setPhase('review')
        if (buffer.current) play(got)
      }
      rec.stop()
    }
    stopFns.current.push(() => {
      cancelAnimationFrame(raf)
      if (rec.state !== 'inactive') {
        rec.onstop = null
        rec.stop()
      }
      stream.getTracks().forEach((t) => t.stop())
      bus.disconnect()
    })
  }

  const play = (track = samples) => {
    if (!buffer.current) return
    cleanup()
    const c = audio()
    const bus = c.createGain()
    bus.connect(c.destination)
    const node = c.createBufferSource()
    node.buffer = buffer.current
    node.connect(bus)
    const start = c.currentTime + 0.1
    node.start(start, offset.current, total)
    if (clickPlay) for (let i = 0; i < BARS * beats; i++) click(bus, start + i * beatDur, i % beats === 0)
    setPhase('playing')
    let raf = 0
    const loop = () => {
      const t = c.currentTime - start
      if (t >= total) {
        setPlayT(-1)
        setPhase('review')
        return
      }
      setPlayT(Math.max(0, t))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    void track
    stopFns.current.push(() => {
      cancelAnimationFrame(raf)
      try {
        node.stop()
      } catch {
        /* already stopped */
      }
      bus.disconnect()
      setPlayT(-1)
    })
  }

  const stopAll = () => {
    cleanup()
    setPhase(samples.length ? 'review' : 'idle')
  }

  // the pitch at the playhead, for the needle
  const at = (() => {
    if (playT < 0 || !samples.length) return null
    let best: Sample | null = null
    for (const s of samples) {
      if (s.t > playT) break
      best = s
    }
    if (!best || best.midi === null || playT - best.t > 0.1) return null
    const near = Math.round(best.midi * grid) / grid
    return { midi: near, cents: Math.round((best.midi - near) * 100) }
  })()

  // summary over voiced samples
  const voiced = samples.filter((s) => s.midi !== null) as { t: number; midi: number }[]
  const devs = voiced.map((s) => (s.midi - Math.round(s.midi * grid) / grid) * 100)
  const avg = devs.length ? devs.reduce((a, b) => a + b, 0) / devs.length : 0
  const inTune = devs.length ? (100 * devs.filter((d) => Math.abs(d) <= 10).length) / devs.length : 0

  // intonation graph: time across (8 bars), cents up and down
  useEffect(() => {
    const cv = graph.current
    if (!cv) return
    const draw = () => {
      const W = cv.clientWidth
      const H = cv.clientHeight
      const dpr = window.devicePixelRatio || 1
      cv.width = W * dpr
      cv.height = H * dpr
      const g = cv.getContext('2d')!
      g.scale(dpr, dpr)
      const css = (n: string) => {
        const p = document.createElement('span')
        p.style.color = `var(${n})`
        document.body.appendChild(p)
        const v = getComputedStyle(p).color
        p.remove()
        return v
      }
      const ink = css('--ink')
      const line = css('--line')
      const muted = css('--muted')
      const hot = css('--hot')
      const pad = { l: 34, r: 8, t: 22, b: 8 }
      const iw = W - pad.l - pad.r
      const ih = H - pad.t - pad.b
      const x = (t: number) => pad.l + (t / total) * iw
      const y = (c: number) => pad.t + ih / 2 - (Math.max(-50, Math.min(50, c)) / 50) * (ih / 2)
      g.clearRect(0, 0, W, H)
      // in-tune band
      g.fillStyle = '#90e39a55'
      g.fillRect(pad.l, y(10), iw, y(-10) - y(10))
      g.strokeStyle = line
      g.lineWidth = 1
      g.font = '12px Nunito, sans-serif'
      g.fillStyle = muted
      for (const c of [-50, -25, 0, 25, 50]) {
        g.beginPath()
        g.moveTo(pad.l, y(c))
        g.lineTo(W - pad.r, y(c))
        g.stroke()
        g.fillText((c > 0 ? '+' : '') + c, 2, y(c) + 4)
      }
      for (let b = 0; b <= BARS; b++) {
        g.strokeStyle = b % 4 === 0 ? muted : line
        g.beginPath()
        g.moveTo(x(b * beats * beatDur), pad.t)
        g.lineTo(x(b * beats * beatDur), H - pad.b)
        g.stroke()
        if (b < BARS) g.fillText(String(b + 1), x(b * beats * beatDur) + 4, 14)
      }
      // samples: dots, colored by how far off; note names where the note changes
      let lastNote: number | null = null
      let lastLabelX = -99
      for (const s of samples) {
        if (s.midi === null) continue
        const near = Math.round(s.midi * grid) / grid
        const c = (s.midi - near) * 100
        g.fillStyle = Math.abs(c) <= 10 ? '#3f9a4c' : Math.abs(c) <= 25 ? '#c9a227' : hot
        g.fillRect(x(s.t) - 1.5, y(c) - 1.5, 3, 3)
        if (near !== lastNote && x(s.t) - lastLabelX > 26) {
          g.fillStyle = ink
          g.fillText(midiName(near - inst.transpose).replace(/-?\d+$/, ''), x(s.t) + 2, H - pad.b - 4)
          lastLabelX = x(s.t)
        }
        lastNote = near
      }
      if (playT >= 0) {
        g.fillStyle = hot
        g.fillRect(x(playT) - 1, pad.t, 2, ih)
      }
      if (!samples.length) {
        g.fillStyle = muted
        g.font = '15px Nunito, sans-serif'
        g.fillText('Your intonation shows up here after the take.', pad.l + 12, pad.t + ih / 2 - 8)
      }
    }
    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(cv)
    return () => ro.disconnect()
  }, [samples, playT, total, beats, beatDur, grid, inst.transpose])

  const busy = phase === 'countin' || phase === 'recording'

  return (
    <main className="fish">
      <section className="band fish-head">
        <button className="back" onClick={onBack}>
          ‹ Back to scales
        </button>
        <h1>Catcha later Tuner Fish!</h1>
        <p>Play 8 bars without looking at a tuner. Then watch your intonation on the playback.</p>
      </section>

      <section className="band fish-body">
        <div className="fish-controls">
          <div className="bpm">
            <button className="round" onClick={() => setBpm(Math.max(30, bpm - 2))} aria-label="Slower" disabled={busy}>
              −
            </button>
            <output>
              <strong>{bpm}</strong> bpm
            </output>
            <button className="round" onClick={() => setBpm(Math.min(240, bpm + 2))} aria-label="Faster" disabled={busy}>
              +
            </button>
          </div>
          <input type="range" min={30} max={240} value={bpm} onChange={(e) => setBpm(+e.target.value)} disabled={busy} aria-label="Tempo" />
          <div className="row">
            <label>
              Beats per bar
              <select value={beats} onChange={(e) => setBeats(+e.target.value)} disabled={busy}>
                {[2, 3, 4, 5, 6].map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </label>
            <label className="switch small">
              <input type="checkbox" checked={clickRec} onChange={(e) => setClickRec(e.target.checked)} disabled={busy} />
              <span>Click while recording (use headphones)</span>
            </label>
            <label className="switch small">
              <input type="checkbox" checked={clickPlay} onChange={(e) => setClickPlay(e.target.checked)} />
              <span>Click on playback</span>
            </label>
          </div>
          <div className="row">
            {busy || phase === 'playing' ? (
              <button className="primary big" onClick={stopAll}>
                Stop
              </button>
            ) : (
              <button className="primary big" onClick={go}>
                {samples.length ? 'Go again' : 'Go'}
              </button>
            )}
            {phase === 'review' && buffer.current && <button onClick={() => play()}>Play back again</button>}
          </div>
          {err && <p className="note">{err}</p>}
        </div>

        <div className={'fish-stage' + (busy ? ' busy' : '')} aria-live="polite">
          {phase === 'countin' && (
            <>
              <span className="muted">Count-in</span>
              <strong className="huge">{pos.beat + 1}</strong>
            </>
          )}
          {phase === 'recording' && (
            <>
              <span className="rec-dot" aria-hidden /> <span className="muted">Recording · no peeking</span>
              <strong className="huge">
                Bar {pos.bar + 1} <small>of {BARS}</small>
              </strong>
              <div className="beats" aria-hidden>
                {Array.from({ length: beats }, (_, i) => (
                  <span key={i} className={i === pos.beat ? 'lit' : ''} />
                ))}
              </div>
            </>
          )}
          {(phase === 'review' || phase === 'playing' || phase === 'idle') && (
            <div className={'tuner' + (at && Math.abs(at.cents) <= 10 ? ' good' : '')}>
              <div className="needle-track" aria-hidden>
                <span className="zero" />
                <span className="needle" style={{ left: `${50 + Math.max(-50, Math.min(50, at?.cents ?? 0))}%` }} />
              </div>
              <div className="readout">
                {at ? (
                  <>
                    <strong>{midiName(at.midi - inst.transpose)}</strong>
                    <span>
                      {at.cents > 0 ? '+' : ''}
                      {at.cents} cents · written for {inst.name.split(' (')[0]}
                    </span>
                  </>
                ) : (
                  <span className="muted">
                    {phase === 'playing' ? '…' : samples.length ? 'Play it back to see the needle move.' : 'Press Go. You get one bar of count-in.'}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="band fish-graph">
        <div className="fish-summary">
          <h2>Intonation</h2>
          {devs.length > 0 && (
            <p>
              <strong>{Math.round(inTune)}%</strong> of the take within ±10 cents · on average{' '}
              <strong>
                {Math.abs(avg) < 2 ? 'centered' : `${Math.abs(Math.round(avg))} cents ${avg > 0 ? 'sharp' : 'flat'}`}
              </strong>
            </p>
          )}
        </div>
        <div className="graph-box">
          <canvas ref={graph} aria-label="Intonation over the 8 bars: cents sharp or flat over time" />
        </div>
        <p className="muted small">Green is within 10 cents, gold within 25, rose further off. Note names are written pitch.</p>
      </section>
    </main>
  )
}
