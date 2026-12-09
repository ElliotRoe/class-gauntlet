// @ts-nocheck: a standalone Node drawing script, not app code.
// Group E (art at 1.5×: field 480×270): the battlefield background, the separate scenery sprites, the UI icons,
// the Castles logo and the two dirt tiles. Run: node src/lib/art/castles/tools/draw-scenery.mjs
import { Grid, writeSprite, rng, checker } from '../../tools/kit.mjs';

// ---------------------------------------------------------------- helpers

/** 2×2 ordered dither: true where a pixel shows the second colour at coverage `f` (0–1). */
const BAYER = [[0, 2], [3, 1]];
const dith = (x, y, f) => f > (BAYER[y & 1][x & 1] + 0.5) / 4;

/** Draws ASCII art: each char maps to a palette name ('.' or ' ' = leave). */
function ascii(g, rows, map, dx = 0, dy = 0) {
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (map[ch]) g.set(x + dx, y + dy, map[ch]); }));
  return g;
}

/** Samples an absolute SVG path (M L H V C Q Z) into polygons, scaled by `s` and offset. */
function pathPolys(d, s = 1 / 5, ox = 0, oy = 0) {
  const tok = d.match(/[MLHVCQZ]|-?\d*\.?\d+/gi);
  const polys = []; let cur = []; let x = 0, y = 0, i = 0, cmd = '';
  const P = (px, py) => cur.push([px * s + ox, py * s + oy]);
  const num = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i])) cmd = tok[i++].toUpperCase();
    if (cmd === 'M') { if (cur.length) polys.push(cur); cur = []; x = num(); y = num(); P(x, y); cmd = 'L'; }
    else if (cmd === 'L') { x = num(); y = num(); P(x, y); }
    else if (cmd === 'H') { x = num(); P(x, y); }
    else if (cmd === 'V') { y = num(); P(x, y); }
    else if (cmd === 'C') {
      const [x1, y1, x2, y2, x3, y3] = [num(), num(), num(), num(), num(), num()];
      for (let k = 1; k <= 16; k++) { const t = k / 16, u = 1 - t; P(u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3); }
      x = x3; y = y3;
    } else if (cmd === 'Q') {
      const [x1, y1, x2, y2] = [num(), num(), num(), num()];
      for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t; P(u * u * x + 2 * u * t * x1 + t * t * x2, u * u * y + 2 * u * t * y1 + t * t * y2); }
      x = x2; y = y2;
    } else if (cmd === 'Z') { if (cur.length) polys.push(cur); cur = []; }
    else i++;
  }
  if (cur.length) polys.push(cur);
  return polys;
}
const insidePoly = (pts, x, y) => { let s = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) s = !s; } return s; };
/** Art pixels per pixel of the original 320×180 layout: the field is drawn at 480×270. */
const S = 1.5;
const FW = 480, FH = 270;
/** The y of an x-monotonic open SVG path (in art px) at column centre x, mirrored past the ends. */
function ridge(d) {
  const pts = pathPolys(d, S / 5)[0];
  return (x) => { if (x < 0) x = -x; else if (x > FW) x = 2 * FW - x; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; if ((x >= x0 && x <= x1) || (x <= x0 && x >= x1)) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1); } return pts.at(-1)[1]; };
}

/** Shade steps for grass/ground (darker = next step down). */
const DARKER = { G0: 'G1', G1: 'G2', G2: 'G3', G3: 'G4', G4: 'G4', K6: 'K7', K1: 'K2', E0: 'E1', E1: 'E2', E2: 'E3', E3: 'E4' };
function shadow(g, cx, cy, rx, ry, dither = false) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 > 1) continue;
    if (dither && !checker(x, y)) continue;
    const n = g.name(x, y); if (n && DARKER[n]) g.set(x, y, DARKER[n]);
  }
}

// ---------------------------------------------------------------- scenery props

