import { useEffect, useRef, useState } from 'react'
import { Accidental, Annotation, Beam, Formatter, Fraction, Renderer, Stave, StaveNote, Voice } from 'vexflow/bravura'
import type { Exercise } from '../music/exercises'
import { vexAccidental, vexKey } from '../music/spell'

type Props = { exercise: Exercise; clef: 'treble' | 'bass'; activeIndex: number }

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
    const usable = width - margin * 2

    // Lay runs out into lines; a long run is split into chunks that fit.
    type Seg = { notes: Exercise['runs'][number]['notes']; label: string; start: number }
    const segs: Seg[] = []
    let idx = 0
    const maxPer = Math.max(4, Math.floor((usable - clefW - 20) / NOTE_W))
    for (const r of exercise.runs) {
      for (let i = 0; i < r.notes.length; i += maxPer) {
        segs.push({ notes: r.notes.slice(i, i + maxPer), label: i === 0 ? r.label : '', start: idx + i })
      }
      idx += r.notes.length
    }
    const lines: Seg[][] = [[]]
    let x = clefW
    for (const s of segs) {
      const w = s.notes.length * NOTE_W + 22
      if (x + w > usable && lines[lines.length - 1].length) {
        lines.push([])
        x = clefW
      }
      lines[lines.length - 1].push(s)
      x += w
    }
    renderer.resize(width, lines.length * lineH + 20)

    lines.forEach((line, li) => {
      const natural = line.reduce((a, s) => a + s.notes.length * NOTE_W + 22, clefW)
      const stretch = li < lines.length - 1 || natural > usable * 0.8 ? usable / natural : 1
      let sx = margin
      line.forEach((seg, si) => {
        const w = (seg.notes.length * NOTE_W + 22 + (si === 0 ? clefW : 0)) * stretch
        const stave = new Stave(sx, 20 + li * lineH, w)
        if (si === 0) stave.addClef(clef)
        stave.setContext(ctx).draw()
        // Accidentals: shown on every altered note; a natural is shown when the
        // same letter and octave was altered earlier in this segment.
        const seen = new Map<string, number>()
        const notes = seg.notes.map((n, i) => {
          const key = vexKey(n)
          const sn = new StaveNote({ clef, keys: [key], duration: '8' })
          const prev = seen.get(key)
          if (n.sp.alter !== 0 || (prev !== undefined && prev !== 0)) {
            sn.addModifier(new Accidental(vexAccidental(n.sp.alter)), 0)
          }
          seen.set(key, n.sp.alter)
          if (i === 0 && seg.label) {
            const a = new Annotation(seg.label)
            a.setFont('Archivo, sans-serif', 12, 'bold')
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
  }, [exercise, clef, width, fontsReady])

  useEffect(() => {
    noteEls.current.forEach((el, i) => el?.classList.toggle('playing', i === activeIndex))
  }, [activeIndex, exercise])

  return <div className="sheet" ref={box} aria-label={`Sheet music: ${exercise.title}`} />
}
