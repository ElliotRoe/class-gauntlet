// @ts-nocheck: a standalone Node drawing script, not app code.
// Group D (SPEC.md): weapons and effects. Draws every sprite by code with tools/kit.mjs.
//   node tools/draw-fx.mjs
import { Grid, writeSprite, rng, checker } from '../../tools/kit.mjs';

const D2R = Math.PI / 180;
const range = (n) => Array.from({ length: n }, (_, i) => i);

// ---------------------------------------------------------------- helpers

/** Removes 1px nubs and fills 1px notches in a fill mask (before outlining). */
function tidy(mask, w, h) {
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : mask[y * w + x]);
  for (let pass = 0; pass < 2; pass++) {
    const src = mask.slice();
    const s = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src[y * w + x]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = s(x - 1, y) + s(x + 1, y) + s(x, y - 1) + s(x, y + 1);
      if (src[y * w + x] && n <= 1) mask[y * w + x] = 0;
      if (!src[y * w + x] && n >= 3) mask[y * w + x] = 1;
    }
  }
  return at;
}

/**
 * Rasterises a shape defined in a rotated local frame. `shape(u, v)` returns a colour name
 * (or null) for local coords: u along the heading, v to its right (screen y-down). The
 * heading is `deg` clockwise from +x; the turning point is the centre of pixel (px, py).
 * Pixel-centre tests, then a tidy pass and a 4-neighbour outline in `ink`.
 */
function rotatedShape(w, h, px, py, deg, shape, ink = 'O') {
  const a = deg * D2R, ca = Math.cos(a), sa = Math.sin(a);
  const cols = new Array(w * h).fill(null);
  const mask = new Uint8Array(w * h);
  const local = (x, y) => { const dx = x + 0.5 - (px + 0.5), dy = y + 0.5 - (py + 0.5); return [dx * ca + dy * sa, -dx * sa + dy * ca]; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [u, v] = local(x, y);
    const c = shape(u, v, a);
    if (c) { cols[y * w + x] = c; mask[y * w + x] = 1; }
  }
  tidy(mask, w, h);
  const g = new Grid(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) {
    let c = cols[y * w + x];
    if (!c) { const [u, v] = local(x, y); c = shape(u, v, a, true) || neighbourColour(cols, w, h, x, y); }
    g.set(x, y, c);
  }
  if (ink) g.outline(ink);
  return g;
}
function neighbourColour(cols, w, h, x, y) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && cols[Y * w + X]) return cols[Y * w + X]; }
  return 'O';
}

/** Screen-space light from the top left for a cylinder lying along heading `a`: t is v/halfWidth in [-1, 1]. */
function cylLight(t, a) {
  t = Math.max(-1, Math.min(1, t));
  const nx = -Math.sin(a) * t, ny = Math.cos(a) * t, nz = Math.sqrt(1 - t * t);
  const L = [-0.5, -0.62, 0.6], l = Math.hypot(...L);
  return (nx * L[0] + ny * L[1] + nz * L[2]) / l;
}

/**
 * A cloud of overlapping puffs, lit from the top left. puffs: [{x, y, r}].
 * ramp: [light, mid, shade]; ink: outline colour (dark ramp step) or null.
 * fade 0..1: how much of the cloud is checker-dithered (from the edges in).
 */
function cloud(g, puffs, ramp, ink, fade = 0, phase = 0, ground = 1e9) {
  const layer = new Grid(g.w, g.h);
  const L = [-0.55, -0.7, 0.45], ll = Math.hypot(...L);
  for (let y = 0; y < Math.min(g.h, ground); y++) for (let x = 0; x < g.w; x++) {
    const cx = x + 0.5, cy = y + 0.5;
    let best = -9, depth = -1, low = 0;
    for (const p of puffs) {
      const dx = (cx - p.x) / p.r, dy = (cy - p.y) / p.r, d2 = dx * dx + dy * dy;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      best = Math.max(best, (dx * L[0] + dy * L[1] + nz * L[2]) / ll);
      if (1 - Math.sqrt(d2) > depth) { depth = 1 - Math.sqrt(d2); low = dy; }
    }
    if (depth < 0) continue;
    // a light fade thins the lower edge first (smoke lifts and leaves its bottom behind); a heavy one thins it all
    if (fade > 0 && depth < fade * 1.05 && (fade >= 0.6 || low > -0.25) && !checker(x, y, phase)) continue;
    const c = ramp[3] && best > 0.9 ? ramp[3] : best > 0.7 ? ramp[0] : best > 0.3 ? ramp[1] : ramp[2];
    layer.set(x, y, c);
  }
  if (ink && fade < 0.6) layer.outline(ink);
  g.stamp(layer);
  return g;
}

