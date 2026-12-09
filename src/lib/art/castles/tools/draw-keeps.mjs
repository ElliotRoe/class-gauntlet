// @ts-nocheck: a standalone Node drawing script, not app code.
// Agent A: the four keeps (whole / cracked / crumbling), the four keep tops and the ruins, at the
// 1.5× resolution: a castle canvas is 72×72 (the vector 240×240 × 0.3), pivot (36, 68), the
// building's foot on row 68, the keep wall at x 21–50. Every part sits on its own full canvas
// where its SVG puts it, so the parts stack. Shapes are rasterised by pixel-centre tests from
// vector coordinates or hand-given spans, then textured, shaded and detailed by hand.
// Run: node src/lib/art/castles/tools/draw-keeps.mjs
import { Grid, writeSprite, checker, rng } from '../../tools/kit.mjs';

const N = 72;
const K = 0.3; // art px per vector unit
const PIVOT = { x: 36, y: 68 };

// ---------- shape tests (a test gets the pixel centre in px) ----------
const segDist = (px, py, [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
const inPoly = (pts, x, y) => {
  let s = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) s = !s;
  }
  return s;
};
/** A polygon in vector units, grown by `grow` vector units (the stroke). */
const vpoly = (pts, grow = 1.5) => (cx, cy) => {
  const X = cx / K, Y = cy / K;
  if (inPoly(pts, X, Y)) return true;
  if (grow <= 0) return false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if (segDist(X, Y, pts[j], pts[i]) <= grow) return true;
  return false;
};
/** A round-topped arch over pixel columns c0..c1 (inclusive), rows r0..r1. */
const parch = (c0, c1, r0, r1, fudge = 0.2) => {
  const R = (c1 - c0 + 1) / 2, mx = (c0 + c1 + 1) / 2, my = r0 + R;
  return (cx, cy) => cx > c0 && cx < c1 + 1 && cy > r0 && cy < r1 + 1 && (cy >= my || (cx - mx) ** 2 + (cy - my) ** 2 <= (R + fudge) ** 2);
};
const prect = (c0, r0, c1, r1) => (cx, cy) => cx > c0 && cx < c1 + 1 && cy > r0 && cy < r1 + 1;
/** One [x0, x1] span per row from row r0. */
const spans = (r0, list) => (cx, cy) => { const s = list[Math.floor(cy) - r0]; return !!s && cx > s[0] && cx < s[1] + 1; };
/** Spans symmetric about x = 36 from half-widths. */
const halves = (r0, hs, c = 36) => spans(r0, hs.map((h) => [c - h, c - 1 + h]));
const disc = (x, y, r) => (cx, cy) => (cx - x) ** 2 + (cy - y) ** 2 <= r * r;
const and = (a, b) => (x, y) => a(x, y) && b(x, y);
const not = (a) => (x, y) => !a(x, y);

const cubic = (p0, p1, p2, p3, n = 8) => Array.from({ length: n }, (_, i) => {
  const t = (i + 1) / n, u = 1 - t;
  return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
});

// ---------- painting ----------
const paintOf = (p, cx, cy, x, y) => (typeof p === 'function' ? p(cx, cy, x, y) : p);
/** Fills a shape: its rim (a 4-neighbour outside) in `ink`, the inside with `paint`. ink null = no rim. */
function solid(g, test, paint, ink = 'O') {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const cx = x + 0.5, cy = y + 0.5;
    if (!test(cx, cy)) continue;
    const edge = !test(cx - 1, cy) || !test(cx + 1, cy) || !test(cx, cy - 1) || !test(cx, cy + 1);
    const c = edge && ink ? paintOf(ink, cx, cy, x, y) : paintOf(paint, cx, cy, x, y);
    if (c) g.set(x, y, c);
  }
}
/** Repaints pixels inside `test` (only drawn ones unless any). paint may return null to skip. */
function over(g, test, paint, any = false) {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!any && !g.get(x, y)) continue;
    if (test(x + 0.5, y + 0.5)) { const c = paintOf(paint, x + 0.5, y + 0.5, x, y); if (c) g.set(x, y, c); }
  }
}
const put = (g, list, c) => { for (const [x, y] of list) g.set(x, y, c); };
const DARKER = { S0: 'S1', S1: 'S2', S2: 'S3', S3: 'S4', S4: 'D2', T: 'TD', TL: 'T', Y1: 'Y2', Y2: 'Y3', Y3: 'Y4', W1: 'W2', W2: 'W3', M2: 'M3', M3: 'M4' };
const darken = (g, x, y) => { const n = g.name(x, y); if (n && DARKER[n]) g.set(x, y, DARKER[n]); };
/** Removes pixels (a broken-off piece) and inks the new edge. */
function knock(g, test, ink = 'O') {
  const gone = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (g.get(x, y) && test(x + 0.5, y + 0.5)) gone.push([x, y]);
  for (const [x, y] of gone) g.set(x, y, 0);
  for (const [x, y] of gone) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (g.get(x + dx, y + dy)) g.set(x + dx, y + dy, ink);
}
/** A fallen block: rounded top corners, inked, lit top-left, a highlight pixel. */
function stone(g, x0, y0, w, h, light = 'S1', dark = 'S3') {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    if ((x === x0 || x === x0 + w - 1) && y === y0) continue;
    const edge = x === x0 || x === x0 + w - 1 || y === y0 || y === y0 + h - 1 || ((x === x0 + 1 || x === x0 + w - 2) && y === y0);
    g.set(x, y, edge ? 'O' : (x - x0) + (y - y0) <= (w + h) / 2 - 1 ? light : dark);
  }
  if (w >= 4 && h >= 4) g.set(x0 + 1, y0 + 1, 'S0');
}
/** Voussoir stones round an arch: alternating light/mid blocks split by joints, a pale keystone. */
const voussoir = (mx, my, lit = ['S0', 'S1'], mid = ['S1', 'S2'], n = 9) => (cx, cy, x, y) => {
  const right = cx > mx;
  if (cy < my) {
    const a = Math.atan2(my - cy, cx - mx); // 0 right .. π left
    const f = (a / Math.PI) * n, k = Math.floor(f), frac = f - k;
    if (frac < 0.14 && k > 0) return 'S3';
    if (k === Math.floor(n / 2)) return 'S0';
    return (k % 2 ? lit : mid)[right ? 1 : 0];
  }
  const b = Math.floor((cy - my) / 3);
  if ((cy - my) % 3 < 1) return 'S3';
  return (b % 2 ? lit : mid)[right ? 1 : 0];
};

