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
});
