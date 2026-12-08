// Saving a generated file. On the real site a normal download link works.
// Inside the Claude artifact preview, pages can't download directly and may
// only save allow-listed file types, so there the .musicxml goes inside a .zip.

type Downloads = {
  save: (r: {
    filename: string;
    data: string | Blob | ArrayBuffer | ArrayBufferView;
  }) => Promise<unknown>;
};
type ClaudeWin = { claude?: { use?: (name: string) => Promise<unknown> } };

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++)
    c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** A one-file zip (stored, no compression). */
export const zipOne = (name: string, text: string): Uint8Array => {
  const enc = new TextEncoder();
  const nm = enc.encode(name);
  const data = enc.encode(text);
  const crc = crc32(data);
  const local = new Uint8Array(30 + nm.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(4, 20, true);
  lv.setUint16(6, 0x0800, true); // UTF-8 names
  lv.setUint32(14, crc, true);
  lv.setUint32(18, data.length, true);
  lv.setUint32(22, data.length, true);
  lv.setUint16(26, nm.length, true);
  local.set(nm, 30);
  const central = new Uint8Array(46 + nm.length);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(4, 20, true);
  cv.setUint16(6, 20, true);
  cv.setUint16(8, 0x0800, true);
  cv.setUint32(16, crc, true);
  cv.setUint32(20, data.length, true);
  cv.setUint32(24, data.length, true);
  cv.setUint16(28, nm.length, true);
  central.set(nm, 46);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, 1, true);
  ev.setUint16(10, 1, true);
  ev.setUint32(12, central.length, true);
  ev.setUint32(16, local.length + data.length, true);
  const out = new Uint8Array(
    local.length + data.length + central.length + end.length,
  );
  out.set(local, 0);
  out.set(data, local.length);
  out.set(central, local.length + data.length);
  out.set(end, local.length + data.length + central.length);
  return out;
};

let downloadsP: Promise<Downloads | null> | null = null;
const artifactDownloads = (): Promise<Downloads | null> => {
  const use = (window as unknown as ClaudeWin).claude?.use;
  if (!use) return Promise.resolve(null);
  downloadsP ??= Promise.race([
    use("downloads").then(
      (d) => (d as Downloads) ?? null,
      () => null,
    ),
    new Promise<null>((r) => setTimeout(() => r(null), 3000)),
  ]);
  return downloadsP;
};
// start looking early so the click handler doesn't wait
if (typeof window !== "undefined")
  setTimeout(() => void artifactDownloads(), 0);

/** Save text as a file. Returns a short status message for the page. */
export async function saveText(
  filename: string,
  text: string,
  mime: string,
): Promise<string> {
  const dl = await artifactDownloads();
  if (dl) {
    try {
      await dl.save({
        filename: filename.replace(/\.[^.]+$/, "") + ".zip",
        data: zipOne(filename, text),
      });
      return "Saved as a .zip (unzip it, then open the file)";
    } catch (e) {
      const code = (e as { code?: string })?.code;
      return code === "declined"
        ? "Save cancelled"
        : "Saving is not available here";
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "Downloaded";
}