// ---------- the shared wall ----------
const WX0 = 21, WX1 = 50, WY0 = 27, WY1 = 68;
const WALL = prect(WX0, WY0, WX1, WY1);
/** Lit from the top left: a diagonal light-to-shade ramp with checker seams. */
const wallTone = (x, y) => {
  const v = (x - 22) / 27 + (y - 28) / 60;
  const seam = (a, b, t) => (Math.abs(v - t) < 0.035 ? (checker(x, y) ? a : b) : v < t ? a : b);
  if (v < 0.2) return seam('S1', 'S2', 0.16);
  if (v < 0.9) return seam('S2', 'S3', 0.86);
  return 'S3';
};
const wallPaint = (cx, cy, x, y) => wallTone(x, y);
/** Stone courses: a mortar line every 4 rows and staggered joints, one ramp step darker, a few left out. */
function masonry(g, x0, x1, y0, y1, seed = 7) {
  const r = rng(seed);
  for (let y = y0; y <= y1; y++) {
    const k = Math.floor((y - y0) / 4), line = (y - y0) % 4 === 3;
    for (let x = x0; x <= x1; x++) {
      const n = g.name(x, y);
      if (!n || !/^S[0-3]$/.test(n)) continue;
      const joint = !line && (x - x0 + (k % 2) * 4 + 2) % 8 === 0;
      if ((line && r() < 0.86) || joint) darken(g, x, y);
    }
  }
}
function wall(g, seed) {
  solid(g, WALL, wallPaint);
  g.set(22, 28, 'S0'); g.set(23, 28, 'S0'); g.set(22, 29, 'S0');
  masonry(g, 22, 49, 28, 62, seed);
  // plinth: a lit ledge on row 63, a slightly wider foot course below
  solid(g, prect(20, 63, 51, 68), (cx, cy, x, y) => (y === 64 ? (x >= 46 ? 'S2' : 'S1') : x >= 45 ? 'S3' : 'S2'));
  for (let x = 21; x <= 50; x++) g.set(x, 63, x >= 46 ? 'S1' : 'S0');
  for (let x = 24; x <= 48; x += 6) { g.set(x, 65, 'S3'); g.set(x, 66, 'S3'); }
}

// ---------- damage shared by every keep ----------
/** Cracked: a stepped bite out of the top-right corner, a bold crack down from it, a small hole, fallen stones. */
function damage1(g, { thin = [] } = {}) {
  knock(g, (cx, cy) => { const x = Math.floor(cx), y = Math.floor(cy); return (y <= 31 && x >= 46) || (y <= 34 && x >= 48) || (y <= 37 && x >= 49) || (y <= 39 && x >= 50); });
  // the broken face just inside the new edge
  for (const [x, y] of [[45, 31], [45, 32], [46, 33], [47, 33], [47, 34], [47, 35], [48, 36], [48, 37], [48, 38], [49, 39], [49, 40], [49, 41]]) if (g.name(x, y) && g.name(x, y) !== 'O') g.set(x, y, 'S4');
  // one bold crack running down from the break: 2 px wide in places, a lit lip on its left
  const crack = [[46, 34], [46, 35], [45, 35], [45, 36], [46, 37], [46, 38], [47, 38], [47, 39], [47, 40], [46, 41], [46, 42], [45, 42], [46, 43], [46, 44], [47, 45], [47, 46], [48, 46], [48, 47], [48, 48], [47, 49], [47, 50], [48, 51], [48, 52], [49, 53], [49, 54]];
  put(g, crack, 'O');
  for (const [x, y] of [[44, 36], [45, 41], [44, 42], [45, 44], [46, 46], [46, 50]]) if (/^S[1-3]$/.test(g.name(x, y) || '')) g.set(x, y, 'S1');
  for (const c of thin) for (let i = 1; i < c.length; i++) g.line(...c[i - 1], ...c[i], 'O');
  // a small dark hole low on the left with a lit lower lip
  solid(g, halves(57, [1, 2, 2, 1], 24), 'D', 'O');
  g.set(23, 58, 'D2'); g.hline(22, 25, 61, 'S0');
  // fallen stones at the foot, one rolled clear of the wall
  stone(g, 43, 63, 5, 5, 'S1', 'S3');
  stone(g, 48, 64, 4, 4, 'S2', 'S3');
  stone(g, 52, 66, 3, 2, 'S2', 'S3');
  stone(g, 25, 64, 4, 4, 'S2', 'S3');
}
/** Crumbling: the top-left corner breaks away in steps, a bigger hole, heaps of rubble at both feet. */
function damage2(g, { holePoly, extra }) {
  knock(g, (cx, cy) => { const x = Math.floor(cx), y = Math.floor(cy); return (y <= 31 && x <= 30) || (y <= 34 && x <= 26) || (y <= 36 && x <= 24) || (y <= 39 && x <= 23) || (y <= 42 && x <= 21); });
  for (const [x, y] of [[31, 31], [30, 32], [29, 32], [28, 32], [27, 33], [27, 34], [26, 35], [25, 35], [25, 36], [24, 37], [24, 38], [24, 39], [23, 40], [22, 41], [22, 42], [22, 43]]) if (g.name(x, y) && g.name(x, y) !== 'O') g.set(x, y, 'S4');
  put(g, [[29, 34], [28, 35], [28, 36], [27, 37], [26, 38]], 'O');
  if (holePoly) { solid(g, vpoly(holePoly, 1.5), (cx, cy, x, y) => (checker(x, y) && y % 3 === 0 ? 'D2' : 'D')); }
  if (extra) extra(g);
  // heaps of rubble at both feet
  stone(g, 19, 62, 6, 6, 'S2', 'S4');
  stone(g, 24, 64, 5, 4, 'S1', 'S3');
  stone(g, 28, 65, 4, 3, 'S2', 'S3');
  stone(g, 39, 64, 5, 4, 'S2', 'S4');
  stone(g, 42, 60, 6, 5, 'S1', 'S3');
  stone(g, 46, 62, 7, 6, 'S2', 'S4');
  stone(g, 51, 64, 5, 4, 'S1', 'S3');
}
function keepFrames(draw, d1, d2) {
  const f0 = new Grid(N, N); draw(f0);
  const f1 = f0.clone(); damage1(f1, d1);
  const f2 = f1.clone(); damage2(f2, d2);
  return [f0, f1, f2];
}
const keepOpts = { durations: [100], tags: [{ name: 'whole', from: 0, to: 0 }, { name: 'cracked', from: 1, to: 1 }, { name: 'crumbling', from: 2, to: 2 }], pivot: PIVOT };

