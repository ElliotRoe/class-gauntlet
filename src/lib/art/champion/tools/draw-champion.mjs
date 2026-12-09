// @ts-nocheck: a standalone Node drawing script, not app code.
// Champion's scene art: the four round-intro steps (ChampionSteps, 40×40 discs at 3×), the Chance
// shield and its lost state, the VS badge behind the versus panel's real "VS" text, and the Class
// Streak gem. Light from the top left; outlines in O; shading one ramp step down.
// Run: node src/lib/art/champion/tools/draw-champion.mjs
import { Grid, writeSprite } from '../../tools/kit.mjs';

const S = 40, C = 19.5, R = 19.5, INNER = 17.4;

/** A step disc: parchment inside a gold ring, with `art` (drawn on its own grid) clipped to the inside. */
function disc(art) {
  const g = new Grid(S, S);
  g.fill((x, y) => Math.hypot(x - C - 0.5, y - C - 0.5) <= R, (x, y) => {
    const d = Math.hypot(x - C - 0.5, y - C - 0.5);
    if (d > R - 1) return 'O';
    if (d > R - 2) return x + y < 36 ? 'Y2' : 'Y3';
    if (d > R - 2.6) return 'Y4';
    return y > 31 ? 'C2' : 'C1';
  });
  // a soft parchment floor: a dithered band where the figures stand
  for (let y = 27; y < S; y++) for (let x = 0; x < S; x++) if (Math.hypot(x - C, y - C) < INNER - 0.6 && y < 32 && (x + y) % 2 === 0 && y >= 30) g.set(x, y, 'C2');
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = art.get(x, y);
    if (v && Math.hypot(x - C, y - C) < INNER) g.px[y * S + x] = v;
  }
  return g;
}

/** Fills a shape with a ramp: lit top-left edge, base, shaded bottom-right edge. */
function shaded(g, test, [lit, base, dark]) {
  g.fill(test, (x, y) => (!test(x - 1.2, y - 1.2) ? lit : !test(x + 1.4, y + 1.4) ? dark : base));
}
const ell = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const circ = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

/** A thick arm from (x0, y0) to (x1, y1), `w` px wide. */
function arm(g, x0, y0, x1, y1, w, c, edge) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const near = (x, y) => {
    const t = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / (len * len)));
    return Math.hypot(x - (x0 + t * (x1 - x0)), y - (y0 + t * (y1 - y0))) <= w / 2;
  };
  g.fill(near, (x, y) => (edge && !near(x + 1.2, y + 0.4) ? edge : c));
}

/** A figure: body (cloth ramp), head, optional crown. Returns its own grid, outlined. */
function person({ hx, hy, hr, bx, by, brx, bry, cloth, crown = false, extra }) {
  const g = new Grid(S, S);
  shaded(g, ell(bx, by, brx, bry), cloth);
  shaded(g, circ(hx, hy, hr), ['H1', 'H1', 'H2']);
  if (crown) {
    const top = Math.round(hy - hr - 3), l = Math.round(hx - hr + 1), r = Math.round(hx + hr - 1);
    g.rect(l, top + 2, r, top + 3, 'Y2');
    g.hline(l, r, top + 3, 'Y3');
    for (const px of [l, Math.round(hx - 0.5), r]) { g.set(px, top, 'Y2'); g.set(px, top + 1, 'Y2'); }
    g.set(Math.round(hx - 0.5), top + 2, 'R2');
    g.set(l, top + 2, 'Y1');
  }
  // hair: a dark cap under the crown or on its own
  if (!crown) for (let x = Math.round(hx - hr); x <= Math.round(hx + hr); x++) for (let y = Math.round(hy - hr); y < hy - hr * 0.35; y++) if (circ(hx, hy, hr)(x + 0.5, y + 0.5)) g.set(x, y, 'C4');
  extra?.(g);
  return g;
}

function eyes(g, hx, hy, open = [true, true]) {
  const y = Math.round(hy);
  if (open[0]) g.set(Math.round(hx - 3), y, 'O');
  if (open[1]) g.set(Math.round(hx + 2), y, 'O');
}

// ---- Step 1: the champion covers their eyes (and peeks) ----------------------------------
function stepLook(peek) {
  const art = new Grid(S, S);
  const hx = 20, hy = 21, hr = 6.6;
  const body = person({ hx, hy, hr, bx: 20, by: 41, brx: 13, bry: 10, cloth: ['R1', 'R2', 'R3'], crown: true });
  body.outline('O');
  art.stamp(body);
  // eyes, mouth
  eyes(art, hx, hy - 1);
  art.hline(19, 20, 25, 'H3');
  // arms up to the face, then the hands over the eyes
  const handL = peek ? [10, 18] : [13, 18];
  const handR = [21, 18];
  const limbs = new Grid(S, S);
  arm(limbs, 11, 34, handL[0] + 3, handL[1] + 5, 4, 'R2', 'R3');
  arm(limbs, 29, 34, 25, 23, 4, 'R2', 'R3');
  for (const [x, y] of [handL, handR]) {
    limbs.rect(x, y, x + 5, y + 4, 'H1');
    limbs.hline(x + 1, x + 4, y + 4, 'H2');
    limbs.vline(x + 2, y, y + 2, 'H2'); // a finger line
  }
  limbs.outline('O');
  art.stamp(limbs);
  if (peek) { art.set(16, 20, 'S0'); art.set(17, 20, 'O'); }
  return disc(art);
}

