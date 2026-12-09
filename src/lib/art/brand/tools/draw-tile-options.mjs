// @ts-nocheck: a standalone Node drawing script, not app code.
// Options for Peril!'s Games-page tile, to choose from on /dev/brand: one big
// treasure chest as the centrepiece (lid open, gold heaped up and spilling,
// light glowing up from inside), each on a different simple backdrop. The live
// tile (draw-tiles.mjs) stays until one is picked. Frame 0 rests; the `hover`
// tag is a short loop (the glow breathes and a glint runs over the gold).
//   node src/lib/art/brand/tools/draw-tile-options.mjs
import { Grid, writeSprite, checker } from '../../tools/kit.mjs';
import { frame, field, clip, band, ascii, DIGITS, tag, W, H } from './draw-tiles.mjs';

// ---------------------------------------------------------------- the chest
/**
 * A treasure chest, front on, lid tipped open, heaped with gold. (cx, floor): the
 * middle of its base. `metal`: the bands and corners ('gold' or 'iron'); `lining`:
 * the colour inside the lid. Returns its layer (outlined) and where its gold peaks.
 */
export function chest({ cx = 36, floor = 36, w = 31, body = 13, lid = 12, metal = 'gold', lining = 'W3', gems = true }) {
  const c = new Grid(W, H);
  const x0 = cx - (w >> 1), x1 = cx + (w >> 1), top = floor - body; // the body's top edge (the rim)
  const M = metal === 'gold' ? ['Y1', 'Y2', 'Y3'] : ['I1', 'I2', 'I3'];
  // the lid, tipped back: we see its inside, wider than the body, with a domed top edge
  const lt = top - lid;
  c.fill((x, y) => {
    if (x < x0 - 1 || x > x1 + 1 || y > top || y < lt - 2) return false;
    const u = (x - cx) / ((w >> 1) + 1.5);
    return y >= lt + Math.round(u * u * 3);
  }, (x, y) => {
    const u = (x - cx) / ((w >> 1) + 1.5), edge = lt + Math.round(u * u * 3);
    if (y <= edge + 1) return y === edge ? M[0] : M[1]; // the lid's front rim, now on top
    if (x <= x0 || x >= x1) return M[2];
    if ((y - edge) % 4 === 0) return 'D2'; // planks inside the lid
    return lining;
  });
  // the gold heaped up inside, rising above the rim
  const peak = top - 5;
  c.fill((x, y) => x > x0 && x < x1 && y <= top + 1 && y >= peak + Math.round(((x - cx) / ((w >> 1) - 1)) ** 2 * 6), (x, y, px, py) => {
    // coins: a lit dot over a shadow, in staggered rows
    const row = py % 3, off = row === 0 ? 0 : row === 1 ? 2 : 1;
    if ((px + off) % 4 === 0) return row === 2 ? 'Y3' : 'Y1';
    return py <= peak + 1 ? 'Y1' : 'Y2';
  });
  if (gems) { c.rect(cx - 7, top - 2, cx - 6, top - 1, 'R2'); c.set(cx - 7, top - 2, 'R1'); c.rect(cx + 5, top - 3, cx + 6, top - 2, 'Q3'); c.set(cx + 5, top - 3, 'Q1'); c.set(cx + 1, peak, 'F1'); }
  // the body: planks, lit from the top left
  c.rect(x0, top + 1, x1, floor, 'W2');
  for (let y = top + 1; y <= floor; y++) { c.set(x0, y, 'W1'); c.set(x1, y, 'W3'); c.set(x1 - 1, y, 'W3'); }
  for (const y of [top + 5, top + 9]) if (y < floor) c.hline(x0 + 1, x1 - 2, y, 'W3');
  c.hline(x0, x1, top + 1, M[1]); c.hline(x0, x1, top + 2, M[2]); // the rim band
  // two upright bands and the corner plates
  for (const bx of [x0 + 5, x1 - 6]) { c.vline(bx, top + 1, floor, M[1]); c.vline(bx + 1, top + 1, floor, M[2]); c.set(bx, top + 4, M[0]); c.set(bx, top + 8, M[0]); }
  for (const [x, d] of [[x0, 1], [x1, -1]]) { c.vline(x, floor - 3, floor, M[1]); c.hline(Math.min(x, x + 3 * d), Math.max(x, x + 3 * d), floor, M[2]); }
  // the lock plate with its keyhole, hanging open
  c.rect(cx - 2, top + 2, cx + 2, top + 7, 'Y2'); c.vline(cx + 2, top + 2, top + 7, 'Y3'); c.set(cx - 2, top + 2, 'Y1');
  c.set(cx, top + 4, 'D'); c.set(cx, top + 5, 'D');
  c.outline('O');
  return { layer: c, peak, top, x0, x1 };
}

