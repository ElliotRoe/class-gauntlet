// @ts-nocheck: a standalone Node drawing script, not app code.
// Group C: the people and animals of Castles (guard, peek, villagers, Rogue, knight on
// horseback, herald), drawn at the 1.5× art resolution (field 480×270). Every sprite faces
// right; the game flips them. Team tones T/TD/TL (drawn in Blue) are swapped per Team.
//   node tools/draw-people.mjs
import { Grid, writeSprite } from '../../tools/kit.mjs';

// One letter per palette colour, so poses can be drawn as small pixel maps.
const L = {
  o: 'O', p: 'O2',
  t: 'T', d: 'TD', l: 'TL',
  h: 'H1', H: 'H2', j: 'H3',
  W: 'W1', b: 'W2', B: 'W3',
  u: 'Y1', y: 'Y2', Y: 'Y3', U: 'Y4',
  i: 'I1', I: 'I2', k: 'I3',
  c: 'C1', C: 'C2', n: 'C3', N: 'C4',
  w: 'S0', a: 'S1', A: 'S2', g: 'S3', G: 'S4',
  r: 'R2', R: 'R3', D: 'D', f: 'F2',
};
/** Paints a pixel map (strings, '.' = leave as is) with its top-left at (dx, dy). */
function map(g, rows, dx = 0, dy = 0) {
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.' || ch === ' ') return;
    if (ch === '_') return g.set(x + dx, y + dy, 0);
    if (!L[ch]) throw new Error(`unknown colour letter ${ch}`);
    g.set(x + dx, y + dy, L[ch]);
  }));
  return g;
}
const grid = (w, h) => new Grid(w, h);
const ink = (g) => g.outline('O');
/** A polyline through points. */
function strokes(g, pts, c) { for (let i = 0; i + 1 < pts.length; i++) g.line(...pts[i], ...pts[i + 1], c); }

