// @ts-nocheck: a standalone Node drawing script, not app code.
// Group B (SPEC.md): the four towers (whole, cracked, crumbling), the four tower
// tops, the four flags (4-frame wave + tattered) and the earth mound, at the 1.5×
// art resolution (castle canvas 72×72, field 480×270).
// Run: node src/lib/art/castles/tools/draw-towers.mjs
//
// Placement contract. Every tower and top is drawn as the LEFT tower on the 72×72
// castle canvas with its foot on row 68. The game mirrors the sprite for the right
// tower and puts the flag pole at column 13 (left) and 58 (right, = the mirror of 13),
// so every silhouette is symmetric about x = 12.5 (col x mirrors to 25 − x) and every
// roof ends in a 2-px apex on cols 12–13. Apex rows: cone, dome and spire tip on
// row 16; the battlements' top row is 19. Tops cover the tower head down to row 37.
// Light comes from the left (as on the keeps), so shading is not mirrored.
import { Grid, writeSprite, checker, rng } from '../../tools/kit.mjs';

const W = 72;
const FOOT = 68;
const C = 12.5; // the axis of symmetry

// ---------------------------------------------------------------------------
// Stone helpers
const STONES = ['S0', 'S1', 'S2', 'S3', 'S4'];
const isStone = (g, x, y) => STONES.includes(g.name(x, y));
const darker = (c) => ({ S0: 'S1', S1: 'S2', S2: 'S3', S3: 'S4', S4: 'S4' })[c] ?? c;
const lighter = (c) => ({ S1: 'S0', S2: 'S1', S3: 'S2', S4: 'S3', S0: 'S0' })[c] ?? c;
/** Cylinder shading across x0..x1 (lit a little in from the left edge, shade on the right). */
function cyl(x, x0, x1) {
  const t = (x - x0) / Math.max(1, x1 - x0);
  return t < 0.07 ? 'S1' : t < 0.34 ? 'S0' : t < 0.55 ? 'S1' : t < 0.8 ? 'S2' : 'S3';
}
/** Flat wall shading: a diagonal light-to-dark ramp from the top left. */
function flat(x, y, x0, x1, y0) {
  const t = (x - x0) / Math.max(1, x1 - x0) + (y - y0) * 0.012;
  return t < 0.08 ? 'S0' : t < 0.55 ? 'S1' : t < 0.88 ? 'S2' : 'S3';
}
/**
 * Stone courses over the stone in a box: mortar lines every `h` rows, staggered
 * joints every `w` columns, and a lit top lip on each block. `bend(x)` curves the
 * courses (a cylinder seen from a little above).
 */
function courses(g, x0, y0, x1, y1, { h = 4, w = 6, bend = () => 0, lip = true, phase = 0 } = {}) {
  const src = g.clone();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!isStone(src, x, y)) continue;
    const yy = y - y0 - bend(x) + phase;
    const row = Math.floor(yy / h), r = ((yy % h) + h) % h;
    const c = src.name(x, y);
    if (r === h - 1) g.set(x, y, darker(c));
    else if ((x + row * Math.floor(w / 2) + 100 * w) % w === 0) g.set(x, y, darker(c));
    else if (lip && r === 0 && (x + row * Math.floor(w / 2) + 100 * w) % w === 1) g.set(x, y, lighter(c));
  }
}
/** A shaped opening: dark inside, a 1-px dressed-stone reveal, a lit sill with a shadow under it. */
function opening(g, x0, y0, x1, y1, { arch = false, sill = true, frame = true } = {}) {
  if (frame) for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
    if (!g.get(x, y)) continue;
    g.set(x, y, x === x0 - 1 || y === y0 - 1 ? 'S0' : 'S3');
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (arch && y === y0 && (x === x0 || x === x1) && x1 - x0 >= 2) continue;
    g.set(x, y, x === x0 && x1 > x0 ? 'D2' : 'D');
  }
  if (arch && x1 - x0 >= 2) { g.set(x0, y0, 'S0'); g.set(x1, y0, 'S3'); }
  if (sill) {
    for (let x = x0 - 2; x <= x1 + 2; x++) { g.set(x, y1 + 1, x <= x0 ? 'S0' : 'S1'); g.set(x, y1 + 2, 'O2'); }
  }
}

