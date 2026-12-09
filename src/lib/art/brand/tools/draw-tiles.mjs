// @ts-nocheck: a standalone Node drawing script, not app code.
// The Game Mode thumbnails on the Games page (72×45, like Castles' castles-logo),
// in one shared gold frame that matches it. Frame 0 is the resting picture; the
// `hover` tag is a short loop the tile plays while it's hovered or focused.
//   node src/lib/art/brand/tools/draw-tiles.mjs
import { pathToFileURL } from 'node:url';
import { Grid, writeSprite, checker } from '../../tools/kit.mjs';

export const W = 72, H = 45;
/** The picture area inside the frame. */
export const X0 = 5, Y0 = 5, X1 = 66, Y1 = 39;

/** The gold frame with rounded corners, exactly as castles-logo draws it. */
export function frame(g) {
  const inR = (x, y, x0, y0, x1, y1, r) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const qx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x, qy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
    return Math.hypot(x - qx, y - qy) <= r;
  };
  g.fill((x, y) => inR(x, y, 0, 0, 72, 45, 4.6), 'O');
  g.fill((x, y) => inR(x, y, 1, 1, 71, 44, 3.6), (x, y) => (x < 3 || y < 3 ? 'Y1' : x > 69 || y > 42 ? 'Y3' : 'Y2'));
  g.rect(4, 4, 67, 40, 'O');
  for (const [x, y] of [[2, 2], [69, 2], [2, 42], [69, 42]]) { g.set(x, y, 'F1'); g.set(x + 1, y + 1, 'Y3'); }
  return g;
}

/** Fills the picture area with `paint(x, y)`. */
export const field = (g, paint) => { for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const c = paint(x, y); if (c) g.set(x, y, c); } };
/** Keeps a layer inside the picture area, then stamps it. */
export const clip = (g, layer) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < X0 || x > X1 || y < Y0 || y > Y1) layer.set(x, y, 0); g.stamp(layer); };

/** Dithered bands from `cols[0]` at y0 to the last colour at y1. */
export const band = (cols, y0, y1) => (x, y) => {
  const t = Math.max(0, Math.min(1, (y - y0) / (y1 - y0))) * (cols.length - 1);
  const i = Math.min(cols.length - 1, Math.floor(t)), f = t - i;
  return f > 0.5 && i + 1 < cols.length && checker(x, y) ? cols[i + 1] : cols[i];
};
/** An ASCII map stamped at (x0, y0); `key` maps characters to colours. */
export const ascii = (g, x0, y0, rows, key) => rows.forEach((r, j) => [...r].forEach((ch, i) => key[ch] && g.set(x0 + i, y0 + j, key[ch])));
export const DIGITS = {
  0: ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'],
  1: ['.x.', 'xx.', '.x.', '.x.', 'xxx'],
  2: ['xxx', '..x', 'xxx', 'x..', 'xxx'],
  3: ['xxx', '..x', 'xxx', '..x', 'xxx'],
};
export const tag = (n, ms, rest = 400) => ({ durations: [rest, ...Array(n).fill(ms)], tags: [{ name: 'hover', from: 1, to: n }], pivot: { x: 36, y: 22 } });

/** A heater shield's half-width at row y (flat top, curving to a point). */
const heater = (y, top, h, half) => { const t = (y - top) / h; if (t < 0 || t > 1) return -1; return t < 0.45 ? half : half * (1 - ((t - 0.45) / 0.55) ** 1.7) ** 0.75; };