// ---- Step 2: the class raises hands, one by one -------------------------------------------
function stepVote(up, wave = 0) {
  const art = new Grid(S, S);
  const kid = (hx, hy, hr, bx, by, brx, bry, cloth, armUp, sx, ax) => {
    const k = person({ hx, hy, hr, bx, by, brx, bry, cloth });
    if (armUp) {
      arm(k, sx, by - bry + 3, ax, hy - hr - 4, 3, cloth[1], cloth[2]);
      k.rect(Math.round(ax) - 1 + wave, Math.round(hy - hr - 8), Math.round(ax) + 1 + wave, Math.round(hy - hr - 5), 'H1');
    }
    k.outline('O');
    eyes(k, hx, hy);
    return k;
  };
  art.stamp(kid(10.5, 22, 4.6, 10.5, 37, 7.5, 8, ['K4', 'K5', 'S4'], up[0], 7, 6));
  art.stamp(kid(29.5, 22, 4.6, 29.5, 37, 7.5, 8, ['G1', 'G2', 'G3'], up[1], 33, 34));
  art.stamp(kid(20, 27, 5.6, 20, 43, 9.5, 9, ['B2', 'B3', 'B4'], up[2], 25, 26));
  return disc(art);
}

// ---- Step 3: the champion taps an answer --------------------------------------------------
function stepTap(stage) {
  const art = new Grid(S, S);
  // the four answer tiles, top right; the chosen one (gold, bottom left of the four)
  const tile = (x, y, ramp, ring) => {
    art.box(x, y, x + 7, y + 5, ramp[1], 'O');
    art.hline(x + 1, x + 6, y + 1, ramp[0]);
    art.hline(x + 1, x + 6, y + 4, ramp[2]);
    if (ring) { art.hline(x - 1, x + 8, y - 1, ring); art.hline(x - 1, x + 8, y + 6, ring); art.vline(x - 1, y - 1, y + 6, ring); art.vline(x + 8, y - 1, y + 6, ring); }
  };
  tile(22, 8, ['R1', 'R2', 'R3']);
  tile(31, 8, ['B2', 'B3', 'B4']);
  tile(31, 15, ['G1', 'G2', 'G3']);
  tile(22, 15, stage === 1 ? ['F1', 'F2', 'F3'] : ['Y1', 'Y2', 'Y3'], stage >= 2 ? 'S0' : null);
  const hx = 12, hy = 27, hr = 5.8;
  const champ = person({ hx, hy, hr, bx: 11, by: 43, brx: 10, bry: 9, cloth: ['R1', 'R2', 'R3'], crown: true });
  const fx = stage === 0 ? 23 : 25, fy = stage === 0 ? 25 : 22;
  arm(champ, 17, 36, 22, 30, 4, 'R2', 'R3');
  arm(champ, 22, 30, fx, fy + 2, 3, 'H1', 'H2');
  champ.outline('O');
  art.stamp(champ);
  eyes(art, hx + 1, hy);
  if (stage === 1) for (const [x, y] of [[27, 22], [29, 23], [26, 24]]) art.set(x, y, 'F2');
  return disc(art);
}

// ---- Step 4: the Prize Pot fills, and grows ----------------------------------------------
function coin(g, cx, cy) {
  g.fill(circ(cx, cy, 2.6), (x, y) => (!circ(cx, cy, 2.6)(x - 1, y - 1) ? 'Y1' : !circ(cx, cy, 2.6)(x + 1, y + 1) ? 'Y3' : 'Y2'));
}
function stepPot(stage) {
  const art = new Grid(S, S);
  const heap = new Grid(S, S);
  const coins = [[15, 23], [25, 23], [20, 22], [17.5, 19.5], [22.5, 19.5], [20, 16.5]];
  const n = [2, 3, 4, 6][stage];
  for (const [x, y] of coins.slice(0, n)) coin(heap, x, y);
  heap.outline('Y4');
  art.stamp(heap);
  if (stage === 1) { const drop = new Grid(S, S); coin(drop, 20, 9); drop.outline('Y4'); art.stamp(drop); }
  // the pot: a round belly with a rim
  const pot = new Grid(S, S);
  shaded(pot, ell(20, 31, 11, 7.5), ['W2', 'W3', 'E4']);
  pot.rect(9, 24, 31, 25, 'W2');
  pot.hline(10, 30, 24, 'W1');
  pot.hline(12, 16, 29, 'W2');
  pot.outline('O');
  art.stamp(pot);
  // up arrows: one for a right answer, two for beating the class
  const arrow = (x, y) => {
    const a = new Grid(S, S);
    a.rect(x - 1, y + 3, x + 1, y + 7, 'G2');
    a.vline(x - 1, y + 3, y + 7, 'G1');
    for (let i = 0; i < 4; i++) a.hline(x - 3 + i, x + 3 - i, y + 3 - i, i === 0 ? 'G2' : 'G1');
    a.outline('O');
    art.stamp(a);
  };
  if (stage >= 2) arrow(9, 9);
  if (stage >= 3) arrow(30, 9);
  return disc(art);
}

