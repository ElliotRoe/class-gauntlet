// @ts-nocheck: a standalone Node drawing script, not app code.
// Peril!'s Treasure Trove: a chest that rattles, bursts open in a flash and sprays coins that
// arc out and land, then rests open on a heap of gold with a glint. 64×48, shown at 4× on the
// projector and 2× on the picker's phone. Tags: `burst` (plays once), `rest` (the glint loop).
// Run: node src/lib/art/peril/tools/draw-chest.mjs
import { Grid, writeSprite, rng } from '../../tools/kit.mjs';

const W = 64, H = 48;
const L = 17, Rr = 46; // the chest's left and right edges
const FLOOR = 46;

/** The chest's body (below the lid line at y 31). */
function body(g, dx = 0) {
  const l = L + dx, r = Rr + dx;
  g.rect(l, 31, r, FLOOR, 'W2');
  g.hline(l, r, 31, 'W1'); // a lit top edge
  for (const y of [36, 41]) g.hline(l, r, y, 'W3'); // planks
  g.vline(l, 31, FLOOR, 'W1');
  g.vline(r, 31, FLOOR, 'W3');
  g.hline(l, r, FLOOR, 'W3');
  // iron-and-gold bands and corners
  for (const bx of [l + 4, r - 4]) { g.vline(bx, 31, FLOOR, 'Y3'); g.vline(bx - 1, 31, FLOOR, 'Y2'); }
  // the lock plate
  const cx = (l + r) >> 1;
  g.rect(cx - 2, 31, cx + 2, 36, 'Y2');
  g.vline(cx + 2, 31, 36, 'Y3');
  g.set(cx, 33, 'D'); g.set(cx, 34, 'D');
}

/** The closed lid: a rounded top from y 22 to 30. */
function lidClosed(g, dx = 0, lift = 0) {
  const l = L + dx, r = Rr + dx, top = 22 - lift, bot = 30 - lift;
  for (let y = top; y <= bot; y++) {
    const inset = y === top ? 3 : y === top + 1 ? 1 : 0;
    g.hline(l + inset, r - inset, y, y <= top + 2 ? 'W1' : 'W2');
  }
  g.hline(l, r, bot, 'W3');
  for (const bx of [l + 4, r - 4]) { g.vline(bx, top + 1, bot, 'Y3'); g.vline(bx - 1, top + 1, bot, 'Y2'); }
  const cx = (l + r) >> 1;
  g.rect(cx - 2, bot - 2, cx + 2, bot, 'Y2');
}

/** The lid thrown back: its underside showing, standing up behind the chest. */
function lidOpen(g) {
  g.rect(L + 1, 14, Rr - 1, 22, 'W3');
  g.hline(L + 3, Rr - 3, 13, 'W2');
  g.hline(L + 1, Rr - 1, 22, 'E4');
  for (const bx of [L + 4, Rr - 4]) g.vline(bx, 14, 22, 'Y4');
  // the chest's mouth: dark inside, then gold
  g.rect(L + 1, 23, Rr - 1, 30, 'D2');
}

/** A heap of gold in the open mouth; `glint` puts a sparkle at one of two places. */
function heap(g, glint = -1) {
  const r = rng(7);
  const top = (x) => 25 + Math.round(2.5 * Math.abs(x - 31.5) / 14 + r() * 1.2);
  for (let x = L + 1; x <= Rr - 1; x++) for (let y = top(x); y <= 30; y++) g.set(x, y, (x + y) % 3 === 0 ? 'Y3' : y === top(x) ? 'Y1' : 'Y2');
  // a few coin faces in the pile
  for (const [x, y] of [[22, 27], [29, 26], [36, 27], [41, 28]]) { g.set(x, y, 'Y1'); g.set(x + 1, y, 'Y3'); }
  // a gem and a goblet rim, for treasure
  g.set(26, 26, 'R2'); g.set(27, 26, 'R1');
  g.set(38, 25, 'Q3'); g.set(38, 24, 'Q2');
  if (glint === 0) star(g, 24, 24, 'F1', 'F2');
  if (glint === 1) star(g, 39, 23, 'F1', 'F2');
}

function star(g, x, y, core, ring, big = false) {
  g.set(x, y, core);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.set(x + dx, y + dy, ring);
  if (big) for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) g.set(x + dx, y + dy, ring);
}

