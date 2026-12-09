// @ts-nocheck: a standalone Node drawing script, not app code.
// Class Gauntlet's shared pixel art: the answer symbols, lifeline icons, the coin,
// the emoji stand-ins (life ring, eyes, burst, bolt, crossed swords) and the podium
// plinths. Read src/lib/art/STYLE.md first. Run:
//   node src/lib/art/shared/tools/draw-shared.mjs && bun src/lib/art/build.ts
import { Grid, writeSprite, checker } from '../../tools/kit.mjs';

/** A grid from rows of characters; `legend` maps a character to a palette name ('.' is empty). */
function map(rows, legend) {
  const h = rows.length, w = rows[0].length;
  const g = new Grid(w, h);
  rows.forEach((row, y) => {
    if (row.length !== w) throw new Error(`row ${y} is ${row.length} wide, not ${w}: "${row}"`);
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      const c = legend[ch];
      if (!c) throw new Error(`no colour for "${ch}"`);
      g.set(x, y, c);
    });
  });
  return g;
}

/** Top-left light: in each row, the leftmost run of `mid` gets `hi` on its first pixel and `lo` on its last. */
function litRows(g, mid, hi, lo) {
  for (let y = 0; y < g.h; y++) {
    const xs = [];
    for (let x = 0; x < g.w; x++) if (g.name(x, y) === mid) xs.push(x);
    if (xs.length >= 3) { g.set(xs[0], y, hi); g.set(xs.at(-1), y, lo); }
  }
  return g;
}

const one = (rel, g, pivot) => writeSprite(rel, [g], { pivot: pivot ?? { x: Math.floor(g.w / 2), y: Math.floor(g.h / 2) } });

// ── Answer symbols (16×16): white with a cool shade and a plum outline, so they read on all four block colours.
const SYM = { o: 'O', w: 'S0', s: 'S1', d: 'S2', g: 'S3' };
const chalice = map([
  '................',
  '.oooooooooooooo.',
  '.owwwwwwwwwwsdo.',
  '.ogggggggggggdo.',
  '.owwwwwwwwwwsdo.',
  '..owwwwwwwwsdo..',
  '..owwwwwwwwsdo..',
  '...owwwwwwsdo...',
  '....oowwwsoo....',
  '......owso......',
  '......owso......',
  '......owso......',
  '.....owwsdo.....',
  '...owwwwwwsdo...',
  '...oooooooooo...',
  '................',
], SYM);
const shield = map([
  '................',
  '.oooooooooooooo.',
  '.owwwwwggwwwwso.',
  '.owwwwwggwwwwso.',
  '.owwwwwggwwwwso.',
  '.ogggggggggggso.',
  '.ogggggggggggso.',
  '.owwwwwggwwwwso.',
  '.owwwwwggwwwwso.',
  '..owwwwggwwwso..',
  '..owwwwggwwwso..',
  '...owwwggwwso...',
  '....owwggwso....',
  '.....owggso.....',
  '......oooo......',
  '................',
], SYM);
const crown = map([
  '................',
  '................',
  '................',
  '..o....oo....o..',
  '.owo..owwo..oso.',
  '.owo..owso..oso.',
  '.owwo.owso.osso.',
  '.owwwowwwsossso.',
  '.owwwwwwwssssso.',
  '.owwwwwwwssssso.',
  '.oggggggggggggo.',
  '.owgwwwggwwwgso.',
  '.owwwwwwwssssso.',
  '.oooooooooooooo.',
  '................',
  '................',
], SYM);
const tower = map([
  '................',
  '................',
  '.ooo..oooo..ooo.',
  '.owo..owwo..oso.',
  '.owwoowwwwoowso.',
  '.owwwwwwwwwwwso.',
  '.owwwwwggwwwwso.',
  '.owwwwwggwwwwso.',
  '.owwwwwwwwwwwso.',
  '.owwwwwwwwwwwso.',
  '.owwwwwggwwwwso.',
  '.owwwwggggwwwso.',
  '.owwwwggggwwwso.',
  '.owwwwggggwwwso.',
  '.oooooooooooooo.',
  '................',
], SYM);
one('symbols/answer-chalice.sprite.json', chalice);
one('symbols/answer-shield.sprite.json', shield);
one('symbols/answer-crown.sprite.json', crown);
one('symbols/answer-tower.sprite.json', tower);

