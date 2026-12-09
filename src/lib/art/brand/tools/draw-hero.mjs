// @ts-nocheck: a standalone Node drawing script, not app code.
// The homepage hero's pieces (the gauntlet itself is draw-gauntlet.mjs): the
// heraldic shield behind the glove, a twinkling sparkle, and the parchment
// scroll the floating notes sit on (shown as a CSS border-image, so it stretches
// to fit its text: its middle rows and columns are uniform).
//   node src/lib/art/brand/tools/draw-hero.mjs
import { Grid, writeSprite, checker } from '../../tools/kit.mjs';

// ---------------------------------------------------------------- shield 96×108
/** Half-width of a heater shield at row y: straight sides, then a curve to the point. */
export function shieldHalf(y, top, bottom, half, straight = 0.42) {
  if (y < top || y > bottom) return -1;
  const ys = top + (bottom - top) * straight;
  if (y <= ys) return half;
  const t = (y - ys) / (bottom - ys);
  return half * (1 - t ** 1.9) ** 0.75;
}

export function drawShield(W = 96, H = 108) {
  const g = new Grid(W, H);
  const cx = W / 2;
  const inShield = (x, y, inset) => {
    const hw = shieldHalf(y, 0.5 + inset, H - 0.5 - inset * 1.25, cx - 0.5 - inset);
    if (hw < 0) return false;
    // round the top corners a little
    const dx = Math.abs(x - cx);
    if (y < inset + 3 && dx > hw - 3) return Math.hypot(dx - (hw - 3), y - (inset + 3.5)) <= 3;
    return dx <= hw;
  };
  // ink edge, dark gold rim, bright gold band, ink line, then the field
  g.fill((x, y) => inShield(x, y, 0), 'O');
  g.fill((x, y) => inShield(x, y, 1), (x, y) => (x < cx - 8 && y < H * 0.6 ? 'Y3' : 'Y4'));
  g.fill((x, y) => inShield(x, y, 2), (x, y) => {
    // light from the top left: the band is brightest there
    const lit = y < 5 || (x < cx && y < H * 0.5);
    const dark = x > W - 6 || y > H * 0.7;
    return lit ? (x < 6 || y < 4 ? 'Y1' : 'Y2') : dark ? 'Y3' : 'Y2';
  });
  g.fill((x, y) => inShield(x, y, 5), 'O');
  // the red field with a diaper (lattice) pattern
  const crossY = 44, crossW = 3; // half-widths of the cross bands
  g.fill((x, y) => inShield(x, y, 6), (x, y, px, py) => {
    const a = (px + py) % 10, b = (px - py + 1000) % 10;
    if (a === 0 || b === 0) return 'R3';
    if ((a === 5 && b === 5)) return 'F4';
    // a shadow down the right and along the bottom, dithered
    const shade = px > W - 18 || py > H - 26;
    if (shade && checker(px, py)) return 'R3';
    return 'F5';
  });
  // the gold cross (a vertical and a horizontal band), lit top-left
  g.fill((x, y) => inShield(x, y, 6) && (Math.abs(x - cx) <= crossW || Math.abs(y - crossY) <= crossW), (x, y, px, py) => {
    const v = Math.abs(x - cx) <= crossW, h = Math.abs(y - crossY) <= crossW;
    if (v && px === Math.floor(cx - crossW)) return py < crossY - crossW || py > crossY + crossW ? 'Y1' : 'Y2';
    if (h && py === crossY - crossW) return 'Y1';
    if (v && px === Math.floor(cx + crossW) - 1 && !(h && py < crossY + crossW)) return 'Y3';
    if (h && py === crossY + crossW - 1 && !(v && px < cx)) return 'Y3';
    return 'Y2';
  });
  // ink lines either side of the cross bands
  g.fill((x, y) => inShield(x, y, 6), (x, y, px, py) => {
    const v = Math.abs(x - cx), h = Math.abs(y - crossY);
    const edgeV = v > crossW && v <= crossW + 1 && h > crossW;
    const edgeH = h > crossW && h <= crossW + 1 && v > crossW;
    return edgeV || edgeH ? 'Y4' : null;
  });
  // rim highlights at the top-left corner
  g.set(3, 3, 'F1'); g.set(4, 3, 'Y1'); g.set(3, 4, 'Y1');
  return g;
}

// ---------------------------------------------------------------- sparkle 9×9
/** A four-point star twinkling: small, grow, full, shrink. */
function sparkle(f) {
  const g = new Grid(9, 9);
  const c = 4;
  const arm = [1, 2, 4, 2][f];
  for (let i = 1; i <= arm; i++) {
    const col = i === arm ? 'F3' : i === 1 ? 'F2' : 'Y2';
    g.set(c - i, c, col); g.set(c + i, c, col); g.set(c, c - i, col); g.set(c, c + i, col);
  }
  if (f === 2) for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.set(c + dx, c + dy, 'F3');
  g.set(c, c, f === 0 ? 'F2' : 'F1');
  return g;
}

// ---------------------------------------------------------------- scroll 24×16
/** A parchment scroll with a roll at each end. Slice it 7 / 3 / 7 / 3 (left, top, right, bottom). */
function scroll() {
  const W = 24, H = 16;
  const g = new Grid(W, H);
  // the sheet between the rolls
  g.rect(5, 1, W - 6, H - 2, 'O');
  g.rect(5, 2, W - 6, H - 3, 'C1');
  g.hline(5, W - 6, 2, 'M1');
  g.hline(5, W - 6, H - 3, 'C2');
  // a roll at each end: a short cylinder standing upright, taller than the sheet
  for (const [x0, flip] of [[0, false], [W - 7, true]]) {
    const cols = ['O', 'C2', 'C1', 'M1', 'C1', 'C2', 'O'];
    const shade = flip ? ['O', 'C1', 'M1', 'C1', 'C2', 'C3', 'O'] : cols;
    for (let i = 0; i < 7; i++) for (let y = 1; y <= H - 2; y++) g.set(x0 + i, y, shade[i]);
    g.hline(x0 + 1, x0 + 5, 0, 'O');
    g.hline(x0 + 1, x0 + 5, H - 1, 'O');
    // the rolled end's spiral, top and bottom
    g.hline(x0 + 2, x0 + 4, 1, 'C3');
    g.hline(x0 + 2, x0 + 4, H - 2, 'C3');
  }
  return g;
}

const shield = drawShield();
writeSprite('hero/hero-shield.sprite.json', [shield], { pivot: { x: 48, y: 54 } });
writeSprite('hero/sparkle.sprite.json', [0, 1, 2, 3].map(sparkle), { durations: [140, 110, 220, 110], tags: [{ name: 'twinkle', from: 0, to: 3 }], pivot: { x: 4, y: 4 } });
writeSprite('hero/scroll.sprite.json', [scroll()], { pivot: { x: 12, y: 8 } });