/** Single-pixel specks / short spark streaks. */
function specks(g, list) { for (const [x, y, c] of list) g.set(x, y, c); return g; }
function spark(g, x, y, ang, len, head, tail) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  for (let i = 0; i < len; i++) g.set(Math.round(x - dx * i), Math.round(y - dy * i), i === 0 ? head : tail);
}
function star(g, cx, cy, n, rOut, rIn, c, rot = 0) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? rIn : rOut, a = rot + (i * Math.PI) / n; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return g.poly(pts, c);
}
// Art scale: the field is 480×270 art px (1 art px = 3⅓ stage units); every size below is the
// old 320×180 design × 1.5, redrawn at the finer pixel, not upscaled.
const K = 1.5;
const sc = (list) => list.map(([x, y, r]) => [x * K, y * K, r * K]);
const scSpecks = (list) => list.map(([x, y, c]) => [Math.round(x * K), Math.round(y * K), c]);

/** A small stone chip (2–3 px with an outline) at (x, y). */
function chip(g, x, y, k) {
  const shapes = [[[0, 0, 'S1'], [1, 0, 'S2'], [2, 0, 'S2'], [0, 1, 'S2'], [1, 1, 'S3'], [2, 1, 'S3']], [[0, 0, 'S1'], [1, 0, 'S2'], [1, 1, 'S3']], [[0, 0, 'S1'], [0, 1, 'S2'], [1, 1, 'S3'], [0, 2, 'S3']]];
  const s = new Grid(5, 5);
  for (const [dx, dy, c] of shapes[k % 3]) s.set(1 + dx, 1 + dy, c);
  s.outline('O');
  g.stamp(s, x - 1, y - 1);
}
/** Adds `n` single-pixel specks, scattered in a ring between r0 and r1 round (cx, cy). */
function scatter(g, R, n, cx, cy, r0, r1, colours, up = 0) {
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, r = r0 + R() * (r1 - r0);
    const x = Math.floor(cx + Math.cos(a) * r), y = Math.floor(cy + Math.sin(a) * r * 0.85 - up), c = colours[Math.floor(R() * colours.length)];
    if (!g.get(x, y)) g.set(x, y, c); // specks fly free of the cloud, never on it
  }
}

// ---------------------------------------------------------------- props/cannon-mount (30×57)
// The vector cannon-mount.svg × 1.6 ÷ 5 × 1.5 (= × 0.48), symmetric about column 15.
function mount() {
  const g = new Grid(30, 57);
  const mx = (x) => 30 - x;
  // braces under the deck, behind the post
  for (const m of [(x) => x, mx]) {
    const b = new Grid(30, 57);
    b.line(m(4), 11, m(10), 20, 'W2'); b.line(m(5), 11, m(11), 20, 'W2'); b.line(m(5), 12, m(10), 20, 'W1');
    b.outline('O'); g.stamp(b);
  }
  // the post: lit left, shaded right, with grain
  g.box(11, 9, 19, 56, 'W2');
  g.vline(12, 10, 55, 'W1'); g.rect(17, 10, 18, 55, 'W3'); g.vline(17, 10, 55, 'W2');
  g.vline(12, 14, 20, 'E0'); g.vline(12, 30, 37, 'E0');
  for (const [x, y0, y1, c] of [[14, 12, 17, 'W3'], [16, 21, 27, 'W3'], [14, 30, 34, 'W3'], [15, 44, 49, 'W3'], [13, 46, 50, 'W1'], [15, 18, 22, 'W1'], [16, 35, 39, 'W1']]) g.vline(x, y0, y1, c);
  g.set(15, 32, 'W3'); g.set(14, 33, 'W3'); // a knot
  // iron bands
  for (const y of [25, 41, 53]) {
    g.rect(10, y - 1, 20, y + 2, 'O');
    g.hline(11, 19, y, 'I1'); g.hline(11, 19, y + 1, 'I2'); g.set(19, y + 1, 'I3'); g.set(19, y, 'I2');
    g.set(12, y, 'S0');
  }
  // the deck plank
  g.box(3, 5, 27, 11, 'W2');
  g.hline(4, 26, 6, 'W1'); g.hline(4, 26, 10, 'W3'); g.hline(4, 26, 9, 'W2');
  g.hline(7, 14, 6, 'E0');
  g.hline(9, 13, 8, 'W3'); g.hline(17, 22, 7, 'W3'); g.hline(19, 23, 9, 'W1');
  // iron corner caps with rivets
  for (const m of [(x) => x, mx]) {
    g.rect(Math.min(m(4), m(6)), 6, Math.max(m(4), m(6)), 10, 'I2');
    g.hline(Math.min(m(4), m(6)), Math.max(m(4), m(6)), 6, 'I1'); g.hline(Math.min(m(4), m(6)), Math.max(m(4), m(6)), 10, 'I3');
    g.vline(m(7), 5, 11, 'O'); g.set(m(5), 8, 'O');
  }
  for (const [x, y] of [[3, 5], [27, 5], [3, 11], [27, 11]]) g.set(x, y, null);
  for (const [x, y] of [[4, 6], [26, 6], [4, 10], [26, 10]]) g.set(x, y, 'O');
  // the cradle block the barrel rests in
  g.hline(12, 18, 0, 'O'); g.rect(11, 1, 19, 5, 'O');
  g.hline(12, 18, 1, 'W1'); g.rect(12, 2, 18, 4, 'W2'); g.vline(18, 2, 4, 'W3'); g.hline(12, 17, 4, 'W3');
  g.set(11, 1, null); g.set(19, 1, null); g.set(12, 1, 'O'); g.set(18, 1, 'O');
  // the iron pivot pin at (15, 1)
  g.set(14, 1, 'I1'); g.set(15, 1, 'I1'); g.set(16, 1, 'I2'); g.set(14, 2, 'I2'); g.set(15, 2, 'I2'); g.set(16, 2, 'I3'); g.set(15, 3, 'I3');
  writeSprite('props/cannon-mount.sprite.json', [g], { pivot: { x: 15, y: 1 } });
}