// ── Lifeline icons (12×12, shown at 2×: 24 px).
one('icons/lifeline-poll.sprite.json', map([
  '............',
  '....oooo....',
  '....oyYo....',
  '....oyYo....',
  '....oyYoooo.',
  '.ooooyYorRo.',
  '.obBoyYorRo.',
  '.obBoyYorRo.',
  '.obBoyYorRo.',
  '.obBoyYorRo.',
  'oooooooooooo',
  '............',
], { o: 'O', b: 'B2', B: 'B3', y: 'Y2', Y: 'Y3', r: 'R1', R: 'R2' }));
one('icons/lifeline-ask.sprite.json', map([
  'oooooooo....',
  'owwwwwwo....',
  'owggggwo....',
  'owwwwwwo....',
  'owggoooooooo',
  'owwwobbbbbbo',
  'ooooobBBBBbo',
  '.oo.obbbbbbo',
  '....obBBbbbo',
  '....obbbbbbo',
  '....oooooooo',
  '.........oo.',
], { o: 'O', w: 'S0', g: 'S3', b: 'B2', B: 'B4' }));
one('icons/lifeline-trust.sprite.json', map([
  '.oo.........',
  'oyyooooooooo',
  'owWorRRRRRRo',
  'owWorRRyRRRo',
  'owWorRRyRRo.',
  'owWorRRRRo..',
  'owWorRRRRRo.',
  'owWodddddddo',
  'owWooooooooo',
  'owWo........',
  'owWo........',
  'oooo........',
], { o: 'O', y: 'Y2', w: 'W1', W: 'W2', r: 'R1', R: 'R2', d: 'R3', }));

// ── The coin (12×12): a gold coin and its spin (face, turning, edge, turning back).
function coinFrame(size, rx, { mark = true } = {}) {
  const g = new Grid(size, size);
  const c = size / 2, ry = size / 2 - 1;
  g.fill((x, y) => ((x - c) / rx) ** 2 + ((y - c) / ry) ** 2 <= 1, (x) => (x < c - rx * 0.45 ? 'Y1' : x > c + rx * 0.35 ? 'Y3' : 'Y2'));
  if (rx < 1.5) g.fill((x, y) => Math.abs(x - c) <= 1 && Math.abs(y - c) <= ry, (x) => (x < c ? 'Y2' : 'Y3'));
  if (mark && rx >= 3.5) {
    // an embossed square mark with its lit and shaded edges
    const m = Math.round(rx * 0.4);
    for (let y = Math.round(c) - 2; y <= Math.round(c) + 1; y++) for (let x = Math.round(c) - m; x < Math.round(c) + m; x++) g.set(x, y, 'Y3');
    g.hline(Math.round(c) - m, Math.round(c) + m - 1, Math.round(c) - 2, 'Y4');
    g.vline(Math.round(c) + m - 1, Math.round(c) - 2, Math.round(c) + 1, 'Y1');
    g.hline(Math.round(c) - m, Math.round(c) + m - 1, Math.round(c) + 1, 'Y1');
  }
  g.outline('O');
  // a glint on the top-left rim
  if (rx >= 3.5) g.set(Math.round(c - rx * 0.55), Math.round(c - ry * 0.55), 'F1');
  return g;
}
const spin = (size, rxs) => rxs.map((rx) => coinFrame(size, rx));
const coinRx = [5, 4.2, 2.6, 1, 2.6, 4.2];
writeSprite('icons/coin.sprite.json', spin(12, coinRx), { durations: [420, 70, 70, 70, 70, 70], tags: [{ name: 'spin', from: 0, to: 5 }], pivot: { x: 6, y: 6 } });
writeSprite('confetti/coin-small.sprite.json', [3, 2, 1, 2].map((rx) => { const g = new Grid(8, 8); const c = 4; g.fill((x, y) => ((x - c) / rx) ** 2 + ((y - c) / 3) ** 2 <= 1, (x) => (x < c - rx * 0.4 ? 'Y1' : x > c + rx * 0.3 ? 'Y3' : 'Y2')); if (rx < 1.5) g.fill((x, y) => Math.abs(x - c) <= 1 && Math.abs(y - c) <= 3, (x) => (x < c ? 'Y2' : 'Y3')); return g.outline('Y4'); }), { durations: [90], tags: [{ name: 'spin', from: 0, to: 3 }], pivot: { x: 4, y: 4 } });