/** A small arched window: inked, a lintel of voussoirs above, a lit sill with a shadow below. */
function smallWindow(g, c0, r0, r1, glass = 'D', lit = true) {
  const w = 4;
  solid(g, spans(r0, [[c0 + 1, c0 + 2], ...Array(r1 - r0).fill([c0, c0 + 3])]), glass);
  g.set(c0 + 1, r0 + 1, 'D2');
  put(g, [[c0, r0], [c0 + 3, r0]], lit ? 'S0' : 'S1'); put(g, [[c0 + 1, r0 - 1], [c0 + 2, r0 - 1]], lit ? 'S0' : 'S1');
  g.set(c0 - 1, r0 + 1, 'S3'); g.set(c0 + w, r0 + 1, 'S3');
  g.hline(c0 - 1, c0 + w, r1 + 1, lit ? 'S0' : 'S1'); g.hline(c0 - 1, c0 + w, r1 + 2, 'S4');
}
/** A wooden door with planks, iron straps, studs and a ring, set in a voussoir arch. */
function woodDoor(g, c0, c1, top) {
  const mx = (c0 + c1 + 1) / 2, R = (c1 - c0 + 1) / 2;
  solid(g, parch(c0, c1, top, 67), voussoir(mx, top + R));
  solid(g, parch(c0 + 2, c1 - 2, top + 2, 67, 0.3), (cx, cy, x) => {
    const i = x - (c0 + 3);
    return i === 2 ? 'W3' : i === 0 || i === 1 ? 'W1' : i === 3 ? 'W1' : 'W2';
  }, (cx, cy, x, y) => (y >= 67 ? 'W3' : 'W3'));
  for (const r of [top + 6, top + 10]) { for (let x = c0 + 3; x <= c1 - 3; x++) g.set(x, r, x <= mx ? 'I2' : 'I3'); for (let x = c0 + 3; x <= c1 - 3; x += 2) g.set(x, r, 'I1'); }
  g.set(c1 - 4, top + 8, 'Y2'); g.set(c1 - 4, top + 9, 'Y3');
  g.hline(c0, c1, 68, 'O');
}

// ---------- keep: banner with a team emblem, two windows, a studded door ----------
function drawKeep(g) {
  wall(g, 11);
  smallWindow(g, 25, 38, 45);
  smallWindow(g, 43, 38, 45, 'D', false);
  // gold rod with ball ends
  g.hline(29, 42, 30, 'Y2'); g.hline(29, 42, 31, 'Y3'); g.hline(29, 34, 30, 'Y1');
  for (const c of [27, 43]) { solid(g, prect(c, 29, c + 1, 32), c === 27 ? 'Y2' : 'Y3'); }
  put(g, [[27, 29], [28, 29], [43, 29], [44, 29]], 'O');
  g.set(28, 30, 'Y1'); g.set(28, 31, 'Y2'); g.set(43, 30, 'Y2'); g.set(43, 31, 'Y3');
  // the banner: swallowtail, lit left edge, shaded right, a gold trim band
  const notch = (cx, cy) => cy > 47 && Math.abs(cx - 36) < (cy - 46.5) * 1.15;
  solid(g, (cx, cy) => cx > 30 && cx < 42 && cy > 32 && cy < 52 && !notch(cx, cy), (cx, cy, x, y) => (x === 31 ? 'TL' : x >= 39 ? 'TD' : x === 38 && checker(x, y) ? 'TD' : 'T'));
  g.hline(31, 40, 34, 'Y3'); g.hline(31, 33, 34, 'Y2');
  // emblem: a gold shield with a team chevron
  const sh = halves(36, [4, 4, 4, 4, 4, 4, 4, 3, 3, 2, 1]);
  solid(g, sh, (cx, cy, x, y) => (x <= 35 ? (y <= 38 && x <= 34 ? 'Y1' : 'Y2') : 'Y3'));
  put(g, [[35, 39], [36, 39], [34, 40], [37, 40], [33, 41], [38, 41], [34, 41], [37, 41], [33, 42], [38, 42]], 'TD');
  put(g, [[35, 40], [36, 40]], 'T');
  // the door
  woodDoor(g, 30, 41, 54);
}

