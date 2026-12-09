// @ts-nocheck: a standalone Node drawing script, not app code.
// The building intro before the first question: a builder (in the Team's tones, drawn in Blue)
// who walks, carries a stone or a plank, and hammers; and the wooden scaffolding that stands
// round a castle (on its 72×72 canvas) while it goes up. Faces right; the game flips it.
//   node tools/draw-builders.mjs
import { Grid, writeSprite } from '../../tools/kit.mjs';

const L = {
  o: 'O', t: 'T', d: 'TD', l: 'TL', h: 'H1', H: 'H2', j: 'H3',
  W: 'W1', b: 'W2', B: 'W3', n: 'C3', N: 'C4', C: 'C2', c: 'C1',
  a: 'S1', A: 'S2', g: 'S3', G: 'S4', i: 'I1', I: 'I2', k: 'I3', y: 'Y2',
};
function map(g, rows, dx = 0, dy = 0) {
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') g.set(x + dx, y + dy, L[ch]); }));
  return g;
}
const NEAR = 'S3', FAR = 'C3';
const strokes = (g, pts, c) => { for (let i = 0; i + 1 < pts.length; i++) g.line(...pts[i], ...pts[i + 1], c); };
/** Legs under the body (the guard's walk): 0/2 contact, 1/3 passing; `stand` plants both feet. */
function legs(g, f, cx, hip, foot) {
  const boot = (x, y) => { g.set(x, y, 'O'); g.set(x + 1, y, 'O'); };
  if (f === 'stand') { strokes(g, [[cx - 1, hip], [cx - 2, foot - 1]], FAR); boot(cx - 3, foot); strokes(g, [[cx, hip], [cx + 1, foot - 1]], NEAR); boot(cx + 1, foot); return; }
  if (f === 0 || f === 2) {
    const back = f === 0 ? FAR : NEAR, front = f === 0 ? NEAR : FAR;
    strokes(g, [[cx - 1, hip], [cx - 2, foot - 1]], back); boot(cx - 3, foot);
    strokes(g, [[cx, hip], [cx + 1, foot - 1]], front); boot(cx + 1, foot);
  } else {
    const plant = f === 1 ? NEAR : FAR, lift = f === 1 ? FAR : NEAR;
    strokes(g, [[cx - 1, hip], [cx - 1, hip + 1], [cx - 2, foot - 1]], lift); boot(cx - 3, foot - 1); g.set(cx - 2, foot - 1, 'O');
    g.vline(cx, hip, foot - 1, plant); boot(cx, foot);
  }
}

// A builder: a leather cap, rolled sleeves, a team tunic under a leather apron.
const BODY = [
  '..nnnn..',
  '.nnnnnN.',
  '..Nhhhh.',
  '..NhhohH',
  '.ltttHH.',
  '.ltNNN..',
  '.dtNNN..',
  '.ttNNd..',
];
const W = 18, H = 16, OX = 4, CX = OX + 4, TOP = 3;

