// Spelling: choose a letter name for every note so that a scale reads cleanly
// (one letter per degree for 7-note scales, as few accidentals as possible).

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const NAT = [0, 2, 4, 5, 7, 9, 11]

export type Spelling = { letter: number; alter: number } // letter 0..6 (C..B), alter -2..2 in steps of 0.5 (quarter tones)
export type Note = { midi: number; sp: Spelling }

const ACC_COST = [0, 1, 6]

/** Spell the scale degrees (semitones above the tonic) for one tonic spelling. */
const spellFrom = (pcs: number[], tonic: Spelling): { cost: number; out: Spelling[] } => {
  const tonicPc = (NAT[tonic.letter] + tonic.alter + 12) % 12
  const n = pcs.length
  // dp[i][c]: c = letters climbed from the tonic letter (0..6)
  const INF = 1e9
  const dp: number[][] = Array.from({ length: n }, () => Array(7).fill(INF))
  const from: number[][] = Array.from({ length: n }, () => Array(7).fill(-1))
  const alt: number[][] = Array.from({ length: n }, () => Array(7).fill(0))
  dp[0][0] = Math.abs(tonic.alter)
  alt[0][0] = tonic.alter
  for (let i = 1; i < n; i++) {
    const target = (tonicPc + pcs[i]) % 12
    for (let c = 0; c < 7; c++) {
      const letter = (tonic.letter + c) % 7
      const a = ((target - NAT[letter] + 18) % 12) - 6
      if (Math.abs(a) > 2) continue
      for (let d = 0; d <= 3 && d <= c; d++) {
        const prev = dp[i - 1][c - d]
        if (prev >= INF) continue
        // Reusing a letter is fine only when the scale has more than 7 notes.
        const reuse = d === 0 ? (n > 7 ? 1 : 4) : 0
        // Prefer letter steps that match the interval (a 3rd should look like a 3rd).
        const interval = pcs[i] - pcs[i - 1]
        const leap = (d === 3 ? 3 : 0) + 0.3 * Math.abs(d - Math.round((interval * 7) / 12))
        const cost = prev + ACC_COST[Math.abs(a)] + reuse + leap
        if (cost < dp[i][c]) {
          dp[i][c] = cost
          from[i][c] = c - d
          alt[i][c] = a
        }
      }
    }
  }
  let c = 0
  for (let k = 1; k < 7; k++) if (dp[n - 1][k] < dp[n - 1][c]) c = k
  if (n === 1) c = 0
  const cost = dp[n - 1][c]
  const out: Spelling[] = []
  for (let i = n - 1; i >= 0; i--) {
    out[i] = { letter: (tonic.letter + c) % 7, alter: alt[i][c] }
    c = from[i][c]
  }
  return { cost, out }
}

// Candidate tonic spellings for each pitch class, in order of preference.
const TONICS: Spelling[][] = [
  [{ letter: 0, alter: 0 }],
  [{ letter: 1, alter: -1 }, { letter: 0, alter: 1 }],
  [{ letter: 1, alter: 0 }],
  [{ letter: 2, alter: -1 }, { letter: 1, alter: 1 }],
  [{ letter: 2, alter: 0 }],
  [{ letter: 3, alter: 0 }],
  [{ letter: 3, alter: 1 }, { letter: 4, alter: -1 }],
  [{ letter: 4, alter: 0 }],
  [{ letter: 5, alter: -1 }, { letter: 4, alter: 1 }],
  [{ letter: 5, alter: 0 }],
  [{ letter: 6, alter: -1 }, { letter: 5, alter: 1 }],
  [{ letter: 6, alter: 0 }],
]

const cache = new Map<string, Spelling[]>()

/** Spellings of each scale degree for a scale built on tonic pitch class `tonicPc`. */
export const spellScale = (pcs: number[], tonicPc: number): Spelling[] => {
  const key = pcs.join(',') + '@' + tonicPc
  const hit = cache.get(key)
  if (hit) return hit
  let best: { cost: number; out: Spelling[] } | null = null
  for (const t of TONICS[((tonicPc % 12) + 12) % 12]) {
    const r = spellFrom(pcs, t)
    if (!best || r.cost < best.cost - 0.5) best = r
  }
  cache.set(key, best!.out)
  return best!.out
}

const ACC_TEXT: Record<string, string> = { '-2': '𝄫', '-1.5': '¾♭', '-1': '♭', '-0.5': '¼♭', '0': '', '0.5': '¼♯', '1': '♯', '1.5': '¾♯', '2': '𝄪' }
const ACC_VEX: Record<string, string> = { '-2': 'bb', '-1.5': 'db', '-1': 'b', '-0.5': 'd', '0': 'n', '0.5': '+', '1': '#', '1.5': '++', '2': '##' }
const ACC_LILY: Record<string, string> = { '-2': 'eses', '-1.5': 'eseh', '-1': 'es', '-0.5': 'eh', '0': '', '0.5': 'ih', '1': 'is', '1.5': 'isih', '2': 'isis' }
export const accidental = (a: number) => ACC_TEXT[String(a)] ?? ''
/** VexFlow accidental code ('n' for natural). */
export const vexAccidental = (a: number) => ACC_VEX[String(a)] ?? 'n'
export const spName = (s: Spelling) => LETTERS[s.letter] + accidental(s.alter)
export const pcName = (pc: number) => spName(TONICS[((pc % 12) + 12) % 12][0])

export const octaveOf = (n: Note) => Math.floor((n.midi - n.sp.alter) / 12) - 1

/** VexFlow key string for staff position only (accidentals are added separately), e.g. "c/4". */
export const vexKey = (n: Note) => LETTERS[n.sp.letter].toLowerCase() + '/' + octaveOf(n)

/** LilyPond pitch, absolute mode: c' is middle C. */
export const lilyPitch = (n: Note) => {
  const l = LETTERS[n.sp.letter].toLowerCase()
  const acc = ACC_LILY[String(n.sp.alter)] ?? ''
  const o = octaveOf(n) - 3
  return l + acc + (o > 0 ? "'".repeat(o) : ','.repeat(-o))
}

/** Plain text name with octave, e.g. "F♯4". */
export const noteName = (n: Note) => spName(n.sp) + octaveOf(n)

const SHARP_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
export const midiName = (m: number) => {
  const r = Math.round(m * 2) / 2
  const base = Math.floor(r)
  const q = r - base ? '¼♯' : ''
  const name = SHARP_NAMES[((base % 12) + 12) % 12]
  return name + q + (Math.floor(base / 12) - 1)
}