/** Clumped foliage: blobs [cx, cy, r] drawn back to front, each lit top-left and shaded bottom-right. */
function foliage(g, blobs, { lit = 'G1', base = 'G2', dark = 'G3', hi = 'G0', k = 1.4, floorY = Infinity }) {
  for (const [cx, cy, r0] of blobs) {
    const r = Math.min(r0, cy - 0.9, cx - 0.9, g.w - 0.9 - cx);
    const inB = (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
    g.fill(inB, (x, y) => {
      if (!inB(x + k, y + k) || y > floorY) return dark;
      if (!inB(x - k, y - k)) return (!inB(x - k * 0.4 - 1.2, y - k * 0.4 - 1.2) && x < cx && y < cy) ? hi : lit;
      return base;
    });
  }
}

function drawTree(w, h) {
  const g = new Grid(w, h);
  const tw = Math.max(2, Math.round(w * 0.16)), tx = Math.round(w / 2 - tw / 2);
  const cb = h * 0.66;
  // trunk with bark marks and a little root flare
  g.rect(tx, Math.floor(cb - 2), tx + tw - 1, h - 2, 'W2');
  g.vline(tx, Math.floor(cb), h - 2, 'W1');
  g.vline(tx + tw - 1, Math.floor(cb), h - 2, 'W3');
  if (tw >= 3) for (let y = Math.floor(cb) + 1; y < h - 2; y += 3) g.set(tx + 1 + (y % 2), y, 'W3');
  g.set(tx - 1, h - 2, 'W2'); g.set(tx + tw, h - 2, 'W3');
  const W = w - 2, H = cb - 1;
  const blobs = [
    [1 + W * 0.25, 1 + H * 0.68, W * 0.22],
    [1 + W * 0.75, 1 + H * 0.66, W * 0.23],
    [1 + W * 0.5, 1 + H * 0.62, W * 0.3],
    [1 + W * 0.3, 1 + H * 0.4, W * 0.22],
    [1 + W * 0.7, 1 + H * 0.36, W * 0.22],
    [1 + W * 0.5, 1 + H * 0.24, W * 0.2],
  ];
  // bigger trees get smaller leaf clusters on top, so the crown reads as clumps
  if (w >= 20) blobs.push([1 + W * 0.36, 1 + H * 0.6, W * 0.15], [1 + W * 0.64, 1 + H * 0.52, W * 0.15], [1 + W * 0.4, 1 + H * 0.22, W * 0.13]);
  foliage(g, blobs, { k: Math.max(1.2, w / 12), floorY: cb - 1.2 });
  g.outline('O');
  return g;
}

function drawPine(w, h) {
  const g = new Grid(w, h);
  const cx = w / 2, base = Math.round(h * 0.82);
  const tw = w >= 12 ? 3 : 1, tx = Math.round(cx - tw / 2);
  g.rect(tx, base - 1, tx + tw - 1, h - 2, 'W2');
  if (tw > 1) { g.vline(tx, base, h - 2, 'W1'); g.vline(tx + tw - 1, base, h - 2, 'W3'); }
  const tiers = h >= 30 ? 4 : 3, top = 1;
  for (let t = 0; t < tiers; t++) {
    const y0 = top + ((base - top) * t) / tiers * 0.85, y1 = top + ((base - top) * (t + 1)) / tiers;
    const half = ((w - 2) / 2) * (0.55 + 0.45 * (t + 1) / tiers);
    const apexY = t === 0 ? top : y0;
    g.fill((x, y) => y >= apexY && y <= y1 && Math.abs(x - cx) <= ((y - apexY) / (y1 - apexY)) * half + (t === 0 ? 0.3 : 1.2), (x, y) => {
      const rel = (x - cx) / Math.max(1, ((y - apexY) / (y1 - apexY)) * half + 1);
      if (y > y1 - 1) return 'G4';
      if (rel > 0.15) return 'G4';
      if (rel < -0.35 && y < y1 - 1.5) return 'G2';
      return 'G3';
    });
  }
  g.outline('O');
  return g;
}

function drawBush(w, h) {
  const g = new Grid(w, h);
  const W = w - 2, H = h - 2;
  const blobs = [
    [1 + W * 0.2, 1 + H * 0.72, H * 0.6],
    [1 + W * 0.8, 1 + H * 0.68, H * 0.62],
    [1 + W * 0.4, 1 + H * 0.5, H * 0.62],
    [1 + W * 0.63, 1 + H * 0.45, H * 0.58],
  ];
  if (w >= 16) blobs.push([1 + W * 0.3, 1 + H * 0.62, H * 0.38], [1 + W * 0.56, 1 + H * 0.4, H * 0.36]);
  foliage(g, blobs, { k: Math.max(1, h / 6) });
  for (let x = 0; x < w; x++) g.set(x, h - 1, 0); // flat bottom
  for (let x = 0; x < w; x++) if (g.get(x, h - 2)) g.set(x, h - 2, 'G3');
  g.outline('O');
  return g;
}

function drawRocks(w, h) {
  const g = new Grid(w, h);
  const b = h - 1.5;
  // back small dark rock (right)
  const r2 = { cx: w * 0.72, rx: w * 0.24, ry: h * 0.5 };
  const in2 = (x, y) => y <= b && ((x - r2.cx) / r2.rx) ** 2 + ((y - b) / r2.ry) ** 2 <= 1;
  g.fill(in2, (x, y) => (!in2(x + 1.2, y + 1.2) ? 'S4' : !in2(x - 1.2, y - 1.2) ? 'S2' : 'S3'));
  // big rock (left)
  const r1 = { cx: w * 0.36, rx: w * 0.32, ry: h * 0.86 };
  const in1 = (x, y) => y <= b && ((x - r1.cx) / r1.rx) ** 2 + ((y - b) / r1.ry) ** 2 <= 1;
  g.fill(in1, (x, y) => {
    if (!in1(x + 1.4, y + 1.4) || x > r1.cx + r1.rx * 0.55) return 'S3';
    if (!in1(x - 1.2, y - 1.2)) return x < r1.cx + 0.5 ? 'S0' : 'S1';
    return 'S2';
  });
  // a hairline crack on the big rock
  if (h >= 10) { const cx = Math.round(r1.cx + 1), top = Math.round(b - r1.ry) + 2; g.set(cx, top, 'S3'); g.set(cx, top + 1, 'S3'); g.set(cx + 1, top + 2, 'S3'); }
  g.outline('O');
  return g;
}

// ---------------------------------------------------------------- the field

/** A grid addressed in field coordinates: field pixel (0, 0) sits at canvas (ox, oy). */
class View extends Grid {
  constructor(w, h, ox, oy) { super(w, h); this.ox = ox; this.oy = oy; }
  get(x, y) { return super.get(x + this.ox, y + this.oy); }
  set(x, y, c) { super.set(Math.round(x) + this.ox, Math.round(y) + this.oy, c); }
  fill(test, paint) {
    for (let y = -this.oy; y < this.h - this.oy; y++) for (let x = -this.ox; x < this.w - this.ox; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      if (test(cx, cy)) { const c = typeof paint === 'function' ? paint(cx, cy, x, y) : paint; if (c) this.set(x, y, c); }
    }
    return this;
  }
  stamp(g, dx = 0, dy = 0, flip = false) { return super.stamp(g, dx + this.ox, dy + this.oy, flip); }
}

const make = { tree: drawTree, pine: drawPine, bush: drawBush, rocks: drawRocks };
/** Scales a prop from the original 320×180 layout: [kind, x, y, w, h]. */
const sp = ([k, x, y, w, h]) => [k, Math.round(x * S), Math.round(y * S), Math.round(w * S), Math.round(h * S)];

/**
 * The battlefield, 480×270. `wide` draws the 720×405 version: the same scene in field
 * coordinates from (-120, -68) to (600, 337), carried on past the edges and faded to flat G2.
 */
function drawField(wide = false) {
  const W = FW, H = FH;
  const ox = wide ? 120 : 0, oy = wide ? 68 : 0;
  const g = new View(W + 2 * ox, H + oy + (wide ? 67 : 0), ox, oy);
  const X0 = -ox, X1 = W + ox, Y0 = -oy, Y1 = H + (wide ? 67 : 0);

  // sky: violet at the top to warm peach at the horizon, in dithered bands
  const sky = ['K5', 'K4', 'K3', 'K2', 'K1'];
  const bounds = [10, 21, 31, 42];
  for (let y = Y0; y < 75; y++) for (let x = X0; x < X1; x++) {
    let c = sky[0];
    for (let b = 0; b < bounds.length; b++) {
      const by = bounds[b];
      if (y >= by + 3) c = sky[b + 1];
      else if (y >= by - 3) { const f = (y - (by - 3) + 0.5) / 6; c = dith(x, y, f) ? sky[b + 1] : sky[b]; }
    }
    g.set(x, y, c);
  }
  // long flat cloud streaks, a step lighter than the band they float in
  const streak = (cx, cy, rx, c, under) => {
    for (let x = Math.round(cx - rx); x <= cx + rx; x++) {
      const t = Math.abs(x + 0.5 - cx) / rx;
      if (t < 0.85 || checker(x, cy)) g.set(x, cy, c);
      if (t < 0.6 && (t < 0.45 || checker(x, cy - 1))) g.set(x, cy - 1, c);
      if (t < 0.25 && checker(x, cy - 2)) g.set(x, cy - 2, c);
      if (under && t < 0.7 && checker(x, cy + 1)) g.set(x, cy + 1, c);
    }
  };
  streak(96, 6, 45, 'K4'); streak(177, 4, 24, 'K4');
  streak(54, 17, 30, 'K3'); streak(240, 16, 51, 'K3', true);
  streak(438, 14, 36, 'K3'); streak(306, 27, 33, 'K2');
  if (wide) {
    streak(-60, -45, 45, 'K4'); streak(180, -30, 60, 'K4'); streak(450, -54, 39, 'K4'); streak(570, -18, 27, 'K4');
    streak(-84, -12, 27, 'K4'); streak(315, -60, 33, 'K4');
    streak(-75, 16, 30, 'K3'); streak(555, 6, 33, 'K4'); streak(543, 27, 24, 'K2');
  }
  // the low sun and its drawn glow: bright core, a ring, a dithered halo
  const sx = 354, sy = 25;
  for (let y = 8; y < 52; y++) for (let x = 280; x < 430; x++) {
    const e = ((x + 0.5 - sx) / 69) ** 2 + ((y + 0.5 - sy) / 15) ** 2;
    const d = Math.hypot(x + 0.5 - sx, y + 0.5 - sy);
    if (d <= 9.2) g.set(x, y, d <= 5.6 ? 'F2' : 'K1');
    else if (d <= 12.6) { if (checker(x, y)) g.set(x, y, 'K1'); }
    else if (e <= 1 && dith(x, y, 0.25)) { const n = g.name(x, y); g.set(x, y, { K3: 'K2', K2: 'K1', K4: 'K3' }[n] || n); }
  }

  // hills, far to near: paler, bluer and flatter with distance
  const layer = (d, base, rim) => {
    const top = ridge(d);
    for (let x = X0; x < X1; x++) {
      const ty = Math.round(top(x + 0.5));
      for (let y = Math.max(Y0, ty); y < Y1; y++) g.set(x, y, base);
      if (rim) g.set(x, ty, rim);
    }
    return top;
  };
  // far-off tree silhouettes, outline-free; positions in the vector's 1600×900 units
  const OAK = 'M6 40 C0 34 2 24 10 22 C10 12 20 6 28 10 C34 2 48 4 50 14 C58 16 60 28 54 34 C56 42 48 46 40 44 L20 44 C14 46 8 44 6 40 Z';
  const PINE = 'M10 0 L20 40 Q10 44 0 40 Z';
  const silhouette = (kind, x, y, w, h, paint, rim, dark) => {
    const [vw, vh] = kind === 'oak' ? [60, 46] : [20, 44];
    const poly = pathPolys(kind === 'oak' ? OAK : PINE, 1, 0, 0)[0].map(([px, py]) => [((x + (px * w) / vw) * S) / 5, ((y + (py * h) / vh) * S) / 5]);
    const inside = (cx, cy) => insidePoly(poly, cx, cy);
    g.fill(inside, (cx, cy, px, py) => (rim && !inside(cx - 1, cy - 1) ? rim(px, py) : dark && !inside(cx + 1, cy + 1) ? dark : paint(px, py)));
  };

  const FURTHEST = 'M0 108 C140 88 260 86 380 100 C500 114 580 92 720 86 C860 80 960 106 1080 102 C1200 98 1300 82 1440 88 C1520 91 1570 98 1600 102';
  layer(FURTHEST, 'K6', null);
  { const top = ridge(FURTHEST);
    for (let x = X0; x < X1; x++) { const ty = Math.round(top(x + 0.5)); for (let y = ty; y < ty + 21; y++) { const f = y - ty < 4 ? 0.5 : y - ty < 10 ? 0.25 : 0; if (dith(x, y, f)) g.set(x, y, 'K1'); } } }
  const furthest = () => 'K7';
  const treesFurthest = [['pine', 250, 80, 11, 25], ['pine', 262, 74, 13, 29], ['oak', 274, 82, 30, 23], ['oak', 820, 68, 34, 26], ['pine', 852, 66, 12, 28], ['pine', 1384, 70, 12, 27], ['oak', 1396, 74, 32, 24]];
  if (wide) treesFurthest.push(['oak', -330, 80, 30, 23], ['pine', -150, 76, 12, 27], ['pine', 1700, 72, 12, 28], ['oak', 1760, 78, 32, 24], ['oak', 1900, 84, 28, 22]);
  for (const [k, x, y, w, h] of treesFurthest) silhouette(k, x, y, w, h, furthest);

  layer('M0 146 C120 120 240 116 360 134 C470 150 560 128 680 124 C820 120 900 146 1020 142 C1150 138 1260 116 1400 122 C1500 126 1560 136 1600 140', 'K7', 'K6');
  const treesFar = [['oak', 92, 98, 52, 40], ['pine', 138, 88, 19, 44], ['pine', 154, 100, 15, 34], ['oak', 516, 104, 48, 37], ['oak', 554, 112, 38, 29], ['pine', 1044, 94, 18, 44], ['oak', 1060, 102, 52, 40], ['pine', 1106, 106, 14, 32]];
  if (wide) treesFar.push(['pine', -250, 96, 18, 44], ['oak', -232, 104, 52, 40], ['oak', 1680, 100, 50, 38], ['pine', 1730, 92, 18, 44]);
  for (const [k, x, y, w, h] of treesFar) silhouette(k, x, y, w, h, () => 'G3', (px, py) => (checker(px, py) ? 'K7' : 'G3'));

  layer('M0 194 C110 168 230 164 340 178 C450 192 540 174 660 170 C800 166 900 190 1030 188 C1160 186 1260 164 1390 168 C1480 171 1550 180 1600 184', 'G2', 'G1');
  const treesNear = [['oak', 370, 138, 70, 54], ['pine', 432, 128, 24, 56], ['pine', 452, 146, 18, 40], ['pine', 760, 130, 22, 50], ['oak', 776, 140, 60, 46], ['oak', 1196, 128, 72, 56], ['pine', 1262, 124, 24, 56], ['oak', 1280, 140, 56, 42]];
  if (wide) treesNear.push(['oak', -330, 140, 70, 54], ['pine', -260, 130, 24, 56], ['pine', 1660, 128, 24, 56], ['oak', 1700, 136, 66, 52], ['pine', 1950, 140, 20, 46]);
  // the nearest hill trees: lit edge top-left, a darker underside
  for (const [k, x, y, w, h] of treesNear) silhouette(k, x, y, w, h, () => 'G3', () => 'G2', 'G4');

  // the open meadow: sunlit G1 in the middle, dithering to G2 round the edges
  const mtop = ridge('M0 234 C200 212 420 208 640 218 C860 228 1060 228 1260 216 C1400 208 1520 210 1600 218');
  for (let x = X0; x < X1; x++) {
    const ty = Math.round(mtop(x + 0.5));
    for (let y = ty; y < Y1; y++) {
      const e = Math.hypot((x + 0.5 - 240) / 258, (y + 0.5 - 147) / 156);
      const f = Math.min(1, Math.max(0, (e - 0.86) / 0.14));
      g.set(x, y, dith(x, y, f) ? 'G2' : 'G1');
    }
    g.set(x, ty, 'G0');
    if (checker(x, ty + 1)) g.set(x, ty + 1, 'G0');
  }

  // darker ground round the bottom and in the top corners
  const groundFill = (d, dWide) => {
    const poly = pathPolys(wide ? dWide : d, S / 5)[0];
    const inside = (cx, cy) => insidePoly(poly, cx, cy);
    g.fill(inside, (cx, cy, x, y) => {
      if (x < 0 || x >= W) return 'G2'; // past the frame (wide field) the ground just carries on
      // a dithered lip where the ground meets the meadow
      if (!inside(cx, cy - 1)) return checker(x, y) ? 'G2' : 'G1';
      if (!inside(cx, cy - 2)) return dith(x, y, 0.75) ? 'G2' : 'G1';
      return 'G2';
    });
    return inside;
  };
  const inFront = groundFill('M0 600 C70 610 140 664 200 730 C260 796 340 850 480 868 C640 886 960 886 1120 868 C1260 850 1340 796 1400 730 C1460 664 1530 610 1600 600 L1600 905 L0 905 Z',
    'M-405 590 L0 600 C70 610 140 664 200 730 C260 796 340 850 480 868 C640 886 960 886 1120 868 C1260 850 1340 796 1400 730 C1460 664 1530 610 1600 600 L2005 590 L2005 1135 L-405 1135 Z');
  // the very bottom edge a step darker (in the wide field it fades back to G2 away from the frame)
  for (let y = 225; y < Y1; y++) for (let x = X0; x < X1; x++) {
    if (!inFront(x + 0.5, y + 0.5)) continue;
    const xo = x / S, yo = y / S;
    const depth = (Math.abs(xo - 160) > 120 ? (Math.abs(xo - 160) - 120) / 3 : 0) + (yo - 168);
    const dout = Math.max(x < 0 ? -x : x >= W ? x - W + 1 : 0, y >= H ? y - H + 1 : 0) / S;
    const p = (depth > 3 ? 1 : depth > 0 ? depth / 4 : 0) * Math.min(1, Math.max(0, 1 - (dout - 2) / 30));
    if (p > 0 && dith(x, y, p)) g.set(x, y, 'G3');
  }
  groundFill('M0 182 C70 168 170 186 230 226 C280 258 276 306 226 326 C160 350 70 340 0 330 Z',
    'M-405 182 L0 182 C70 168 170 186 230 226 C280 258 276 306 226 326 C160 350 70 340 0 330 L-405 330 Z');
  groundFill('M1600 172 C1530 162 1430 182 1374 222 C1328 254 1334 302 1382 322 C1446 348 1536 336 1600 326 Z',
    'M2005 172 L1600 172 C1530 162 1430 182 1374 222 C1328 254 1334 302 1382 322 C1446 348 1536 336 1600 326 L2005 326 Z');

  // grass tufts, only well outside where the castles stand: ellipse (240, 141) r (170, 86) + 45
  const clearOf = (x, y) => ((x - 240) / 215) ** 2 + ((y - 141) / 131) ** 2 > 1;
  const R = rng(7);
  const tuft = (x, y, c, tall) => {
    const d = DARKER[c];
    g.set(x, y, d); g.set(x - 1, y - 1, d); g.set(x + 1, y - 1, d);
    if (tall) g.set(x, y - 2, d);
  };
  for (let n = 0; n < 520; n++) {
    const x = Math.floor(R() * W), y = 68 + Math.floor(R() * (H - 69));
    const tall = R() < 0.3;
    if (!clearOf(x, y) || !clearOf(x - 2, y) || !clearOf(x + 2, y)) continue;
    const c = g.name(x, y); if (!c || !c.startsWith('G') || c === 'G4') continue;
    if (g.name(x - 1, y - 1) !== c || g.name(x + 1, y - 1) !== c) continue;
    tuft(x, y, c, tall);
  }

  // the pond, bottom right, with lily pads, highlights and reeds
  const pond = pathPolys('M1330 846 C1330 816 1400 800 1476 802 C1550 804 1606 816 1606 842 C1606 872 1546 890 1466 890 C1386 890 1330 874 1330 846 Z', S / 5)[0];
  const inPond = (cx, cy) => insidePoly(pond, cx, cy);
  // sunk into the meadow: a darker grass ring round it, the far bank's earth wall showing inside the
  // top edge (shading the water under it), and the near bank's grass lip overlapping the bottom edge
  const near = (cx, cy, r) => !inPond(cx, cy) && [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]].some(([dx, dy]) => inPond(cx + dx, cy + dy));
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
    const cx = x + 0.5, cy = y + 0.5;
    const n = g.name(x, y);
    if (!n || !n.startsWith('G')) continue;
    if (near(cx, cy, 1)) g.set(x, y, 'G3');
    else if (near(cx, cy, 2.5) && checker(x, y)) g.set(x, y, n === 'G1' || n === 'G0' ? 'G2' : 'G3');
  }
  g.fill(inPond, (cx, cy, x, y) => {
    if (!inPond(cx, cy - 1)) return 'E4';
    if (!inPond(cx, cy - 2)) return 'E3';
    if (!inPond(cx, cy - 3)) return checker(x, y) ? 'E3' : 'E2';
    if (!inPond(cx, cy - 4)) return 'B4';
    if (!inPond(cx, cy - 6)) return checker(x, y) ? 'B4' : 'B3';
    if (!inPond(cx, cy + 1)) return 'G1';
    if (!inPond(cx, cy + 2)) return 'B3';
    return 'B2';
  });
  // a hard edge only along the far bank's top, where the ground drops away
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (!inPond(x + 0.5, y + 0.5) && inPond(x + 0.5, y + 1.5)) g.set(x, y, 'O');
  g.hline(414, 434, 249, 'B1'); g.hline(435, 442, 248, 'B1'); g.hline(420, 425, 250, 'B3'); g.hline(410, 413, 250, 'B1');
  g.hline(435, 456, 258, 'B1'); g.hline(457, 462, 257, 'B1'); g.hline(444, 448, 259, 'B3');
  // lily pads with a notch, and one pink flower
  const pad = (x, y) => { g.hline(x, x + 3, y, 'G2'); g.hline(x + 1, x + 4, y + 1, 'G3'); g.set(x + 2, y, 'B3'); g.set(x, y, 'G1'); };
  pad(408, 255); pad(424, 261); pad(400, 260);
  g.set(426, 260, 'R1'); g.set(427, 260, 'S0');
  // reeds and cattails at the water's edge
  const reeds = new Grid(W, H);
  const reed = (x, y0, y1, lean, c) => reeds.line(x, y1, x + lean, y0, c);
  reed(446, 236, 247, 0, 'G3'); reed(449, 233, 246, 1, 'G4'); reed(452, 238, 246, -1, 'G3'); reed(457, 234, 247, 2, 'G4'); reed(461, 239, 246, 1, 'G3');
  reed(404, 241, 247, -1, 'G3'); reed(406, 239, 247, 0, 'G4'); reed(409, 242, 247, 1, 'G3');
  const cattail = (x, y) => { reeds.rect(x, y, x + 1, y + 4, 'W2'); reeds.vline(x, y, y + 3, 'W1'); reeds.set(x + 1, y - 1, 'W3'); reeds.set(x + 1, y - 2, 'W3'); };
  cattail(450, 228); cattail(459, 231); cattail(406, 235);
  const heads = new Grid(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const n = reeds.name(x, y); if (n && n.startsWith('W')) heads.set(x, y, n); }
  const reedOutline = heads.clone().outline('O');

  // props, back to front: [kind, x, y, w, h] in the original layout, scaled; shadows first
  const props = [
    ['pine', -4, 19, 17, 30], ['pine', 10, 26, 13, 23], ['tree', 18, 34, 24, 28], ['bush', -3, 50, 24, 14], ['rocks', 30, 57, 15, 9],
    ['pine', 307, 19, 17, 30], ['pine', 297, 21, 13, 23], ['tree', 277, 34, 24, 28], ['bush', 300, 50, 24, 14],
    ['pine', -4, 112, 21, 37], ['tree', 8, 125, 32, 37], ['bush', -6, 153, 38, 23], ['rocks', 34, 161, 26, 16], ['bush', 58, 168, 26, 16],
    ['bush', 112, 171, 22, 13], ['rocks', 132, 173, 16, 10], ['bush', 188, 172, 20, 12],
    ['tree', 292, 115, 34, 40], ['bush', 275, 140, 26, 16], ['rocks', 242, 168, 24, 15],
  ].map(sp).sort((a, b) => a[2] + a[4] - (b[2] + b[4]));
  for (const [k, x, y, w, h] of props) {
    const sw = k === 'bush' || k === 'rocks' ? w * 0.46 : w * 0.36;
    shadow(g, x + w / 2 + 1, y + h - 2, sw, Math.max(2.2, h * 0.06));
  }
  for (const [k, x, y, w, h] of props) g.stamp(make[k](w, h), x, y);
  g.stamp(reedOutline); g.stamp(reeds);

  // flowers: little white, yellow and pink crosses round the edges
  const flower = (x, y, petal, eye) => {
    if (![[x, y], [x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].every(([a, b]) => g.name(a, b)?.startsWith('G'))) return;
    g.set(x - 1, y, petal); g.set(x + 1, y, petal); g.set(x, y - 1, petal); g.set(x, y, eye); g.set(x, y + 1, 'G3');
  };
  const flowers = [
    ['M1', 'Y2', [[40, 158], [44, 156], [88, 174], [158, 177], [218, 175], [236, 172], [48, 64], [274, 64]]],
    ['Y2', 'Y3', [[38, 161], [93, 172], [162, 175], [214, 173], [239, 170], [289, 154], [22, 65], [298, 64]]],
    ['R1', 'Y1', [[91, 176], [166, 178], [234, 173], [286, 156], [272, 61], [45, 67]]],
  ];
  for (const [petal, eye, pts] of flowers) for (const [x, y] of pts) flower(Math.round(x * S), Math.round(y * S), petal, eye);
  if (wide) widen(g, { W, H, X0, X1, Y0, Y1, flower, tuft });
  return g;
}