/** One frame: `pose` adds what the builder holds (before inking, so it gets an outline). */
function frame(f, pose, after) {
  const g = new Grid(W, H);
  const down = f === 'stand' ? 0 : f % 2 === 0 ? 1 : 0;
  map(g, BODY, OX, TOP + down);
  if (pose) pose(g, down);
  g.outline('O');
  legs(g, f, CX, TOP + down + BODY.length, H - 1);
  if (after) after(g, down);
  return g;
}
// a dressed stone hugged at the chest
const stone = (g, d) => { g.rect(OX + 5, TOP + 3 + d, OX + 9, TOP + 6 + d, 'S2'); g.hline(OX + 5, OX + 9, TOP + 3 + d, 'S1'); g.vline(OX + 9, TOP + 4 + d, TOP + 6 + d, 'S3'); g.set(OX + 7, TOP + 5 + d, 'S3'); g.set(OX + 4, TOP + 5 + d, 'H1'); };
// a long plank on the shoulder, front end dipping
const plank = (g, d) => { g.hline(0, W - 1, TOP + 4 + d, 'W1'); g.hline(0, W - 1, TOP + 5 + d, 'W2'); g.set(W - 1, TOP + 5 + d, 'W3'); g.set(0, TOP + 5 + d, 'W3'); g.set(OX + 5, TOP + 6 + d, 'H1'); };
// the hammer: raised behind the head, level, then struck down in front
const hammers = [
  (g) => { g.line(OX + 6, TOP + 4, OX + 5, TOP - 2, 'W2'); g.rect(OX + 4, TOP - 3, OX + 6, TOP - 2, 'I2'); g.set(OX + 4, TOP - 3, 'I1'); g.set(OX + 6, TOP + 4, 'H1'); },
  (g) => { g.line(OX + 6, TOP + 4, OX + 11, TOP + 2, 'W2'); g.rect(OX + 11, TOP + 0, OX + 12, TOP + 3, 'I2'); g.set(OX + 11, TOP, 'I1'); g.set(OX + 6, TOP + 4, 'H1'); },
  (g) => { g.line(OX + 6, TOP + 5, OX + 11, TOP + 7, 'W2'); g.rect(OX + 11, TOP + 6, OX + 13, TOP + 8, 'I2'); g.hline(OX + 11, OX + 13, TOP + 6, 'I1'); g.set(OX + 6, TOP + 5, 'H1'); },
];
const frames = [
  ...[0, 1, 2, 3].map((f) => frame(f, (g, d) => g.set(OX + 5, TOP + 6 + d, 'H1'))),
  ...[0, 1, 2, 3].map((f) => frame(f, stone)),
  ...[0, 1, 2, 3].map((f) => frame(f, null, plank)),
  ...hammers.map((h) => frame('stand', h)),
];
// a spark where the hammer strikes
frames[14].set(OX + 14, TOP + 6, 'F2'); frames[14].set(OX + 14, TOP + 8, 'F3'); frames[14].set(OX + 15, TOP + 7, 'F2');
writeSprite('characters/builder.sprite.json', frames, {
  durations: [110, 110, 110, 110, 120, 120, 120, 120, 120, 120, 120, 120, 140, 90, 160],
  tags: [{ name: 'walk', from: 0, to: 3 }, { name: 'stone', from: 4, to: 7 }, { name: 'plank', from: 8, to: 11 }, { name: 'hammer', from: 12, to: 14 }],
  pivot: { x: CX, y: H - 1 },
});

// Scaffolding on the castle's 72×72 canvas: poles, ledgers, planks to stand on, cross braces, rope lashings.
{
  const g = new Grid(72, 72);
  const poles = [5, 22, 49, 66], decks = [26, 42, 58], top = 10, ground = 67;
  for (const [i, x] of poles.entries()) for (let y = top + (i % 3 ? 4 : 0); y <= ground; y++) { g.set(x, y, 'W2'); g.set(x + 1, y, y % 7 === 0 ? 'W3' : 'W1'); }
  for (let k = 0; k < poles.length - 1; k++) {
    const x0 = poles[k] + 2, x1 = poles[k + 1] - 1;
    for (const y of decks) {
      if (k === 1 && y === 58) continue; // the gate stays clear
      g.hline(x0, x1, y, 'W1'); g.hline(x0, x1, y + 1, 'W2');
      for (let x = x0 + 3; x < x1; x += 5) g.set(x, y, 'W2');
    }
    if (k !== 1) { g.line(x0, decks[0] + 2, x1, decks[1] - 1, 'W3'); g.line(x0, decks[2] - 1, x1, decks[1] + 2, 'W3'); }
  }
  for (const x of poles) for (const y of decks) { g.set(x, y - 1, 'C2'); g.set(x + 1, y - 1, 'C2'); g.set(x, y + 2, 'C3'); }
  // a ladder up the left bay
  for (let y = decks[0] + 2; y <= ground; y++) { g.set(12, y, 'W2'); g.set(16, y, 'W2'); if (y % 3 === 0) g.hline(13, 15, y, 'W1'); }
  g.outline('O');
  writeSprite('castle/scaffold.sprite.json', [g], { durations: [100], pivot: { x: 36, y: 68 } });
}