// ---------------------------------------------------------------- props/cannon-barrel (42×42 × 24)
// The barrel (vector 80×30 × 1.12 ÷ 5 × 1.5): about 27×10, 10–11 px behind the pivot, 16 in front.
function barrelShape(u, v, a, fallback) {
  const av = Math.abs(v);
  const brass = (hw) => { const l = cylLight(v / hw, a); return l > 0.82 ? 'Y1' : l > 0.5 ? 'Y2' : l > 0.05 ? 'Y3' : 'Y4'; };
  // cascabel knob on a short neck
  if ((u + 9.9) ** 2 + v * v <= 1.9 ** 2) return brass(1.9);
  if (u >= -9.2 && u <= -6.4 && av <= 0.9) return 'Y3';
  // muzzle swell with a lip ring, its mouth dark
  if (u >= 11 && u <= 15.2 && av <= 3.7) {
    if (u > 14.1 && av <= 1.6) return 'D';
    if (u < 11.9) return 'Y4';
    return brass(3.7);
  }
  // breech: a rounded back end
  if (u < -4.2 && u >= -7 && ((u + 4.2) / 2.8) ** 2 + (v / 3.8) ** 2 <= 1) return brass(3.8);
  // reinforcing rings, standing proud of the body
  for (const [r0, r1, hw] of [[-3.4, -1.6, 4.1], [4.4, 5.9, 3.35]]) if (u >= r0 && u < r1 && av <= hw) return u < r0 + 0.8 ? 'Y4' : brass(hw);
  // body: breech section, then a narrower chase to the muzzle
  if (u >= -4.2 && u < 11) { const hw = u < 4.4 ? 3.7 - (u + 4.2) * 0.04 : 2.75 - (u - 4.4) * 0.03; if (av <= hw) return brass(hw); }
  return fallback ? 'Y3' : null;
}
function barrel() {
  const frames = range(24).map((k) => {
    const g = rotatedShape(42, 42, 21, 21, k * 15, barrelShape);
    // trunnion: the round pivot boss, the same every frame
    g.fill((x, y) => (x - 21.5) ** 2 + (y - 21.5) ** 2 <= 2.3, 'Y4');
    g.set(20, 20, 'Y1'); g.set(21, 20, 'Y2');
    return g;
  });
  writeSprite('props/cannon-barrel.sprite.json', frames, { pivot: { x: 21, y: 21 }, durations: [100] });
}

// ---------------------------------------------------------------- effects/arrow (25×25 × 24)
function arrow() {
  const C = 12.5;
  const frames = range(24).map((k) => {
    const a = k * 15 * D2R, ca = Math.cos(a), sa = Math.sin(a);
    const litNeg = ca - sa > 0; // is the v < 0 side the one facing the top-left light?
    const lit = (v) => Math.abs(v) < 0.3 ? null : (v < 0) === litNeg;
    const loc = (x, y) => { const dx = x + 0.5 - C, dy = y + 0.5 - C; return [dx * ca + dy * sa, -dx * sa + dy * ca]; };
    const P = (u) => [C + u * ca - 0.5, C + u * sa - 0.5];
    const g = new Grid(25, 25);
    // shaft: a 1px wooden line
    const [x0, y0] = P(-10), [x1, y1] = P(7.5);
    g.line(x0, y0, x1, y1, 'W2');
    // fletching: two team-coloured vanes at the back
    g.fill((cx, cy) => { const [u, v] = loc(cx - 0.5, cy - 0.5), av = Math.abs(v); return u >= -10.9 && u <= -6 && av >= 0.5 && av <= 2.5 - Math.max(0, u + 8.2) * 0.7; },
      (cx, cy) => { const [u, v] = loc(cx - 0.5, cy - 0.5); return u < -10 ? 'TD' : lit(v) ? 'TL' : 'T'; });
    // head: a steel point with small barbs
    g.fill((cx, cy) => { const [u, v] = loc(cx - 0.5, cy - 0.5); return u >= 6.4 && u <= 11.3 && Math.abs(v) <= Math.min(2.2, (11.4 - u) * 0.5); },
      (cx, cy) => { const [u, v] = loc(cx - 0.5, cy - 0.5); return u > 9.6 ? 'I1' : lit(v) === false ? 'I3' : lit(v) ? 'I1' : 'I2'; });
    // outline: only on the shadow side and round the tip and tail (the lit side drops it, STYLE.md)
    g.outline('O', false, (x, y) => { const [u, v] = loc(x, y); return (lit(v) === false || u > 10 || u < -10.2) && (u > 5.5 || u < -5.5); });
    return g;
  });
  writeSprite('effects/arrow.sprite.json', frames, { pivot: { x: 12, y: 12 }, durations: [100] });
}