/** The wide field's margins: more props, tufts and flowers (busier outwards), then a fade to flat G2. */
function widen(g, { W, H, X0, X1, Y0, Y1, flower, tuft }) {
  const inFrame = (x, y) => x >= -1 && x <= W && y >= -1 && y <= H;
  const left = [
    ['pine', -78, 12, 17, 30], ['pine', -64, 18, 15, 27], ['tree', -50, 28, 24, 28], ['pine', -24, 22, 13, 23],
    ['bush', -76, 48, 24, 14], ['rocks', -46, 56, 14, 9], ['bush', -30, 52, 22, 13],
    ['tree', -76, 66, 28, 32], ['bush', -46, 84, 22, 13], ['pine', -28, 70, 15, 27], ['rocks', -70, 98, 16, 10], ['tree', -50, 96, 26, 30], ['bush', -24, 108, 20, 12],
    ['pine', -80, 118, 21, 37], ['tree', -56, 124, 30, 36], ['rocks', -26, 140, 18, 11], ['bush', -80, 150, 30, 18], ['pine', -34, 150, 17, 30],
    ['rocks', -56, 168, 20, 12], ['tree', -80, 172, 30, 36], ['bush', -46, 186, 30, 18], ['bush', -14, 192, 26, 16],
  ].map(sp).map(([k, x, y, w, h]) => [k, y < H && x + w > 0 ? -w - 1 : x, y, w, h]);
  const right = left.map(([k, x, y, w, h]) => [k, W - x - w + (k === 'rocks' ? 3 : 0), y + (k === 'tree' ? 3 : 0), w, h]);
  const bottom = [
    ['rocks', 14, 186, 16, 10], ['tree', 32, 182, 28, 33], ['bush', 68, 194, 24, 14], ['pine', 96, 184, 15, 27], ['bush', 118, 198, 22, 13],
    ['rocks', 146, 188, 14, 9], ['bush', 166, 194, 24, 14], ['tree', 194, 184, 26, 30], ['bush', 226, 198, 22, 13], ['rocks', 252, 190, 16, 10],
    ['pine', 272, 184, 15, 27], ['bush', 290, 200, 24, 14],
  ].map(sp);
  // (none within the outer band, which the forest beyond takes over: see blendForest)
  const clear = ([, x, y, w, h]) => x >= X0 + 22 && x + w <= X1 - 22 && y + h <= Y1 - 22;
  const props = [...left, ...right, ...bottom].filter(clear).sort((a, b) => a[2] + a[4] - (b[2] + b[4]));
  // tufts and flowers, thicker towards the outer edges
  const R = rng(11);
  const dout = (x, y) => Math.max(x < 0 ? -x : x >= W ? x - W + 1 : 0, y >= H ? y - H + 1 : 0);
  for (let n = 0; n < 6000; n++) {
    const x = X0 + 2 + Math.floor(R() * (X1 - X0 - 4)), y = 60 + Math.floor(R() * (Y1 - 61));
    const tall = R() < 0.3;
    if (inFrame(x, y) || inFrame(x - 1, y - 2) || inFrame(x + 1, y - 2)) continue;
    if (R() > 0.12 + dout(x, y) / 90) continue;
    const c = g.name(x, y); if (c !== 'G1' && c !== 'G2') continue;
    if (g.name(x - 1, y - 1) !== c || g.name(x + 1, y - 1) !== c) continue;
    tuft(x, y, c, tall);
  }
  for (let n = 0; n < 360; n++) {
    const x = X0 + 3 + Math.floor(R() * (X1 - X0 - 6)), y = 66 + Math.floor(R() * (Y1 - 75));
    if (inFrame(x - 1, y - 1) || inFrame(x + 1, y + 1)) continue;
    const [petal, eye] = [['M1', 'Y2'], ['Y2', 'Y3'], ['R1', 'Y1']][Math.floor(R() * 3)];
    flower(x, y, petal, eye);
  }

  for (const [k, x, y, w, h] of props) {
    if (!(x + w <= 0 || x >= W || y >= H)) throw new Error(`wide prop ${k} at ${x},${y} overlaps the frame`);
    const sw = k === 'bush' || k === 'rocks' ? w * 0.46 : w * 0.36;
    shadow(g, x + w / 2 + 1, y + h - 2, sw, Math.max(2.2, h * 0.06));
  }
  for (const [k, x, y, w, h] of props) g.stamp(make[k](w, h), x, y);

  // the outer edges: the forest that carries on past the wide field (forestAt) takes over, so the
  // tiles the game repeats beyond it meet with no seam
  blendForest(g, { X0, X1, Y0, Y1 });
}

