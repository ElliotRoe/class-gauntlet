// @ts-nocheck: a standalone Node drawing script, not app code.
// The site icons and the share picture, written straight into static/ (they're
// served as files, not sprite sheets):
//   favicon.ico (16 and 32), favicon-16.png, favicon-32.png   the small gloves, 1×
//   apple-touch-icon.png   a 45×45 tile (the glove on the red diapered field) at 4× = 180
//   og-image.png           the 300×157 share picture at 4×: this writes it without its
//                          words (to the temp folder), and share-image.mjs adds the name in the app's own font
//                          and writes og-image.png (1200×630)
// It also writes the apple tile and share scene as sprites (brand/icons) so they
// show in /dev/art.
//   node src/lib/art/brand/tools/draw-icons.mjs && node src/lib/art/brand/tools/share-image.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { Grid, PAL, KEYS, writeSprite, checker, ROOT } from '../../tools/kit.mjs';
import { bigGlove, glove16, glove32 } from './draw-gauntlet.mjs';
import { drawShield } from './draw-hero.mjs';

const STATIC = path.resolve(ROOT, '../../../../static');

// ---------------------------------------------------------------- PNG / ICO
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0); out.write(type, 4, 'latin1'); data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
/** A Grid as an RGBA PNG at a whole-number scale (empty pixels transparent). */
export function png(g, scale = 1) {
  const W = g.w * scale, H = g.h * scale;
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = g.get(Math.floor(x / scale), Math.floor(y / scale));
    if (!v) continue;
    const hex = PAL[KEYS[v - 1]].slice(1), o = y * (W * 4 + 1) + 1 + x * 4;
    raw[o] = parseInt(hex.slice(0, 2), 16); raw[o + 1] = parseInt(hex.slice(2, 4), 16); raw[o + 2] = parseInt(hex.slice(4, 6), 16); raw[o + 3] = 255;
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
/** An ICO holding PNG images (fine for every current browser). */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    head[e] = size % 256; head[e + 1] = size % 256; head[e + 2] = 0; head[e + 3] = 0;
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.data)]);
}
const write = (name, data) => { fs.writeFileSync(path.join(STATIC, name), data); console.log('wrote static/' + name); };

// ---------------------------------------------------------------- favicons
write('favicon-16.png', png(glove16));
write('favicon-32.png', png(glove32));
write('favicon.ico', ico([{ size: 16, data: png(glove16) }, { size: 32, data: png(glove32) }]));

// ---------------------------------------------------------------- apple touch icon: 45×45 at 4×
function appleTile() {
  const g = new Grid(45, 45);
  // the red diapered field of the hero shield, edge to edge (the phone rounds the corners)
  g.fill(() => true, (x, y, px, py) => {
    const a = (px + py + 1) % 10, b = (px - py + 1000) % 10;
    if (a === 0 || b === 0) return 'R3';
    if (a === 5 && b === 5) return 'F4';
    return 'F5';
  });
  // a gold cross behind the glove
  g.fill((x, y) => Math.abs(x - 22.5) <= 2.5 || Math.abs(y - 17.5) <= 2.5, (x, y, px, py) => (px === 20 || py === 15 ? 'Y1' : 'Y2'));
  g.stamp(glove32, 7, 8);
  return g;
}
const apple = appleTile();
write('apple-touch-icon.png', png(apple, 4));
writeSprite('icons/apple-icon.sprite.json', [apple], { pivot: { x: 22, y: 22 } });

// ---------------------------------------------------------------- share scene: 300×157 at 4×
function shareScene() {
  const W = 300, H = 157;
  const g = new Grid(W, H);
  // a sunny sky in dithered bands, pale at the horizon
  const bands = ['B2', 'B1', 'K1'];
  g.fill(() => true, (x, y, px, py) => {
    const t = py / 110 * 2.6, i = Math.min(2, Math.floor(t)), f = t - i;
    if (i >= 2) return 'K1';
    return f > 0.65 && checker(px, py) ? bands[i + 1] : bands[i];
  });
  // two soft clouds
  for (const [cx, cy, r] of [[196, 26, 7], [208, 24, 9], [221, 27, 6], [262, 46, 5], [272, 44, 7]]) g.ellipse(cx, cy, r * 1.6, r * 0.8, 'M1');
  // far hills, nearer hills, a meadow
  for (let x = 0; x < W; x++) {
    const h0 = Math.round(108 - 7 * Math.sin(x / 31 + 0.8) - 4 * Math.sin(x / 13));
    for (let y = h0; y < H; y++) g.set(x, y, y === h0 ? 'K6' : 'K7');
    const h1 = Math.round(122 + 4 * Math.sin(x / 23));
    for (let y = h1; y < H; y++) g.set(x, y, y === h1 ? 'G1' : 'G2');
    const h2 = Math.round(140 - 3 * Math.cos(x / 19));
    for (let y = h2; y < H; y++) g.set(x, y, y === h2 ? 'G2' : y > 150 && checker(x, y) ? 'G4' : 'G3');
  }
  // the shield and the glove raised before it, on the left
  g.stamp(drawShield(84, 95), 24, 22);
  g.stamp(bigGlove(), 42, 40);
  // sparkles
  for (const [x, y, big] of [[18, 30, true], [118, 22, false], [124, 118, true]]) {
    const arm = big ? 3 : 2;
    for (let i = 1; i <= arm; i++) { const c = i === arm ? 'F3' : 'F2'; g.set(x - i, y, c); g.set(x + i, y, c); g.set(x, y - i, c); g.set(x, y + i, c); }
    g.set(x, y, 'F1');
  }
  // a parchment banner for the name (the words are added in the app's font)
  const bx0 = 136, bx1 = 290, by0 = 48, by1 = 104;
  g.rect(bx0, by0, bx1, by1, 'O');
  g.rect(bx0 + 1, by0 + 1, bx1 - 1, by1 - 1, 'C1');
  g.hline(bx0 + 1, bx1 - 1, by0 + 1, 'M1');
  g.hline(bx0 + 1, bx1 - 1, by1 - 1, 'C2');
  g.vline(bx1 - 1, by0 + 2, by1 - 1, 'C2');
  for (const x of [bx0 - 6, bx1 + 1]) { // rolled ends
    g.rect(x, by0 - 2, x + 5, by1 + 2, 'O');
    g.rect(x + 1, by0 - 1, x + 4, by1 + 1, 'C1');
    g.vline(x + 1, by0 - 1, by1 + 1, 'M1'); g.vline(x + 4, by0 - 1, by1 + 1, 'C2');
    g.hline(x + 2, x + 3, by0 - 1, 'C3'); g.hline(x + 2, x + 3, by1 + 1, 'C3');
  }
  return g;
}
const share = shareScene();
fs.writeFileSync(path.join(os.tmpdir(), 'class-gauntlet-share-scene.png'), png(share, 4));
writeSprite('icons/share-scene.sprite.json', [share], { pivot: { x: 150, y: 78 } });