// ---------------------------------------------------------------- props/fuse-spark (8×8 × 3)
function fuseSpark() {
  const f = [
    ['....3...', '..4.2...', '.3.22.4.', '..2112..', '3221122.', '..212...', '.4..2.3.', '....3...'],
    ['3.....4.', '.2...2..', '..2.2...', '...11...', '..211.2.', '.3.2..3.', '...3....', '.4....4.'],
    ['..4..3..', '...2....', '3..2.24.', '.22112..', '...112.3', '.4.2.2..', '..3...2.', '......4.'],
  ];
  const map = { 1: 'F1', 2: 'F2', 3: 'F3', 4: 'F4' };
  const frames = f.map((rows) => { const g = new Grid(8, 8); rows.forEach((r, y) => [...r].forEach((ch, x) => map[ch] && g.set(x, y, map[ch]))); return g; });
  writeSprite('props/fuse-spark.sprite.json', frames, { durations: [60], tags: [{ name: 'fizz', from: 0, to: 2 }], pivot: { x: 4, y: 4 } });
}

// ---------------------------------------------------------------- effects/cannonball (9×9)
function cannonball() {
  const g = new Grid(9, 9);
  const L = [-0.55, -0.65, 0.55], ll = Math.hypot(...L);
  g.fill((x, y) => (x - 4.5) ** 2 + (y - 4.5) ** 2 <= 3.5 ** 2, (x, y) => {
    const nx = (x - 4.5) / 3.6, ny = (y - 4.5) / 3.6, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const l = (nx * L[0] + ny * L[1] + nz * L[2]) / ll;
    return l > 0.93 ? 'S0' : l > 0.72 ? 'I1' : l > 0.3 ? 'I2' : 'I3';
  });
  g.outline('O');
  writeSprite('effects/cannonball.sprite.json', [g], { pivot: { x: 4, y: 4 } });
}

// ---------------------------------------------------------------- effects/boom (60×60 × 7)
const SMOKE = ['M1', 'M2', 'M3'], FIRE = ['F2', 'F3', 'F4'];
function ring(cx, cy, n, r, pr, jit, R) { return range(n).map((i) => { const a = (i / n) * Math.PI * 2 + R() * jit; return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.9, r: pr * (0.8 + R() * 0.4) }; }); }
const puffs = (list) => sc(list).map(([x, y, r]) => ({ x, y, r }));
function boom() {
  const W = 60, cx = 30, cy = 33, R = rng(7);
  const frames = [];
  // 0 flash star
  let g = new Grid(W, W);
  star(g, cx, cy - 1, 8, 22.5, 9, 'F4', -Math.PI / 2);
  star(g, cx, cy - 1, 8, 18, 7.5, 'F3', -Math.PI / 2);
  star(g, cx, cy - 1, 8, 10.5, 5.2, 'F2', -Math.PI / 2 + Math.PI / 8);
  g.disc(cx, cy - 1, 4.8, 'F1');
  scatter(g, R, 6, cx, cy, 20, 26, ['F2', 'F3']);
  frames.push(g);
  // 1 fireball with sparks flying out
  g = new Grid(W, W);
  cloud(g, [{ x: cx, y: cy - 1.5, r: 12 }, ...ring(cx, cy - 1.5, 7, 9, 6.6, 0.4, R)], FIRE, 'F5');
  cloud(g, [{ x: cx - 2.5, y: cy - 4.5, r: 5 }, { x: cx + 1, y: cy - 6, r: 3 }], ['F1', 'F1', 'F2'], null);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.3; spark(g, cx + Math.cos(a) * 23, cy - 1.5 + Math.sin(a) * 21, a, 3, 'F2', 'F3'); }
  chip(g, 9, 13, 0); chip(g, 49, 16, 1); chip(g, 6, 44, 2);
  frames.push(g);
  // 2 smoke ball swelling, fire still inside at the bottom
  g = new Grid(W, W);
  cloud(g, [{ x: cx, y: cy - 3, r: 13.5 }, ...ring(cx, cy - 3, 9, 12, 7.5, 0.4, R)], SMOKE, 'M4');
  cloud(g, [{ x: cx + 1.5, y: cy + 4.5, r: 5.5 }, { x: cx - 4.5, y: cy + 3, r: 4.2 }, { x: cx + 6, y: cy + 2, r: 3 }], ['F2', 'F3', 'F4'], 'F5');
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.7; spark(g, cx + Math.cos(a) * 27, cy - 3 + Math.sin(a) * 25, a, 2, 'F2', 'F3'); }
  chip(g, 5, 8, 2); chip(g, 53, 10, 0); chip(g, 3, 45, 1); chip(g, 52, 47, 2);
  frames.push(g);
  // 3 lifting, the lower edge starting to thin
  g = new Grid(W, W);
  cloud(g, [{ x: cx, y: cy - 9, r: 13.5 }, ...ring(cx, cy - 9, 9, 13, 7.5, 0.5, R)], SMOKE, 'M4', 0.3);
  cloud(g, [{ x: cx - 1, y: cy + 4, r: 2.6 }, { x: cx + 3, y: cy + 5, r: 2 }], ['F3', 'F4', 'F5'], null);
  scatter(g, R, 10, cx, cy - 6, 22, 29, ['M3', 'M3', 'S2', 'F4', 'F3']);
  frames.push(g);
  // 4 breaking into separate puffs
  g = new Grid(W, W);
  cloud(g, puffs([[11, 12, 5.5], [15.5, 8.5, 4], [26, 9, 6.5], [22, 5, 3.5], [30, 21, 4], [13, 24, 3.5], [33, 14, 2.5]]), SMOKE, 'M4', 0.4);
  scatter(g, R, 14, cx, cy - 10, 18, 29, ['M3', 'M3', 'M2', 'S3', 'F4']);
  frames.push(g);
  // 5 smaller, mostly dithered puffs
  g = new Grid(W, W);
  cloud(g, puffs([[9, 9, 4.5], [26, 5, 5.5], [32, 17, 3], [12, 21, 2.5], [19, 13, 2], [35, 8, 2]]), SMOKE, null, 0.85);
  scatter(g, R, 12, cx, cy - 12, 10, 28, ['M3', 'M3', 'M4']);
  frames.push(g);
  // 6 specks
  g = new Grid(W, W);
  cloud(g, puffs([[25, 4, 2.5], [9, 7, 2], [33, 12, 1.5]]), ['M2', 'M3', 'M3'], null, 1);
  scatter(g, R, 12, cx, cy - 14, 6, 26, ['M3', 'M4']);
  frames.push(g);
  writeSprite('effects/boom.sprite.json', frames, { durations: [60, 60, 80, 120, 140, 160, 180], tags: [{ name: 'boom', from: 0, to: 6 }], pivot: { x: 30, y: 33 } });
}

