# Chunguscales

Every scale we can generate, in every key, laid out for horn players. Inspired by
[WolframTones](https://tones.wolfram.com/generate): each scale is a numbered rule of
12 cells that grows into exercises.

## What's in it

- **The catalog**: every scale whose largest gap is a major third or less (1,490 of
  them), filterable by note count, named scales, and "no chromatic clusters".
- **Scale numbers**: add 2ⁿ for each note n semitones above the tonic. Major is 2741.
  Tap any cell to add or remove a note and get a new scale.
- **Exercises**, written for your instrument's transposition and comfortable range:
  - Scale (one or two octaves)
  - Ladder: up one key, step down (half step, whole step, 3rds, 4th, 5th) into the
    next key and come down, and so on through every key. Also the reverse.
  - Arpeggio in thirds (every other scale note over two octaves)
  - Chord arpeggios (1-3-5-7 on every degree, alternating up and down)
- **Playback** with an optional click, a **metronome** (tap tempo, subdivisions) and a
  **tuner** (microphone, A4 calibration, reference tones).
- **Advanced mode**: quarter-tone scales (maqam presets or any degree ±¼ tone),
  quarter-tone notation, tuner targets in cents, and how to play quarter tones on
  sax, clarinet, trumpet, horn and trombone.
- **Download MusicXML**: the current exercise as a MusicXML file (written pitch, quarter tones kept) that opens in MuseScore, Sibelius, Dorico or Finale.

## Develop

```sh
npm install
npm run dev        # local dev server
npm test           # music logic tests
npm run build      # static site in dist/
npm run build:single  # one self-contained HTML file in dist-single/
```

Pushing to `main` deploys to GitHub Pages (Settings → Pages → Source: GitHub Actions).

## Code map

- `src/music/scales.ts`: scale numbering, catalog, names, modes, quarter-tone presets
- `src/music/spell.ts`: note spelling (letter names and accidentals)
- `src/music/exercises.ts`: instruments and exercise generators
- `src/audio/engine.ts`: synth, metronome, drone, pitch detection
- `src/components/`: grid, sheet music (VexFlow), metronome, tuner
- `src/config.ts`: app name