// ---------------------------------------------------------------------------
// Damage helpers
function crack(g, pts, c = 'O') {
  const tmp = new Grid(g.w, g.h);
  for (let i = 1; i < pts.length; i++) tmp.line(...pts[i - 1], ...pts[i], 'O');
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (tmp.get(x, y) && isStone(g, x, y)) g.set(x, y, c);
}
/** A bold crack: 2 px wide on the `wide` segments, with a pale lit lip down its left side. */
function boldCrack(g, pts, wide) {
  const before = g.clone();
  crack(g, pts);
  for (let i = 1; i < pts.length; i++) if (wide.includes(i)) {
    const [[ax, ay], [bx, by]] = [pts[i - 1], pts[i]];
    crack(g, [[ax + 1, ay], [bx + 1, by]]);
  }
  for (let y = 0; y < g.h; y++) for (let x = 1; x < g.w; x++) {
    if (g.name(x, y) === 'O' && before.name(x, y) !== 'O' && isStone(g, x - 1, y) && before.name(x - 1, y) === g.name(x - 1, y)) g.set(x - 1, y, 'S0');
  }
}
/** A chipped patch: exposed core S4 with a dark rim on its lower and left edges. */
function chip(g, pts) {
  const tmp = new Grid(g.w, g.h).poly(pts, 'S4');
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    if (!tmp.get(x, y) || !g.get(x, y) || g.name(x, y) === 'O') continue;
    const rim = !tmp.get(x, y + 1) || !tmp.get(x - 1, y);
    g.set(x, y, rim ? 'O2' : 'S4');
  }
}
/** The broken face (crumbling): the dressed stone is gone and the rubble core's courses show. */
function brokenCorner(g, pts) {
  const before = g.clone();
  chip(g, pts);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    if (g.name(x, y) !== 'S4' || before.name(x, y) === 'S4') continue;
    if (y % 4 === 0) g.set(x, y, 'O2');
    else if (y % 4 === 1 && (x + Math.floor(y / 4) * 2) % 5 === 0) g.set(x, y, 'S3');
  }
}
/** A breach: a hole through the wall, dark inside, a broken rim, light on its bottom lip. */
function breach(g, cx, cy, rx, ry, seed) {
  const r = rng(seed);
  const pts = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2, k = 0.72 + r() * 0.42;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  const hole = new Grid(g.w, g.h).poly(pts, 'D');
  const rim = hole.clone().outline('S4', true);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    if (!g.get(x, y) || g.name(x, y) === 'O') continue;
    if (hole.get(x, y)) g.set(x, y, y > cy + ry * 0.3 && x < cx ? 'D2' : 'D');
    else if (rim.get(x, y)) g.set(x, y, y < cy ? 'O2' : 'S4');
  }
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (hole.get(x, y) && !hole.get(x, y + 1) && ['S4', 'O2'].includes(g.name(x, y + 1))) g.set(x, y + 1, 'S1');
}
/** A missing corner: the stone is gone and the broken edge gets a new outline with a shaded core inside it. */
function notch(g, pts) {
  const gone = new Grid(g.w, g.h).poly(pts, 'O');
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (gone.get(x, y)) g.set(x, y, 0);
  const before = g.clone();
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    if (!before.get(x, y) || gone.get(x, y)) continue;
    const n = gone.get(x - 1, y) || gone.get(x + 1, y) || gone.get(x, y - 1) || gone.get(x - 1, y - 1) || gone.get(x + 1, y - 1);
    if (n) {
      g.set(x, y, 'O');
      if (isStone(before, x, y + 1) && !gone.get(x, y + 1)) g.set(x, y + 1, 'S4');
      if (isStone(before, x - 1, y) && !gone.get(x - 1, y) && gone.get(x + 1, y)) g.set(x - 1, y, 'S4');
    }
  }
}
/** A fallen block on the ground: outlined, lit top-left face, shaded foot. Bottom row = FOOT. */
function rubble(g, x, w, h, fill = 'S2', lift = 0) {
  const blk = new Grid(g.w, g.h);
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
    if (dy === h - 1 && (dx === 0 || dx === w - 1)) continue; // rounded top corners
    blk.set(x + dx, FOOT - 1 - dy - lift, 'S2');
  }
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
    const X = x + dx, Y = FOOT - 1 - dy - lift;
    if (!blk.get(X, Y)) continue;
    const top = !blk.get(X, Y - 1), left = !blk.get(X - 1, Y), right = !blk.get(X + 1, Y);
    g.set(X, Y, top && !right ? 'S0' : left ? 'S1' : right || dy === 0 ? darker(fill) : fill);
  }
  // outline round the block, the ground row under it in ink
  const ol = blk.clone().outline('O');
  for (let y = 0; y < g.h; y++) for (let X = 0; X < g.w; X++) if (ol.get(X, y) && !blk.get(X, y)) g.set(X, y, 'O');
}

// ---------------------------------------------------------------------------
// Towers. Each base builder returns the whole tower; d1 adds the cracked damage,
// d2 adds the crumbling damage on top of d1.
function damageFrames(base, d1, d2) {
  const f0 = base();
  const f1 = base(); d1(f1);
  const f2 = base(); d1(f2); d2(f2);
  return [f0, f1, f2];
}
/** A box of outline-and-fill with a shading function. */
function body(g, x0, y0, x1, y1, shade) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const edge = x === x0 || x === x1 || y === y0 || y === y1;
    g.set(x, y, edge ? 'O' : shade(x, y));
  }
}
/** A plinth / base ring: rows y0..FOOT, cols x0..x1, lit top lip, cylinder or flat shading. */
function plinth(g, x0, y0, x1, { round = false } = {}) {
  for (let y = y0; y <= FOOT; y++) for (let x = x0; x <= x1; x++) {
    const edge = x === x0 || x === x1 || y === y0 || y === FOOT;
    let c = round ? cyl(x, x0 + 1, x1 - 1) : flat(x, y, x0 + 1, x1 - 1, y0);
    if (y === y0 + 1) c = x < x1 - 4 ? 'S0' : 'S1';
    if (y === FOOT - 1) c = darker(darker(c));
    g.set(x, y, edge ? 'O' : c);
  }
  // a mortar joint or two along the plinth
  for (let x = x0 + 4; x < x1 - 1; x += 7) for (let y = y0 + 2; y < FOOT - 1; y++) g.set(x, y, darker(g.name(x, y)));
}

