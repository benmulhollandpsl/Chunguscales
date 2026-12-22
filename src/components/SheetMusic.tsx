import { useEffect, useRef, useState } from 'react'
import { Accidental, Annotation, Beam, Formatter, Fraction, Renderer, Stave, StaveNote, Voice } from 'vexflow/bravura'
import type { Clef, Exercise } from '../music/exercises'
import { vexAccidental, vexKey } from '../music/spell'
import { loneLast } from '../music/beaming'

type Props = { exercise: Exercise; clef: Clef; activeIndex: number }

const NOTE_W = 27

/** Engraves an exercise: one stave segment per run, wrapped into lines. */
export function SheetMusic({ exercise, clef, activeIndex }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [fontsReady, setFontsReady] = useState(false)
  const noteEls = useRef<(SVGElement | null)[]>([])

  useEffect(() => {
    // Bravura is embedded in the bundle but loads asynchronously as a FontFace.
    document.fonts.load('30px Bravura').finally(() => setFontsReady(true))
  }, [])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const el = box.current
    if (!el || !width) return
    el.innerHTML = ''
    noteEls.current = []
    const renderer = new Renderer(el, Renderer.Backends.SVG)
    const ctx = renderer.getContext()
    const margin = 8
    const lineH = 130
    const clefW = 46
    // Phones: lay out at least two 8-note bars per line at a slightly tighter
    // spacing, then scale the drawing down to the real width (Ben, 2026-12-11).
    const noteW = width < 560 ? 24 : NOTE_W
    const twoBars = clefW + 2 * (8 * noteW + 22) + margin * 2 + 4
    const layoutW = Math.max(width, twoBars)
    const usable = layoutW - margin * 2

    // Lay runs out into lines; a long run is split into chunks that fit.
    type Seg = { notes: Exercise['runs'][number]['notes']; label?: string; start: number }
    const segs: Seg[] = []
    let idx = 0
    // Whole bars only (8 eighths), so beam groups never break across a wrap.
    const maxPer = Math.max(8, Math.floor((usable - clefW - 20) / noteW / 8) * 8)
    for (const r of exercise.runs) {
      for (let i = 0; i < r.notes.length; i += maxPer) {
        segs.push({ notes: r.notes.slice(i, i + maxPer), label: i === 0 ? r.label : undefined, start: idx + i })
      }
      idx += r.notes.length
    }
    const lines: Seg[][] = [[]]
    let x = clefW
    for (const s of segs) {
      const w = s.notes.length * noteW + 22
      if (x + w > usable && lines[lines.length - 1].length) {
        lines.push([])
        x = clefW
      }
      lines[lines.length - 1].push(s)
      x += w
    }
    const fullH = lines.length * lineH + 20
    renderer.resize(layoutW, fullH)

    lines.forEach((line, li) => {
      const natural = line.reduce((a, s) => a + s.notes.length * noteW + 22, clefW)
      const stretch = li < lines.length - 1 || natural > usable * 0.8 ? usable / natural : 1
      let sx = margin
      line.forEach((seg, si) => {
        const w = (seg.notes.length * noteW + 22 + (si === 0 ? clefW : 0)) * stretch
        const stave = new Stave(sx, 20 + li * lineH, w)
        if (si === 0) stave.addClef(clef)
        stave.setContext(ctx).draw()
        // Accidentals: shown on every altered note; a natural is shown when the
        // same letter and octave was altered earlier in this segment.
        const seen = new Map<string, number>()
        const lone = loneLast(seg.notes.length)
        const notes = seg.notes.map((n, i) => {
          const key = vexKey(n)
          const quarter = lone && i === seg.notes.length - 1
          const sn = new StaveNote({ clef, keys: [key], duration: quarter ? 'q' : '8' })
          const prev = seen.get(key)
          if (n.sp.alter !== 0 || (prev !== undefined && prev !== 0)) {
            sn.addModifier(new Accidental(vexAccidental(n.sp.alter)), 0)
          }
          seen.set(key, n.sp.alter)
          if (i === 0 && seg.label) {
            const a = new Annotation(seg.label)
            a.setFont('Nunito, sans-serif', 13, 'bold')
            a.setVerticalJustification(Annotation.VerticalJustify.TOP)
            sn.addModifier(a, 0)
          }
          return sn
        })
        const voice = new Voice({ numBeats: notes.length, beatValue: 8 }).setMode(Voice.Mode.SOFT)
        voice.addTickables(notes)
        const beams = Beam.generateBeams(notes, { groups: [new Fraction(4, 8)] })
        new Formatter().joinVoices([voice]).formatToStave([voice], stave)
        voice.draw(ctx, stave)
        beams.forEach((b) => b.setContext(ctx).draw())
        notes.forEach((sn, i) => (noteEls.current[seg.start + i] = sn.getSVGElement() ?? null))
        sx += w
      })
    })
    // Always draw into a viewBox that fills the box's width, so the music can
    // never be wider than its card. iPhone Safari grows an embedded page to fit
    // anything too wide, which then kept the sheet from scaling down.
    const svg = el.querySelector('svg')
    if (svg) {
      const h = Math.round((fullH * width) / layoutW)
      svg.setAttribute('viewBox', `0 0 ${layoutW} ${fullH}`)
      svg.setAttribute('width', String(width))
      svg.setAttribute('height', String(h))
      svg.style.width = '100%'
      svg.style.height = 'auto'
    }
    // VexFlow also sizes the container; let it follow the page again.
    el.style.width = ''
    el.style.height = ''
  }, [exercise, clef, width, fontsReady])

  useEffect(() => {
    noteEls.current.forEach((el, i) => el?.classList.toggle('playing', i === activeIndex))
  }, [activeIndex, exercise])

  return <div className="sheet" ref={box} aria-label={`Sheet music: ${exercise.title}`} />
}