// ---------------------------------------------------------------- the forest beyond (any screen size)
// The game repeats three sprites round field-wide (720×405 at field (-120, -68)): above it the flat
// top sky (K5); beside it `sky-strip` (2 px wide, field y -68 to 55); from field y 24 `forest-edge`
// (one tile wide, field y 24 to 119: the tree line against the sky over one row of forest); and from
// field y 120 `forest`, which tiles both ways. All are aligned to field x 0. field-wide's own outer
// band is drawn from the same forest, so they meet with no seam.
const FOREST = { w: 96, period: 64, top: 24, ground: 56 };
/** The sky's dithered bands at (x, y), with no clouds or sun. */
function skyAt(x, y) {
  const sky = ['K5', 'K4', 'K3', 'K2', 'K1'];
  const bounds = [10, 21, 31, 42];
  let c = sky[0];
  for (let b = 0; b < bounds.length; b++) {
    const by = bounds[b];
    if (y >= by + 3) c = sky[b + 1];
    else if (y >= by - 3) { const f = (y - (by - 3) + 0.5) / 6; c = dith(((x % 2) + 2) % 2, ((y % 2) + 2) % 2, f) ? sky[b + 1] : sky[b]; }
  }
  return c;
}
/** One tile's trees, bushes and rocks: [kind, x (centre), base (rows below FOREST.ground), w, h], back to front. */
const forestProps = (() => {
  const R = rng(23), out = [];
  // a close back row, so the tree line against the sky has no gaps
  for (let x = 4; x < FOREST.w; x += 12) out.push(R() < 0.5 ? ['pine', x + Math.floor(R() * 4), 2 + Math.floor(R() * 4), 15, 27] : ['tree', x + Math.floor(R() * 4), 3 + Math.floor(R() * 4), 26, 30]);
  // the rest of the tile: scattered, no two trunks too close (distances measured round the tile's wrap)
  const spots = [];
  const near = (x, b, d) => spots.some(([sx, sb]) => { const dx = Math.min(Math.abs(sx - x), FOREST.w - Math.abs(sx - x)), db = Math.min(Math.abs(sb - b), FOREST.period - Math.abs(sb - b)); return dx * dx + db * db * 2.2 < d * d; });
  for (let n = 0; n < 400 && spots.length < 22; n++) {
    const x = Math.floor(R() * FOREST.w), b = 10 + Math.floor(R() * (FOREST.period - 4));
    const r = R();
    const kind = r < 0.36 ? 'tree' : r < 0.66 ? 'pine' : r < 0.86 ? 'bush' : 'rocks';
    if (near(x, b, kind === 'tree' ? 17 : kind === 'pine' ? 13 : 11)) continue;
    spots.push([x, b]);
    out.push(kind === 'tree' ? ['tree', x, b, 24 + Math.floor(R() * 6), 28 + Math.floor(R() * 6)] : kind === 'pine' ? ['pine', x, b, 14 + Math.floor(R() * 4), 25 + Math.floor(R() * 6)] : kind === 'bush' ? ['bush', x, b, 20 + Math.floor(R() * 6), 12 + Math.floor(R() * 3)] : ['rocks', x, b, 14 + Math.floor(R() * 4), 9 + Math.floor(R() * 2)]);
  }
  return out.map(([k, x, b, w, h]) => [k, x % FOREST.w, b % FOREST.period, w, h]);
})();
const forestArt = new Map();
const propArt = (k, w, h) => { const key = `${k}${w}x${h}`; if (!forestArt.has(key)) forestArt.set(key, make[k](w, h)); return forestArt.get(key); };
/** Every forest prop (in field coordinates) whose drawing reaches the rectangle [x0, x1) × [y0, y1), back to front. */
function forestPropsIn(x0, y0, x1, y1) {
  const out = [];
  const ky0 = Math.floor((y0 - FOREST.ground) / FOREST.period) - 1, ky1 = Math.floor((y1 - FOREST.ground) / FOREST.period) + 1;
  const kx0 = Math.floor(x0 / FOREST.w) - 1, kx1 = Math.floor(x1 / FOREST.w) + 1;
  for (let ky = Math.max(0, ky0); ky <= ky1; ky++) for (let kx = kx0; kx <= kx1; kx++) for (const [k, cx, b, w, h] of forestProps) {
    const x = kx * FOREST.w + cx - Math.floor(w / 2), base = FOREST.ground + ky * FOREST.period + b, y = base - h + 1;
    if (x + w <= x0 || x >= x1 || y >= y1 || base < y0) continue;
    out.push([k, x, y, w, h, base]);
  }
  return out.sort((a, b) => a[5] - b[5] || a[1] - b[1]);
}
/** The forest floor at (x, y): G3 with lit G2 flecks and darker G4 patches, repeating with the tile. */
function floorAt(x, y) {
  const u = ((x % FOREST.w) + FOREST.w) % FOREST.w, v = (((y - FOREST.ground) % FOREST.period) + FOREST.period) % FOREST.period;
  const h = ((u * 73856093) ^ (v * 19349663)) >>> 0;
  if (h % 23 === 0) return 'G2';
  const p = Math.sin((u / FOREST.w) * Math.PI * 4) + Math.cos((v / FOREST.period) * Math.PI * 2);
  return p > 1.1 && checker(u, v) ? 'G4' : 'G3';
}
/** Draws the forest (floor, shadows, props) over the rectangle into a View; `keep(x, y)` limits where the floor goes. */
function paintForest(g, x0, y0, x1, y1, keep = () => true) {
  for (let y = Math.max(y0, FOREST.ground); y < y1; y++) for (let x = x0; x < x1; x++) if (keep(x, y)) g.set(x, y, floorAt(x, y));
  const props = forestPropsIn(x0, y0, x1, y1);
  for (const [k, x, y, w, h] of props) {
    const sw = k === 'bush' || k === 'rocks' ? w * 0.46 : w * 0.36;
    const cx = x + w / 2 + 1, cy = y + h - 2, ry = Math.max(2.2, h * 0.06);
    for (let py = Math.floor(cy - ry); py <= cy + ry; py++) for (let px = Math.floor(cx - sw); px <= cx + sw; px++) {
      if (px < x0 || px >= x1 || py < y0 || py >= y1 || py < FOREST.ground || !keep(px, py)) continue;
      if (((px + 0.5 - cx) / sw) ** 2 + ((py + 0.5 - cy) / ry) ** 2 <= 1 && g.name(px, py) === 'G3') g.set(px, py, 'G4');
    }
  }
  return props;
}
/** Stamps props into a View, clipped to [x0, x1) × [y0, y1). */
function stampClipped(g, props, x0, y0, x1, y1) {
  for (const [k, x, y, w, h] of props) {
    const art = propArt(k, w, h);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const X = x + px, Y = y + py, n = art.name(px, py);
      if (n && X >= x0 && X < x1 && Y >= y0 && Y < y1) g.set(X, Y, n);
    }
  }
}
/** The wide field's outer band becomes the forest (and, above it, the plain sky), dithered into the scene inside. */
function blendForest(g, { X0, X1, Y0, Y1 }) {
  const B = 20;
  const edge = (x, y) => Math.min(x - X0, X1 - 1 - x, y >= FOREST.top ? Y1 - 1 - y : Infinity);
  const inBand = (x, y) => { const d = edge(x, y); return d < B / 2 || (d < B && dith(x, y, (B - d) / (B / 2))); };
  // the plain sky in the band above the tree line; the clouds stay inside
  for (let y = Y0; y < FOREST.ground; y++) for (let x = X0; x < X1; x++) if (inBand(x, y) || y < Y0 + 2) g.set(x, y, skyAt(x, y));
  paintForest(g, X0, FOREST.top, X1, Y1, inBand);
  // whole props: any that reach the band (whether their foot is in it or beyond), drawn complete
  const props = forestPropsIn(X0, FOREST.top, X1, Y1).filter(([, x, y, w, h]) => {
    for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) if (edge(px, py) < B) return true;
    return false;
  });
  stampClipped(g, props, X0, Y0, X1, Y1);
}
function drawForestTiles() {
  const strip = new View(2, 56 + 68, 0, 68);
  for (let y = -68; y < 56; y++) for (let x = 0; x < 2; x++) strip.set(x, y, skyAt(x, y));
  const edgeTile = new View(FOREST.w, FOREST.ground - FOREST.top + FOREST.period, 0, -FOREST.top);
  paintForest(edgeTile, 0, FOREST.top, FOREST.w, FOREST.ground + FOREST.period);
  stampClipped(edgeTile, forestPropsIn(0, FOREST.top, FOREST.w, FOREST.ground + FOREST.period), 0, FOREST.top, FOREST.w, FOREST.ground + FOREST.period);
  const y0 = FOREST.ground + FOREST.period, tile = new View(FOREST.w, FOREST.period, 0, -y0);
  paintForest(tile, 0, y0, FOREST.w, y0 + FOREST.period);
  stampClipped(tile, forestPropsIn(0, y0, FOREST.w, y0 + FOREST.period), 0, y0, FOREST.w, y0 + FOREST.period);
  return { strip, edgeTile, tile };
}