// ================================================================ Champion: the crowned shield on crossed swords, on a hill at sunset
function champion(f) {
  const g = frame(new Grid(W, H));
  // a quiet evening sky over a low green hill: the shield stands planted on it
  field(g, band(['K4', 'K3', 'K2'], 5, 30));
  for (let x = X0; x <= X1; x++) { const h = Math.round(34 + 1.5 * Math.cos((x - 36) / 10)); for (let y = h; y <= Y1; y++) g.set(x, y, y === h ? 'G1' : y > 37 ? 'G3' : 'G2'); }
  // two big swords crossed behind the shield, hilts up
  const s = new Grid(W, H);
  const sword = (px, py, tx, ty, dir) => {
    const len = Math.hypot(tx - px, ty - py), ux = (tx - px) / len, uy = (ty - py) / len;
    for (let i = 0; i <= len; i++) {
      const x = Math.round(px + ux * i), y = Math.round(py + uy * i);
      if (i < 2) { s.set(x, y, 'Y1'); s.set(x + dir, y, 'Y2'); }
      else if (i < 6) { s.set(x, y, 'W2'); s.set(x + dir, y, 'W3'); }
      else { s.set(x, y, 'S0'); s.set(x + dir, y, 'I1'); s.set(x + 2 * dir, y, 'I2'); }
    }
    const gx = Math.round(px + ux * 6), gy = Math.round(py + uy * 6);
    for (let k = -4; k <= 4; k++) { s.set(gx + 1 + Math.round(-uy * k), gy + Math.round(ux * k), 'Y2'); s.set(gx + 1 + Math.round(-uy * k), gy + 1 + Math.round(ux * k), 'Y3'); }
    return (i) => { const x = Math.round(px + ux * i), y = Math.round(py + uy * i); s.set(x, y, 'F1'); s.set(x + dir, y, 'F1'); s.set(x + 2 * dir, y, 'S0'); };
  };
  const glintA = sword(13, 8, 52, 36, 1), glintB = sword(58, 8, 19, 36, -1);
  if (f > 0 && 6 + f * 5 < 46) { glintA(6 + f * 5); glintB(6 + f * 5); }
  s.outline('O');
  clip(g, s);
  // the shield
  const sh = new Grid(W, H);
  const cx = 36, top = 14, h = 25, half = 12.5;
  sh.fill((x, y) => { const hw = heater(y, top, h, half); return hw >= 0 && Math.abs(x - cx) <= hw; }, (x, y) => {
    const d = heater(y, top, h, half) - Math.abs(x - cx);
    if (d < 1.5 || y < top + 1.5) return x < cx && y < top + 12 ? 'Y1' : 'Y2';
    if (d < 2.5 || y < top + 2.5) return 'Y3';
    if (x < cx - 6 && y < top + 10) return 'Q3';
    return x > cx + 4 || y > top + 17 ? 'B4' : 'Q4';
  });
  // a big gold star
  sh.poly(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 3.2 : 7.5; return [cx + 0.5 + Math.cos(a) * r, top + 11 + Math.sin(a) * r]; }), (x, y) => (x < cx + 0.5 && y < top + 11 ? 'Y1' : x > cx + 1.5 || y > top + 13 ? 'Y3' : 'Y2'));
  // the crown on top
  ascii(sh, 26, 5, [
    'u.........u.........u',
    'yu.......uyu.......uy',
    'yyu.....uyyyu.....uyy',
    'yyyu...uyyyyyu...uyyy',
    'yyyyyuyyyyyyyyyuyyyyy',
    'uuuuuuuuuuuuuuuuuuuuu',
    'yyyqyyyyyyryyyyyyqyyy',
    'YYYYYYYYYYYYYYYYYYYYY',
  ], { u: 'Y1', y: 'Y2', Y: 'Y3', q: 'Q3', r: 'R2' });
  sh.outline('O');
  clip(g, sh);
  return g;
}

// ================================================================ Peril!
/** A bat wing from its shoulder (sx, sy): three bones out to the tips, membrane between, scalloped edge. `drop` lowers the tips (the flap). */
function wing(c, sx, sy, drop, dark) {
  const tips = [[sx - 2, sy - 12 + drop], [sx + 6, sy - 12 + drop], [sx + 11, sy - 7 + drop], [sx + 11, sy + 1 + Math.round(drop / 2)]];
  for (let i = 0; i < tips.length - 1; i++) c.poly([[sx, sy], tips[i], tips[i + 1]], i === 1 ? 'R2' : 'R3');
  // notches between the tips
  for (let i = 0; i < tips.length - 1; i++) {
    const mx = (tips[i][0] + tips[i + 1][0]) / 2, my = (tips[i][1] + tips[i + 1][1]) / 2;
    const cut = new Grid(c.w, c.h).poly([[mx + (sx - mx) * 0.3, my + (sy - my) * 0.3], tips[i], tips[i + 1]], 'O');
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (cut.get(x, y)) c.set(x, y, 0);
  }
  for (const [tx, ty] of tips.slice(0, 3)) c.line(sx, sy, tx, ty, 'G3');
  c.set(tips[0][0], tips[0][1], 'C1');
}

