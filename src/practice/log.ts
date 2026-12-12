// Practice log, kept in this browser (localStorage). One record per day per
// (scale, quarter tones, exercise, key, instrument), with active seconds.
// "Active" means the page is visible and the player touched it, or sound was
// playing, in the last minute. A database later would only sync these records.

import { useEffect, useRef, useState } from 'react'

export type Entry = {
  day: string // local date, YYYY-MM-DD
  scaleId: number
  qt?: string // quarter-tone offsets joined, when used
  kind: string
  keyPc: number
  inst: string
  seconds: number
  plays: number
  /** times the player checked this off with the "Did it!" button */
  done?: number
}

const KEY = 'chunguscales:log:v1'
const TICK = 5 // seconds
const IDLE = 60 // seconds without interaction before time stops counting

export const today = (d = new Date()) => {
  const z = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

export const loadLog = (): Entry[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

const saveLog = (log: Entry[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(log))
  } catch {
    /* storage full or unavailable */
  }
}

export type Current = Omit<Entry, 'day' | 'seconds' | 'plays' | 'done'>

const sameItem = (e: Entry, c: Current, day: string) =>
  e.day === day && e.scaleId === c.scaleId && (e.qt ?? '') === (c.qt ?? '') && e.kind === c.kind && e.keyPc === c.keyPc && e.inst === c.inst

const bump = (log: Entry[], c: Current, seconds: number, plays: number, done = 0): Entry[] => {
  const day = today()
  const i = log.findIndex((e) => sameItem(e, c, day))
  if (i < 0) return [...log, { ...c, day, seconds, plays, ...(done ? { done } : {}) }]
  const next = [...log]
  const e = next[i]
  next[i] = { ...e, seconds: e.seconds + seconds, plays: e.plays + plays, ...(done || e.done ? { done: (e.done ?? 0) + done } : {}) }
  return next
}

/** How many times this exact item (scale, key, exercise, instrument) was checked off, on any day. */
export const doneCount = (log: Entry[], c: Current) =>
  log.reduce(
    (n, e) =>
      e.scaleId === c.scaleId && (e.qt ?? '') === (c.qt ?? '') && e.kind === c.kind && e.keyPc === c.keyPc && e.inst === c.inst
        ? n + (e.done ?? 0)
        : n,
    0,
  )

/** Ben's labels: the first check-off, the next few, and a favorite. */
export const LOVE_AT = 5
export const didItLabel = (count: number) => (count === 0 ? 'Did it!' : count < LOVE_AT ? 'Did it again' : 'Love this one')

/**
 * Tracks active practice time on the current selection.
 * `sounding` is true while playback, the metronome or the tuner is running.
 */
export function usePracticeLog(current: Current, sounding: boolean) {
  const [log, setLog] = useState<Entry[]>(loadLog)
  const lastTouch = useRef(Date.now())
  const cur = useRef(current)
  cur.current = current
  const sound = useRef(sounding)
  sound.current = sounding

  useEffect(() => {
    const touch = () => (lastTouch.current = Date.now())
    const evs = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }))
    const id = window.setInterval(() => {
      const active =
        document.visibilityState === 'visible' && (sound.current || Date.now() - lastTouch.current < IDLE * 1000)
      if (!active) return
      // Re-read storage each tick so two open tabs don't overwrite each other.
      const n = bump(loadLog(), cur.current, TICK, 0)
      saveLog(n)
      setLog(n)
    }, TICK * 1000)
    return () => {
      clearInterval(id)
      evs.forEach((e) => window.removeEventListener(e, touch))
    }
  }, [])

  const countPlay = () => {
    const n = bump(loadLog(), cur.current, 0, 1)
    saveLog(n)
    setLog(n)
  }

  const markDone = () => {
    const n = bump(loadLog(), cur.current, 0, 0, 1)
    saveLog(n)
    setLog(n)
  }

  const clear = () => {
    saveLog([])
    setLog([])
  }

  const importJson = (text: string): boolean => {
    try {
      const v = JSON.parse(text)
      if (!Array.isArray(v) || !v.every((e) => typeof e.day === 'string' && typeof e.scaleId === 'number')) return false
      saveLog(v)
      setLog(v)
      return true
    } catch {
      return false
    }
  }

  return { log, countPlay, markDone, clear, importJson }
}

/** Seconds per day. */
export const byDay = (log: Entry[]) => {
  const m = new Map<string, number>()
  for (const e of log) m.set(e.day, (m.get(e.day) ?? 0) + e.seconds)
  return m
}

export type ScaleStat = { scaleId: number; seconds: number; last: string; keys: Set<number>; kinds: Set<string> }

export const byScale = (log: Entry[]) => {
  const m = new Map<number, ScaleStat>()
  for (const e of log) {
    const s = m.get(e.scaleId) ?? { scaleId: e.scaleId, seconds: 0, last: '', keys: new Set(), kinds: new Set() }
    s.seconds += e.seconds
    if (e.day > s.last) s.last = e.day
    s.keys.add(e.keyPc)
    s.kinds.add(e.kind)
    m.set(e.scaleId, s)
  }
  return m
}

export const fmtMinutes = (sec: number) => {
  if (sec > 0 && sec < 30) return '<1 min'
  const m = Math.round(sec / 60)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}