// ---------------------------------------------------------------- UI icons

/** A 3D brick: front face fw×fh, top and right side faces `d` deep, outlined; top-left of the box at (x0, y0). */
function brick3d(fw, fh, d, { top = 'H2', hi = 'H1', face = 'F5', faceHi = 'F4', side = 'R3', pits = [] } = {}) {
  const w = fw + d + 2, h = fh + d + 2;
  const g = new Grid(w, h);
  const x0 = 1, y0 = 1;
  // front
  g.rect(x0, y0 + d, x0 + fw - 1, y0 + d + fh - 1, face);
  g.hline(x0 + 1, x0 + Math.max(2, Math.floor(fw / 2)), y0 + d, faceHi);
  // top face, slanting back to the right, and the right side face
  for (let r = 0; r < d; r++) g.hline(x0 + d - r, x0 + d - r + fw - 1, y0 + r, top);
  g.hline(x0 + d, x0 + d + 1, y0, hi);
  for (let c = 0; c < d; c++) g.vline(x0 + fw + c, y0 + d - c, y0 + d + fh - 2 - c, side);
  for (const [px, py] of pits) g.set(x0 + px, y0 + d + py, side);
  g.outline('O');
  return g;
}

function drawHealth() {
  // three bricks stacked into a little pyramid
  const g = new Grid(18, 18);
  const b = () => brick3d(6, 5, 2, { pits: [[2, 3], [4, 2]] });
  g.stamp(b(), 0, 8); g.stamp(b(), 7, 8);
  g.stamp(brick3d(6, 5, 2, { pits: [[3, 3]] }), 4, 1);
  return g;
}