function roundTower() {
  const g = new Grid(W, W);
  const x0 = 4, x1 = 21;
  body(g, x0, 33, x1, 64, (x) => cyl(x, x0 + 1, x1 - 1));
  // courses curve down at the middle (we look at the drum from a little above)
  courses(g, x0 + 1, 34, x1 - 1, 63, { h: 4, w: 5, bend: (x) => (x >= 8 && x <= 17 ? 1 : 0) });
  // a string course round the middle: a lit roll, a shadow under it
  for (let x = x0 + 1; x < x1; x++) {
    const b = x >= 8 && x <= 17 ? 1 : 0;
    g.set(x, 50 + b, x < 15 ? 'S0' : 'S1'); g.set(x, 51 + b, 'O2');
  }
  // the cross slit (2-px stem on the axis) and a lower arrow slit
  opening(g, 12, 39, 13, 47, { sill: true });
  opening(g, 10, 42, 15, 43, { sill: false, frame: false });
  g.set(12, 42, 'D'); g.set(13, 42, 'D');
  opening(g, 12, 55, 13, 59, { sill: true });
  // the base ring
  plinth(g, 2, 62, 23, { round: true });
  return g;
}
function roundCracked(g) {
  notch(g, [[15, 30], [23, 30], [23, 48], [21.5, 46], [20, 43], [18.5, 41.5], [17.5, 38], [16, 36]]);
  boldCrack(g, [[19, 46], [18, 49], [19, 52], [17, 55], [18, 58], [17, 61]], [1, 2, 3, 4]);
  rubble(g, 24, 6, 4); rubble(g, 31, 4, 3, 'S3'); rubble(g, 0, 3, 3, 'S1');
}
function roundCrumble(g) {
  brokenCorner(g, [[5, 37], [12, 37], [11, 40], [11.5, 43], [9.5, 46], [8, 48.5], [5, 47]]);
  breach(g, 12, 56, 4.6, 4, 7);
  crack(g, [[7, 52], [6, 55], [7, 58]]);
  rubble(g, -1, 6, 4); rubble(g, 1, 4, 3, 'S1', 3); rubble(g, 21, 9, 4, 'S3'); rubble(g, 23, 5, 4, 'S2', 3); rubble(g, 31, 5, 3);
}

function squareTower() {
  const g = new Grid(W, W);
  const x0 = 2, x1 = 23;
  body(g, x0, 33, x1, 63, (x, y) => flat(x, y, x0 + 1, x1 - 1, 33));
  courses(g, x0 + 3, 34, x1 - 3, 62, { h: 4, w: 7 });
  // quoins: alternating long and short dressed blocks down both corners
  for (let y = 34; y <= 62; y++) {
    const k = Math.floor((y - 34) / 4), r = (y - 34) % 4, long = k % 2 === 0;
    for (const [side, xa] of [[0, x0 + 1], [1, x1 - 1]]) {
      const len = long ? 4 : 2;
      for (let i = 0; i < len; i++) {
        const x = side === 0 ? xa + i : xa - i;
        g.set(x, y, r === 3 ? (side ? 'S4' : 'S2') : side ? (r === 0 ? 'S2' : 'S3') : r === 0 || i === 0 ? 'S0' : 'S1');
      }
      if (r !== 3) g.set(side === 0 ? xa + len : xa - len, y, side ? 'S4' : 'S3');
    }
  }
  // the arched window with a hood moulding, and a small slit lower down
  for (let x = 9; x <= 16; x++) { g.set(x, 39, x < 13 ? 'S0' : 'S1'); g.set(x, 40, 'O2'); }
  opening(g, 11, 42, 14, 49, { arch: true });
  g.set(12, 42, 'D'); g.set(13, 42, 'D');
  for (let y = 43; y <= 49; y++) { g.set(12, y, y === 46 ? 'D' : 'D'); }
  for (let x = 11; x <= 14; x++) g.set(x, 46, 'O2'); // the transom bar
  opening(g, 12, 55, 13, 58);
  // the plinth, stepped out one column each side
  for (let x = x0 + 1; x < x1; x++) { g.set(x, 61, 'S0'); g.set(x, 62, 'S2'); }
  plinth(g, 1, 63, 24);
  return g;
}
function squareCracked(g) {
  notch(g, [[1, 30], [10, 30], [9, 34], [8.5, 37.5], [7.5, 40], [6, 43], [4.5, 46], [1, 48]]);
  boldCrack(g, [[6, 46], [7, 49], [6, 52], [8, 55], [7, 58], [8, 61]], [1, 2, 3, 4]);
  rubble(g, 25, 6, 4, 'S3'); rubble(g, 32, 4, 3); rubble(g, 0, 3, 3, 'S1');
}
function squareCrumble(g) {
  brokenCorner(g, [[14, 37], [23, 37], [23, 50], [21, 48], [19.5, 50], [18, 46], [16, 43], [14.5, 40]]);
  breach(g, 14, 57, 4.6, 3.8, 3);
  crack(g, [[9, 51], [8, 54], [9, 57]]);
  rubble(g, -1, 6, 4); rubble(g, 1, 4, 3, 'S1', 3); rubble(g, 21, 9, 4, 'S3'); rubble(g, 23, 5, 4, 'S2', 3); rubble(g, 31, 5, 3);
}