function dragon(c, phase) {
  const drop = [0, 3, 6, 3][phase];
  // the far wing (behind the head) and the near one
  const w = new Grid(c.w, c.h);
  wing(w, 53, 17, drop, false);
  w.outline('O');
  c.stamp(w);
  // neck rising from behind the board
  c.ellipse(53, 18, 6.5, 6, 'G2');
  // skull and snout, facing left
  c.ellipse(43, 12, 5.5, 4, 'G2');
  c.poly([[29.5, 13], [32, 10.5], [40, 9], [44, 10], [44, 17], [31, 16.5], [29.5, 15]], 'G2');
  // lit top, shaded underside
  c.recolor('G2', 'G1', (x, y) => y <= 10 || (y === 11 && x < 38));
  c.recolor('G2', 'G3', (x, y) => y >= 16 || x >= 57);
  // the open jaw: dark mouth, teeth, lower jaw
  c.hline(31, 41, 16, 'R3');
  c.poly([[32, 17], [42, 16.5], [45, 19.5], [34, 19.5]], 'G3');
  for (const x of [32, 35, 38]) c.set(x, 16, 'S0');
  for (const x of [36, 39]) c.set(x, 17, 'S0');
  // brow, eye, nostril
  c.hline(39, 43, 9, 'G4');
  c.set(41, 11, 'Y1'); c.set(42, 11, 'O'); c.set(41, 12, 'Y2');
  c.set(31, 12, 'O');
  // horns sweeping back
  c.line(45, 9, 49, 4, 'C1'); c.line(46, 9, 50, 5, 'C2'); c.set(50, 4, 'S0');
  c.line(43, 8, 45, 5, 'C1'); c.set(45, 4, 'S0');
  // belly scales down the front of the neck
  for (const y of [18, 20, 22]) c.hline(48, 51, y, 'E0');
}

function board(c) {
  const bx = 39, by = 22, tw = 8, th = 5;
  c.rect(bx - 1, by - 1, bx + 3 * tw + 1, by + 3 * th + 1, 'W3');
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) {
    const x = bx + k * tw, y = by + r * th;
    c.rect(x, y, x + tw - 2, y + th - 2, 'B4');
    c.hline(x, x + tw - 2, y, 'B3');
    c.vline(x, y, y + th - 2, 'B3');
    // value pips: one, two or three gold dots for 100, 200, 300
    for (let p = 0; p <= r; p++) c.set(x + 3 - r + p * 2 - (r === 2 ? 0 : 0) + (r === 0 ? 0 : 0), y + 2, 'Y2');
  }
}

function chest(c) {
  const x0 = 9, y0 = 27, x1 = 27, y1 = 38;
  // the body
  c.rect(x0, y0 + 4, x1, y1, 'W2');
  for (let y = y0 + 6; y < y1; y += 3) c.hline(x0 + 1, x1 - 1, y, 'W3');
  c.vline(x0, y0 + 4, y1, 'W1');
  // the open lid, tipped back
  c.rect(x0 + 1, y0 - 2, x1 - 1, y0 + 1, 'W2'); c.hline(x0 + 1, x1 - 1, y0 - 2, 'W1');
  // gold heaped inside
  c.fill((x, y) => y >= y0 + 1 && y <= y0 + 4 && x > x0 && x < x1 && y - (y0 + 1) >= Math.abs(x - (x0 + x1) / 2) / 4 - 0.5, (x, y, px, py) => ((px + py) % 3 === 0 ? 'Y1' : (px * 7 + py) % 5 === 0 ? 'Y3' : 'Y2'));
  c.set(15, y0 + 2, 'R2'); c.set(22, y0 + 3, 'Q3');
  // iron bands and the lock
  for (const x of [x0 + 3, x1 - 3]) { c.vline(x, y0 + 4, y1, 'I2'); c.vline(x, y0 - 2, y0 + 1, 'I2'); }
  c.rect(17, y0 + 5, 19, y0 + 8, 'Y2'); c.set(18, y0 + 7, 'O'); c.set(17, y0 + 5, 'Y1');
  // coins spilling out
  for (const [x, y] of [[29, 37], [31, 38], [33, 37]]) { c.hline(x, x + 1, y, 'Y2'); c.set(x, y - 1, 'Y1'); }
  c.set(35, 38, 'Q3'); c.set(36, 38, 'Q4');
}