function horseshoeShape(fillFn, ink, nail) {
  const g = new Grid(18, 18);
  const cx = 9, cy = 8.6;
  g.fill((x, y) => {
    const d = Math.hypot(x - cx, y - cy);
    if (y <= cy) return d <= 7.6 && d >= 3.3;
    return y < 16.5 && ((x >= 1.4 && x <= 5.9) || (x >= 12.1 && x <= 16.6));
  }, fillFn);
  g.outline(ink);
  for (const [x, y] of [[3, 13], [14, 13], [3, 9], [14, 9], [4, 5], [13, 5], [7, 2], [10, 2]].slice(0, 6)) { g.set(x, y, nail); }
  for (const [x, y] of [[3, 14], [14, 14], [3, 10], [14, 10]]) g.set(x, y, nail);
  return g;
}
function drawHorseshoe() {
  const g = horseshoeShape((x, y) => {
    const s = x + y;
    if (s < 11) return 'Y1';
    if (s > 23 || (x > 12 && y > 9)) return 'Y3';
    return 'Y2';
  }, 'O', 'Y4');
  // a bright glint on the crown
  g.set(5, 3, 'F1'); g.set(6, 2, 'Y1');
  return g;
}
function drawHorseshoeEmpty() {
  return horseshoeShape('S0', 'S2', 'S2');
}

