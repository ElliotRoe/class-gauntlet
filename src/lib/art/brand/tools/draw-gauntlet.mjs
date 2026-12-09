// @ts-nocheck: a standalone Node drawing script, not app code.
// The brand gauntlet in pixel art: the big glove (homepage hero, lobby, join
// screens) with a glint that runs along it, and the small hand-placed versions
// for the brand mark and favicon (16×16 and 32×32, drawn separately).
//   node src/lib/art/brand/tools/draw-gauntlet.mjs
import { Grid, writeSprite } from '../../tools/kit.mjs';

const IRON = new Set(['I1', 'I2', 'I3', 'S0', 'S1']);

/** Shades a vertical plate x0..x1 at row y: lit left edge, mid, dark right. */
function plateRow(g, x0, x1, y, light = 'S1') {
  for (let x = x0; x <= x1; x++) {
    const t = (x - x0) / Math.max(1, x1 - x0);
    g.set(x, y, t < 0.2 ? light : t < 0.6 ? 'I1' : t < 0.88 ? 'I2' : 'I3');
  }
}

// ---------------------------------------------------------------- big glove 48×64
export function bigGlove() {
  const W = 48, H = 64;
  const g = new Grid(W, H);
  // fingers: [x0, x1, tip]; plates every 4 rows down to the knuckles (y 26)
  const fingers = [[13, 18, 9], [19, 24, 4], [25, 30, 6], [31, 35, 12]];
  for (const [x0, x1, tip] of fingers) {
    for (let y = tip; y <= 27; y++) {
      let a = x0, b = x1;
      if (y === tip) { a++; b--; }
      plateRow(g, a, b, y);
    }
    // plate seams: a dark row with the lip of the next plate lit under it
    for (let y = tip + 4; y < 25; y += 4) { g.hline(x0, x1, y, 'I3'); g.set(x0, y + 1, 'S0'); }
    // the gap between fingers
    g.vline(x1, tip + 1, 25, 'I3');
    g.set(x0 + 1, tip + 1, 'S0');
  }
  // thumb: plates along a line up and out to the left
  const thumb = new Grid(W, H);
  const tx0 = 13, ty0 = 40, tx1 = 5, ty1 = 24, half = 3.1;
  const len = Math.hypot(tx1 - tx0, ty1 - ty0), ux = (tx1 - tx0) / len, uy = (ty1 - ty0) / len;
  thumb.fill((x, y) => {
    const dx = x - tx0, dy = y - ty0, along = dx * ux + dy * uy, across = -dx * uy + dy * ux;
    const r = along > len - 2 ? Math.sqrt(Math.max(0, 4 - (along - len + 2) ** 2)) * (half / 2) : half;
    return along >= -2 && along <= len && Math.abs(across) <= r;
  }, (x, y) => {
    const dx = x - tx0, dy = y - ty0, along = dx * ux + dy * uy, across = -dx * uy + dy * ux;
    if (Math.round(along) % 5 === 4 && along < len - 3) return 'I3';
    if (Math.round(along) % 5 === 0 && across < 0 && along < len - 3) return 'S0';
    return across < -1.6 ? 'S1' : across < 0.8 ? 'I1' : across < 2.2 ? 'I2' : 'I3';
  });
  g.stamp(thumb);
  // back of the hand: wide at the knuckles, narrowing to the wrist
  g.poly([[11.5, 27], [36.5, 27], [34.5, 43], [13.5, 43]], (x, y) => {
    const l = 11.5 + ((y - 27) / 16) * 2, r = 36.5 - ((y - 27) / 16) * 2;
    const t = (x - l) / (r - l);
    return t < 0.12 ? 'S1' : t < 0.55 ? 'I1' : t < 0.85 ? 'I2' : 'I3';
  });
  // overlapping hand lames (gently arched)
  for (const y0 of [34, 39]) for (let x = 13; x <= 35; x++) {
    const y = y0 - (Math.abs(x - 24) < 6 ? 1 : 0);
    if (g.get(x, y)) { g.set(x, y, 'I3'); if (x < 30) g.set(x, y + 1, 'S1'); }
  }
  // the knuckle guard: a ridged band with gold rivets over each finger
  for (let x = 11; x <= 37; x++) { g.set(x, 26, 'I3'); g.set(x, 27, x < 16 ? 'S0' : x < 30 ? 'I1' : 'I2'); g.set(x, 28, x < 30 ? 'I2' : 'I3'); g.set(x, 29, 'I3'); }
  for (const x of [15, 21, 27, 33]) { g.set(x, 27, 'Y2'); g.set(x, 28, 'Y3'); g.set(x - 1, 27, 'Y1'); }
  // the leather wrist band with brass studs
  for (let y = 43; y <= 47; y++) for (let x = 14; x <= 34; x++) g.set(x, y, y === 43 ? 'W1' : y === 47 ? 'W3' : x > 31 ? 'W3' : 'W2');
  for (let x = 16; x <= 33; x += 4) { g.set(x, 45, 'Y2'); g.set(x, 44, 'Y1'); g.set(x + 1, 45, 'Y3'); }
  // the flared cuff with a scalloped hem
  g.fill((x, y) => {
    if (y < 48 || y > 63) return false;
    const t = (y - 48) / 13;
    const l = 14 - t * 4.5 - t * t * 5, r = 35 + t * 4.5 + t * t * 5;
    if (x < l || x > r) return false;
    // scallops along the hem
    const hem = 61 - Math.abs(Math.sin(((x - 6) / 6) * Math.PI)) * 1.6;
    return y <= hem;
  }, (x, y) => {
    const t = (y - 48) / 13;
    const l = 14 - t * 4.5 - t * t * 5, r = 35 + t * 4.5 + t * t * 5;
    const u = (x - l) / (r - l);
    return u < 0.14 ? 'S1' : u < 0.5 ? 'I1' : u < 0.8 ? 'I2' : 'I3';
  });
  // a cuff ridge
  for (let x = 8; x <= 40; x++) { const y = Math.round(54 + Math.abs(x - 24) * 0.06); if (g.get(x, y)) { g.set(x, y, 'I3'); g.set(x, y - 1, x < 22 ? 'S0' : 'I1'); } }
  g.outline('O');
  // close the ink between the thumb's base and the wrist band
  if (!g.get(12, 43)) g.set(12, 43, 'O');
  return g;
}