function slimTower() {
  const g = new Grid(W, W);
  // a short recessed curtain wall joining the shaft to the keep (cols 19..20; the keep's own
  // outline is col 21), so no ground or glow shows between them: shaded stone, its coursing
  // in S4, a cap of ink under the collar. Drawn first, so the shaft's outline stays in front.
  for (let y = 39; y <= FOOT; y++) for (let x = 19; x <= 20; x++) {
    g.set(x, y, y === 39 ? 'O' : y === FOOT ? 'O' : (y - 40) % 4 === 3 ? 'S4' : x === 19 ? 'S3' : 'S2');
  }
  // the shaft, cols 7..18
  body(g, 7, 39, 18, 64, (x) => cyl(x, 8, 17));
  courses(g, 8, 40, 17, 63, { h: 4, w: 4, bend: (x) => (x >= 10 && x <= 15 ? 1 : 0) });
  // the head: a wide collar on corbels (machicolations) under the roof, cols 2..23
  body(g, 2, 33, 23, 38, (x) => cyl(x, 3, 22));
  for (let x = 3; x <= 22; x++) { g.set(x, 34, x < 16 ? 'S0' : 'S1'); g.set(x, 37, darker(g.name(x, 37))); }
  // corbels: stepped brackets under the collar with dark drop-slots between them
  const CORB = [3, 4, 7, 8, 11, 12, 13, 14, 17, 18, 21, 22];
  for (let x = 3; x <= 22; x++) {
    const corb = CORB.includes(x);
    g.set(x, 38, corb ? (x < 13 ? 'S1' : 'S3') : 'D');
    g.set(x, 39, corb ? 'O' : g.get(x, 39) ? g.name(x, 39) : 0);
    if (!corb && x >= 8 && x <= 17) g.set(x, 38, 'D');
  }
  for (let x = 2; x <= 23; x++) if (!g.get(x, 39) && x !== 2 && x !== 23) g.set(x, 39, 0);
  g.set(2, 38, 'O'); g.set(23, 38, 'O'); g.set(2, 39, 0); g.set(23, 39, 0);
  for (const x of CORB) { g.set(x, 39, x >= 7 && x <= 18 ? g.name(x, 39) : 'O'); }
  // two slits with sills
  opening(g, 12, 44, 13, 49);
  opening(g, 12, 54, 13, 58);
  // the splayed foot, cols 4..21 at the bottom
  for (let y = 60; y <= FOOT; y++) {
    const t = (y - 60) / (FOOT - 60), half = 5.5 + Math.pow(t, 1.6) * 4.5;
    const a = Math.round(C - half - 0.5), b = Math.round(C + half - 0.5);
    for (let x = a; x <= b; x++) {
      const edge = x === a || x === b || y === FOOT;
      let c = cyl(x, a + 1, b - 1);
      if (y === 61) c = 'S0'; if (y === FOOT - 1) c = darker(darker(c));
      g.set(x, y, edge ? 'O' : c);
    }
  }
  for (let x = 8; x < 18; x++) g.set(x, 60, 'O');
  return g;
}
function slimCracked(g) {
  notch(g, [[14, 30], [24, 30], [24, 50], [20, 47], [18.5, 44], [17, 41], [15.5, 37]]);
  boldCrack(g, [[16, 44], [15, 47], [16, 50], [14, 53], [15, 56], [14, 59]], [1, 2, 3, 4]);
  rubble(g, 23, 6, 4, 'S3'); rubble(g, 30, 4, 3); rubble(g, 0, 3, 3, 'S1');
}
function slimCrumble(g) {
  brokenCorner(g, [[3, 34], [11, 34], [10.5, 39], [11.5, 42], [10, 45], [8.5, 47], [7, 46], [3, 39]]);
  breach(g, 12.5, 56, 3.8, 3.6, 11);
  rubble(g, -1, 6, 4); rubble(g, 1, 4, 3, 'S1', 3); rubble(g, 20, 9, 4, 'S3'); rubble(g, 22, 5, 4, 'S2', 3); rubble(g, 30, 5, 3);
}

function bastionTower() {
  const g = new Grid(W, W);
  // the upper wall, cols 3..22, rows 33..45
  body(g, 3, 33, 22, 46, (x) => cyl(x, 4, 21));
  courses(g, 4, 34, 21, 45, { h: 4, w: 6 });
  // the round gunport, a ring of dressed voussoirs round a dark hole, centred on the axis
  const GUN = [
    '..kkkkkk..',
    '.kRRRsssk.',
    'kRqDDDDsSk',
    'kqDDDDDDSk',
    'kqDDDDDDSk',
    'kqDDDDDDSk',
    'kRqDDDDSSk',
    '.kRsssSSk.',
    '..kkkkkk..',
  ];
  const GC = { k: 'S4', R: 'S0', q: 'S1', D: 'D', s: 'S2', S: 'S3' };
  GUN.forEach((row, i) => [...row].forEach((ch, j) => { if (GC[ch]) g.set(8 + j, 36 + i, GC[ch]); }));
  g.set(10, 39, 'D2'); g.set(10, 40, 'D2'); g.set(10, 41, 'D2');
  // the sloped talus, rows 49..FOOT, widening from cols 3..22 to 0..25
  for (let y = 49; y <= FOOT; y++) {
    const t = (y - 49) / (FOOT - 49), half = 10 + t * 3;
    const a = Math.round(C - half), b = Math.round(C + half - 1);
    for (let x = a; x <= b; x++) {
      const edge = x === a || x === b || y === FOOT;
      let c = cyl(x, a + 1, b - 1);
      if (y > 58 && c === 'S0') c = 'S1';
      if (y > 63 && x > 12 && c === 'S2') c = 'S3';
      g.set(x, y, edge ? 'O' : c);
    }
    g.set(a + 1, y, y < 62 ? 'S0' : 'S1');
  }
  courses(g, 1, 50, 24, FOOT - 1, { h: 4, w: 7, phase: 1 });
  // the roll moulding, rows 45..48, cols 1..24, rounded ends
  for (let y = 45; y <= 48; y++) for (let x = 1; x <= 24; x++) {
    if ((x === 1 || x === 24) && (y === 45 || y === 48)) continue;
    const edge = x === 1 || x === 24 || y === 45 || y === 48 || ((x === 2 || x === 23) && (y === 45 || y === 48));
    g.set(x, y, edge ? 'O' : y === 46 ? (x < 17 ? 'S0' : 'S1') : x < 9 ? 'S1' : 'S3');
  }
  return g;
}
function bastionCracked(g) {
  notch(g, [[15, 30], [23, 30], [23, 46], [21, 44.5], [19.5, 42], [18.5, 39.5], [17, 36.5]]);
  boldCrack(g, [[18, 50], [17, 53], [18, 56], [16, 59], [17, 62], [16, 65]], [1, 2, 3, 4]);
  rubble(g, 26, 6, 4, 'S3'); rubble(g, 33, 4, 3); rubble(g, 0, 3, 3, 'S1');
}
function bastionCrumble(g) {
  brokenCorner(g, [[4, 37], [10, 37], [9, 39.5], [7.5, 41], [8, 43.5], [6, 45], [4, 45]]);
  breach(g, 13, 58, 5, 4.2, 5);
  rubble(g, -1, 6, 4); rubble(g, 1, 4, 3, 'S1', 3); rubble(g, 22, 9, 4, 'S3'); rubble(g, 24, 5, 4, 'S2', 3); rubble(g, 32, 5, 3);
}