function drawStampede() {
  const g = new Grid(21, 21);
  // two ribbon tails (team tones), notched, hanging behind the medal
  ascii(g, [
    '.OTTO..........ODDO..',
    'OTLTO..........ODDDO.',
    'OTLTO..........ODDDO.',
    'OTTTO..........ODDDO.',
    'OTTTTO........ODDDDO.',
    'OTTOTO........ODODDO.',
    'OTO.OTO......ODO.ODO.',
    'OO...OO......OO...OO.',
  ], { O: 'O', T: 'T', L: 'TL', D: 'TD' }, 0, 13);
  // the medal: a clean pixel circle, 1 px plum outline, lit top-left rim, gold face
  const cx = 10, cy = 9, r = 8.6;
  const disc = new Grid(21, 21).fill((x, y) => Math.hypot(x - cx, y - cy) <= r, 'Y2');
  const inD = (x, y) => disc.get(x, y) !== 0;
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    if (!inD(x, y)) continue;
    const edge = !inD(x - 1, y) || !inD(x + 1, y) || !inD(x, y - 1) || !inD(x, y + 1);
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), s = x - cx + (y - cy);
    let c;
    if (edge) c = 'O';
    else if (d > r - 2.6) c = s < -3 ? 'Y1' : s > 4 ? 'Y3' : 'Y2';
    else if (d > r - 3.4) c = 'Y4';
    else c = 'Y3';
    g.set(x, y, c);
  }
  // a bold white horse head facing right, dark mane down its neck
  const horse = [
    '....w..w....',
    '...mwwww....',
    '..mmwwwww...',
    '.mmwwwwwww..',
    '.mwwwOwwwww.',
    'mmwwwwwwwwww',
    'mwwwwwwwwwwn',
    'mwwwww..swww',
    'mwwww....ss.',
    'mwwwws......',
    'mwwwwws.....',
  ];
  horse.forEach((row, y) => [...row].forEach((ch, x) => {
    const X = x + 4, Y = y + 3;
    const under = g.name(X, Y);
    if (ch === '.' || !under || under === 'O' || under === 'Y4' && ch !== 'm' && ch !== 'w') return;
    if (!under.startsWith('Y')) return;
    g.set(X, Y, { w: 'S0', m: 'W3', s: 'S2', O: 'O', n: 'S3' }[ch]);
  }));
  return g;
}

function drawBrick() {
  return brick3d(11, 5, 2, { pits: [[3, 3], [7, 2], [9, 4]] });
}
function drawBrickGone() {
  // an empty socket: the brick's outline in earth brown, with the shadow its top and left edges leave
  const g = brick3d(11, 5, 2);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const n = g.name(x, y);
    if (!n) continue;
    g.set(x, y, n === 'O' ? 'E3' : null);
  }
  g.hline(3, 12, 1, 'E4'); g.hline(2, 11, 2, 'E4'); g.vline(1, 3, 7, 'E4'); g.vline(2, 3, 3, 'D2');
  return g;
}

// ---------------------------------------------------------------- logo