// ---------------------------------------------------------------- walkers (villagers, guard)
// The body is a fill map inked with the plum outline; the legs are drawn after it as 1-px
// strokes in cloth colours with dark boots, hanging from the outline row under the body.
// Walk: 0 contact (body down 1, near leg forward), 1 passing (body up, legs together),
// 2 contact (far leg forward), 3 passing.
const NEAR = 'S3', FAR = 'C3';
function walkLegs(g, f, cx, hip, foot) {
  const boot = (x, y) => { g.set(x, y, 'O'); g.set(x + 1, y, 'O'); };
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
/** `top` is where the body map starts in the passing frames; contact frames sit 1 lower. */
function walker(body, { top, w, h, cx, extra }) {
  return [0, 1, 2, 3].map((f) => {
    const g = grid(w, h);
    const down = f % 2 === 0 ? 1 : 0;
    map(g, body, 0, top + down);
    if (extra?.before) extra.before(g, f, down);
    ink(g);
    const hip = top + down + body.length; // the outline row under the body
    walkLegs(g, f, cx, hip, h - 1);
    if (extra?.after) extra.after(g, f, down);
    return g;
  });
}

// ---------------------------------------------------------------- villagers (8×12)
const WALK8 = { durations: [120], tags: [{ name: 'walk', from: 0, to: 3 }], pivot: { x: 4, y: 11 } };
function drawVillagers() {
  // (a) baker: tall puffed white cap, white apron, a basket of loaves on the front arm.
  writeSprite('characters/villager-a.sprite.json', walker([
    '..aw....',
    '.awww...',
    '.aawww..',
    '.Nhhhh..',
    '.NhhohH.',
    '.ltcch..',
    '.ttcbWWb',
    '.dtcbbbB',
  ], { top: 0, w: 8, h: 12, cx: 4 }), WALK8);
  // (b) farmer: straw hat with a wide brim, team shirt under a brown jerkin, pitchfork upright.
  writeSprite('characters/villager-b.sprite.json', walker([
    '..yyy...',
    '..YYY...',
    'Yyyyyy..',
    '.Nhhhh..',
    '.NhhohH.',
    '.ltnnh..',
    '.dnnnn..',
  ], {
    top: 1, w: 8, h: 12, cx: 4,
    extra: {
      before: (g, f, d) => { g.vline(6, 2 + d, 9 + d, 'W2'); g.hline(5, 7, 2 + d, 'I2'); g.vline(5, d, 1 + d, 'I1'); g.vline(7, d, 1 + d, 'I1'); },
      after: (g, f, d) => { g.set(6, 6 + d, 'H2'); },
    },
  }), WALK8);
  // (c) child: short, a mop of red-brown hair, team tunic, a little wooden sword held up.
  writeSprite('characters/villager-c.sprite.json', walker([
    '..bbb...',
    '.bbhhh..',
    '.bhhoh..',
    '.lttH...',
    '.dttd...',
  ], {
    top: 3, w: 8, h: 12, cx: 4,
    extra: {
      before: (g, f, d) => { g.vline(5, d, 3 + d, 'W1'); g.set(4, 3 + d, 'W2'); g.set(6, 3 + d, 'W2'); },
      after: (g, f, d) => { g.set(5, 4 + d, 'H1'); },
    },
  }), WALK8);
}

// ---------------------------------------------------------------- guard (10×15) and peek (8×6)
function drawGuard() {
  // Kettle helmet (a dome with a wide brim), team tunic with a gold belt, spear upright in front.
  const body = [
    '...iiw....',
    '..iiiiiI..',
    '.IIIIIIIk.',
    '..Nhhhh...',
    '..NhhohH..',
    '.ltttdHH..',
    '.ltttd....',
    '.YYYUY....',
    '.ttddd....',
  ];
  const frames = walker(body, {
    top: 1, w: 10, h: 15, cx: 4,
    extra: {
      before: (g, f, d) => {
        g.set(8, d, 'I1'); g.vline(8, d, 2 + d, 'I1'); g.set(8, 3 + d, 'I2'); // spearhead
        g.vline(8, 4 + d, 13, 'W2'); // shaft to the ground
      },
      after: (g, f, d) => { g.set(8, 6 + d, 'H2'); g.set(7, 6 + d, 'H1'); },
    },
  });
  writeSprite('characters/guard.sprite.json', frames, { durations: [120], tags: [{ name: 'walk', from: 0, to: 3 }], pivot: { x: 5, y: 14 } });
}
function drawPeek() {
  // A head popping up in a crenel: team cap with a light top, a dark brim, eyes, a nose.
  const g = map(grid(8, 6), [
    '........',
    '..lltt..',
    '.dddddd.',
    '..hohoH.',
    '..hhhH..',
    '..hhhH..',
  ]);
  ink(g);
  writeSprite('characters/peek.sprite.json', [g], { durations: [100], pivot: { x: 4, y: 5 } });
}

// ---------------------------------------------------------------- Rogue (18×21)
// Hooded, team hood and cape, leather jerkin with a belt, a big wooden club. Each pose is the
// legs (1-px strokes, outlined), the cape tails, the body map (head leaning separately) and a
// club drawn by angle from the fist, all inked together.
const R_UPPER = [
  '....llt.....',
  '...lltttt...',
  '..ltttttt...',
  '..lttdDDNN..',
  '.dtttDNhoh..',
  '.dttdNhhhH..',
  'ddttddhhH...',
  'ddddtdnnnC..',
  '.dddnnnnCn..',
  '.ddnnnnCnn..',
  '..dNNYNNn...',
  '..dnnnnn....',
];
const HEAD_ROWS = 7;
/** Cape tails flying behind (`flap` 0–2 = how high the hem lifts). */
function cape(g, ox, oy, flap) {
  const tails = [
    ['ddd..', 'dddd.', 'ddd..', 'dd...', 'd....'],
    ['ddd..', 'dddd.', '.dddd', '..ddd', '...d.'],
    ['dddd.', 'ddddd', 'dddd.', '.dd..', '.....'],
  ][flap];
  map(g, tails, ox - 3, oy + 7);
}
/** Club from the fist at (hx, hy), pointing at `deg` (0 = right, -90 = up). */
function club(g, hx, hy, deg, len = 9) {
  const a = (deg * Math.PI) / 180, cx = Math.cos(a), cy = Math.sin(a);
  for (let i = 0; i <= len; i++) {
    const x = hx + cx * i, y = hy + cy * i;
    const head = i >= len - 4;
    g.set(x, y, head ? 'W1' : 'W2');
    if (head && i < len) { g.set(x - cy, y + cx, 'W2'); if (i >= len - 2) g.set(x + cy, y - cx, 'W1'); }
  }
  // a knot on the head
  g.set(hx + cx * (len - 2) - cy, hy + cy * (len - 2) + cx, 'W3');
}
function rogueFrame({ ox, oy, flap = 0, lean = 0, clubAt, legs, smear }) {
  const g = grid(18, 21);
  for (const [pts, c] of legs) strokes(g, pts, c);
  cape(g, ox, oy, flap);
  map(g, R_UPPER.slice(HEAD_ROWS), ox, oy + HEAD_ROWS);
  map(g, R_UPPER.slice(0, HEAD_ROWS), ox + lean, oy);
  if (clubAt) club(g, ...clubAt);
  ink(g);
  if (clubAt) { g.set(clubAt[0], clubAt[1], 'H2'); g.set(clubAt[0] - 1, clubAt[1], 'H1'); } // fist on the grip
  for (const [pts] of legs) { const [x, y] = pts.at(-1); g.set(x, y, 'O'); g.set(x + 1, y, 'O'); } // boots
  if (smear) for (const [x, y, c] of smear) if (!g.get(x, y)) g.set(x, y, c);
  return g;
}
function drawRogue() {
  const NL = 'C3', FL = 'C4';
  // The body map is 12×12 at (ox, oy); the hips are about (ox + 5, oy + 12).
  const run = [
    // 0 stride: near leg reaching forward, far leg pushing off behind
    { ox: 2, oy: 3, flap: 0, lean: 1, clubAt: [14, 12, -75], legs: [[[[6, 15], [4, 17], [2, 19], [1, 20]], FL], [[[9, 15], [11, 17], [12, 19], [12, 20]], NL]] },
    // 1 down: near foot planted under the body, far leg folding up behind
    { ox: 2, oy: 4, flap: 1, lean: 1, clubAt: [14, 13, -70], legs: [[[[6, 16], [5, 18], [2, 18], [2, 19]], FL], [[[9, 16], [9, 18], [9, 20]], NL]] },
    // 2 stride: far leg forward, near leg behind
    { ox: 2, oy: 3, flap: 2, lean: 1, clubAt: [14, 12, -75], legs: [[[[9, 15], [11, 17], [12, 19], [12, 20]], FL], [[[6, 15], [4, 17], [2, 19], [1, 20]], NL]] },
    // 3 passing (up): far knee drives forward, near foot lifting behind
    { ox: 2, oy: 2, flap: 1, lean: 1, clubAt: [14, 11, -80], legs: [[[[8, 14], [11, 16], [11, 19]], FL], [[[6, 14], [5, 17], [3, 17], [3, 18]], NL]] },
  ];
  const bash = [
    // 4 wind-up: rock back on the rear foot, club raised high behind the head
    { ox: 2, oy: 3, flap: 2, lean: -1, clubAt: [6, 11, -125], legs: [[[[6, 15], [4, 18], [3, 20]], FL], [[[9, 15], [12, 18], [13, 20]], NL]] },
    // 5 hit: lunge low, club slammed into the ground in front; a pale smear marks its arc
    { ox: 2, oy: 6, flap: 0, lean: 1, clubAt: [14, 14, 55, 6],
      smear: [[15, 7, 'M2'], [16, 8, 'S0'], [16, 9, 'S0'], [17, 10, 'S0'], [17, 11, 'S0'], [17, 12, 'S0'], [17, 13, 'S0'], [17, 14, 'M2'], [17, 15, 'M2']],
      legs: [[[[6, 18], [3, 19], [1, 20]], FL], [[[9, 18], [12, 18], [12, 20]], NL]] },
    // 6 recover: straighten up, club lifted back
    { ox: 2, oy: 3, flap: 1, lean: 0, clubAt: [13, 12, -30, 8], legs: [[[[6, 15], [5, 18], [4, 20]], FL], [[[9, 15], [10, 18], [10, 20]], NL]] },
  ];
  const frames = [...run, ...bash].map(rogueFrame);
  // 7 idle: crouched by the ruins, knees up, leaning on the club planted in front
  frames.push(rogueFrame({ ox: 2, oy: 6, flap: 0, clubAt: [14, 15, 80, 5], legs: [[[[8, 18], [11, 16], [12, 18], [13, 20]], FL], [[[7, 19], [7, 20], [9, 20]], NL]] }));
  writeSprite('characters/rogue.sprite.json', frames, {
    durations: [90, 90, 90, 90, 120, 60, 100, 400],
    tags: [{ name: 'run', from: 0, to: 3 }, { name: 'bash', from: 4, to: 6 }, { name: 'idle', from: 7, to: 7 }],
    pivot: { x: 9, y: 20 },
  });
}

// ---------------------------------------------------------------- herald (21×24)
// Flat team cap with a white feather and a gold band, team tunic with a gold belt and hem
// trim, grey hose. A brass war horn with a team banner (gold shield) hanging from it.
// 0 idle (horn held level at the waist), 1 raise, 2 blast, 3 blast with puffed cheeks
// (the bell flares and the banner snaps).
const H_HEAD = [
  '..cc......',
  '.cc.......',
  '.cllttt...',
  '.lltttttl.',
  '.YdddddY..',
  '.NNhhhhh..',
  '.NNhhohhH.',
  '.Nhhhhhh..',
  '..hhhhH...',
];
const H_BODY = [
  '..lttt...',
  '.llttttd.',
  'lltttttd.',
  'ltttttdd.',
  'YYYYUYYY.',
  'ttttttdd.',
  'tttttddd.',
  'yyyyyyyY.',
];
/** The horn: mouthpiece at (mx, my), pointing at `deg`; a 6-px tube, then a flaring bell. */
function horn(g, mx, my, deg, flare = 0) {
  const a = (deg * Math.PI) / 180, cx = Math.cos(a), cy = Math.sin(a);
  for (let i = 0; i <= 10; i++) {
    const x = mx + cx * i, y = my + cy * i;
    const hw = i < 6 ? 0 : i < 8 ? 1 : i < 10 ? 2 : 3 + flare;
    for (let k = -hw; k <= hw; k++) {
      const c = i === 10 && Math.abs(k) < hw ? 'Y4' : k < 0 ? 'Y1' : k > 0 ? 'Y3' : 'Y2';
      g.set(x - cy * k, y + cx * k, c);
    }
  }
}
/** A banner hanging straight down from the horn's tube. */
function banner(g, x0, y0, snap) {
  map(g, [
    'dddddd',
    'ltyytd',
    'ltyYtd',
    'ltYYtd',
    'lttUtd',
    'lttttd',
    snap ? 'lt.tdd' : 'ltdltd',
    snap ? 'l..td.' : 'l.d..d',
  ], x0, y0);
}
function heraldFrame({ hornAt, flare = 0, puff = false, snap = false }) {
  const g = grid(21, 24);
  map(g, ['.gA.gA', '.gA.gA', '.gA.gA', '.gA.gA', '.NNNNNN'].map((r) => r.replace(/(.gA)\.gA/, '$1gA.')), 2, 17);
  g.rect(3, 17, 6, 20, 'S2'); g.vline(3, 17, 20, 'S3'); g.vline(5, 17, 20, 'S3'); g.set(4, 17, 'S4'); g.vline(4, 18, 20, 0);
  map(g, ['NNN.NNN'], 2, 21);
  map(g, H_BODY, 1, 9);
  map(g, H_HEAD, 1, 0);
  const a = (hornAt[2] * Math.PI) / 180;
  banner(g, Math.round(hornAt[0] + Math.cos(a) * 3), Math.round(hornAt[1] + Math.sin(a) * 3) + 1, snap);
  horn(g, ...hornAt, flare);
  if (puff) { g.set(9, 8, 'H1'); g.set(8, 9, 'H1'); g.set(9, 9, 'H2'); }
  ink(g);
  // the arm: a team sleeve from the shoulder to a fist under the horn
  const [hx, hy] = [hornAt[0] + 2, hornAt[1] + 1];
  g.line(5, 11, hx - 1, hy + 1, 'TD'); g.line(4, 11, hx - 2, hy + 1, 'T');
  g.set(hx, hy, 'H1'); g.set(hx - 1, hy + 1, 'H2'); g.set(hx, hy + 1, 'H2');
  return g;
}
function drawHerald() {
  const frames = [
    heraldFrame({ hornAt: [8, 13, 0] }), // 0 idle: horn held level at the waist
    heraldFrame({ hornAt: [10, 9, -25] }), // 1 raise: horn swinging up to the lips
    heraldFrame({ hornAt: [10, 7, -10] }), // 2 blast
    heraldFrame({ hornAt: [10, 7, -10], flare: 1, puff: true, snap: true }), // 3 blast, cheeks puffed
  ];
  writeSprite('characters/herald.sprite.json', frames, {
    durations: [300, 150, 150, 150],
    tags: [{ name: 'idle', from: 0, to: 0 }, { name: 'blow', from: 1, to: 3 }],
    pivot: { x: 6, y: 23 },
  });
}

// ---------------------------------------------------------------- archer (21×24)
// The herald's cap, tunic and hose (same canvas and pivot), with a longbow instead of the horn:
// a wooden stave bowed forward (W2, a W1 highlight on its back), a linen string (C1).
// 0 ready (string slack), 1 half drawn, 2 full draw (string at the cheek), 3 loosed (string
// snapped back, hand open). He rises on the battlements to shoot, so the bow is against open sky.
function archerFrame(pull) {
  const g = grid(21, 24);
  map(g, ['.gA.gA', '.gA.gA', '.gA.gA', '.gA.gA', '.NNNNNN'].map((r) => r.replace(/(.gA)\.gA/, '$1gA.')), 2, 17);
  g.rect(3, 17, 6, 20, 'S2'); g.vline(3, 17, 20, 'S3'); g.vline(5, 17, 20, 'S3'); g.set(4, 17, 'S4'); g.vline(4, 18, 20, 0);
  map(g, ['NNN.NNN'], 2, 21);
  map(g, H_BODY, 1, 9);
  map(g, H_HEAD, 1, 0);
  ink(g);
  // the stave: tips at (14, 3) and (14, 19), bowed forward to x 17 at the grip (row 11)
  const staveX = (y) => Math.round(14 + 3 * Math.sin(((y - 3) / 16) * Math.PI));
  for (let y = 3; y <= 19; y++) { const x = staveX(y); g.set(x, y, 'W2'); g.set(x - 1, y, y === 3 || y === 19 ? 'O' : 'W1'); g.set(x + 1, y, 'O'); }
  g.set(14, 2, 'O'); g.set(14, 20, 'O');
  // the string, from tip to tip through the drawing hand
  const hand = [[13, 11], [11, 11], [9, 10], [13, 11]][pull];
  g.line(13, 3, hand[0], hand[1], 'C1'); g.line(hand[0], hand[1], 13, 19, 'C1');
  // the bow arm out to the grip; the drawing hand on the string (open once loosed)
  g.line(5, 11, 15, 11, 'T'); g.line(5, 12, 14, 12, 'TD'); g.set(16, 11, 'H1'); g.set(16, 12, 'H2');
  if (pull > 0 && pull < 3) { g.set(hand[0], hand[1], 'H1'); g.set(hand[0], hand[1] + 1, 'H2'); }
  if (pull === 3) { g.set(8, 10, 'H1'); g.set(8, 9, 'H2'); }
  return g;
}
function drawArcher() {
  writeSprite('characters/archer.sprite.json', [0, 1, 2, 3].map(archerFrame), {
    durations: [200, 160, 400, 300],
    tags: [{ name: 'ready', from: 0, to: 0 }, { name: 'draw', from: 1, to: 2 }, { name: 'loose', from: 3, to: 3 }],
    pivot: { x: 6, y: 23 },
  });
}

// ---------------------------------------------------------------- knight on horseback (36×27)
// A white horse in a team caparison (gold boss, gold-trimmed zigzag hem), brown mane and tail,
// bridle and rein; a knight in a steel great helm (visor slit, team plume), team surcoat,
// steel arm, lance raised forward with a team pennant. Shapes are laid out on a 24×18 plan and
// rasterised at K = 1.5, so the new pixels go into cleaner curves; details are added at 1 px.
const K = 1.5;
function inside(pts, x, y) { let s = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) s = !s; } return s; }
/** Plan coordinates → pixels. `dy`/`hy` (pixels) bob the body and the head. */
function horseUpper(g, { dy = 0, hy = 0, tail = 0 }) {
  const B = (x, y) => [x * K, y * K + dy], Hd = (x, y) => [x * K, y * K + hy];
  const poly = (pts, c) => g.fill((x, y) => inside(pts, x, y), c);
  const ell = (cx, cy, rx, ry, test, c) => g.fill((x, y) => ((x - cx * K) / (rx * K)) ** 2 + ((y - cy * K - dy) / (ry * K)) ** 2 <= 1 && test(x, y), c);
  // tail, two strands flowing back from the croup
  const tails = [[[5, 7], [3, 8], [2, 10], [1, 12.5]], [[5, 7], [3, 8], [1, 9.5], [0.3, 11.5]], [[5, 7], [3, 7.3], [1, 8], [0.2, 9.5]]][tail];
  for (let i = 0; i + 1 < tails.length; i++) {
    g.line(...B(...tails[i]), ...B(...tails[i + 1]), 'W2');
    g.line(...B(tails[i][0], tails[i][1] + 0.7), ...B(tails[i + 1][0], tails[i + 1][1] + 0.7), 'W3');
  }
  // barrel, chest and neck, head
  ell(11, 9, 6.6, 2.9, () => true, 'S1');
  poly([B(14.5, 7), Hd(17.3, 1.8), Hd(20, 1.6), B(19.3, 6.5), B(18, 11), B(15, 11.5)], 'S0');
  poly([Hd(17.5, 1.2), Hd(20.5, 0.8), Hd(23.6, 4.2), Hd(23.4, 6.6), Hd(21.4, 6.6), Hd(18.8, 4.2)], 'S0');
  const [mx, my] = Hd(21, 6); g.rect(Math.round(mx) + 1, Math.round(my), 34, Math.round(my), 'S1'); // muzzle shade
  const [ex, ey] = Hd(19.7, 2.4); g.set(ex, ey, 'O'); // eye
  const [nx, ny] = Hd(23, 5); g.set(nx, ny, 'S2'); // nostril
  const [ax, ay] = Hd(18, 0.3); g.set(ax, ay, 'S1'); g.set(ax + 1, ay - 1, 'S0'); g.set(ax, ay - 1, 'S1'); // ears
  g.line(...Hd(20.6, 2.6), ...Hd(21.2, 5.4), 'W3'); g.line(...Hd(21.4, 5.4), ...Hd(22.6, 4.9), 'W3'); // bridle: cheek strap and noseband
  // mane: two strands down the crest
  g.line(...B(14.6, 6.4), ...Hd(17.2, 1.9), 'W3'); g.line(...B(15.5, 6.2), ...Hd(18.3, 1.3), 'W2');
  // caparison: team cloth over the barrel, light along the top, gold trim and a zigzag hem
  ell(10.8, 8.6, 6.6, 3, (x, y) => y > 6.4 * K + dy, 'T');
  ell(10.8, 8.6, 6.6, 3, (x, y) => y > 6.4 * K + dy && y < 7.4 * K + dy, 'TL');
  g.fill((x, y) => x > 4.6 * K && x < 17 * K && y > 10.4 * K + dy && y < 11.4 * K + dy + 1.2 + (Math.floor(x / 2) % 2) * 1.2, 'TD');
  g.fill((x, y) => x > 4.6 * K && x < 17 * K && y > 10.4 * K + dy && y < 10.4 * K + dy + 1, 'Y3');
  const [bx, by] = B(8, 8).map(Math.round); // gold boss with a light top-left
  map(g, ['.yy.', 'uyyY', 'yyYY', '.YY.'], bx - 1, by - 1);
  // knight: steel great helm with a visor slit and breaths, team plume, team surcoat, steel arm
  const [kx, ky] = B(9.5, 0).map(Math.round);
  map(g, [
    '.ll.....',
    'lttiiiI.',
    '.tiiiiIk',
    '..kkkkkk',
    '..iiiI.k',
    '..llttd.',
    '..ltttd.',
    '..tttdd.',
    '..ttddd.',
  ], kx - 2, ky);
  g.line(kx + 2, ky + 6, kx + 4, ky + 8, 'I1'); // arm to the lance
  g.set(kx + 3, ky + 10, 'I2'); g.set(kx + 3, ky + 11, 'I3'); // greave and stirrup by the flank
}
/** The lance from the butt up through the fist, with a team pennant behind the tip. */
function lance(g, x0, y0, x1, y1, flap) {
  g.line(x0, y0, x1, y1, 'W1');
  g.set(x1, y1, 'I1'); g.set(x1 - 1, y1 + 1, 'I2');
  const back = Math.sign(x1 - x0) || 1, px = x1 - 4 * back, py = Math.round(y0 + ((y1 - y0) * (px - x0)) / (x1 - x0 || 1));
  const p = flap
    ? [[0, -1, 'TL'], [-1, -1, 'T'], [-2, -1, 'T'], [-3, -1, 'TD'], [-1, 0, 'T'], [-2, 0, 'TD']]
    : [[0, -1, 'TL'], [-1, -1, 'T'], [-2, 0, 'T'], [-3, 0, 'TD'], [-1, 0, 'T'], [-2, 1, 'TD']];
  for (const [dx, dy, c] of p) if (!g.get(px + dx * back, py + dy) || g.name(px + dx * back, py + dy) === 'O') g.set(px + dx * back, py + dy, c);
}
/** A leg hip → knee → hoof (plan units): a 2-px thigh and a 1-px cannon. */
function leg(g, pts, c) {
  const P = pts.map(([x, y]) => [Math.round(x * K), Math.min(26, Math.round(y * K + 0.5))]);
  g.line(...P[0], ...P[1], c); g.line(P[0][0] + 1, P[0][1], P[1][0] + 1, P[1][1] - 1, c);
  for (let i = 1; i + 1 < P.length; i++) g.line(...P[i], ...P[i + 1], c);
  return P.at(-1);
}
function hoof(g, [x, y]) { g.set(x, y, 'W3'); g.set(x + 1, y, 'W3'); }
function horseFrame({ dy = 0, hy = 0, tail = 0, legs, flap = 0 }) {
  const g = grid(36, 27);
  const [farF, farH, nearF, nearH] = legs;
  const feet = [leg(g, farF, 'S2'), leg(g, farH, 'S2')];
  horseUpper(g, { dy: Math.round(dy * K), hy: Math.round(hy * K), tail });
  feet.push(leg(g, nearF, 'S1'), leg(g, nearH, 'S1'));
  lance(g, 13, 12 + Math.round(dy * K), 29, 0 + Math.round(dy * K), flap);
  ink(g);
  for (const f of feet) hoof(g, f);
  return g;
}
function drawHorse() {
  // Plan units (24×18). Legs: [far fore, far hind, near fore, near hind], each [hip, knee, hoof].
  // Each leg goes round once per loop; hind legs land first, then the forelegs.
  const gallop = [
    // 0 gathered suspension: all four legs folded under, body at its highest
    { dy: 0, hy: 1, tail: 1, flap: 1, legs: [
      [[15, 11], [16, 13], [14, 14]], [[7, 11], [9, 13], [8, 15]],
      [[16, 11], [17, 13], [16, 15]], [[8, 11], [10, 13], [10, 15]] ] },
    // 1 hind legs land under the belly, forelegs reach out, body drops
    { dy: 1, hy: 3, tail: 1, flap: 0, legs: [
      [[15, 12], [18, 13], [19, 15]], [[7, 12], [9, 14], [8, 16]],
      [[16, 12], [19, 13], [21, 15]], [[8, 12], [9, 14], [9, 17]] ] },
    // 2 forelegs plant, hind legs drive back: the long stretched frame
    { dy: 1, hy: 3, tail: 2, flap: 1, legs: [
      [[15, 12], [17, 14], [19, 16]], [[7, 12], [6, 14], [6, 17]],
      [[16, 12], [18, 14], [18, 17]], [[8, 12], [6, 14], [4, 17]] ] },
    // 3 push-off: forelegs sweep back under the chest, hind legs fling out behind
    { dy: 0, hy: 2, tail: 2, flap: 0, legs: [
      [[15, 11], [16, 14], [16, 17]], [[7, 11], [5, 13], [4, 15]],
      [[16, 11], [15, 14], [14, 17]], [[8, 11], [5, 13], [3, 14]] ] },
  ];
  const frames = gallop.map(horseFrame);
  frames.push(rearFrame());
  writeSprite('characters/horse.sprite.json', frames, {
    durations: [80, 80, 80, 80, 400],
    tags: [{ name: 'gallop', from: 0, to: 3 }, { name: 'rear', from: 4, to: 4 }],
    pivot: { x: 18, y: 26 },
  });
}
/**
 * 4 rear: its own pose, so every part stays apart: the barrel tipped ~38° up onto planted
 * hind legs, the neck and head high at the top right, both forelegs folded out in front,
 * clear of the chest, the knight leaning into the neck, the lance thrown up and back.
 */