writeSprite('steps/step-look.sprite.json', [stepLook(false), stepLook(true), stepLook(false)], {
  durations: [1400, 500, 900],
  tags: [{ name: 'play', from: 0, to: 2 }],
  pivot: { x: 20, y: 20 },
});
writeSprite('steps/step-vote.sprite.json', [stepVote([0, 0, 1]), stepVote([1, 0, 1]), stepVote([1, 1, 1]), stepVote([1, 1, 1], 1), stepVote([1, 1, 1])], {
  durations: [500, 400, 500, 200, 1000],
  tags: [{ name: 'play', from: 0, to: 4 }],
  pivot: { x: 20, y: 20 },
});
writeSprite('steps/step-tap.sprite.json', [stepTap(0), stepTap(1), stepTap(2)], {
  durations: [700, 120, 1300],
  tags: [{ name: 'play', from: 0, to: 2 }],
  pivot: { x: 20, y: 20 },
});
writeSprite('steps/step-pot.sprite.json', [stepPot(0), stepPot(1), stepPot(2), stepPot(3)], {
  durations: [500, 250, 500, 1400],
  tags: [{ name: 'play', from: 0, to: 3 }],
  pivot: { x: 20, y: 20 },
});

// ---- Chance shield: frame 0 kept, frame 1 lost -------------------------------------------
function shieldShape(w, h, x, y) {
  // flat top, straight sides to ~55%, then curving in to a point at the bottom middle
  const mid = (w - 1) / 2, bend = h * 0.5;
  if (x < 0 || x >= w || y < 0 || y >= h) return false;
  if (y < bend) return true;
  const t = (y - bend) / (h - bend);
  return Math.abs(x - mid) <= (w / 2) * Math.pow(Math.max(0, 1 - t), 0.7) - 0.25;
}
function shield(w, h, ramp, inner) {
  const g = new Grid(w, h);
  const inside = (x, y) => shieldShape(w - 2, h - 2, x - 1, y - 1);
  g.fill((x, y) => inside(Math.floor(x), Math.floor(y)), (x, y, X, Y) => {
    if (!inside(X - 1, Y) || !inside(X, Y - 1)) return ramp[0];
    if (!inside(X + 1, Y) || !inside(X, Y + 1)) return ramp[2];
    return ramp[1];
  });
  inner?.(g);
  g.outline('O');
  return g;
}
const chance = (lost) => shield(10, 12, lost ? ['S4', 'D2', 'D2'] : ['R1', 'R2', 'R3'], (g) => {
  if (lost) return;
  g.vline(5, 3, 7, 'R1'); // a pale stripe down the middle
  g.set(4, 2, 'F2');
});
writeSprite('versus/chance-shield.sprite.json', [chance(false), chance(true)], { durations: [100], pivot: { x: 5, y: 6 } });

// ---- VS badge: a gold heater shield the real "VS" text sits on ----------------------------
const vs = (glint) => shield(22, 26, ['Y1', 'Y2', 'Y3'], (g) => {
  // an engraved inner border in Y3/Y4, a darker lower half for the text to sit on
  for (let y = 3; y < 24; y++) for (let x = 3; x < 19; x++) {
    const inner = shieldShape(14, 18, x - 4, y - 4);
    if (!inner && shieldShape(16, 20, x - 3, y - 3)) g.set(x, y, x + y < 16 ? 'Y3' : 'Y4');
  }
  if (glint !== null) for (let i = 0; i < 3; i++) { g.set(glint + i, 4 + i, 'F1'); g.set(glint + i + 1, 4 + i, 'Y1'); }
});
writeSprite('versus/vs-badge.sprite.json', [vs(null), vs(4), vs(9), vs(14), vs(null)], {
  durations: [2600, 70, 70, 70, 100],
  tags: [{ name: 'glint', from: 0, to: 4 }],
  pivot: { x: 11, y: 13 },
});

// ---- Class Streak gem: frame 0 an empty socket, frame 1 a lit gem -------------------------
function gem(lit) {
  const g = new Grid(7, 7);
  const d = (x, y) => Math.abs(x - 3) + Math.abs(y - 3);
  g.fill((x, y) => d(Math.floor(x), Math.floor(y)) <= 3, (x, y, X, Y) => {
    if (d(X, Y) === 3) return lit ? 'Y4' : 'Y3';
    if (!lit) return 'D';
    if (X + Y <= 5 && X <= 3 && Y <= 3) return 'Y1';
    return X + Y >= 7 ? 'Y3' : 'Y2';
  });
  if (lit) g.set(2, 2, 'F1');
  return g;
}
writeSprite('versus/streak-gem.sprite.json', [gem(false), gem(true)], { durations: [100], pivot: { x: 3, y: 3 } });