// ── Life ring (16×16) for Rescue: red and white quarters, outlined.
{
  const g = new Grid(16, 16), c = 8;
  g.fill((x, y) => { const d = Math.hypot(x - c, y - c); return d <= 6.6 && d >= 3; }, (x, y) => {
    const a = Math.atan2(y - c, x - c) + Math.PI / 4; // quarters on the diagonals
    const red = Math.floor(((a + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 2)) % 2 === 0;
    const lit = x + y < 2 * c - 2, dark = x + y > 2 * c + 3;
    return red ? (lit ? 'R1' : dark ? 'R3' : 'R2') : lit ? 'S0' : dark ? 'S2' : 'S1';
  });
  g.outline('O');
  one('icons/life-ring.sprite.json', g);
}

// ── Eyes (16×16) for "no peeking": look left, look right, blink.
function eyes(look, blink = false) {
  const g = new Grid(16, 16);
  for (const ex of [4.5, 11.5]) {
    if (blink) { g.hline(Math.round(ex) - 3, Math.round(ex) + 2, 9, 'O'); g.hline(Math.round(ex) - 2, Math.round(ex) + 1, 10, 'O'); continue; }
    g.ellipse(ex, 8.5, 2.6, 5.6, 'S0');
    g.recolor('S0', 'S1', (x) => x >= ex + 1.2);
    const px = Math.round(ex - 1 + look);
    g.rect(px, 8, px + 1, 11, 'O');
    g.set(px, 8, 'F1');
  }
  if (!blink) g.outline('O');
  return g;
}
writeSprite('icons/eyes.sprite.json', [eyes(0), eyes(1), eyes(-1), eyes(0, true)], { durations: [700, 600, 700, 140], tags: [{ name: 'look', from: 0, to: 3 }], pivot: { x: 8, y: 8 } });

// ── Burst (16×16) for a reward: a bright star, its points alternating between two frames.
function star(turn) {
  const g = new Grid(16, 16), c = 8, pts = [];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI + turn - Math.PI / 2; const r = i % 2 ? 3.6 : 7.4; pts.push([c + Math.cos(a) * r, c + Math.sin(a) * r]); }
  g.poly(pts, (x, y) => { const d = Math.hypot(x - c, y - c); return d < 2.2 ? 'F1' : d < 4 ? 'F2' : 'F3'; });
  g.outline('F5');
  return g;
}
writeSprite('icons/burst.sprite.json', [star(0), star(Math.PI / 8)], { durations: [140], tags: [{ name: 'pulse', from: 0, to: 1 }], pivot: { x: 8, y: 8 } });

// ── Bolt (12×12) for the lifelines button.
one('icons/bolt.sprite.json', litRows(map([
  '......ooooo.',
  '.....oyyyo..',
  '....oyyyo...',
  '...oyyyoooo.',
  '..oyyyyyyyo.',
  '.oooooyyyo..',
  '.....oyyo...',
  '....oyyo....',
  '...oyyo.....',
  '...oyo......',
  '...oo.......',
  '............',
], { o: 'O', y: 'Y2' }), 'Y2', 'Y1', 'Y3'));

// ── Crossed swords (16×16): the ⚔ divider and the "goes first" badge.
function sword(g, flip) {
  const s = new Grid(16, 16);
  for (let i = 0; i < 9; i++) { s.set(2 + i, 2 + i, 'I1'); s.set(3 + i, 2 + i, 'I2'); } // the blade, lit edge then shade
  s.set(2, 1, 'I1');
  s.line(9, 13, 13, 9, 'Y2'); // crossguard
  s.set(12, 12, 'W2'); s.set(13, 13, 'W3'); // grip
  s.set(14, 14, 'Y3'); // pommel
  s.outline('O', false);
  g.stamp(s, 0, 0, flip);
}
{
  const g = new Grid(16, 16);
  sword(g, true);
  sword(g, false);
  one('icons/swords.sprite.json', g);
}

// ── Podium plinths: gold, silver, bronze and stone, each a stone block with a panel for its rank (the number is text on top).
const PLINTH = {
  1: { h: 34, hi: 'Y1', mid: 'Y2', lo: 'Y3', dk: 'Y4' },
  2: { h: 26, hi: 'S0', mid: 'S1', lo: 'S2', dk: 'S3' },
  3: { h: 20, hi: 'E1', mid: 'E2', lo: 'E3', dk: 'E4' },
  4: { h: 15, hi: 'S1', mid: 'S2', lo: 'S3', dk: 'S4' },
  5: { h: 12, hi: 'S1', mid: 'S2', lo: 'S3', dk: 'S4' },
};
for (const [rank, p] of Object.entries(PLINTH)) {
  const w = 30, g = new Grid(w, p.h);
  g.rect(0, 0, w - 1, p.h - 1, p.mid);
  g.rect(0, 0, w - 1, 2, p.hi); // the lit top
  g.hline(0, w - 1, 3, p.lo); // its front edge
  g.rect(w - 4, 3, w - 1, p.h - 1, p.lo); // the shaded side
  g.vline(w - 4, 3, p.h - 1, p.dk);
  // a few stone joints, then the rank's panel
  for (let y = 9; y < p.h - 1; y += 7) g.hline(1, w - 6, y, p.lo);
  for (let y = 0; y < p.h; y++) if (checker(0, y) && y > 3) g.set(w - 2, y, p.dk); // dithered depth on the side
  g.hline(0, w - 1, 0, 'O'); g.hline(0, w - 1, p.h - 1, 'O'); g.vline(0, 0, p.h - 1, 'O'); g.vline(w - 1, 0, p.h - 1, 'O');
  one(`podium/plinth-${rank}.sprite.json`, g, { x: Math.floor(w / 2), y: p.h - 1 });
}
