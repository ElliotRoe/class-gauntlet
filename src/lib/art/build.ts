/**
 * Exports every pixel sprite in Class Gauntlet (<mode>/<group>/*.sprite.json,
 * cosprite's `cosprite/sprite@1` format; see README.md) as sprite sheets the
 * game shows: one horizontal strip of frames per sprite in sheets/, plus
 * sheets.json (sizes, frame durations, tags, pivots, mode and group). Sprite
 * names are unique across every mode, so sheets/ is one flat folder.
 *
 * Team colours are a palette swap: sprites are drawn in the Blue (azure) tones,
 * and a sprite that uses them gets one sheet per Team colour
 * (`<name>-<colour>.png`) with those three palette entries swapped for the
 * Team's tones. Anything else gets one `<name>.png`.
 *
 *   bun src/lib/art/build.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { teamTones } from './tones';

type Sprite = {
  format: string;
  width: number;
  height: number;
  encoding: 'indexed' | 'rgba';
  palette: string[];
  layers: { id: string; visible: boolean; opacity: number }[];
  frames: { duration: number }[];
  tags?: { name: string; from: number; to: number }[];
  pivot?: { x: number; y: number };
  cels: Record<string, (string[] | null)[]>;
};

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** Folders that hold sprites: one per Game Mode, plus shared and brand art. Anything else in a mode folder called `tools` is skipped. */
const MODES = ['brand', 'shared', 'champion', 'classic', 'peril', 'castles'];
const SHEETS = path.join(HERE, 'sheets');

/** RRGGBB or RRGGBBAA (with or without #) as [r, g, b, a]. */
const rgba = (hex: string): [number, number, number, number] => {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length >= 8 ? parseInt(h.slice(6, 8), 16) : 255];
};

/** Every frame side by side, layers composited bottom to top. */
function sheet(doc: Sprite, palette: string[]) {
  const { width: w, height: h } = doc;
  const W = w * doc.frames.length;
  const px = new Uint8Array(W * h * 4);
  const colours = palette.map(rgba);
  doc.frames.forEach((_, f) => {
    for (const layer of doc.layers) {
      const cel = layer.visible ? doc.cels[layer.id]?.[f] : null;
      if (!cel) continue;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const [r, g, b, a0] = doc.encoding === 'rgba' ? rgba(cel[y].slice(x * 8, x * 8 + 8)) : (colours[parseInt(cel[y].slice(x * 2, x * 2 + 2), 16)] ?? [0, 0, 0, 0]);
          const a = (a0 / 255) * layer.opacity;
          if (a <= 0) continue;
          const i = (y * W + f * w + x) * 4;
          const under = px[i + 3] / 255;
          const out = a + under * (1 - a);
          px[i] = Math.round((r * a + px[i] * under * (1 - a)) / out);
          px[i + 1] = Math.round((g * a + px[i + 1] * under * (1 - a)) / out);
          px[i + 2] = Math.round((b * a + px[i + 2] * under * (1 - a)) / out);
          px[i + 3] = Math.round(out * 255);
        }
    }
  });
  return png(px, W, h);
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf: Uint8Array) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type: string, data: Uint8Array) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
/** An RGBA PNG. */
function png(px: Uint8Array, w: number, h: number) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) raw.set(px.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array())]);
}

const azure = teamTones.azure;
const SOURCE = [azure.main, azure.dark, azure.light].map((hex) => hex.toLowerCase());
const same = (a: string, b: string) => a.toLowerCase().replace('#', '').slice(0, 6) === b.replace('#', '') && (a.length < 8 || a.toLowerCase().endsWith('ff'));

fs.rmSync(SHEETS, { recursive: true, force: true });
fs.mkdirSync(SHEETS);
const meta: Record<string, unknown> = {};
/** Every sprite file under a mode folder, as [group, path], skipping `tools/`. */
function sources(dir: string, group = ''): [string, string][] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((e): [string, string][] => {
      if (e.isDirectory()) return e.name === 'tools' ? [] : sources(path.join(dir, e.name), group ? `${group}/${e.name}` : e.name);
      return e.name.endsWith('.sprite.json') ? [[group, path.join(dir, e.name)]] : [];
    });
}

for (const mode of MODES) {
  for (const [group, file] of sources(path.join(HERE, mode))) {
    const name = path.basename(file, '.sprite.json');
    if (meta[name]) throw new Error(`Two sprites are called ${name}.`);
    const doc = JSON.parse(fs.readFileSync(file, 'utf8')) as Sprite;
    const used = new Set<number>();
    if (doc.encoding === 'indexed') for (const cel of Object.values(doc.cels).flat()) if (cel) for (const row of cel) for (let i = 0; i < row.length; i += 2) used.add(parseInt(row.slice(i, i + 2), 16));
    const teamIndex = doc.palette.map((p, i) => (used.has(i) ? SOURCE.findIndex((s) => same(p, s)) : -1));
    const teamed = teamIndex.some((k) => k >= 0);
    meta[name] = { w: doc.width, h: doc.height, frames: doc.frames.map((f) => f.duration), tags: Object.fromEntries((doc.tags ?? []).map((t) => [t.name, [t.from, t.to]])), pivot: doc.pivot ?? { x: 0, y: 0 }, teamed, mode, group };
    if (!teamed) {
      fs.writeFileSync(path.join(SHEETS, `${name}.png`), sheet(doc, doc.palette));
      continue;
    }
    for (const [team, t] of Object.entries(teamTones)) {
      const tones = [t.main, t.dark, t.light];
      fs.writeFileSync(path.join(SHEETS, `${name}-${team}.png`), sheet(doc, doc.palette.map((p, i) => (teamIndex[i] >= 0 ? tones[teamIndex[i]] : p))));
    }
  }
}
fs.writeFileSync(path.join(HERE, 'sheets.json'), JSON.stringify(meta, null, 1) + '\n');
console.log(`Built ${Object.keys(meta).length} sprites into ${fs.readdirSync(SHEETS).length} sheets.`);
