import { useEffect, useRef, useState } from 'react'
import { pitchesOf, type Scale } from '../music/scales'
import { pcName } from '../music/spell'

type Props = {
  scale: Scale
  keyPc: number
  midis: number[]
  tonicFlags: boolean[]
  activeIndex: number
  onToggle: (pc: number) => void
}

// Resolve a CSS colour variable (which may use light-dark()) to a value canvas understands.
const css = (name: string) => {
  const probe = document.createElement('span')
  probe.style.color = `var(${name})`
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const c = getComputedStyle(probe).color
  probe.remove()
  return c
}

/**
 * The scale as a row of 12 cells (its "rule", like a WolframTones rule number)
 * and the exercise grown out of it as a grid of cells: time across, pitch up.
 */
export function RuleGrid({ scale, keyPc, midis, tonicFlags, activeIndex, onToggle }: Props) {
  const roll = useRef<HTMLCanvasElement>(null)
  const [w, setW] = useState(0)

  useEffect(() => {
    const el = roll.current?.parentElement
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const cv = roll.current
    if (!cv || !w || !midis.length) return
    const quarter = midis.some((m) => m % 1 !== 0)
    const res = quarter ? 2 : 1
    const lo = Math.floor(Math.min(...midis)) - 1
    const hi = Math.ceil(Math.max(...midis)) + 1
    const rows = (hi - lo) * res + 1
    const cell = Math.max(5, Math.min(18, Math.floor(w / midis.length)))
    const rowH = Math.max(3, Math.min(cell, Math.floor(240 / rows)))
    const W = Math.max(w, cell * midis.length)
    const H = rows * rowH
    const dpr = window.devicePixelRatio || 1
    cv.width = W * dpr
    cv.height = H * dpr
    cv.style.width = W + 'px'
    cv.style.height = H + 'px'
    const g = cv.getContext('2d')!
    g.scale(dpr, dpr)
    g.clearRect(0, 0, W, H)
    const ink = css('--ink')
    const faint = css('--faint')
    const brass = css('--brass')
    const hot = css('--hot')
    // light bands on the rows that belong to the scale in this key
    const pitches = pitchesOf(scale)
    for (let r = 0; r < rows; r++) {
      const m = hi - r / res
      const rel = (((m - keyPc) % 12) + 12) % 12
      if (pitches.some((p) => Math.abs(p - rel) < 0.01)) {
        g.fillStyle = faint
        g.fillRect(0, r * rowH, W, rowH - 1)
      }
    }
    midis.forEach((m, i) => {
      const r = Math.round((hi - m) * res)
      g.fillStyle = i === activeIndex ? hot : tonicFlags[i] ? brass : ink
      g.fillRect(i * cell, r * rowH, cell - 1, rowH - 1)
    })
    if (activeIndex >= 0) {
      g.fillStyle = hot
      g.globalAlpha = 0.18
      g.fillRect(activeIndex * cell, 0, cell - 1, H)
      g.globalAlpha = 1
      const parent = cv.parentElement!
      const x = activeIndex * cell
      if (x < parent.scrollLeft || x > parent.scrollLeft + parent.clientWidth - 40) parent.scrollLeft = x - 40
    }
  }, [w, midis, tonicFlags, activeIndex, scale, keyPc])

  return (
    <div className="grid-wrap">
      <div className="rule" role="group" aria-label="Scale cells: tap to add or remove a note">
        {Array.from({ length: 12 }, (_, pc) => {
          const on = scale.pcs.includes(pc)
          const q = on ? scale.qt?.[scale.pcs.indexOf(pc)] ?? 0 : 0
          return (
            <button
              key={pc}
              className={'cell' + (on ? ' on' : '') + (pc === 0 ? ' tonic' : '')}
              aria-pressed={on}
              disabled={pc === 0}
              title={pc === 0 ? 'The tonic is always in the scale' : `Toggle ${pcName(keyPc + pc)}`}
              onClick={() => onToggle(pc)}
            >
              <span>{pcName(keyPc + pc)}</span>
              {q !== 0 && <i>{q > 0 ? '+¼' : '−¼'}</i>}
              <b>{on ? 1 : 0}</b>
            </button>
          )
        })}
      </div>
      <div className="roll">
        <canvas ref={roll} aria-label="The exercise as a grid of cells, time left to right, pitch bottom to top" />
      </div>
    </div>
  )
}