function drawLogo(frame) {
  const W = 72, H = 45;
  const g = new Grid(W, H);
  // gold frame with rounded corners
  const inR = (x, y, x0, y0, x1, y1, r) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const qx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x, qy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
    return Math.hypot(x - qx, y - qy) <= r;
  };
  g.fill((x, y) => inR(x, y, 0, 0, 72, 45, 4.6), 'O');
  g.fill((x, y) => inR(x, y, 1, 1, 71, 44, 3.6), (x, y) => (x < 3 || y < 3 ? 'Y1' : x > 69 || y > 42 ? 'Y3' : 'Y2'));
  g.rect(4, 4, 67, 40, 'O');
  for (const [x, y] of [[2, 2], [69, 2], [2, 42], [69, 42]]) { g.set(x, y, 'F1'); g.set(x + 1, y + 1, 'Y3'); }
  // dusk sky in dithered bands
  const sky = ['K5', 'K4', 'K3', 'K2', 'K1'];
  for (let y = 5; y <= 39; y++) for (let x = 5; x <= 66; x++) {
    const t = ((y - 5) / 24) * 4; const i = Math.min(3, Math.floor(t)); const f = t - i;
    g.set(x, y, t >= 4 ? 'K1' : dith(x, y, f) ? sky[i + 1] : sky[i]);
  }
  // a thin cloud and two far hills
  for (let x = 8; x <= 20; x++) if (x < 19 || checker(x, 9)) g.set(x, 9, 'K4');
  for (let x = 52; x <= 63; x++) if (x > 53 || checker(x, 13)) g.set(x, 13, 'K3');
  for (let x = 5; x <= 66; x++) {
    const h0 = Math.round(28 - 2 * Math.sin((x - 5) / 9 + 0.5));
    for (let y = h0; y <= 39; y++) g.set(x, y, y === h0 ? 'K6' : 'K7');
    const h1 = Math.round(32 + 2 * Math.sin((x - 5) / 10));
    for (let y = h1; y <= 39; y++) g.set(x, y, y === h1 ? 'G1' : 'G2');
    const h2 = Math.round(37 - 1.6 * Math.cos((x - 36) / 9));
    for (let y = h2; y <= 39; y++) g.set(x, y, y === h2 ? 'G2' : 'G3');
  }

  // the castle, on its own layer so it can be outlined
  const c = new Grid(W, H);
  const wall = (x0, y0, x1, y1) => {
    c.rect(x0, y0, x1, y1, 'S1'); c.vline(x0, y0, y1, 'S0'); c.vline(x1, y0, y1, 'S2');
    // stone courses: short mortar dashes, offset every other course
    for (let y = y0 + 2; y < y1; y += 3) for (let x = x0 + 1; x < x1; x++) if ((x + (((y - y0) / 3) % 2 ? 2 : 0)) % 4 === 0) c.set(x, y, 'S2');
  };
  const cone = (ax, ay, half, by) => {
    c.fill((x, y) => y >= ay && y <= by + 1 && Math.abs(x - ax) <= ((y - ay) / (by + 1 - ay)) * half + 0.45, (x, y) => {
      const rel = (x - ax) / (((y - ay) / (by + 1 - ay)) * half + 0.45);
      if (y > by) return 'R3';
      if (rel > 0.3) return 'R3';
      if (rel < -0.55) return 'R1';
      return (Math.round(y) % 3 === 0 && rel > -0.3) ? 'R3' : 'R2';
    });
  };
  // towers with arrow slits
  wall(18, 21, 25, 38); wall(47, 21, 54, 38);
  cone(21.5, 10, 5.6, 20); cone(50.5, 10, 5.6, 20);
  for (const tx of [21, 50]) { c.vline(tx, 26, 28, 'D'); c.vline(tx + 1, 26, 28, 'D2'); c.vline(tx, 32, 33, 'D'); }
  // the keep, with a team banner and its gold device
  wall(29, 15, 43, 28);
  cone(36, 3, 8.6, 14);
  c.rect(34, 17, 38, 22, 'R2'); c.vline(34, 17, 22, 'R1'); c.vline(38, 17, 22, 'R3');
  c.set(35, 23, 'R2'); c.set(36, 23, 'R2'); c.set(37, 23, 'R3'); c.set(36, 24, 'R3');
  c.set(36, 18, 'Y2'); c.set(35, 19, 'Y2'); c.set(37, 19, 'Y3'); c.set(36, 20, 'Y3'); c.set(36, 19, 'Y1');
  // curtain wall with battlements
  wall(25, 29, 47, 38);
  for (let x = 25; x <= 47; x += 4) { c.rect(x, 27, x + 1, 28, 'S1'); c.set(x, 27, 'S0'); c.set(x + 1, 28, 'S2'); }
  c.rect(25, 28, 47, 28, 'S1');
  // the gate: an arch with wooden doors, iron bands and studs
  c.rect(32, 31, 40, 38, 'D');
  c.rect(33, 32, 39, 38, 'W2'); c.hline(34, 38, 31, 'W2'); c.set(33, 31, 'D'); c.set(39, 31, 'D');
  c.vline(33, 32, 38, 'W1'); c.vline(36, 32, 38, 'W3'); c.vline(39, 32, 38, 'W3');
  c.hline(33, 39, 34, 'I3'); c.hline(33, 39, 37, 'I3'); c.set(35, 34, 'I1'); c.set(38, 34, 'I1');
  c.outline('O');
  // flagpole on the keep with a waving flag (frames 0–3)
  c.vline(36, 0, 3, 'O'); c.set(36, 0, 'Y2');
  const wave = [[0, 0, 1, 1, 1, 0, 0], [0, 1, 1, 1, 0, 0, 1], [0, 1, 0, 0, 0, 1, 1], [0, 0, 0, 0, 1, 1, 0]][frame];
  const len = [4, 4, 4, 4, 3, 3, 3];
  for (let i = 0; i < 7; i++) for (let j = 0; j < len[i]; j++) {
    const y = 1 + wave[i] + j;
    c.set(37 + i, y, j === len[i] - 1 ? 'R3' : j === 0 && i < 3 ? 'R1' : 'R2');
  }
  g.stamp(c);
  return g;
}

// ---------------------------------------------------------------- write

const one = (rel, g, pivot) => writeSprite(rel, [g], { durations: [100], pivot });
const field = drawField();
one('backgrounds/field.sprite.json', field, { x: 0, y: 0 });
const fieldWide = drawField(true);
{ const { strip, edgeTile, tile } = drawForestTiles();
  writeSprite('backgrounds/sky-strip.sprite.json', [strip], { durations: [100], pivot: { x: 0, y: 0 } });
  writeSprite('backgrounds/forest-edge.sprite.json', [edgeTile], { durations: [100], pivot: { x: 0, y: 0 } });
  writeSprite('backgrounds/forest.sprite.json', [tile], { durations: [100], pivot: { x: 0, y: 0 } }); }
fieldWide.stamp(field, 0, 0); // the frame itself, pixel for pixel
for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (fieldWide.get(x, y) !== field.get(x, y)) throw new Error('field-wide centre differs');
one('backgrounds/field-wide.sprite.json', fieldWide, { x: 0, y: 0 });
one('backgrounds/tree.sprite.json', drawTree(21, 24), { x: 10, y: 23 });
one('backgrounds/pine.sprite.json', drawPine(14, 23), { x: 7, y: 22 });
one('backgrounds/bush.sprite.json', drawBush(17, 11), { x: 8, y: 10 });
one('backgrounds/rocks.sprite.json', drawRocks(17, 11), { x: 8, y: 10 });
one('ui/health.sprite.json', drawHealth(), { x: 9, y: 9 });
one('ui/horseshoe.sprite.json', drawHorseshoe(), { x: 9, y: 9 });
one('ui/horseshoe-empty.sprite.json', drawHorseshoeEmpty(), { x: 9, y: 9 });
one('ui/stampede.sprite.json', drawStampede(), { x: 10, y: 10 });
one('ui/brick.sprite.json', drawBrick(), { x: 7, y: 4 });
one('ui/brick-gone.sprite.json', drawBrickGone(), { x: 7, y: 4 });
writeSprite('ui/castles-logo.sprite.json', [0, 1, 2, 3].map(drawLogo), { durations: [180], tags: [{ name: 'wave', from: 0, to: 3 }], pivot: { x: 36, y: 22 } });
one('tiles/road.sprite.json', ascii(new Grid(12, 12), [
  'aaaaaaaaadaa',
  'aLaaaaaaaaaa',
  'aaaaaaaaaaaa',
  'aaaaaLLaaaaa',
  'aaaaaLDdaaad',
  'aaaaaaddaaaa',
  'aaaaaaaaaaaa',
  'daaaaaaaaLaa',
  'aaaaaaaaaaaa',
  'aaadaaaaaaaa',
  'aaaddaaaaaLa',
  'aaaaaaaaaaaa',
], { a: 'E2', L: 'E1', d: 'E3', D: 'E4' }), { x: 0, y: 0 });
one('tiles/clearing.sprite.json', ascii(new Grid(12, 12), [
  'aaaaaaaaaaaa',
  'aaaaaaaLaaaa',
  'adaaaaaaaaaa',
  'aaaaaaaaaada',
  'aaaaaaaaaaaa',
  'aaaLLaaaaaaa',
  'aaaaLdaaaaaa',
  'aaaaaaaaaaaa',
  'aaaaaaaaLaaa',
  'daaaaaaaaaaa',
  'aaaaaadaaaaa',
  'aaaaaaaaaaaa',
], { a: 'E1', L: 'E0', d: 'E2' }), { x: 0, y: 0 });
