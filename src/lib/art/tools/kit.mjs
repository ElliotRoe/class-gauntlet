// @ts-nocheck: a standalone Node drawing script, not app code.
// The shared kit every Class Gauntlet pixel-art drawing script uses: the master
// palette, a small raster Grid, a seeded random stream and writeSprite(). Read
// src/lib/art/STYLE.md before drawing. Every sprite in every Game Mode shares this
// palette; change it only as STYLE.md §2 says. build.ts swaps the three team tones
// (T, TD, TL) per Team.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Where writeSprite() writes: the mode folder of the script being run (a draw script lives
// in <mode>/tools/, so `node src/lib/art/castles/tools/draw-fx.mjs` writes into castles/).
// Falls back to the folder above this kit's tools/.
const script = process.argv[1] ? path.resolve(process.argv[1]) : '';
export const ROOT = path.basename(path.dirname(script)) === 'tools' ? path.resolve(path.dirname(script), '..') : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CLI = path.join(process.env.HOME, 'projects/cosprite/bin/sprite.mjs');

/** The master palette. Names are what you pass to the Grid methods. */
export const PAL = {
  // Team tones, drawn in Blue (azure) and swapped per Team at build time. Exactly tones.ts's teamTones.azure.
  T: '#2f5d8f', TD: '#1c3a5c', TL: '#5384ba',
  // Ink: a deep plum-brown, never pure black (see STYLE.md).
  O: '#2a1f2b', O2: '#4a3a48',
  // Stone, cool shadows to warm lights.
  S0: '#f4f0e6', S1: '#d8d4cf', S2: '#b0aeb4', S3: '#87859a', S4: '#5d5a73',
  // Openings, doorways, deep shade.
  D: '#1e1626', D2: '#3a2c3e',
  // Wood.
  W1: '#cf9455', W2: '#995d31', W3: '#603626',
  // Earth (mounds, roads, clearings).
  E0: '#ecc98e', E1: '#d9a86a', E2: '#b07a45', E3: '#7f4f30', E4: '#553226',
  // Grass and foliage, sunlit yellow-green to deep blue-green.
  G0: '#d2e889', G1: '#9cc95c', G2: '#68a045', G3: '#40733d', G4: '#274b37',
  // Gold and brass.
  Y1: '#fff2a6', Y2: '#f5c94b', Y3: '#c98b2b', Y4: '#8a5321',
  // Iron.
  I1: '#b4bccb', I2: '#727a90', I3: '#454960',
  // Water.
  B1: '#d4f6ff', B2: '#79cdec', B3: '#3f8dc8', B4: '#2b5c96',
  // Sky and far hills (dusk-warm at the horizon, violet above, like the vector field).
  K1: '#ffe9c4', K2: '#f6c6a2', K3: '#d6a6c2', K4: '#9c8cc6', K5: '#6a66a8', K6: '#a7b6a0', K7: '#7f9a86',
  // Skin.
  H1: '#f7cfa4', H2: '#d9996f', H3: '#9c5d44',
  // Cloth neutrals (linen, leather, hair).
  C1: '#f1e6d0', C2: '#bfa684', C3: '#7d6248', C4: '#4f3a2c',
  // Smoke and dust.
  M1: '#fdf8ec', M2: '#e6dac4', M3: '#bcab90', M4: '#877660',
  // Fire, flash, sparks.
  F1: '#ffffff', F2: '#fff4ad', F3: '#ffc94a', F4: '#ff7d2f', F5: '#c9402b',
  // Shield magic.
  Q1: '#ecfcff', Q2: '#a6e6ff', Q3: '#58b4ff', Q4: '#2f74d8',
  // Hearts and warnings.
  R1: '#ff8f8f', R2: '#e2434f', R3: '#9b2039',
};
export const KEYS = Object.keys(PAL);
export const IDX = Object.fromEntries(KEYS.map((k, i) => [k, i + 1]));
export const TEAM_KEYS = ['T', 'TD', 'TL'];