/** Coins lying on the floor: flat ovals, and one standing on its edge. */
function coins(c, spots) {
  for (const [x, y, standing] of spots) {
    if (standing) { c.rect(x, y - 2, x + 1, y, 'Y2'); c.vline(x, y - 2, y, 'Y1'); c.set(x + 1, y, 'Y3'); }
    else { c.hline(x, x + 2, y, 'Y2'); c.set(x, y, 'Y1'); c.set(x + 2, y, 'Y3'); c.hline(x, x + 2, y + 1, 'Y3'); }
  }
}

/** Colours the glow never paints over: ink, metal, gold, gems and the board tiles. */
const SOLID = new Set(['O', 'Y1', 'Y2', 'Y3', 'I1', 'I2', 'I3', 'R1', 'R2', 'Q1', 'Q3', 'F1', 'B2', 'B3']);
/** Light rising from the open chest: a dithered fan with three brighter rays, drawn over the backdrop only (`keep`). It breathes on odd frames. */
function glow(g, cx, from, to, f, strong = ['F2', 'Y1'], soft = 'Y2', keep = () => true) {
  const lift = f > 0 && f % 2 ? 0.12 : 0;
  for (let y = to; y <= from; y++) for (let x = cx - 24; x <= cx + 24; x++) {
    if (!keep(x, y)) continue;
    const t = (from - y) / (from - to), spread = 4 + t * 15, d = Math.abs(x + 0.5 - cx);
    if (d > spread) continue;
    const ray = [-1, 0, 1].some((k) => Math.abs(x + 0.5 - cx - k * t * 13) < 1.2 + t);
    const b = 1 + lift - t * 0.85 - (d / spread) * 0.5 + (ray ? 0.3 : 0);
    if (b > 0.85) g.set(x, y, checker(x, y) ? strong[0] : strong[1]);
    else if (b > 0.6) { if (checker(x, y)) g.set(x, y, strong[1]); }
    else if (b > 0.38 && checker(x, y)) g.set(x, y, soft);
  }
}

/** A four-point glint at (x, y). */
function glint(g, x, y, big) {
  g.set(x, y, 'F1');
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.set(x + dx, y + dy, big ? 'F1' : 'F2');
  if (big) for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) g.set(x + dx, y + dy, 'F2');
}
/** Where the hover glint is in frame f (1..6): it hops over the gold and the spilled coins. */
const GLINTS = (peak, cx) => [null, [cx - 4, peak + 2, false], [cx - 4, peak + 2, true], [cx + 3, peak + 1, true], [cx + 3, peak + 1, false], [cx + 12, 37, true], [cx + 12, 37, false]];

// ---------------------------------------------------------------- A: the hoard's glow in a dark vault
function optionA(f) {
  const g = frame(new Grid(W, H));
  // dark to warm: rings of light round the chest, dithered between steps
  const rings = ['E2', 'E3', 'W3', 'D2', 'D'];
  field(g, (x, y) => {
    if (y >= 35) return y === 35 ? 'E3' : checker(x, y) && y > 37 ? 'D2' : 'W3';
    const d = Math.hypot((x + 0.5 - 36) / 1.5, y - 26) / 6 - (f > 0 && f % 2 ? 0.25 : 0);
    const i = Math.min(4, Math.floor(d)), fr = d - Math.floor(d);
    return fr > 0.55 && i < 4 && checker(x, y) ? rings[i + 1] : rings[i];
  });
  const ch = chest({ floor: 36, lining: 'W3' });
  const c = ch.layer;
  // coins spilled on the floor, and a Peril! board tile among them
  const spill = new Grid(W, H);
  coins(spill, [[23, 38, false], [55, 37, false], [59, 38, false], [52, 38, true], [62, 37, false]]);
  spill.rect(6, 31, 20, 39, 'B4'); spill.hline(6, 20, 31, 'B2'); spill.vline(6, 31, 39, 'B3');
  [2, 0, 0].forEach((d, k) => ascii(spill, 8 + k * 4, 33, DIGITS[d], { x: 'Y2' }));
  spill.outline('O');
  clip(g, spill);
  clip(g, c);
  glow(g, 36, ch.peak, 5, f, ['F2', 'Y1'], 'E1', (x, y) => y < ch.top && !SOLID.has(g.name(x, y)));
  const at = GLINTS(ch.peak, 36)[f];
  if (at) glint(g, ...at);
  return g;
}

