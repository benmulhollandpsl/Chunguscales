import { describe, expect, it } from "vitest";
import { buildExercise, flatNotes, INSTRUMENTS } from "../exercises";
import { getScale, withQuarterTones } from "../scales";
import { toMusicXml } from "../musicxml";

const horn = INSTRUMENTS.find((i) => i.id === "horn")!;

describe("MusicXML export", () => {
  it("writes every note, the horn transposition and a final barline", () => {
    const ex = buildExercise(getScale(2741), "ladderDown", 0, horn);
    const xml = toMusicXml(ex, horn, "C Major");
    const pitched = (xml.match(/<pitch>/g) ?? []).length;
    expect(pitched).toBe(flatNotes(ex).length);
    expect(xml).toContain(
      "<transpose><diatonic>-4</diatonic><chromatic>-7</chromatic></transpose>",
    );
    expect(xml).toContain("<bar-style>light-heavy</bar-style>");
    expect(xml.startsWith("<?xml")).toBe(true);
  });
  it("keeps quarter tones", () => {
    const rast = withQuarterTones(getScale(2741), [0, 0, -0.5, 0, 0, 0, -0.5]);
    const xml = toMusicXml(buildExercise(rast, "scale", 0, horn), horn, "Rast");
    expect(xml).toContain("<alter>-0.5</alter>");
    expect(xml).toContain("quarter-flat");
  });
  it("writes the clef picked in Settings", () => {
    const ex = buildExercise(getScale(2741), "scale", 0, horn);
    expect(toMusicXml(ex, horn, "C")).toContain("<clef><sign>G</sign><line>2</line></clef>");
    expect(toMusicXml(ex, { ...horn, clef: "alto" }, "C")).toContain("<clef><sign>C</sign><line>3</line></clef>");
    expect(toMusicXml(ex, { ...horn, clef: "tenor" }, "C")).toContain("<clef><sign>C</sign><line>4</line></clef>");
  });
});

describe('zip for the preview', () => {
  it('stores the file with a correct header and size', async () => {
    const { zipOne } = await import('../save')
    const z = zipOne('a.musicxml', '<x/>')
    expect(new DataView(z.buffer).getUint32(0, true)).toBe(0x04034b50)
    expect(z.length).toBe(30 + 10 + 4 + 46 + 10 + 22)
  })
})