export class Grid {
  constructor(w, h) { this.w = w; this.h = h; this.px = new Uint8Array(w * h); }
  clone() { const g = new Grid(this.w, this.h); g.px.set(this.px); return g; }
  /** Palette index at (x, y), 0 if empty or outside. */
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.px[y * this.w + x]; }
  /** The colour name at (x, y), or null. */
  name(x, y) { const v = this.get(x, y); return v ? KEYS[v - 1] : null; }
  /** Sets a pixel; `c` is a palette name, or 0/null to clear. */
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c ? IDX[c] ?? 0 : 0; }
  rect(x0, y0, x1, y1, c) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c); }
  hline(x0, x1, y, c) { this.rect(x0, y, x1, y, c); }
  vline(x, y0, y1, c) { this.rect(x, y0, x, y1, c); }
  /** A filled rectangle with a 1px border in `ink`. */
  box(x0, y0, x1, y1, fill, ink = 'O') { this.rect(x0, y0, x1, y1, ink); if (fill) this.rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, fill); }
  /** A Bresenham line. */
  line(x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (;;) { this.set(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  /** Fills every pixel whose centre (x + 0.5, y + 0.5) passes `test`; `paint` is a name or (cx, cy, x, y) => name. */
  fill(test, paint) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      if (test(cx, cy)) { const c = typeof paint === 'function' ? paint(cx, cy, x, y) : paint; if (c) this.set(x, y, c); }
    }
    return this;
  }
  disc(cx, cy, r, c) { return this.fill((x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r, c); }
  ellipse(cx, cy, rx, ry, c) { return this.fill((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c); }
  /** Fills a polygon given as [[x, y], ...] (pixel-centre test). */
  poly(pts, c) {
    const inside = (x, y) => { let s = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) s = !s; } return s; };
    return this.fill(inside, c);
  }
  /** Adds a 1px outline round everything drawn (4-neighbour; `diagonal` for 8). Optional `only(x, y)` limits where. */
  outline(ink = 'O', diagonal = false, only = null) {
    const src = this.clone();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (src.get(x, y) || (only && !only(x, y))) continue;
      const n = src.get(x - 1, y) || src.get(x + 1, y) || src.get(x, y - 1) || src.get(x, y + 1) ||
        (diagonal && (src.get(x - 1, y - 1) || src.get(x + 1, y - 1) || src.get(x - 1, y + 1) || src.get(x + 1, y + 1)));
      if (n) this.set(x, y, ink);
    }
    return this;
  }
  /** Draws `g` over this grid with its top-left at (dx, dy); `flip` mirrors it horizontally. */
  stamp(g, dx = 0, dy = 0, flip = false) {
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      const v = g.px[y * g.w + x];
      if (!v) continue;
      const X = (flip ? g.w - 1 - x : x) + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < this.w && Y < this.h) this.px[Y * this.w + X] = v;
    }
    return this;
  }
  /** A mirrored copy. */
  flipped() { return new Grid(this.w, this.h).stamp(this, 0, 0, true); }
  /** Recolours `from` to `to` wherever `test(x, y)` passes. */
  recolor(from, to, test = () => true) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.px[y * this.w + x] === IDX[from] && test(x, y)) this.px[y * this.w + x] = to ? IDX[to] : 0;
    return this;
  }
  /** Copies a rotated version of `g` (about its point (px, py), degrees clockwise) with its pivot at (cx, cy). Nearest-neighbour: use for small, simple shapes only. */
  rotated(g, deg, px, py, cx, cy) {
    const a = (-deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const sx = Math.floor(px + dx * ca - dy * sa), sy = Math.floor(py + dx * sa + dy * ca);
      const v = g.get(sx, sy);
      if (v) this.px[y * this.w + x] = v;
    }
    return this;
  }
  rows() { const out = []; for (let y = 0; y < this.h; y++) { let s = ''; for (let x = 0; x < this.w; x++) s += this.px[y * this.w + x].toString(16).padStart(2, '0'); out.push(s); } return out; }
}

/** 2×2 checker test, for dithered gradients and see-through (STYLE.md). */
export const checker = (x, y, phase = 0) => ((Math.floor(x) + Math.floor(y) + phase) & 1) === 0;

/** A deterministic random stream: every run draws the same pixels. */
export function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/**
 * Writes a cosprite sprite (`cosprite/sprite@1`, indexed, the master palette).
 * frames: Grid[] (one layer). opts: { durations: number[] (ms per frame, last repeats),
 * tags: [{ name, from, to, direction? }], pivot: { x, y }, meta: {} }.
 */
export function writeSprite(rel, frames, opts = {}) {
  const { w, h } = frames[0];
  const doc = {
    format: 'cosprite/sprite@1', width: w, height: h, encoding: 'indexed',
    palette: ['#00000000', ...KEYS.map((k) => PAL[k] + 'ff')],
    layers: [{ id: 'art', name: 'Art', visible: true, opacity: 1 }],
    frames: frames.map((_, i) => ({ duration: opts.durations ? opts.durations[i] ?? opts.durations.at(-1) : 100 })),
    tags: (opts.tags || []).map((t, i) => ({ direction: 'forward', color: ['#0a84ff', '#ff9f0a', '#30d158', '#bf5af2', '#ff375f'][i % 5], ...t })),
    pivot: opts.pivot || { x: Math.floor(w / 2), y: h - 1 },
    meta: { ...(opts.meta || {}) },
    cels: { art: frames.map((g) => (g.px.some(Boolean) ? g.rows() : null)) },
  };
  for (const g of frames) if (g.w !== w || g.h !== h) throw new Error(`${rel}: every frame must be ${w}×${h}`);
  const file = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(doc) + '\n');
  console.log('wrote', rel, `${w}×${h}×${frames.length}`);
  return file;
}