// ---------------------------------------------------------------- effects/puff (24×24 × 5): muzzle smoke
function puff() {
  const frames = [], N = 24, R = rng(5);
  let g = new Grid(N, N);
  star(g, 12.5, 15.5, 4, 9, 2.2, 'F3'); star(g, 12.5, 15.5, 4, 5, 1.6, 'F3', Math.PI / 4);
  g.disc(12.5, 15.5, 4.8, 'F2'); g.disc(12.5, 15.5, 3, 'F1'); frames.push(g);
  g = new Grid(N, N); cloud(g, puffs([[8.5, 10, 3.5], [6, 9.5, 2.6], [11, 9, 2.6], [8.5, 7.5, 2.4]]), ['M1', 'M1', 'M2'], 'M3');
  cloud(g, [{ x: 12.5, y: 16, r: 2.2 }], ['F1', 'F2', 'F3'], null); frames.push(g);
  g = new Grid(N, N); cloud(g, puffs([[8, 8.5, 3.5], [4.5, 9, 3], [11.5, 7.5, 3.2], [8.5, 5, 2.6], [9.5, 11, 2.4]]), ['M1', 'M2', 'M3'], 'M4');
  scatter(g, R, 3, 12, 12, 10, 11, ['M3']); frames.push(g);
  g = new Grid(N, N); cloud(g, puffs([[4.5, 7, 3], [11, 5, 3.5], [9, 10.5, 2.2], [7.5, 4, 1.6]]), ['M1', 'M2', 'M3'], 'M4', 0.45);
  scatter(g, R, 4, 12, 10, 8, 11, ['M3', 'M4']); frames.push(g);
  g = new Grid(N, N); cloud(g, puffs([[4, 5, 2], [12, 3, 2.5], [8, 7.5, 1.3]]), ['M2', 'M3', 'M3'], null, 1);
  scatter(g, R, 6, 12, 9, 4, 11, ['M3', 'M4']); frames.push(g);
  writeSprite('effects/puff.sprite.json', frames, { durations: [50, 60, 70, 80, 90], tags: [{ name: 'puff', from: 0, to: 4 }], pivot: { x: 12, y: 15 } });
}