const TOWERS = {
  round: [roundTower, roundCracked, roundCrumble],
  square: [squareTower, squareCracked, squareCrumble],
  slim: [slimTower, slimCracked, slimCrumble],
  bastion: [bastionTower, bastionCracked, bastionCrumble],
};
for (const [name, [base, d1, d2]] of Object.entries(TOWERS)) {
  writeSprite(`castle/tower-${name}.sprite.json`, damageFrames(base, d1, d2), {
    durations: [100],
    tags: [{ name: 'whole', from: 0, to: 0 }, { name: 'cracked', from: 1, to: 1 }, { name: 'crumbling', from: 2, to: 2 }],
    pivot: { x: 36, y: FOOT },
  });
}

// ---------------------------------------------------------------------------
// Tower tops (1 frame each). Roof in team tones: T base, TD shade (right), TL light (left).
// Shapes are filled, then g.outline() adds the 1-px ink round them.
const span = (half) => [Math.round(C - half), Math.round(C + half) - 1];
/** A gold ball finial: fill rows 17–18 on cols 12–13 (its outline tops out on row 16). */
function finial(g) {
  g.set(12, 17, 'Y1'); g.set(13, 17, 'Y2'); g.set(12, 18, 'Y2'); g.set(13, 18, 'Y3');
}
/** A stone collar under a roof, fill rows y0..y1. */
function collar(g, x0, x1, y0, y1) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g.set(x, y, y === y0 ? 'O2' : y === y0 + 1 ? (x < 17 ? 'S0' : 'S1') : cyl(x, x0, x1));
}
/** The team skirt: fill rows y0..y1, a gold stripe on row y0 + 1. */
function teamBand(g, x0, x1, y0, y1) {
  for (let y = y0; y <= y1; y++) for (let x = x0 + (y === y1 ? 1 : 0); x <= x1 - (y === y1 ? 1 : 0); x++) {
    let c = x < 9 ? 'TL' : x < 18 ? 'T' : 'TD';
    if (y === y0 + 1) c = x < 18 ? 'Y2' : 'Y3';
    if (y === y1) c = x < 9 ? 'T' : 'TD';
    g.set(x, y, c);
  }
}
/** Roof shingles: every third row a darker scalloped course. */
function shingles(g, y0, y1, step = 3) {
  for (let y = y0; y <= y1; y++) {
    if ((y - y0) % step !== step - 1) continue;
    for (let x = 0; x < W; x++) {
      const c = g.name(x, y);
      if (!['T', 'TL', 'TD'].includes(c)) continue;
      if ((x + Math.floor((y - y0) / step) * 2) % 4 === 0) continue;
      g.set(x, y, c === 'TL' ? 'T' : c === 'T' ? 'TD' : 'O2');
    }
  }
}

