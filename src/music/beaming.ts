// Eighth notes are beamed in groups of four (two beats). A note left alone at
// the end of a group would get a loose flag, so it becomes a quarter note
// instead (Ben, 2026-12-11: "quavers/quarters so we don't have unconnected stems").

/** True when the last of `count` eighths would be alone in its beam group. */
export const loneLast = (count: number) => count % 4 === 1

/** MusicXML <beam> for note `i` of `count` eighths, in groups of four. */
export function beamTag(i: number, count: number): string {
  if (loneLast(count) && i === count - 1) return ''
  const start = i - (i % 4)
  const end = Math.min(start + 4, count) - 1
  if (end === start) return ''
  const kind = i === start ? 'begin' : i === end ? 'end' : 'continue'
  return `<beam number="1">${kind}</beam>`
}