// ---------------------------------------------------------------- dust (ground-hugging, rolling outwards)
// Earth: kicked-up dirt, kept apart from the cream smoke; E0 is the pale sunlit top.
const DUST = ['E1', 'E2', 'E3', 'E0'];
function dustFrames(W, H, gx, gy, keys, seed) {
  const R = rng(seed);
  return keys.map(([list, fade, sp = []], i) => {
    const g = new Grid(W, H);
    cloud(g, sc(list).map(([x, y, r]) => ({ x: gx + x, y: gy + y, r })), DUST, 'E4', fade, i & 1, fade === 0 ? gy + 1 : 1e9);
    for (const [x, y, c] of scSpecks(sp)) g.set(Math.floor(gx + x), gy + y, c);
    // extra grit, thinning out as the cloud settles
    const spread = Math.max(...list.map(([x, , r]) => Math.abs(x) + r)) * K;
    for (let j = 0; j < 4 + i; j++) { const x = (R() * 2 - 1) * (spread + 2), y = -R() * (H * 0.75) - 1; g.set(Math.floor(gx + x), Math.floor(gy + y), ['E2', 'E3', 'E1', 'S3'][Math.floor(R() * 4)]); }
    return g;
  });
}
function dustSmall() {
  const frames = dustFrames(36, 21, 18.5, 18, [
    [[[-2, -1, 2], [2, -1, 2], [0, -2, 1.8]], 0, [[-6, -3, 'E2'], [5, -4, 'E2'], [-2, -6, 'E2']]],
    [[[-5, -1.5, 2.6], [5, -1.5, 2.6], [-1.5, -2.8, 2.6], [1.5, -3, 2.4]], 0, [[-9, -5, 'E2'], [8, -7, 'E2'], [3, -8, 'E3']]],
    [[[-7.5, -2, 2.6], [7.5, -2, 2.6], [-3, -3.8, 3], [3, -3.5, 2.8], [0, -2, 2.5], [-10, -1, 1.4], [10, -1.2, 1.4]], 0, [[-11, -7, 'E2'], [10, -9, 'E3'], [-1, -9, 'E2']]],
    [[[-8.5, -4, 2.5], [8, -4.5, 2.5], [-2.5, -5.5, 2.6], [3, -5.2, 2.4], [-11, -2.5, 1.2]], 0.3, [[-11, -9, 'E2'], [0, -10, 'E2'], [11, -2, 'E3']]],
    [[[-8.5, -6, 2], [-1.5, -7.5, 1.9], [7.5, -6.5, 2], [3, -4, 1.1]], 0.7, [[-11, -10, 'E3'], [11, -4, 'E2'], [3, -3, 'E3']]],
    [[[-5, -8.5, 1.3], [5, -9, 1.4]], 1, [[-9, -6, 'E3'], [0, -5, 'E2'], [9, -11, 'E3']]],
  ], 11);
  writeSprite('effects/dust-small.sprite.json', frames, { durations: [50, 60, 60, 70, 80, 80], tags: [{ name: 'dust', from: 0, to: 5 }], pivot: { x: 18, y: 18 } });
}
function dustBig() {
  const frames = dustFrames(96, 39, 48.5, 33, [
    [[[-4, -3, 4], [4, -3, 4], [0, -5, 4.5], [-8, -1.5, 2.5], [8, -1.5, 2.5]], 0, [[-14, -8, 'E2'], [13, -10, 'E2'], [-4, -14, 'S2'], [6, -15, 'S3'], [-10, -13, 'E3']]],
    [[[-12, -2.5, 4.5], [12, -2.5, 4.5], [-5, -5.5, 5.5], [5, -5, 5.5], [0, -7, 5], [-18, -1.5, 3], [18, -1.5, 3]], 0, [[-22, -10, 'E2'], [21, -12, 'S2'], [-8, -18, 'E3'], [9, -19, 'S3']]],
    [[[-20, -3, 4.5], [20, -3, 4.5], [-12, -5, 5.5], [12, -5.5, 5.5], [-4, -7, 6], [5, -7.5, 5.5], [-26, -1.5, 2.8], [26, -2, 2.8], [0, -4, 5]], 0, [[-29, -10, 'E2'], [28, -12, 'E3'], [-12, -21, 'S3'], [13, -22, 'E3']]],
    [[[-23, -5, 4.2], [23, -5.5, 4.2], [-14, -7.5, 5.2], [14, -7.5, 5.2], [-5, -9.5, 5.6], [6, -10, 5.2], [-29, -4, 2.5], [29, -4, 2.5], [-18, -2, 1.8], [19, -1.5, 1.6]], 0.3, [[-30, -14, 'E2'], [29, -16, 'E2'], [0, -21, 'E2'], [-18, -1, 'E3'], [17, 0, 'E3']]],
    [[[-25, -8, 4], [-11, -11, 4.5], [4, -12.5, 4.8], [20, -9, 4.2], [29, -5, 2], [-3, -7, 2], [12, -6, 1.6]], 0.45, [[-30, -18, 'E3'], [30, -14, 'E2'], [-3, -4, 'E3'], [12, -2, 'E2']]],
    [[[-26, -11, 3], [-9, -14.5, 3.2], [7, -15.5, 3.4], [22, -12, 2.8], [-17, -9, 1.5]], 0.85, [[-20, -20, 'E3'], [16, -21, 'E2'], [1, -8, 'E3'], [-17, -5, 'E2']]],
    [[[-8, -18, 2], [9, -19, 2.2], [-22, -14, 1.3]], 1, [[-28, -16, 'E3'], [24, -17, 'E3'], [-1, -13, 'E2'], [15, -9, 'E3'], [-15, -8, 'E3']]],
  ], 23);
  writeSprite('effects/dust-big.sprite.json', frames, { durations: [60, 60, 70, 80, 80, 80, 80], tags: [{ name: 'dust', from: 0, to: 6 }], pivot: { x: 48, y: 33 } });
}