/** A glint: a bright diagonal band at position k (frames sweep it up the glove from the cuff to the fingertips). */
function glint(base, k) {
  const g = base.clone();
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const n = g.name(x, y);
    if (!n || !IRON.has(n)) continue;
    const d = (y + x * 0.8) - k;
    if (Math.abs(d) < 1) g.set(x, y, 'F1');
    else if (Math.abs(d) < 2.2 && n !== 'I3') g.set(x, y, 'S0');
  }
  return g;
}

const big = bigGlove();
const sweep = [86, 74, 62, 50, 38, 26, 14];
// frame 0 rests; the glint tag sweeps the shine up the glove and ends on the resting picture again
writeSprite('gauntlet/gauntlet.sprite.json', [big, ...sweep.map((k) => glint(big, k)), big], {
  durations: [200, 50, 50, 50, 50, 50, 50, 50, 200],
  tags: [{ name: 'glint', from: 1, to: sweep.length + 1 }],
  pivot: { x: 24, y: 63 },
});


// ---------------------------------------------------------------- small gloves
/** Draws an ASCII map: . empty, o ink, s S0, l S1, a I1, b I2, c I3, y Y2, Y Y3, w W2, W W3. */
function ascii(rows) {
  const key = { v: 'W1', u: 'Y1', o: 'O', s: 'S0', l: 'S1', a: 'I1', b: 'I2', c: 'I3', y: 'Y2', Y: 'Y3', w: 'W2', W: 'W3', f: 'F1' };
  const g = new Grid(Math.max(...rows.map((r) => r.length)), rows.length);
  rows.forEach((r, y) => [...r].forEach((ch, x) => key[ch] && g.set(x, y, key[ch])));
  return g;
}

/** Half size: each 2×2 block takes its commonest non-ink colour, then a fresh outline. */
export function halve(src) {
  const g = new Grid(src.w / 2, src.h / 2);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const n = {};
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const c = src.name(2 * x + dx, 2 * y + dy); if (c && c !== 'O') n[c] = (n[c] || 0) + (c === 'I3' || c === 'S0' ? 0.6 : 1); }
    const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= 1.5) g.set(x, y, best[0]);
  }
  return g;
}

export const glove16 = ascii([
  '......oo........',
  '....ooscoo......',
  '...oscacscoo....',
  '...oacacacsco...',
  '...oacacacaco...',
  'oo.oacacacaco...',
  'olaoacacacaco...',
  '.olaycycycyco...',
  '..oblaaaabbco...',
  '...olaaaabbco...',
  '...owywywywWo...',
  '...olaaaabbco...',
  '..olaaaaabbcco..',
  '.olaaaaaabbccco.',
  'olaaaaaaabbbccco',
  '.oooooooooooooo.',
]);
writeSprite('gauntlet/gauntlet-16.sprite.json', [glove16], { pivot: { x: 8, y: 15 } });

// The 32×32 glove, placed by hand from a downsample of the big one.
export const glove32 = ascii([
  '',
  '..............ooo',
  '.............osacooo',
  '...........ooolacsaco',
  '..........osaclaclaco',
  '..........olaclaclacooo',
  '..........obbcbbcbbcsaco',
  '..........olaclaclaclaco',
  '..........olaclaclaclaco',
  '..........olaclaclaclaco',
  '..........obbcbbcbbcbbco',
  '.....oo...olaclaclaclaco',
  '....olao..olaclaclaclaco',
  '....olabooccccccccccccco',
  '.....olaboolyaayaaybbybo',
  '......olabccccccccccccco',
  '.......olablaaaaabbbccco',
  '........olblaaaaabbbccco',
  '.........occccccccccccco',
  '..........olaaaaaabbbcco',
  '...........olaaaaabbbco',
  '...........occcccccccco',
  '...........olaaaabbbcco',
  '...........ovvvvvvvvvvo',
  '...........owywywywywWo',
  '...........oWWWWWWWWWWo',
  '..........olaaaaabbbbcco',
  '.........olaaaaaabbbbccco',
  '........olccccccccccccccco',
  '.......olsaaaaaaabbbbbbccco',
  '......olaaaaaaaaabbbbbbbccco',
  '.......oooooooooooooooooooo',
].map((r) => r.replace('о', 'o').padEnd(32, '.')));
writeSprite('gauntlet/gauntlet-32.sprite.json', [glove32], { pivot: { x: 16, y: 31 } });