function topCone() {
  const g = new Grid(W, W);
  finial(g);
  for (let y = 19; y <= 20; y++) { g.set(12, y, 'T'); g.set(13, y, 'TD'); }
  // a concave cone flaring to cols 1..24 at the eave (row 33)
  for (let y = 21; y <= 33; y++) {
    const t = (y - 20) / 13, half = 1 + Math.pow(t, 1.55) * 10.5;
    const [a, b] = span(half);
    for (let x = a; x <= b; x++) g.set(x, y, x <= 12 ? 'T' : 'TD');
    // the light catches a band down the left face; the far left edge turns away
    const l = Math.round(C - half * 0.62);
    g.set(l, y, 'TL'); if (y > 25) g.set(l - 1, y, 'TL');
    if (y > 27) g.set(l + 1, y, 'TL');
  }
  shingles(g, 22, 33, 3);
  // the eave: a lit lip, then shade
  for (let x = 1; x <= 24; x++) g.set(x, 34, x < 10 ? 'TL' : x <= 12 ? 'T' : 'TD');
  collar(g, 3, 22, 35, 36);
  g.outline('O');
  return g;
}
function topBattlements() {
  const g = new Grid(W, W);
  // the parapet: merlons on cols 2–6, 10–15, 19–23 (fill from row 20, so the outline is row 19)
  const merlon = (x) => (x >= 2 && x <= 6) || (x >= 10 && x <= 15) || (x >= 19 && x <= 23);
  for (let y = 20; y <= 30; y++) for (let x = 1; x <= 24; x++) {
    if (y < 26 && !merlon(x)) continue;
    if (y < 26 && (x === 1 || x === 24)) continue;
    g.set(x, y, flat(x, y, 1, 24, 20));
  }
  courses(g, 1, 20, 24, 30, { h: 4, w: 6, phase: 2 });
  for (let x = 1; x <= 24; x++) {
    if (merlon(x)) g.set(x, 20, x < 17 ? 'S0' : 'S1');
    else g.set(x, 26, x < 17 ? 'S0' : 'S1'); // lit crenel sills
  }
  // the inner face of each merlon, in shade, seen through the crenel
  for (const x of [7, 16]) for (let y = 21; y <= 25; y++) g.set(x, y, 'S3');
  for (const x of [7, 16]) g.set(x, 20, 'S2');
  // an arrow slit in the middle merlon
  for (let y = 21; y <= 24; y++) { g.set(12, y, 'D'); g.set(13, y, 'D'); }
  // machicolations: the parapet stands out on corbels with drop-slots between them
  const CORB = [2, 3, 6, 7, 10, 11, 14, 15, 18, 19, 22, 23];
  for (let x = 1; x <= 24; x++) g.set(x, 31, 'O2');
  for (let y = 32; y <= 33; y++) for (let x = 2; x <= 23; x++) {
    const corb = CORB.includes(x);
    g.set(x, y, corb ? (y === 32 ? (x < 13 ? 'S1' : 'S2') : x < 13 ? 'S2' : 'S3') : 'D');
  }
  teamBand(g, 3, 22, 34, 36);
  g.outline('O');
  return g;
}
function topDome() {
  const g = new Grid(W, W);
  finial(g);
  for (let y = 19; y <= 21; y++) { g.set(12, y, 'T'); g.set(13, y, 'TD'); }
  // the onion: widest (cols 2..23) on rows 29–30, pinched in to a neck at row 33
  const HALF = { 22: 1, 23: 1.5, 24: 2.5, 25: 4, 26: 6, 27: 8, 28: 9.5, 29: 10.5, 30: 11, 31: 11, 32: 10, 33: 8 };
  for (let y = 22; y <= 33; y++) {
    const h = HALF[y], [a, b] = span(h);
    for (let x = a; x <= b; x++) {
      let c = x <= 12 ? 'T' : 'TD';
      if (x <= a + 1 && y >= 26 && y <= 31) c = 'T';
      if (y === 33) c = x <= 12 ? 'TD' : 'O2';
      g.set(x, y, c);
    }
    // ribs bowing out with the bulge
    if (y >= 23 && y <= 32) { g.set(Math.round(C - h * 0.55), y, 'TD'); g.set(Math.round(C + h * 0.55) - 1, y, 'O2'); }
  }
  // the highlight on the upper-left of the bulge
  for (const [x, y] of [[9, 24], [8, 25], [7, 26], [6, 27], [5, 28], [4, 29], [4, 30], [8, 26], [7, 27], [6, 28], [5, 29], [5, 30], [10, 23]]) g.set(x, y, 'TL');
  g.set(11, 22, 'TL'); g.set(10, 23, 'TL');
  collar(g, 4, 21, 34, 36);
  g.outline('O');
  return g;
}
function topSpire() {
  const g = new Grid(W, W);
  finial(g);
  // the central needle: cols 12–13 at row 19, out to cols 8..17 at row 31
  for (let y = 19; y <= 31; y++) {
    const half = 1 + ((y - 19) / 12) * 4, [a, b] = span(half);
    for (let x = a; x <= b; x++) g.set(x, y, x <= 12 ? 'T' : 'TD');
    g.set(Math.round(C - half * 0.6), y, 'TL');
  }
  shingles(g, 21, 31, 3);
  // two corner spires (cols 3–6 and 19–22), with gold tips
  for (const cx of [4.5, 20.5]) {
    g.set(Math.floor(cx), 24, 'Y2'); g.set(Math.ceil(cx), 24, 'Y3');
    for (let y = 25; y <= 31; y++) {
      const half = 1 + ((y - 25) / 6) * 1.2;
      const a = Math.round(cx - half), b = Math.round(cx + half) - 1;
      for (let x = a; x <= b; x++) g.set(x, y, x <= Math.floor(cx) ? 'T' : 'TD');
      g.set(a, y, 'TL');
    }
  }
  // a stone ring with tiny corbels, then the team skirt
  for (let x = 2; x <= 23; x++) { g.set(x, 32, x < 17 ? 'S0' : 'S1'); g.set(x, 33, x % 3 === 0 ? 'D' : x < 13 ? 'S2' : 'S3'); }
  teamBand(g, 2, 23, 34, 36);
  g.outline('O');
  return g;
}
const TOPS = { cone: topCone, battlements: topBattlements, dome: topDome, spire: topSpire };
for (const [name, fn] of Object.entries(TOPS)) {
  writeSprite(`castle/top-tower-${name}.sprite.json`, [fn()], { durations: [100], pivot: { x: 36, y: FOOT } });
}

// ---------------------------------------------------------------------------
// Flags: 15×15, pole in column 1 (gold finial on row 0), pole foot (1, 14) = pivot.
// Frames 0–3 wave, frame 4 tattered and drooping.
const FW = 15;
function pole(g) { g.vline(1, 1, 14, 'O'); g.set(1, 0, 'Y2'); g.set(0, 1, 'O'); g.set(2, 1, 'O'); g.set(1, 1, 'Y3'); g.set(1, 0, 'Y2'); }
/** Outlines a mask of cloth (4-neighbour, never over the pole column) into g. */
function inkCloth(g, mask, minX = 2) {
  for (let y = 0; y < FW; y++) for (let x = minX; x < FW; x++) {
    if (mask.get(x, y)) { g.set(x, y, mask.name(x, y)); continue; }
    if (mask.get(x - 1, y) || mask.get(x + 1, y) || mask.get(x, y - 1) || mask.get(x, y + 1)) g.set(x, y, 'O');
  }
}
// The travelling wave: column i (from the hoist) sits off = round(amp_i · sin(φ_f − i·K)).
const K = 0.62;
const phase = (f, i) => (f * Math.PI) / 2 - i * K;
const amp = (i) => Math.min(1.25, i * 0.13);
/** Fold tone: lit where the cloth tips toward the light, dark where it turns away. */
function foldTone(f, i) {
  if (amp(i) < 0.35) return 'T';
  const c = Math.cos(phase(f, i));
  return c > 0.45 ? 'TL' : c < -0.45 ? 'TD' : 'T';
}
const gold = (tone) => (tone === 'TL' ? 'Y1' : tone === 'TD' ? 'Y3' : 'Y2');
/**
 * Flying cloths. top[i] / bot[i]: the interior rows (relative to row 2) of column x = i + 2.
 * stripe(i, r) marks gold (r = row relative to the cloth's top). cut[f][i] = [r0, r1] cut out.
 */
