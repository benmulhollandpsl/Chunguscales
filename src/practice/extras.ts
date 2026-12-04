// Everything else the ☰ menu keeps in this browser: today's routine, best
// tempos, session notes, plus coverage-based suggestions.

import { useEffect, useState } from 'react'
import { ALL_SCALES, NAMES } from '../music/scales'
import { byScale, today, type Entry } from './log'

export const STORE_KEYS = {
  routine: 'chunguscales:routine:v1',
  tempos: 'chunguscales:tempos:v1',
  notes: 'chunguscales:notes:v1',
  routineItems: 'chunguscales:routine-items:v1',
} as const

const read = <T,>(key: string, d: T): T => {
  try {
    const v = localStorage.getItem(key)
    return v === null ? d : (JSON.parse(v) as T)
  } catch {
    return d
  }
}

/** useState backed by localStorage. */
export function usePersisted<T>(key: string, d: T) {
  const [v, setV] = useState<T>(() => read(key, d))
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v))
    } catch {
      /* storage unavailable */
    }
  }, [key, v])
  return [v, setV] as const
}

// ---- Today's routine -------------------------------------------------------

export type RoutineItem = { id: string; label: string; kind?: string }

export const DEFAULT_ROUTINE: RoutineItem[] = [
  { id: 'long', label: 'Long tones (tuner + drone)' },
  { id: 'slurs', label: 'Lip slurs', kind: 'slurs' },
  { id: 'ladder', label: 'One scale ladder', kind: 'ladderDown' },
  { id: 'arp', label: 'One arpeggio', kind: 'chords' },
]

/** day -> ids of ticked items */
export type RoutineDone = Record<string, string[]>

// ---- Tempo log -------------------------------------------------------------

export type TempoRecord = { scaleId: number; kind: string; keyPc: number; inst: string; bpm: number; day: string }

export const tempoKey = (r: Pick<TempoRecord, 'scaleId' | 'kind' | 'keyPc' | 'inst'>) =>
  `${r.inst}|${r.scaleId}|${r.kind}|${r.keyPc}`

/** Keep only the best tempo per exercise; returns the new list and whether it was a new best. */
export const recordTempo = (list: TempoRecord[], r: Omit<TempoRecord, 'day'>): [TempoRecord[], boolean] => {
  const k = tempoKey(r)
  const i = list.findIndex((x) => tempoKey(x) === k)
  if (i >= 0 && list[i].bpm >= r.bpm) return [list, false]
  const rec = { ...r, day: today() }
  return [i >= 0 ? list.map((x, j) => (j === i ? rec : x)) : [...list, rec], true]
}

// ---- Notes -----------------------------------------------------------------

export type Note = { day: string; time: string; text: string }

// ---- Suggestions -----------------------------------------------------------

/**
 * What to work on next: a named scale never practised (smaller and more common
 * first), else the named scale practised longest ago; and the key of that scale
 * played least.
 */
export const suggestNext = (log: Entry[], avoid?: number): { scaleId: number; keyPc: number } => {
  const stats = byScale(log)
  const named = ALL_SCALES.filter((s) => s.name && s.id !== avoid)
  // Names are listed most common first (major and its modes, melodic minor...).
  const order = [...NAMES.keys()]
  const fresh = named.filter((s) => !stats.has(s.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
  const pick =
    fresh[0] ?? named.slice().sort((a, b) => (stats.get(a.id)?.last ?? '').localeCompare(stats.get(b.id)?.last ?? ''))[0]
  const keys = stats.get(pick.id)?.keys ?? new Set<number>()
  const counts = Array.from({ length: 12 }, (_, k) => log.filter((e) => e.scaleId === pick.id && e.keyPc === k).length)
  let keyPc = Array.from({ length: 12 }, (_, k) => k).find((k) => !keys.has(k)) ?? -1
  if (keyPc < 0) keyPc = counts.indexOf(Math.min(...counts))
  return { scaleId: pick.id, keyPc }
}