// ---------------------------------------------------------------- effects/chip (6×6 × 4): a tumbling stone chip
function chipFx() {
  const shape = [[-1.9, -0.9], [1.1, -1.6], [2, 0.7], [-0.5, 1.6]];
  const frames = range(4).map((k) => {
    const a = (k * 90 + 15) * D2R, ca = Math.cos(a), sa = Math.sin(a);
    const pts = shape.map(([x, y]) => [3 + x * ca - y * sa, 3 + x * sa + y * ca]);
    const g = new Grid(6, 6).poly(pts, (x, y) => (x + y < 5.2 ? 'S1' : x + y < 6.6 ? 'S2' : 'S3'));
    return g.outline('O');
  });
  writeSprite('effects/chip.sprite.json', frames, { durations: [60], tags: [{ name: 'tumble', from: 0, to: 3 }], pivot: { x: 3, y: 3 } });
}

// ---------------------------------------------------------------- effects/flare (48×48 × 4): white-gold landing flash
function ringPx(g, cx, cy, r, ry, c, gap = null) {
  g.fill((x, y) => { const d = Math.hypot((x - cx) / r, (y - cy) / ry); if (Math.abs(d - 1) * Math.min(r, ry) > 0.6) return false; if (gap) { const a = Math.atan2(y - cy, x - cx); return gap(a); } return true; }, c);
}
function flare() {
  const c = 24, frames = [], R = rng(3);
  let g = new Grid(48, 48);
  star(g, c, c, 4, 23, 3.6, 'F3'); star(g, c, c, 4, 16.5, 3.4, 'F3', Math.PI / 4);
  star(g, c, c, 4, 18, 2.2, 'F2'); star(g, c, c, 4, 11, 2, 'F2', Math.PI / 4);
  g.disc(c, c, 9, 'F3'); g.disc(c, c, 7.5, 'F2'); g.disc(c, c, 5.4, 'F1');
  frames.push(g);
  g = new Grid(48, 48);
  ringPx(g, c, c, 15, 15, 'F3'); ringPx(g, c, c, 14, 14, 'F2');
  star(g, c, c, 4, 19.5, 2.2, 'F2');
  g.disc(c, c, 6, 'F3'); g.disc(c, c, 4.5, 'F2'); g.disc(c, c, 2.8, 'F1');
  scatter(g, R, 8, c, c, 17, 22, ['F2', 'F3']);
  frames.push(g);
  g = new Grid(48, 48);
  ringPx(g, c, c, 19, 19, 'F3', (a) => Math.sin(a * 6) > -0.3);
  star(g, c, c, 4, 12, 1.8, 'F3'); g.disc(c, c, 2.4, 'F2');
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; spark(g, c + Math.cos(a) * 14, c + Math.sin(a) * 14, a, 2, 'F2', 'F3'); }
  frames.push(g);
  g = new Grid(48, 48);
  ringPx(g, c, c, 22, 22, 'F4', (a) => Math.sin(a * 6) > 0.4);
  g.set(c, c, 'F3'); g.set(c - 1, c - 1, 'F3');
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.set(Math.floor(c + Math.cos(a) * 17), Math.floor(c + Math.sin(a) * 17), 'F3'); }
  scatter(g, R, 6, c, c, 8, 20, ['F4']);
  frames.push(g);
  writeSprite('effects/flare.sprite.json', frames, { durations: [60], tags: [{ name: 'flare', from: 0, to: 3 }], pivot: { x: 24, y: 24 } });
}