// ---------- gatehouse: crest shield and a real portcullis ----------
function drawGatehouse(g) {
  wall(g, 23);
  // cross-shaped arrow loops
  for (const [c, lit] of [[26, true], [45, false]]) {
    g.vline(c, 35, 43, 'D'); g.hline(c - 1, c + 1, 38, 'D');
    put(g, [[c, 34]], lit ? 'S0' : 'S1'); g.set(c, 44, lit ? 'S0' : 'S1');
  }
  // the gate arch: two-pixel voussoir ring, dark passage
  solid(g, parch(26, 45, 43, 67), voussoir(36, 53));
  solid(g, parch(29, 42, 46, 67, 0.3), 'D', null);
  // portcullis, half raised: four bars with spiked feet, two cross bars, rivets
  for (const c of [31, 34, 37, 40]) {
    for (let y = 46; y <= 59; y++) if (g.name(c, y) === 'D') g.set(c, y, c <= 35 ? 'I1' : 'I2');
    g.set(c, 60, 'I3'); g.set(c + 1, 59, 'D2');
  }
  for (const r of [51, 56]) {
    for (let x = 29; x <= 42; x++) g.set(x, r, x <= 35 ? 'I2' : 'I3');
    for (const c of [31, 34, 37, 40]) g.set(c, r, 'I1');
    for (let x = 29; x <= 42; x++) if (g.name(x, r + 1) === 'D') g.set(x, r + 1, 'D2');
  }
  for (let x = 29; x <= 42; x++) g.set(x, 67, checker(x, 67) ? 'D2' : 'D');
  // crest shield in team colours with a gold cross
  const shield = spans(30, [[34, 37], [31, 40], [30, 41], [30, 41], [30, 41], [30, 41], [30, 41], [30, 41], [30, 41], [31, 40], [32, 39], [33, 38], [34, 37], [35, 36]]);
  solid(g, shield, (cx, cy, x, y) => (x <= 32 ? 'TL' : x >= 39 ? 'TD' : x === 38 && checker(x, y) ? 'TD' : 'T'));
  for (let y = 32; y <= 41; y++) { g.set(35, y, 'Y2'); g.set(36, y, 'Y3'); }
  for (let x = 32; x <= 39; x++) { g.set(x, 35, x <= 35 ? 'Y1' : 'Y2'); g.set(x, 36, x <= 35 ? 'Y2' : 'Y3'); }
  g.set(35, 35, 'Y1');
  g.hline(26, 45, 68, 'O');
}

// ---------- great hall: three tall leaded windows, a string course, a team door ----------
function drawHall(g) {
  wall(g, 37);
  // string course under the windows
  for (let x = 21; x <= 50; x++) { g.set(x, 50, x >= 46 ? 'S1' : 'S0'); g.set(x, 51, x >= 46 ? 'S4' : 'S3'); }
  g.set(20, 50, 'O'); g.set(51, 50, 'O'); g.set(20, 51, 'O'); g.set(51, 51, 'O');
  for (const c0 of [25, 33, 41]) {
    const c1 = c0 + 5, lit = c0 < 40;
    // lintel voussoirs
    solid(g, parch(c0 - 1, c1 + 1, 33, 40), voussoir((c0 + c1 + 1) / 2, 37, ['S0', 'S1'], ['S1', 'S2'], 5), null);
    solid(g, parch(c0, c1, 34, 47, 0.3), (cx, cy, x, y) => {
      const i = x - c0 - 1; // 0..3
      const lead = (x + y) % 4 === 0;
      if (i <= 1) return lead ? 'Y3' : y <= 38 && i === 0 ? 'Y1' : 'Y2';
      return lead ? 'Y4' : 'Y3';
    });
    g.hline(c0 + 1, c1 - 1, 41, 'O');
    // sill
    g.hline(c0 - 1, c1 + 1, 48, lit ? 'S0' : 'S1'); g.hline(c0 - 1, c1 + 1, 49, 'S4');
  }
  // the door: voussoir arch, team leaves, gold strap hinges, a ring
  solid(g, parch(31, 40, 56, 67), voussoir(36, 61));
  solid(g, parch(33, 38, 58, 67, 0.3), (cx, cy, x) => (x === 34 ? 'TL' : x === 36 ? 'TD' : x >= 37 ? 'T' : 'T'), 'TD');
  for (const r of [61, 65]) { g.hline(34, 35, r, 'Y2'); g.hline(37, 37, r, 'Y3'); g.set(34, r, 'Y1'); }
  g.set(37, 63, 'Y2');
  g.hline(31, 40, 68, 'O');
}