// ---------------------------------------------------------------- B: on a flagstone floor at dusk
function optionB(f) {
  const g = frame(new Grid(W, H));
  field(g, (x, y) => {
    if (y < 27) return band(['K5', 'K4', 'K3', 'K2'], 5, 26)(x, y);
    if (y < 31) return y === 27 ? 'K6' : 'K7'; // far hills
    // flagstones, darker toward the front
    const row = y < 34 ? 0 : y < 37 ? 1 : 2, off = row % 2 ? 5 : 0;
    if (y === 31 || y === 34 || y === 37) return 'S4';
    if ((x + off) % 10 === 0) return 'S4';
    return row === 0 ? 'S2' : row === 1 ? 'S3' : checker(x, y) ? 'S3' : 'S4';
  });
  const ch = chest({ floor: 36, metal: 'iron', lining: 'R3' });
  const spill = new Grid(W, H);
  coins(spill, [[13, 36, false], [17, 37, false], [56, 36, false], [52, 37, true], [60, 37, false]]);
  spill.outline('O');
  clip(g, spill);
  clip(g, ch.layer);
  glow(g, 36, ch.peak, 5, f, ['F2', 'Y1'], 'K1', (x, y) => y < ch.top && !SOLID.has(g.name(x, y)));
  const at = GLINTS(ch.peak, 36)[f];
  if (at) glint(g, ...at);
  return g;
}

// ---------------------------------------------------------------- C: standing on the board itself
function optionC(f) {
  const g = frame(new Grid(W, H));
  // a deep blue backdrop, then a floor of Peril! board tiles with gold values
  field(g, (x, y) => (y < 30 ? band(['Q4', 'B4', 'B4', 'D2'], 5, 29)(x, y) : null));
  const floor = new Grid(W, H);
  [100, 200, 300].forEach((v, i) => {
    const x0 = 5 + i * 21, y0 = 30;
    floor.rect(x0, y0, x0 + 19, 39, 'B4');
    floor.hline(x0, x0 + 19, y0, 'B2'); floor.vline(x0, y0, 39, 'B3');
    if (i !== 1) [...String(v)].forEach((d, k) => ascii(floor, x0 + (i === 0 ? 3 : 6) + k * 4, y0 + 3, DIGITS[d], { x: 'Y2' }));
  });
  for (let y = 30; y <= 39; y++) for (const x of [25, 46]) floor.set(x, y, 'O');
  clip(g, floor);
  const ch = chest({ floor: 37, metal: 'gold', lining: 'W3' });
  const spill = new Grid(W, H);
  coins(spill, [[18, 38, false], [57, 38, false]]);
  spill.outline('O');
  clip(g, spill);
  clip(g, ch.layer);
  glow(g, 36, ch.peak, 5, f, ['F2', 'Y1'], 'Q2', (x, y) => y < ch.top && y < 30 && !SOLID.has(g.name(x, y)));
  const at = GLINTS(ch.peak, 36)[f];
  if (at) glint(g, ...at);
  return g;
}

const frames = (fn, n) => Array.from({ length: n + 1 }, (_, i) => fn(i));
writeSprite('tile-options/peril-chest-a.sprite.json', frames(optionA, 6), tag(6, 130));
writeSprite('tile-options/peril-chest-b.sprite.json', frames(optionB, 6), tag(6, 130));
writeSprite('tile-options/peril-chest-c.sprite.json', frames(optionC, 6), tag(6, 130));