// ---------------------------------------------------------------- effects/shield (88×84 × 15)
// A glass cylinder round a 72×72 castle drawn at (8, 5) on this canvas, enclosing all of it: its
// sides clear the castle by 4 px (x 3.5..84.5), its ground arc sits at row 76 even at the sides
// (castle row 71, below the castle's foot), so no corner of the foot pokes out under it, and its
// top rim is above the flags. opts: h (height fraction), band (angle of the light band, or null),
// flash (0..1 whole-body flash), ripple (radius of a ring from the hit point).
function shieldFrame({ h = 1, band = null, flash = 0, ripple = 0, rippleFade = 0 }) {
  const W = 88, HH = 84, g = new Grid(W, HH);
  const cx = 44, R = 40.5, ry = 7, by = 76, H = 64.5 * h, ty = by - H;
  if (H < 1) return g;
  const xOf = (x) => (x - cx) / R; // -1..1 across the cylinder
  // body: dense at the sides (where we look through more glass), clear in the middle
  for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5, t = xOf(px);
    if (Math.abs(t) > 1) continue;
    const yTopFront = ty + ry * Math.sqrt(1 - t * t), yBotFront = by + ry * Math.sqrt(1 - t * t);
    const yTopBack = ty - ry * Math.sqrt(1 - t * t);
    if (py < yTopBack || py > yBotFront) continue;
    const edge = 1 - Math.sqrt(1 - t * t); // 0 in the middle, 1 at the sides
    let c = null;
    if (py >= yTopFront) {
      if (edge > 0.66) c = 'Q3';
      else if (edge > 0.5) c = checker(x, y) ? 'Q3' : 'Q2';
      else if (edge > 0.32) c = checker(x, y) ? 'Q2' : null;
      else if (edge > 0.18) c = (x % 2 === 0 && y % 2 === 0) ? 'Q2' : null;
      if (flash > 0 && !c) c = flash > 0.7 ? (checker(x, y) ? 'Q1' : 'Q2') : checker(x, y) ? 'Q2' : null;
    } else {
      // the top disc, seen from a little above: a lit checker
      c = checker(x, y) ? 'Q2' : null;
    }
    if (c) g.set(x, y, c);
  }
  // the band of light, sweeping round the cylinder
  if (band != null) {
    const s = Math.sin(band), front = Math.cos(band) > 0;
    const bx = cx + R * s, half = (front ? 3.3 : 2.2) * Math.max(0.45, Math.cos(band));
    for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) {
      const px = x + 0.5, py = y + 0.5, t = xOf(px);
      if (Math.abs(t) > 0.97 || Math.abs(px - bx) > half + 0.5) continue;
      const k = front ? 1 : -1, yt = ty + k * ry * Math.sqrt(1 - t * t), yb = by + k * ry * Math.sqrt(1 - t * t);
      if (py < yt || py > yb) continue;
      if (front) g.set(x, y, Math.abs(px - bx) < half * 0.5 ? 'Q1' : checker(x, y) ? 'Q1' : g.name(x, y) || 'Q2');
      else if (checker(x, y, 1)) g.set(x, y, 'Q2');
    }
  }
  // ripple from the hit point
  if (ripple > 0) {
    const hx = cx, hy = by - H * 0.55;
    for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) {
      const px = x + 0.5, py = y + 0.5, t = xOf(px);
      if (Math.abs(t) > 1 || py < ty + ry * Math.sqrt(1 - t * t) || py > by + ry * Math.sqrt(1 - t * t)) continue;
      const d = Math.hypot((px - hx) / 1.25, py - hy);
      for (const rr of [ripple, ripple * 0.6, ripple * 0.3]) if (rr > 2 && Math.abs(d - rr) < 0.75) g.set(x, y, rippleFade && !checker(x, y) ? 'Q2' : 'Q1');
    }
    if (ripple < 8) { g.disc(hx, hy, 3.8, 'Q1'); g.disc(hx, hy, 1.9, 'F1'); }
  }
  // the rims: a clean pixel ellipse (the inner boundary of a pixel-centre filled ellipse,
  // so the runs shorten smoothly towards the sides), front half bright, back half softer
  const inEll = (x, y, yc) => ((x + 0.5 - cx) / R) ** 2 + ((y + 0.5 - yc) / ry) ** 2 <= 1;
  const rim = (yc, front, back) => {
    for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) {
      if (!inEll(x, y, yc) || (inEll(x - 1, y, yc) && inEll(x + 1, y, yc) && inEll(x, y - 1, yc) && inEll(x, y + 1, yc))) continue;
      const c = y + 0.5 >= yc ? front : back;
      if (c) g.set(x, y, c);
    }
  };
  rim(ty, 'Q1', flash ? 'Q1' : 'Q2'); rim(by, 'Q3', null);
  // the side edges: a 1px line, lit on the left
  const x0 = Math.ceil(cx - R), x1 = Math.floor(cx + R) - 1;
  for (let y = Math.ceil(ty); y <= Math.floor(by); y++) { g.set(x0, y, 'Q2'); g.set(x1, y, 'Q3'); }
  // a faint glow: a 1px dithered halo just outside the silhouette
  const solid = g.clone();
  const inside = (X, Y) => (X >= x0 && X <= x1 && Y + 0.5 >= ty && Y + 0.5 <= by) || inEll(X, Y, ty) || inEll(X, Y, by);
  for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) {
    if (solid.get(x, y) || inside(x, y)) continue;
    let near = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(x + dx, y + dy)) near = true;
    if (near && checker(x, y)) g.set(x, y, y + 0.5 < ty ? 'Q1' : 'Q2');
  }
  return g;
}
function shield() {
  const frames = [];
  // rise: out of the ground, overshooting a little (the CSS easing does)
  for (const h of [0.08, 0.3, 0.6, 0.9, 1.04, 1]) frames.push(shieldFrame({ h, flash: h < 0.5 ? 0.5 : 0 }));
  // idle: the band of light sweeping round the front
  for (let k = 0; k < 6; k++) frames.push(shieldFrame({ band: (-75 + k * 30) * D2R }));
  // hit: flash, ripple, ripple fading
  frames.push(shieldFrame({ flash: 1, ripple: 4.5 }));
  frames.push(shieldFrame({ flash: 0.5, ripple: 13.5 }));
  frames.push(shieldFrame({ ripple: 24, rippleFade: 1 }));
  writeSprite('effects/shield.sprite.json', frames, {
    durations: [60, 60, 60, 60, 60, 60, 120, 120, 120, 120, 120, 120, 60, 60, 60],
    tags: [{ name: 'rise', from: 0, to: 5 }, { name: 'idle', from: 6, to: 11 }, { name: 'hit', from: 12, to: 14 }],
    pivot: { x: 44, y: 83 },
  });
}

mount(); barrel(); fuseSpark(); cannonball(); arrow(); boom(); puff(); dustSmall(); dustBig(); chipFx(); flare(); shield();