// ---------- chapel: a rose window and a pointed studded door ----------
function drawChapel(g) {
  wall(g, 53);
  // rose window: stone ring with joints, inked glass of team petals and gold, diagonal tracery, gold boss
  const RX = 36, RY = 40;
  solid(g, disc(RX, RY, 9.1), (cx, cy, x, y) => {
    const a = Math.atan2(cy - RY, cx - RX), f = ((a + Math.PI) / (Math.PI / 6)) % 1;
    if (f < 0.12) return 'S3';
    return cx > RX + 3 ? 'S2' : 'S1';
  });
  solid(g, disc(RX, RY, 6.8), (cx, cy) => {
    const dx = cx - RX, dy = cy - RY;
    if (Math.abs(dx) === Math.abs(dy)) return Math.abs(dx) < 1 ? 'Y1' : 'O';
    if (dx * dx + dy * dy <= 3) return 'Y2';
    const s = (Math.floor(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) & 7;
    const shade = dx > 0 && dy < 0;
    return s % 2 ? (shade ? 'TD' : (dx < 0 && dy < 0 ? 'TL' : 'T')) : (shade ? 'Y3' : 'Y2');
  });
  put(g, [[35, 38], [36, 38], [37, 39], [37, 40], [34, 39], [34, 40], [35, 41], [36, 41]], 'Y3');
  put(g, [[35, 39], [36, 39], [35, 40], [36, 40]], 'Y1');
  // little lancets with sills
  for (const [c, lit] of [[25, true], [43, false]]) {
    solid(g, spans(51, [[c + 1, c + 2], [c, c + 3], [c, c + 3], [c, c + 3], [c, c + 3], [c, c + 3], [c, c + 3], [c, c + 3]]), (cx, cy, x, y) => (y === 53 && x === c + 1 ? 'TL' : y <= 54 ? 'T' : 'D'));
    g.hline(c - 1, c + 4, 59, lit ? 'S0' : 'S1'); g.hline(c - 1, c + 4, 60, 'S4');
  }
  // pointed door: stone frame, planked leaves, iron straps, ring
  solid(g, halves(50, [1, 2, 3, 4, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6]), (cx, cy, x, y) => {
    if (y >= 57) return (y - 57) % 3 === 0 ? 'S3' : x > 36 ? 'S2' : 'S1';
    return y === 50 || y === 51 ? 'S0' : x > 36 ? 'S2' : 'S1';
  });
  solid(g, halves(52, [1, 2, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]), (cx, cy, x) => (x === 35 ? 'W3' : x <= 34 ? 'W1' : 'W2'), 'W3');
  for (const r of [58, 63]) for (let x = 33; x <= 38; x++) g.set(x, r, x % 2 ? 'I1' : x <= 35 ? 'I2' : 'I3');
  g.set(37, 61, 'Y2'); g.set(37, 62, 'Y3');
  g.hline(30, 41, 68, 'O');
}

// ---------- the keeps with their damage ----------
const KEEPS = {
  'keep-keep': [drawKeep, { thin: [[[27, 47], [29, 49], [28, 51], [29, 54]]] }, {
    holePoly: [[146, 182], [153, 176], [161, 179], [163, 188], [158, 196], [150, 195], [145, 189]],
    extra: (g) => {
      // the banner is torn: its lower right is ripped away, showing wall
      const gone = (x, y) => x >= 34 && x <= 42 && y >= 33 && y <= 52 && (x - 34) * 2.2 + (y - 33) >= 19;
      for (let y = 33; y <= 52; y++) for (let x = 34; x <= 42; x++) if (gone(x, y) && g.get(x, y)) g.set(x, y, wallTone(x, y));
      for (let y = 33; y <= 52; y++) for (let x = 30; x <= 42; x++) if (!gone(x, y) && (gone(x + 1, y) || gone(x, y + 1)) && /^(T|TL|TD|Y\d)$/.test(g.name(x, y) || '')) g.set(x, y, 'O');
      put(g, [[39, 44], [40, 47], [37, 49]], 'TD');
    } }],
  'keep-gatehouse': [drawGatehouse, { thin: [[[24, 47], [27, 50], [25, 53], [27, 56]]] }, {
    holePoly: [[143, 122], [148, 114], [158, 115], [163, 124], [161, 136], [155, 145], [146, 144], [142, 134]],
    extra: (g) => {
      put(g, [[36, 30], [36, 31], [35, 32], [35, 33], [36, 34], [37, 35], [37, 36], [36, 37], [35, 38], [35, 39], [36, 40], [36, 41], [36, 42]], 'O'); // the crest splits
      for (let y = 52; y <= 60; y++) if (/^I/.test(g.name(40, y) || '')) g.set(40, y, 'D'); // a bar snapped off
      g.set(40, 51, 'I3'); g.set(41, 51, 'D'); g.set(42, 51, 'D');
    } }],
  'keep-hall': [drawHall, { thin: [[[31, 31], [32, 33], [31, 35]]] }, {
    holePoly: [[84, 178], [91, 172], [100, 175], [102, 184], [97, 191], [89, 191], [83, 186]],
    extra: (g) => {
      // the right window is smashed: dark, a few shards left in the frame
      over(g, parch(42, 45, 35, 46, 0.3), (cx, cy, x, y) => (g.name(x, y) === 'O' ? null : 'D'));
      put(g, [[42, 36], [45, 39], [42, 45], [44, 46]], 'Y4'); put(g, [[43, 37], [44, 44]], 'Y3');
    } }],
  'keep-chapel': [drawChapel, { thin: [[[27, 30], [29, 33], [27, 36]]] }, {
    holePoly: [[143, 178], [149, 168], [158, 170], [163, 180], [161, 192], [154, 199], [145, 196], [142, 188]],
    extra: (g) => {
      // a wedge of the rose window is knocked out
      over(g, (cx, cy) => { const dx = cx - 36, dy = cy - 40, a = Math.atan2(dy, dx), d = dx * dx + dy * dy; return d <= 46 && d > 4 && a > -0.9 && a < 0.8; }, 'D');
      put(g, [[40, 39], [41, 41]], 'S4'); put(g, [[42, 38], [41, 43]], 'Y4');
    } }],
};
for (const [name, [draw, d1, d2]] of Object.entries(KEEPS)) writeSprite(`castle/${name}.sprite.json`, keepFrames(draw, d1, d2), keepOpts);

// ---------- keep tops ----------
const topOpts = { durations: [100], pivot: PIVOT };
/** The stone eave the cone and dome sit on: rows 26..30, one px wider than the wall, with dentils. */
function eave(g) {
  solid(g, prect(20, 26, 51, 30), (cx, cy, x, y) => {
    if (y === 27) return x >= 46 ? 'S1' : 'S0';
    if (y === 29) return x % 3 === 0 ? 'S4' : x >= 46 ? 'S3' : 'S2';
    return x >= 46 ? 'S2' : x <= 24 ? 'S0' : 'S1';
  });
}
/** A gold cap on the apex: tip pixels on row 11 at cols 35-36. */
function goldTip(g) {
  put(g, [[35, 11], [36, 11]], 'O');
  put(g, [[34, 12], [37, 12]], 'O'); g.set(35, 12, 'Y1'); g.set(36, 12, 'Y3');
  put(g, [[33, 13], [38, 13]], 'O'); g.set(34, 13, 'Y2'); g.set(35, 13, 'Y2'); g.set(36, 13, 'Y3'); g.set(37, 13, 'Y4');
}

function topCone() {
  const g = new Grid(N, N);
  eave(g);
  // pyramid roof: apex at row 11, slopes 1:1, overhanging the eave by a pixel
  const roof = halves(11, Array.from({ length: 17 }, (_, i) => i + 1));
  solid(g, roof, (cx, cy, x, y) => {
    const left = x < 36, d = left ? 35 - x : x - 36, w = y - 11; // d: distance from the ridge
    const course = (y - 11) % 3 === 2;
    const tick = !course && (x + Math.floor((y - 11) / 3) * 2) % 4 === 0;
    if (left) {
      if (d >= w - 2) return course ? 'T' : 'TL';       // the lit eave edge
      return course || tick ? 'TD' : 'T';
    }
    if (course) return (x + y) % 2 ? 'O2' : 'TD';
    return 'TD';
  });
  // the hip ridge catches the light
  for (let y = 14; y <= 26; y++) if (g.name(35, y) && g.name(35, y) !== 'O') g.set(35, y, 'TL');
  goldTip(g);
  return g;
}

/** Battlements: merlons 20-23, 27-30, 34-37, 41-44, 48-51 from row 15; crenels open at 24-26, 31-33, 38-40, 45-47. */
const MERLONS = [[20, 23], [27, 30], [34, 37], [41, 44], [48, 51]];
const CRENELS = [[24, 26], [31, 33], [38, 40], [45, 47]];
function topBattlements() {
  const g = new Grid(N, N);
  const shape = (cx, cy) => {
    if (cx < 20 || cx > 52 || cy < 15 || cy > 26) return false;
    if (cy >= 20) return true;
    return MERLONS.some(([a, b]) => cx > a && cx < b + 1);
  };
  solid(g, shape, (cx, cy, x, y) => {
    const v = (x - 20) / 32;
    return v < 0.2 ? 'S1' : v < 0.75 ? 'S2' : 'S3';
  });
  // merlon caps lit, their right faces shaded; crenel floors as lit sills with a shadow under
  for (const [a, b] of MERLONS) { for (let x = a + 1; x < b; x++) g.set(x, 16, a >= 41 ? 'S1' : 'S0'); for (let y = 17; y <= 19; y++) { g.set(b - 1, y, a >= 41 ? 'S3' : 'S2'); g.set(a + 1, y, a >= 41 ? 'S2' : 'S1'); } }
  for (const [a, b] of CRENELS) { g.hline(a, b, 21, a >= 38 ? 'S1' : 'S0'); g.hline(a, b, 22, 'S3'); }
  masonry(g, 21, 50, 23, 25, 5);
  // team band below with gold studs
  solid(g, vpoly([[68, 80], [172, 80], [169, 95], [71, 95]], 1.5), (cx, cy, x, y) => (y === 26 ? (x >= 44 ? 'T' : 'TL') : x >= 44 ? 'TD' : x >= 41 && checker(x, y) ? 'TD' : 'T'));
  for (let x = 23; x <= 48; x += 5) g.set(x, 27, x >= 44 ? 'Y3' : 'Y2');
  return g;
}

function topDome() {
  const g = new Grid(N, N);
  // onion dome: a gold finial on top, swelling past the eave, tucked in at its foot
  const hs = [2, 2, 3, 4, 6, 9, 12, 15, 17, 18, 18, 17, 16, 15, 15];
  const dome = halves(14, hs);
  solid(g, dome, (cx, cy, x, y) => {
    const h = hs[y - 14], u = (x + 0.5 - 36) / h; // -1 .. 1 across the dome
    if (u < -0.62 && u > -0.9 && y >= 17 && y <= 24) return 'TL';
    if (u > 0.45) return u > 0.55 || checker(x, y) ? 'TD' : 'T';
    return 'T';
  });
  // ribs curving out from the tip
  for (let y = 16; y <= 27; y++) {
    const h = hs[y - 14];
    for (const [f, c] of [[-0.42, 'TD'], [0.3, 'TD'], [0.72, 'O2']]) {
      const x = Math.floor(36 + f * h);
      if (g.name(x, y) && g.name(x, y) !== 'O') g.set(x, y, c);
    }
  }
  eave(g);
  goldTip(g);
  put(g, [[33, 13], [38, 13]], 'O'); // the finial's foot meets the dome
  return g;
}

function topSpire() {
  const g = new Grid(N, N);
  // corner pinnacles, lit left, shaded right
  for (const c of [22, 46]) {
    solid(g, spans(14, [[c + 1, c + 2], [c + 1, c + 2], [c + 1, c + 2], [c, c + 3], [c, c + 3], [c, c + 3], [c, c + 3], [c, c + 3], [c, c + 3]]), (cx, cy, x, y) => (x === c + 1 ? 'TL' : 'TD'));
    g.set(c + 1, 17, 'T');
  }
  // the needle, tip on row 11 at cols 35-36
  const hs = [1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5];
  solid(g, halves(11, hs), (cx, cy, x, y) => {
    if ((y - 11) % 3 === 2 && y > 13) return x < 36 ? 'T' : 'O2';
    return x < 35 ? 'TL' : x === 35 ? 'T' : 'TD';
  });
  // stone ledge on corbels, then the team band
  solid(g, prect(20, 21, 51, 24), (cx, cy, x, y) => (y === 22 ? (x >= 46 ? 'S1' : 'S0') : y === 23 && x % 3 === 1 ? 'S4' : x >= 46 ? 'S3' : 'S2'));
  solid(g, vpoly([[68, 83], [172, 83], [168, 95], [72, 95]], 1.5), (cx, cy, x, y) => (y === 25 ? (x >= 44 ? 'T' : 'TL') : x >= 44 ? 'TD' : 'T'));
  g.hline(20, 51, 24, 'O');
  for (let x = 23; x <= 48; x += 5) g.set(x, 26, x >= 44 ? 'Y3' : 'Y2');
  return g;
}

writeSprite('castle/top-keep-cone.sprite.json', [topCone()], topOpts);
writeSprite('castle/top-keep-battlements.sprite.json', [topBattlements()], topOpts);
writeSprite('castle/top-keep-dome.sprite.json', [topDome()], topOpts);
writeSprite('castle/top-keep-spire.sprite.json', [topSpire()], topOpts);

// ---------- ruins ----------
function ruins() {
  const g = new Grid(N, N);
  // dust puffs behind everything: soft, dithered rims
  const puffs = [
    [[4, 222], ...cubic([4, 222], [2, 212], [10, 204], [18, 207]), ...cubic([18, 207], [20, 198], [32, 196], [36, 204]), [36, 222]],
    [[204, 222], [204, 202], ...cubic([204, 202], [208, 194], [220, 194], [222, 201]), ...cubic([222, 201], [230, 198], [238, 206], [236, 214]), [234, 222]],
  ];
  for (const p of puffs) {
    const t = vpoly(p, 0);
    over(g, t, (cx, cy, x, y) => { const edge = !t(cx - 1, cy) || !t(cx + 1, cy) || !t(cx, cy - 1) || !t(cx, cy - 2); return edge ? (checker(x, y) ? 'M2' : null) : y < 64 && (x + y) % 5 === 0 ? 'M1' : 'M2'; }, true);
  }
  // the collapsed back wall, in shade
  solid(g, vpoly([[66, 228], [66, 160], [80, 146], [90, 162], [102, 138], [120, 130], [138, 140], [150, 158], [160, 144], [174, 160], [174, 228]], 1.5),
    (cx, cy, x, y) => (y >= 58 || x >= 46 ? 'S4' : (x + y) % 2 && x >= 42 ? 'S4' : 'S3'));
  masonry(g, 20, 52, 40, 66, 3);
  // left tower stump
  const tower = (pts, x0, x1, seed) => {
    solid(g, vpoly(pts, 1.5), (cx, cy, x) => { const v = (x - x0) / (x1 - x0); return v < 0.22 ? 'S0' : v < 0.55 ? 'S1' : v < 0.8 ? 'S2' : 'S3'; });
    masonry(g, x0, x1, 30, 66, seed);
  };
  tower([[16, 228], [16, 130], [27, 118], [36, 142], [48, 122], [58, 148], [70, 138], [70, 228]], 5, 21, 9);
  solid(g, spans(49, [[12, 13], [11, 14], [11, 14], [11, 14], [11, 14]]), 'D');
  put(g, [[18, 45], [19, 46], [19, 47], [18, 48], [18, 49], [19, 50], [18, 51]], 'O');
  // right tower stump
  tower([[170, 228], [170, 150], [181, 136], [190, 154], [202, 122], [213, 142], [224, 130], [224, 228]], 51, 67, 21);
  solid(g, spans(52, [[58, 59], [57, 60], [57, 60], [57, 60], [57, 60]]), 'D');
  put(g, [[63, 44], [62, 45], [62, 46], [63, 47], [63, 48], [62, 49]], 'O');
  // front wall stubs
  const stub = (pts, seed) => { solid(g, vpoly(pts, 1.5), (cx, cy, x) => (x <= 23 || (x >= 43 && x <= 45) ? 'S1' : x >= 49 ? 'S3' : 'S2')); };
  stub([[68, 228], [68, 178], [78, 170], [86, 184], [98, 174], [98, 228]]);
  stub([[142, 228], [142, 170], [152, 182], [162, 174], [172, 186], [172, 228]]);
  masonry(g, 21, 51, 52, 66, 13);
  // the broken gate arch, still standing: voussoir ring, dark passage
  const arch = vpoly([[96, 228], [96, 170], [99, 160], [106, 152], [114, 147], [124, 146], [132, 149], [136, 158], [141, 156], [144, 166], [144, 228]], 1.5);
  solid(g, arch, (cx, cy, x, y) => (x <= 31 ? 'S1' : x >= 40 ? 'S3' : 'S2'));
  masonry(g, 29, 43, 47, 66, 17);
  solid(g, parch(32, 39, 48, 67, 0.3), (cx, cy, x, y) => voussoir(36, 52)(cx, cy, x, y));
  solid(g, parch(34, 37, 50, 67, 0.3), (cx, cy, x, y) => (y >= 64 && checker(x, y) ? 'D2' : 'D'), null);
  // rubble heap
  const heap = [[10, 228], ...cubic([10, 228], [12, 212], [28, 204], [46, 206]), ...cubic([46, 206], [58, 200], [74, 200], [86, 206]),
    ...cubic([86, 206], [94, 208], [102, 214], [106, 220]), [134, 220], ...cubic([134, 220], [140, 212], [152, 204], [168, 204]),
    ...cubic([168, 204], [184, 200], [206, 202], [216, 210]), ...cubic([216, 210], [224, 214], [230, 220], [230, 228])];
  solid(g, vpoly(heap, 1.5), (cx, cy, x, y) => (y <= 62 ? 'M3' : y <= 64 ? (checker(x, y) ? 'M3' : 'M4') : y <= 66 ? 'M4' : checker(x, y) ? 'M4' : 'C3'));
  // fallen blocks
  const block = (x, y, w, h, deg, light) => {
    const cx0 = x + w / 2, cy0 = y + h / 2, a = (-deg * Math.PI) / 180;
    const uv = (px, py) => { const X = px / K - cx0, Y = py / K - cy0; return [X * Math.cos(a) - Y * Math.sin(a), X * Math.sin(a) + Y * Math.cos(a)]; };
    solid(g, (px, py) => { const [u, v] = uv(px, py); return Math.abs(u) <= w / 2 + 1.5 && Math.abs(v) <= h / 2 + 1.5; }, (px, py) => {
      const [u, v] = uv(px, py);
      if (Math.abs(u) < 1.7 && light) return 'S3'; // a mortar joint across lighter blocks
      const s = u + v * 1.4;
      return light ? (s < -12 ? 'S0' : s < 6 ? 'S1' : 'S2') : (s < -8 ? 'S2' : s < 6 ? 'S3' : 'S4');
    });
  };
  block(22, 200, 40, 24, -8, true);
  block(62, 194, 30, 22, 12, false);
  block(74, 178, 26, 18, -16, true);
  block(140, 184, 28, 20, 14, false);
  block(148, 204, 38, 22, 5, true);
  block(186, 198, 36, 24, -10, false);
  // a scatter of small stones
  for (const [x, y, w, h, l, d] of [[2, 66, 3, 2, 'S2', 'S3'], [12, 65, 3, 3, 'S1', 'S3'], [27, 65, 3, 3, 'S2', 'S4'], [43, 65, 3, 3, 'S1', 'S3'], [58, 66, 3, 2, 'S2', 'S4'], [67, 65, 3, 3, 'S1', 'S3'], [30, 62, 3, 3, 'S1', 'S2']]) stone(g, x, y, w, h, l, d);
  // the leaning flag pole planted on the arch, and its torn team flag
  solid(g, vpoly([[118, 148], [130, 56], [135, 57], [123, 149]], 1), (cx, cy, x, y) => ((x + y) % 2 ? 'W2' : 'W1'));
  const flag = [[134, 62], ...cubic([134, 62], [148, 56], [162, 66], [190, 60]), [178, 74], [192, 86], [176, 90], [184, 104], [168, 100], [170, 112],
    ...cubic([170, 112], [156, 106], [146, 112], [128, 108])];
  solid(g, vpoly(flag, 1.6), (cx, cy, x, y) => {
    const wave = 19 + Math.round(Math.sin((x - 40) / 4) * 1.2);
    if (y >= 30) return 'TD';
    if (y === wave || y === wave + 1) return x < 52 ? 'TL' : 'T';
    if (x >= 52 && y >= 24) return 'TD';
    return y >= 27 && checker(x, y) ? 'TD' : 'T';
  });
  // torn: a shot-through hole and ripped edges
  knock(g, (cx, cy) => { const x = Math.floor(cx), y = Math.floor(cy); return (x >= 49 && x <= 50 && y >= 22 && y <= 23) || (y === 33 && x >= 46 && x <= 50) || (y === 32 && x >= 47 && x <= 49) || (y >= 31 && y <= 34 && x >= 52 && x <= 54 && y >= 32); });
  // gold ball on the pole top
  solid(g, disc(39.5, 16, 2), (cx, cy, x, y) => (x < 39 && y < 16 ? 'Y1' : x < 40 ? 'Y2' : 'Y3'));
  return g;
}
writeSprite('castle/ruins.sprite.json', [ruins()], { durations: [100], pivot: PIVOT });