function flying(f, top, bot, { stripe = () => false, cut = null } = {}) {
  const g = new Grid(FW, FW), mask = new Grid(FW, FW);
  top.forEach((t0, i) => {
    const x = i + 2, off = Math.round(amp(i) * Math.sin(phase(f, i)));
    const tone = foldTone(f, i);
    for (let r = t0; r <= bot[i]; r++) {
      const c = cut && cut[f][i];
      if (c && r >= c[0] && r <= c[1]) continue;
      let col = r === bot[i] && tone !== 'TL' ? 'TD' : tone;
      if (stripe(i, r)) col = gold(tone);
      mask.set(x, 2 + r + off, col);
    }
  });
  inkCloth(g, mask);
  pole(g);
  return g;
}
// pennant: a long tapering streamer, a gold stripe down its middle
const PEN_T = [1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4];
const PEN_B = [8, 8, 8, 8, 8, 7, 7, 7, 6, 6, 5, 5];
const pennant = (f) => flying(f, PEN_T, PEN_B, { stripe: (i, r) => (r === 4 || r === 5) && i < 11 && i > 0 });
// swallowtail: a square cloth with a gold band at the hoist and a V cut whose depth breathes
const SW_T = Array(11).fill(1), SW_B = Array(11).fill(8);
const SW_CUT = [
  [0, 0, 0, 0, 0, 0, 0, 0, [4, 5], [4, 5], [3, 6]],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, [4, 5], [4, 5]],
  [0, 0, 0, 0, 0, 0, 0, [4, 5], [4, 5], [3, 6], [3, 6]],
  [0, 0, 0, 0, 0, 0, 0, 0, [4, 5], [4, 5], [3, 6]],
];
const swallow = (f) => flying(f, SW_T, SW_B, { stripe: (i) => i === 2 || i === 3, cut: SW_CUT });

/**
 * Hanging cloths (a banner on a crossbar, a gonfalon). Rows swing sideways, more toward
 * the hem; the hem ripples ±1 row, so the free end travels 2 px and the tails change
 * shape; the fold band walks across one column a frame. emblem(i, y) marks gold.
 */
function hanging(f, { x0, x1, top, hem, tails, crossbar, emblem = () => false }) {
  const g = new Grid(FW, FW), mask = new Grid(FW, FW);
  const sx = (y) => Math.round(Math.min(1.2, Math.max(0, y - top - 2) * 0.16) * Math.sin(phase(f, (y - top) * 1.2)));
  const hemAt = (i) => hem + Math.round(1.1 * Math.sin(phase(f, i) - 1.0)) - (tails.includes(i) ? 2 : 0);
  for (let i = 1; i < x1 - x0; i++) {
    const b = hemAt(i);
    for (let y = top + 1; y < b; y++) {
      const band = (i - f * 2 + 40) % 8; // a lit fold and its shadow, moving two columns a frame
      let tone = band <= 1 ? 'TL' : band === 2 || band === 3 ? 'TD' : y === b - 1 ? 'TD' : 'T';
      if (emblem(i, y)) tone = gold(tone);
      mask.set(x0 + i + sx(y), y, tone);
    }
  }
  inkCloth(g, mask, x0 === 1 ? 2 : 1);
  g.hline(x0, x1, top, 'O');
  if (crossbar) { g.hline(1, x1 + 1, crossbar, 'O'); g.set(x1 + 1, crossbar, 'Y2'); }
  pole(g);
  return g;
}
// banner: cloth cols 3..12 under a crossbar on row 1, a gold lozenge on it, a dovetailed hem
const banner = (f) => hanging(f, {
  x0: 3, x1: 12, top: 2, hem: 13, tails: [4, 5], crossbar: 1,
  emblem: (i, y) => Math.abs(i - 4.5) + Math.abs(y - 7) <= 2 && !(Math.abs(i - 4.5) + Math.abs(y - 7) <= 0.5),
});
// gonfalon: hung from the pole top, a gold band, three tails
const gonfalon = (f) => hanging(f, {
  x0: 1, x1: 11, top: 1, hem: 13, tails: [3, 6], crossbar: 0,
  emblem: (i, y) => y === 4,
});

// Tattered, drooping frames: the wind has dropped and the cloth is torn.
// lens[i] = the last cloth row of column i (from x = x0), holes = cut pixels.
function tattered({ x0, top, lens, holes = [], stripe = () => false, lean = [], bent = false }) {
  const g = new Grid(FW, FW), mask = new Grid(FW, FW);
  lens.forEach((len, i) => {
    for (let y = top; y <= len; y++) {
      if (holes.some(([hx, hy]) => hx === i && hy === y)) continue;
      const x = x0 + i + (lean[y] ?? 0);
      let c = i === 0 ? 'T' : i === lens.length - 1 ? 'TD' : (i + Math.floor(y / 3)) % 3 === 0 ? 'TD' : 'T';
      if (stripe(i, y)) c = c === 'TD' ? 'Y3' : 'Y2';
      mask.set(x, y, c);
    }
  });
  inkCloth(g, mask, 2);
  if (bent) { g.hline(1, 6, 1, 'O'); g.set(7, 2, 'O'); g.set(8, 3, 'O'); g.set(9, 4, 'Y3'); }
  pole(g);
  return g;
}
const TATTERED = {
  pennant: () => tattered({ x0: 2, top: 2, lens: [11, 12, 9, 10, 6], holes: [[2, 7], [2, 8]], stripe: (i) => i === 2, lean: { 10: 1, 11: 1, 12: 1 } }),
  swallowtail: () => tattered({ x0: 2, top: 2, lens: [12, 10, 11, 7, 11, 9], holes: [[3, 5], [3, 6], [4, 6]], stripe: (i) => i === 1, lean: { 11: 1, 12: 1 } }),
  banner: () => tattered({ x0: 3, top: 3, lens: [12, 10, 12, 8, 11, 12, 9], holes: [[3, 6], [4, 6], [4, 7]], stripe: (i, y) => (i === 2 || i === 3) && y >= 5 && y <= 7, bent: true }),
  gonfalon: () => tattered({ x0: 2, top: 2, lens: [13, 9, 12, 11, 7, 10], holes: [[2, 7], [3, 7], [3, 8]], stripe: (i, y) => y === 4, lean: { 10: 1, 11: 1, 12: 1, 13: 1 } }),
};

