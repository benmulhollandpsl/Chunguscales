// MusicXML export, so an exercise opens in MuseScore, Sibelius, Dorico or Finale.
// Notes are written pitch for the chosen instrument, as eighth notes in 4/4,
// with each run starting a new bar. Quarter-tone alters (±0.5, ±1.5) are kept.

import type { Exercise, Instrument } from "./exercises";
import { LETTERS, octaveOf, type Note } from "./spell";
import { beamTag, loneLast } from "./beaming";

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const ACC: Record<string, string> = {
  "-2": "flat-flat",
  "-1.5": "three-quarters-flat",
  "-1": "flat",
  "-0.5": "quarter-flat",
  "0": "natural",
  "0.5": "quarter-sharp",
  "1": "sharp",
  "1.5": "three-quarters-sharp",
  "2": "double-sharp",
};

// diatonic steps for the sounding-minus-written intervals our instruments use
const DIATONIC: Record<number, number> = { 0: 0, [-2]: -1, [-7]: -4, [-9]: -5 };

const transposeXml = (chromatic: number) => {
  if (!chromatic) return "";
  let oct = 0;
  let c = chromatic;
  while (c <= -12) {
    c += 12;
    oct -= 1;
  }
  const d = DIATONIC[c] ?? Math.round((c * 7) / 12);
  return `<transpose><diatonic>${d}</diatonic><chromatic>${c}</chromatic>${oct ? `<octave-change>${oct}</octave-change>` : ""}</transpose>`;
};

const PER_BAR = 8; // eighth notes in a 4/4 bar

export function toMusicXml(
  ex: Exercise,
  inst: Instrument,
  title: string,
): string {
  const clef = {
    treble: "<sign>G</sign><line>2</line>",
    bass: "<sign>F</sign><line>4</line>",
    alto: "<sign>C</sign><line>3</line>",
    tenor: "<sign>C</sign><line>4</line>",
  }[inst.clef];
  const bars: string[] = [];
  let first = true;
  for (const run of ex.runs) {
    for (let start = 0; start < run.notes.length; start += PER_BAR) {
      const chunk = run.notes.slice(start, start + PER_BAR);
      const shown = new Map<string, number>(); // accidentals already shown in this bar
      let body = "";
      if (first) {
        body += `<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef>${clef}</clef>${transposeXml(inst.transpose)}</attributes>`;
        first = false;
      }
      if (start === 0 && run.label)
        body += `<direction placement="above"><direction-type><words>${esc(run.label)}</words></direction-type></direction>`;
      chunk.forEach((n: Note, i) => {
        const step = LETTERS[n.sp.letter];
        const oct = octaveOf(n);
        const key = step + oct;
        const prev = shown.get(key) ?? 0;
        const acc =
          n.sp.alter !== prev
            ? `<accidental>${ACC[String(n.sp.alter)]}</accidental>`
            : "";
        shown.set(key, n.sp.alter);
        const beam = beamTag(i, chunk.length);
        const quarter = loneLast(chunk.length) && i === chunk.length - 1;
        body += `<note><pitch><step>${step}</step>${n.sp.alter ? `<alter>${n.sp.alter}</alter>` : ""}<octave>${oct}</octave></pitch><duration>${quarter ? 2 : 1}</duration><type>${quarter ? "quarter" : "eighth"}</type>${acc}${beam}</note>`;
      });
      const used = chunk.length + (loneLast(chunk.length) ? 1 : 0);
      for (let r = used; r < PER_BAR; r++)
        body += "<note><rest/><duration>1</duration><type>eighth</type></note>";
      bars.push(body);
    }
  }
  const measures = bars
    .map(
      (b, i) =>
        `<measure number="${i + 1}">${b}${i === bars.length - 1 ? '<barline location="right"><bar-style>light-heavy</bar-style></barline>' : ""}</measure>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
<work><work-title>${esc(title)}</work-title></work>
<identification><creator type="composer">Chunguscales</creator><encoding><software>Chunguscales</software></encoding></identification>
<part-list><score-part id="P1"><part-name>${esc(inst.name)}</part-name></score-part></part-list>
<part id="P1">
${measures}
</part>
</score-partwise>
`;
}