/** A coin at (x, y): face-on (4×4) or edge-on (2×4), for a spin. */
function coin(g, x, y, face) {
  x = Math.round(x); y = Math.round(y);
  if (face) {
    g.rect(x - 1, y - 2, x + 1, y + 1, 'Y2');
    g.rect(x - 2, y - 1, x + 2, y, 'Y2');
    g.set(x - 1, y - 1, 'Y1');
    g.set(x + 1, y, 'Y3'); g.set(x, y + 1, 'Y3');
    for (const [a, b] of [[-1, -3], [0, -3], [1, -3], [-3, -1], [-3, 0], [3, -1], [3, 0], [-1, 2], [0, 2], [1, 2], [-2, -2], [2, -2], [-2, 1], [2, 1]]) if (!g.get(x + a, y + b)) g.set(x + a, y + b, 'Y4');
  } else {
    g.rect(x, y - 2, x, y + 1, 'Y1');
    g.rect(x + 1, y - 2, x + 1, y + 1, 'Y3');
    for (const [a, b] of [[0, -3], [1, -3], [0, 2], [1, 2], [-1, -1], [-1, 0], [2, -1], [2, 0]]) if (!g.get(x + a, y + b)) g.set(x + a, y + b, 'Y4');
  }
}

/** The ground shadow, a dithered ellipse under the chest. */
function shadow(g) {
  for (let x = L - 3; x <= Rr + 3; x++) if (x % 2 === 0 || (x > L && x < Rr)) g.set(x, FLOOR + 1, 'O2');
}

function frame({ dx = 0, lift = 0, open = false, flash = 0, coins = null, glint = -1, specks = null }) {
  const g = new Grid(W, H);
  shadow(g);
  if (open) { lidOpen(g); heap(g, glint); }
  body(g, dx);
  if (!open) lidClosed(g, dx, lift);
  if (lift && !open) for (let x = L + 2; x <= Rr - 2; x += 2) g.set(x + dx, 31 - lift, 'F2'); // light leaking through the gap
  g.outline('O');
  if (flash) {
    // the burst: a white core, a yellow ring, an orange rim, rays
    const cx = 31.5, cy = 26;
    g.fill((x, y) => Math.hypot(x - cx, (y - cy) * 1.4) <= 6 + flash * 3, (x, y) => {
      const d = Math.hypot(x - cx, (y - cy) * 1.4);
      return d <= 3 + flash * 2 ? 'F1' : d <= 5 + flash * 2.5 ? 'F2' : 'F3';
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      for (let k = 9 + flash * 2; k < 13 + flash * 4; k++) {
        const x = Math.round(cx + Math.cos(a) * k), y = Math.round(cy + Math.sin(a) * k * 0.75);
        if (y < 30) g.set(x, y, k % 2 ? 'F3' : 'F2');
      }
    }
  }
  if (coins) coins.forEach(([x, y, face]) => coin(g, x, y, face));
  if (specks) specks.forEach(([x, y, c]) => g.set(x, y, c));
  return g;
}

// coin paths: out of the mouth (31.5, 26), up and away, down to the floor either side
const PATHS = [[-11, 16], [-6, 20], [-2, 22], [3, 21], [7, 19], [12, 15], [-15, 12], [16, 11]];
const at = (t) => PATHS.map(([vx, vy], i) => {
  const tt = Math.max(0, t - (i % 3) * 0.08);
  const x = 31.5 + vx * tt * 1.3;
  const y = 26 - vy * tt * 3 + 50 * tt * tt;
  return [x, Math.min(y, FLOOR - 1), (i + Math.round(t * 10)) % 2 === 0];
}).filter(([, y]) => y > 2);

const frames = [
  frame({}),
  frame({ dx: -1 }),
  frame({ dx: 1 }),
  frame({ dx: -1, lift: 1 }),
  frame({ dx: 1, lift: 2 }),
  frame({ open: true, flash: 1 }),
  frame({ open: true, flash: 2, coins: at(0.2) }),
  frame({ open: true, coins: at(0.4), specks: [[22, 12, 'F2'], [42, 10, 'F2'], [31, 6, 'F3']] }),
  frame({ open: true, coins: at(0.6), specks: [[18, 8, 'F3'], [46, 7, 'F3']] }),
  frame({ open: true, coins: at(0.85) }),
  frame({ open: true, coins: at(1.1) }),
  frame({ open: true, coins: at(1.4), specks: [[12, 44, 'F2'], [52, 44, 'F2']] }),
  frame({ open: true, glint: 0, coins: at(2) }),
  frame({ open: true, glint: 1, coins: at(2) }),
  frame({ open: true, coins: at(2) }),
];

writeSprite('treasure/trove-chest.sprite.json', frames, {
  durations: [450, 70, 70, 70, 70, 60, 60, 80, 80, 80, 80, 100, 500, 500, 1200],
  tags: [
    { name: 'burst', from: 0, to: 12 },
    { name: 'rest', from: 12, to: 14 },
  ],
  pivot: { x: 32, y: 47 },
});