const FLAGS = { banner, gonfalon, pennant, swallowtail: swallow };
for (const [name, fn] of Object.entries(FLAGS)) {
  const frames = [0, 1, 2, 3].map(fn);
  frames.push(TATTERED[name]());
  writeSprite(`castle/flag-${name}.sprite.json`, frames, {
    durations: [180, 180, 180, 180, 400],
    tags: [{ name: 'wave', from: 0, to: 3 }, { name: 'tattered', from: 4, to: 4 }],
    pivot: { x: 1, y: 14 },
  });
}

// ---------------------------------------------------------------------------
// Mound 78×18, placed at castle (−3, 64): the castle's foot (row 68) is the mound's
// row 4. A broad trodden top (rows 0–5), sides that fall away lit on the left and
// shaded on the right, a front face of earth with strata, pebbles and a few grass
// tufts on the rim, and a foot dithered out into the clearing's dirt. No outline.
function mound() {
  const MW = 78, MH = 18, g = new Grid(MW, MH), r = rng(42);
  // the first earth column on each row (mirrored on the right)
  const LEFT = [14, 10, 7, 5, 4, 3, 3, 2, 2, 2, 1, 1, 1, 0, 0, 0, 0, 0];
  const TOPL = [14, 10, 8, 7, 7, 8]; // the plateau's first column on rows 0..5
  for (let y = 0; y < MH; y++) for (let x = LEFT[y]; x <= MW - 1 - LEFT[y]; x++) {
    const xr = MW - 1 - x, fromL = x - LEFT[y], fromR = xr - LEFT[y];
    let c = 'E2';
    if (y <= 5 && x >= TOPL[y] && xr >= TOPL[y]) {
      c = y <= 1 ? 'E0' : y <= 3 ? (x < 55 ? 'E1' : checker(x, y) ? 'E1' : 'E2') : 'E1';
      if (y >= 4 && xr < 16) c = checker(x, y) ? 'E1' : 'E2';
      if (y === 5) c = checker(x, y) ? 'E1' : 'E2'; // the brow, rolling over into the face
    } else {
      // the slopes: lit on the left, shade on the right
      if (fromL <= 4 && y <= 12) c = fromL <= 1 || y <= 6 ? 'E1' : checker(x, y) ? 'E1' : 'E2';
      if (fromR <= 5 && y <= 13) c = fromR <= 2 || y <= 5 ? 'E3' : checker(x, y) ? 'E3' : 'E2';
    }
    // the face: shade gathering under the brow, faint strata
    if (y === 6 && c === 'E2' && fromL > 4 && fromR > 5 && checker(x, y)) c = 'E1';
    if (y === 7 && c === 'E2' && fromL > 4 && fromR > 5 && x % 4 === 0) c = 'E1';
    if ((y === 10 && (x * 7) % 11 < 3) || (y === 12 && (x * 5) % 13 < 2)) if (c === 'E2') c = 'E3';
    // the foot runs out into the clearing: E2 with an E1 scatter, a full checker at the ends
    const end = Math.min(fromL, fromR) < 7;
    if (y === 14 && (end ? checker(x, y) && fromL < 7 : x % 5 === 0)) c = 'E1';
    if (y === 15 && (end ? checker(x, y) : x % 4 === 0)) c = 'E1';
    if (y === 16 && (end ? checker(x, y) : x % 3 === 1)) c = 'E1';
    if (y === 17 && (end ? checker(x, y) : x % 2 === 1)) c = 'E1';
    g.set(x, y, c);
  }
  // earth texture on the face: a few darker clods and lighter grains
  for (let k = 0; k < 22; k++) {
    const x = 4 + Math.floor(r() * (MW - 8)), y = 7 + Math.floor(r() * 7);
    if (g.name(x, y) === 'E2') { g.set(x, y, r() < 0.6 ? 'E3' : 'E1'); if (r() < 0.4 && g.name(x + 1, y) === 'E2') g.set(x + 1, y, 'E3'); }
  }
  // pebbles: lit stone, a dark shadow under them
  for (const [x, y, w] of [[7, 9, 2], [18, 11, 1], [29, 8, 2], [41, 12, 1], [52, 9, 2], [63, 11, 1], [70, 8, 2], [24, 13, 1], [46, 7, 1], [35, 14, 2]]) {
    g.set(x, y, 'S1'); if (w > 1) g.set(x + 1, y, 'S3');
    g.set(x, y + 1, 'E4'); if (w > 1) g.set(x + 1, y + 1, 'E4'); g.set(x + w, y + 1, 'E3');
  }
  // a few grass tufts on the rim, near the ends where no castle stands
  for (const [x, y] of [[9, 1], [14, 0], [5, 3], [66, 1], [71, 3], [61, 0]]) {
    g.set(x, y, 'G2'); g.set(x + 1, y, 'G3'); g.set(x + 1, y - 1, 'G1'); g.set(x - 1, y, 'G1');
    if (y - 1 >= 0) g.set(x, y - 1, 'G2');
  }
  for (const [x, y] of [[3, 6], [74, 7], [1, 11], [76, 12]]) { g.set(x, y, 'G2'); g.set(x, y - 1, 'G1'); g.set(x + 1, y, 'G3'); }
  return g;
}
writeSprite('castle/mound.sprite.json', [mound()], { durations: [100], pivot: { x: 39, y: 4 } });