function peril(f) {
  const g = frame(new Grid(W, H));
  // a dark wooden hall: planks with seams
  field(g, (x, y) => {
    if (y >= 38) return 'W3';
    const plank = Math.floor((x - X0) / 7);
    if ((x - X0) % 7 === 0) return 'D2';
    if ((y + plank * 5) % 13 === 0 && (x - X0) % 7 === 3) return 'D2';
    return y < 12 && checker(x, y) ? 'W3' : plank % 2 ? 'W3' : 'E4';
  });
  const back = new Grid(W, H);
  dragon(back, [0, 1, 2, 3, 2, 1][f]);
  back.outline('O');
  clip(g, back);
  const front = new Grid(W, H);
  board(front);
  front.outline('O');
  clip(g, front);
  // claws over the board's edge
  const claws = new Grid(W, H);
  for (const x of [42, 56]) { claws.rect(x, 20, x + 3, 22, 'G2'); claws.hline(x, x + 3, 20, 'G1'); claws.set(x, 23, 'S0'); claws.set(x + 3, 23, 'S0'); }
  claws.outline('O');
  clip(g, claws);
  const ch = new Grid(W, H);
  chest(ch);
  ch.outline('O');
  clip(g, ch);
  return g;
}

// ================================================================ Classic: the four answer shields hung on a castle wall
const EMBLEMS = {
  cup: ['xxxxx', 'xxxxx', '.xxx.', '..x..', '.xxx.'],
  cross: ['..x..', '..x..', 'xxxxx', '..x..', '..x..'],
  crown: ['x.x.x', 'xxxxx', 'xxxxx', '.....', '.....'],
  tower: ['x.x.x', 'xxxxx', 'xx.xx', 'xx.xx', '.....'],
};
function classic(f) {
  const g = frame(new Grid(W, H));
  // sky above the battlements, then a stone wall
  field(g, (x, y) => {
    if (y < 13) return band(['B2', 'B1'], 5, 12)(x, y);
    const merlon = y < 16 && ((x - 5) % 10) >= 6;
    if (merlon) return band(['B2', 'B1'], 5, 12)(x, 12);
    const row = Math.floor((y - 13) / 4), off = row % 2 ? 4 : 0;
    if ((y - 13) % 4 === 3) return y > 34 ? 'S4' : 'S3';
    if ((x + off) % 8 === 0) return 'S3';
    return 'S2';
  });
  // ink edge along the battlements' top
  for (let x = X0; x <= X1; x++) for (let y = 12; y <= 16; y++) if ((g.name(x, y) || '').startsWith('S') && !(g.name(x, y - 1) || '').startsWith('S')) g.set(x, y, 'S4');
  // four shields hung on pegs, in the answer colours
  const s = new Grid(W, H);
  [['F5', 'R3', 'cup'], ['B3', 'B4', 'cross'], ['Y2', 'Y3', 'crown'], ['G2', 'G3', 'tower']].forEach(([c1, c2, e], i) => {
    const cx = 13 + i * 15, top = 20, h = 17, half = 6.5;
    s.fill((x, y) => { const hw = heater(y, top, h, half); return hw >= 0 && Math.abs(x - cx) <= hw; }, (x, y) => {
      const d = heater(y, top, h, half) - Math.abs(x - cx);
      if (d < 1 || y < top + 1) return 'Y3';
      return x > cx + 2 || y > top + 10 ? c2 : c1;
    });
    ascii(s, cx - 2, top + 4, EMBLEMS[e], { x: 'S0' });
    // the strap up to its peg
    s.line(cx - 3, top, cx, top - 4, 'W3'); s.line(cx + 3, top, cx, top - 4, 'W3'); s.set(cx, top - 5, 'I2');
    // hover: a glint sweeps over each shield in turn
    if (f > 0) { const k = f - 1 - i; if (k >= 0 && k < 3) for (let y = top + 1; y < top + 12; y++) { const x = Math.round(cx - 5 + k * 4 + (top + 12 - y) / 2); if (s.name(x, y) === c1 || s.name(x, y) === c2) s.set(x, y, 'S0'); } }
  });
  s.outline('O');
  clip(g, s);
  return g;
}

const hover = (n, ms) => ({ durations: [400, ...Array(n).fill(ms)], tags: [{ name: 'hover', from: 1, to: n }], pivot: { x: 36, y: 22 } });
// written only when this script is run (draw-tile-options.mjs imports frame())
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
writeSprite('tiles/champion-logo.sprite.json', [0, 1, 2, 3, 4, 5, 6, 7, 8].map(champion), hover(8, 60));
writeSprite('tiles/peril-logo.sprite.json', [0, 1, 2, 3, 4, 5].map(peril), hover(5, 130));
writeSprite('tiles/classic-logo.sprite.json', [0, 1, 2, 3, 4, 5, 6, 7].map(classic), hover(7, 80));
}