function rearFrame() {
  const g = grid(36, 27);
  const t = (-38 * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  const bx = 10 * K, by = 10.5 * K;
  const local = (x, y) => { const dx = x - bx, dy = y - by; return [dx * c + dy * s, -dx * s + dy * c]; };
  const barrel = (u, v, grow = 0) => (u / ((5.8 + grow) * K)) ** 2 + (v / ((2.9 + grow) * K)) ** 2 <= 1;
  const P = (pts) => pts.map(([x, y]) => [x * K, y * K]);
  // far legs first (darker): far hind planted behind, far fore pawing higher
  const feet = [leg(g, [[6, 12], [5, 15], [4, 17]], 'S2'), leg(g, [[15, 7], [19, 6], [21, 8]], 'S2')];
  // tail hanging from the croup to the ground
  strokes(g, P([[4, 11], [2.3, 13.5], [2, 16.5]]), 'W2'); strokes(g, P([[3.3, 11], [1.5, 13.5], [1.3, 16.5]]), 'W3');
  // barrel, then chest and neck rising to the head
  g.fill((x, y) => barrel(...local(x, y)), 'S1');
  g.poly(P([[12.5, 8.5], [14.5, 3], [17, 1.5], [18, 4.5], [16.8, 9], [14.5, 10]]), 'S0');
  g.poly(P([[15.5, 1.2], [18.5, 0.2], [22.6, 2.6], [22.6, 4.6], [20.5, 4.6], [17.6, 3.6]]), 'S0');
  g.fill((x, y) => x > 20.8 * K && y > 3.7 * K && y < 4.6 * K, 'S1'); // muzzle shade
  g.set(24, 1, 'S1'); g.set(24, 0, 'S1'); g.set(25, 0, 'S0'); // ears
  g.set(28, 2, 'O'); // eye
  g.set(33, 5, 'S2'); // nostril
  strokes(g, [[29, 3], [30, 6]], 'W3'); strokes(g, [[31, 6], [33, 5]], 'W3'); // bridle
  strokes(g, P([[14, 4.2], [16.1, 1]]), 'W3'); strokes(g, P([[14.8, 4.4], [16.8, 1.4]]), 'W2'); // mane
  // caparison: team cloth over the barrel, a light band along the back, gold trim, zigzag hem
  g.fill((x, y) => { const [u, v] = local(x, y); return barrel(u, v, 0.4) && v > -2 * K; }, (cx, cy) => {
    const [u, v] = local(cx, cy);
    if (v < -1 * K) return 'TL';
    if (v > 2.6 * K + (Math.floor(u / 2 + 20) % 2) * 1.2) return 'TD';
    if (v > 2.6 * K - 1) return 'Y3';
    return 'T';
  });
  map(g, ['.yy.', 'uyyY', 'yyYY', '.YY.'], 13, 16); // gold boss
  // knight leaning into the neck: team surcoat, steel helm with slit, plume streaming back
  map(g, [
    '..ll.....',
    '.lttiiiI.',
    '..tiiiiIk',
    '...kkkkkk',
    '...iiiI.k',
    '..lltttd.',
    '.llttttd.',
    '.ltttttd.',
    '..tttddd.',
    '...tddd..',
  ], 13, 1);
  // lance thrown up and back over the croup, pennant streaming from below its tip
  g.line(15, 11, 6, 1, 'W1'); g.set(6, 1, 'I1'); g.set(5, 0, 'I1');
  map(g, ['ltt', 'ttd', '.td', '..d'], 4, 3);
  // near legs: hind planted and crouched, fore folded high in front of the chest
  feet.push(leg(g, [[8, 13], [10, 15], [9, 17]], 'S1'), leg(g, [[16, 9], [20, 9], [21, 12]], 'S1'));
  ink(g);
  g.set(15, 10, 'I1'); g.set(14, 10, 'I2'); // the knight's fist on the lance
  for (const f of feet) hoof(g, f);
  return g;
}

drawVillagers();
drawGuard();
drawPeek();
drawRogue();
drawHerald();
drawArcher();
drawHorse();
