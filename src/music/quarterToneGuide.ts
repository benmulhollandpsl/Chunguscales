// How to find quarter tones on each kind of horn. General technique only: specific
// fingering charts vary by instrument and player and should be checked with a
// tuner before they go in the book.

export const GENERAL_RULE =
  'Pick the nearest fingering above the quarter tone and bend down to it. Bending down is easier and steadier than bending up on every wind instrument. Hold the tuner’s needle on the target cents shown for each note.'

export const GUIDE: Record<string, { title: string; tips: string[] }> = {
  sax: {
    title: 'Saxophone',
    tips: [
      'Lip down: drop the jaw slightly and open the throat. Most players can bend a note down 50 cents in the middle register.',
      'Alternate fingerings: closing an extra key below the sounding note (for example a right-hand key or the low B♭/B/C♯ keys) lowers the pitch. Venting a side key raises it.',
      'Half-holing the left-hand pearl keys gives quarter tones in the upper register.',
      'Palm-key notes bend more easily than low notes; lean on the tuner below written D4.',
    ],
  },
  clarinet: {
    title: 'Clarinet',
    tips: [
      'Half-hole the open tone holes, or roll a finger off the edge of a hole, to raise a note by about a quarter tone.',
      'Adding a ring key or sliver key below the sounding note lowers it.',
      'Lip down for small adjustments; the clarinet bends less than the sax, so prefer fingerings.',
    ],
  },
  trumpet: {
    title: 'Trumpet',
    tips: [
      'Alternate valve combinations: 1-3 and 1-2-3 run sharp, 1-2 runs slightly flat compared with 3. Choosing between them gets you part of the way.',
      'Kick the first-valve slide out or pull the third slide for flat quarter tones on low notes.',
      'Half-valving (pressing a valve partway) bends a note but changes its tone; use it for colour, the slides for pitch.',
      'Lip down for the rest.',
    ],
  },
  horn: {
    title: 'Horn',
    tips: [
      'Hand first: close the right hand further into the bell to lower a note, open it to raise it. In the middle register a quarter tone is within the hand\u2019s reach without changing the sound much.',
      'Use the natural partials that already sit between the keys. The 11th partial of any fingering is close to a quarter tone between its 4th and sharp 4th (on the open F horn, between written F5 and F\u266f5). The 13th is close to a quarter tone flat of its 6th (written A5 on open F). The 7th is about a sixth of a tone flat.',
      'Change sides on a double horn: the same note on the F side and the B\u266d side (thumb) sits at slightly different pitches with some fingerings, and the side that already leans the right way needs less hand.',
      'Pull the slide of the valve you are using, or the F or B\u266d main tuning slide, for a quarter tone you hold for a long time.',
      'Lip last: bend down from the fingering above, then let the hand settle it.',
    ],
  },
  trombone: {
    title: 'Trombone',
    tips: [
      'Quarter tones sit halfway between two slide positions: about 4 cm (1.5 in) per quarter tone in first position, a little more further out.',
      'Use alternate positions to stay near the slide you are already in.',
    ],
  },
}

export const guideFor = (instrumentId: string) => {
  if (['alto', 'tenor', 'soprano', 'bari'].includes(instrumentId)) return GUIDE.sax
  if (instrumentId === 'clarinet') return GUIDE.clarinet
  if (instrumentId === 'trumpet') return GUIDE.trumpet
  if (instrumentId === 'horn') return GUIDE.horn
  if (instrumentId === 'trombone') return GUIDE.trombone
  return null
}
