// @ts-nocheck: a standalone Node drawing script, not app code.
// The phone's landscape behind a Team's castle (CastlesPhone, at 2×): sky bands, clouds, far and
// near hills with trees, and a meadow with a dirt road running down from the castle gate (centred,
// at x 160). One sprite per mood: vista-day (our team scored), vista-dusk (we were hit) and
// vista-night (anything else), plus the sun / red sun / moon (orb) that hangs in the sky above.
// The vistas tile left to right (every ridge repeats every 320 px), so wide screens repeat them.
// Run: node src/lib/art/castles/tools/draw-vista.mjs
import { Grid, writeSprite, rng, checker } from '../../tools/kit.mjs';

const W = 320, H = 150;
const BAYER = [[0, 2], [3, 1]];
const dith = (x, y, f) => f > (BAYER[y & 1][x & 1] + 0.5) / 4;
/** A ridge that repeats every W px: a base height plus whole-period waves. */
const ridge = (base, waves) => (x) => base + waves.reduce((s, [a, k, p]) => s + a * Math.sin((2 * Math.PI * k * x) / W + p), 0);

function drawDay() {
  const g = new Grid(W, H);
  // sky: deep blue at the top to a warm haze at the horizon, in dithered bands
  const sky = ['B3', 'B2', 'B1', 'K1'];
  const bounds = [12, 27, 41];
  for (let y = 0; y < 70; y++) for (let x = 0; x < W; x++) {
    let c = sky[0];
    bounds.forEach((by, b) => {
      if (y >= by + 3) c = sky[b + 1];
      else if (y >= by - 3 && dith(x, y, (y - (by - 3) + 0.5) / 6)) c = sky[b + 1];
    });
    g.set(x, y, c);
  }
  // puffy clouds: S0 tops, an S1 underside
  const cloud = (cx, cy, r) => {
    const lumps = [[-r * 1.3, 0.2, 0.6], [-r * 0.5, -0.3, 0.85], [r * 0.4, -0.2, 0.75], [r * 1.2, 0.25, 0.55]];
    const inside = (x, y) => y <= cy + r * 0.35 && lumps.some(([dx, dy, s]) => Math.hypot(x - (cx + dx), y - (cy + dy * r)) <= r * s);
    g.fill(inside, (x, y) => (inside(x, y + 1.5) ? 'S0' : 'S1'));
  };
  cloud(46, 16, 7); cloud(250, 10, 6); cloud(150, 30, 4); cloud(300, 33, 4);

  // far hills (hazy), middle hills with dark trees, near hills
  const layer = (top, base, rim, from) => {
    for (let x = 0; x < W; x++) {
      const ty = Math.round(top(x + 0.5));
      for (let y = ty; y < H; y++) g.set(x, y, base);
      if (rim) g.set(x, ty, rim);
      if (from) for (let y = ty + 1; y < ty + 5; y++) if (dith(x, y, 0.5 - (y - ty) * 0.12)) g.set(x, y, from);
    }
  };
  const far = ridge(44, [[3, 1, 0.4], [2, 3, 1.9], [1, 5, 0.3]]);
  layer(far, 'K6', null, 'K1');
  const mid = ridge(53, [[3.5, 2, 2.2], [1.5, 3, 0.7]]);
  layer(mid, 'K7', 'K6');
  const near = ridge(62, [[4, 1, 3.6], [2, 2, 0.4], [1, 4, 1.2]]);
  layer(near, 'G2', 'G1');

  // round trees on the hills: lit top-left, dark underside, a short trunk
  const tree = (x, ground, r, dark) => {
    const cy = ground - r - 2;
    g.rect(x, cy + r - 1, x, ground, 'W3');
    g.fill((px, py) => Math.hypot(px - x - 0.5, (py - cy) * 1.1) <= r, (px, py) => {
      if (Math.hypot(px - x - 0.5 + 1.2, py - cy + 1.2) > r) return dark ? 'G3' : 'G1';
      if (Math.hypot(px - x - 0.5 - 1, py - cy - 1.2) > r) return 'G4';
      return dark ? 'G4' : 'G3';
    });
  };
  const pine = (x, ground, h) => {
    for (let y = 0; y < h; y++) { const hw = Math.floor((y * 0.45) + 0.5); g.hline(x - hw, x + hw, ground - h + y, y % 3 === 2 ? 'G4' : 'G3'); g.set(x - hw, ground - h + y, 'G2'); }
    g.set(x, ground, 'W3');
  };
  for (const x of [24, 33, 205, 214]) tree(x, Math.round(mid(x)) + 3, 3, true);
  for (const [x, r] of [[68, 5], [80, 4], [238, 6], [253, 4]]) tree(x, Math.round(near(x)) + 4, r);
  for (const [x, h] of [[90, 12], [97, 9], [226, 11], [292, 10]]) pine(x, Math.round(near(x)) + 3, h);

  // the meadow: G1 with a G0 lip, scattered tufts and flowers
  const meadow = ridge(71, [[2, 1, 1.1], [1.5, 2, 2.6]]);
  for (let x = 0; x < W; x++) {
    const ty = Math.round(meadow(x + 0.5));
    for (let y = ty; y < H; y++) g.set(x, y, dith(x, y, Math.min(1, Math.max(0, (y - 110) / 50))) ? 'G2' : 'G1');
    g.set(x, ty, 'G0');
    if (checker(x, ty + 1)) g.set(x, ty + 1, 'G0');
  }
  // the dirt road from the castle gate (160, 96) winding to the bottom edge
  for (let y = 92; y < H; y++) {
    const t = (y - 92) / (H - 92);
    const cx = 160 + Math.sin(t * 2.6) * 18 * t;
    const hw = 3 + t * 7;
    for (let x = Math.floor(cx - hw - 1); x <= cx + hw + 1; x++) {
      const d = Math.abs(x + 0.5 - cx);
      if (d <= hw - 1) g.set(x, y, d < hw * 0.35 && checker(x, y) ? 'E0' : 'E1');
      else if (d <= hw) g.set(x, y, 'E2');
      else if (d <= hw + 1 && checker(x, y)) g.set(x, y, 'G2');
    }
  }
  const rand = rng(7);
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(rand() * W), y = Math.floor(72 + rand() * (H - 74));
    const n = g.name(x, y);
    if (n !== 'G1' && n !== 'G2') continue;
    if (Math.abs(x - 160) < 46 && y < 116) continue; // keep the castle's ground clear
    const kind = rand();
    if (kind < 0.62) { g.set(x, y, 'G3'); g.set(x - 1, y - 1, 'G2'); g.set(x + 1, y - 1, 'G2'); g.set(x, y - 1, 'G0'); }
    else if (kind < 0.8) { g.set(x, y, 'Y2'); g.set(x, y + 1, 'G3'); }
    else if (kind < 0.9) { g.set(x, y, 'C1'); g.set(x, y + 1, 'G3'); }
    else { g.set(x, y, 'R1'); g.set(x, y + 1, 'G3'); }
  }
  // a few bushes along the bottom edge corners
  for (const [x, y, r] of [[20, 140, 6], [296, 136, 7], [110, 146, 5]]) {
    g.fill((px, py) => py <= y && Math.hypot(px - x, (py - y) * 1.4) <= r, (px, py) => (Math.hypot(px - x + 1.5, (py - y) * 1.4 + 1.5) > r ? 'G2' : 'G3'));
  }
  return g;
}

/** The same scene in another light: every colour swapped through `map`. */
function relit(day, map) {
  const g = day.clone();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const n = day.name(x, y); if (n && map[n]) g.set(x, y, map[n]); }
  return g;
}
const day = drawDay();
const dusk = relit(day, {
  B3: 'R3', B2: 'F5', B1: 'F4', K1: 'F3', S0: 'M3', S1: 'M4',
  K6: 'K3', K7: 'K4', G0: 'G1', G1: 'G2', G2: 'G3', G3: 'G4',
  E0: 'E1', E1: 'E2', E2: 'E3', Y2: 'Y3', C1: 'C2', R1: 'R2',
});
const night = relit(day, {
  B3: 'O', B2: 'D2', B1: 'O2', K1: 'S4', S0: 'S4', S1: 'O2',
  K6: 'I3', K7: 'S4', G0: 'G3', G1: 'G3', G2: 'G4', G3: 'G4', G4: 'D',
  E0: 'E2', E1: 'E3', E2: 'E4', Y2: 'Y3', C1: 'S3', R1: 'R3', W3: 'D',
});
{ const r = rng(11); for (let i = 0; i < 40; i++) { const x = Math.floor(r() * W), y = Math.floor(r() * 34); if (night.name(x, y) === 'O' || night.name(x, y) === 'D2') night.set(x, y, r() < 0.3 ? 'Y1' : 'S1'); } }

writeSprite('backgrounds/vista-day.sprite.json', [day], { pivot: { x: 160, y: 96 } });
writeSprite('backgrounds/vista-dusk.sprite.json', [dusk], { pivot: { x: 160, y: 96 } });
writeSprite('backgrounds/vista-night.sprite.json', [night], { pivot: { x: 160, y: 96 } });

// the orb: 0 the sun, 1 a red sun through smoke, 2 the moon
function orb(kind) {
  const g = new Grid(32, 32), c = 15.5;
  const d = (x, y) => Math.hypot(x - c, y - c);
  if (kind === 2) {
    g.disc(c, c, 7.5, 'S1');
    g.fill((x, y) => d(x, y) <= 7.5 && Math.hypot(x - c + 1.6, y - c + 1.6) <= 6, 'S0');
    for (const [x, y, r] of [[18, 18, 1.6], [13, 14, 1.2], [19, 12, 1]]) g.disc(x, y, r, 'S2');
    return g;
  }
  const [core, ring, glow] = kind === 0 ? ['F2', 'Y2', 'Y1'] : ['F3', 'F4', 'F5'];
  if (kind === 0) for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    for (let r = 11; r <= 14 - (k % 2) * 2; r++) g.set(c + Math.cos(a) * r, c + Math.sin(a) * r, 'Y2');
  }
  g.fill((x, y) => d(x, y) <= 10, (x, y) => (checker(x, y) ? glow : null));
  g.disc(c, c, 8, ring);
  g.disc(c, c, 6.2, core);
  g.fill((x, y) => Math.hypot(x - c + 2, y - c + 2) <= 2.2, kind === 0 ? 'F1' : 'F2');
  return g;
}
writeSprite('backgrounds/orb.sprite.json', [0, 1, 2].map(orb), { durations: [100], pivot: { x: 16, y: 16 } });

// clouds for the open sky above the vista: frames are [big, small] × [day, dusk, night]
function cloudFrame(big, light) {
  const g = new Grid(40, 14);
  const [top, under] = { day: ['S0', 'S1'], dusk: ['M3', 'M4'], night: ['S4', 'O2'] }[light];
  const r = big ? 6 : 3.6, cx = 20, cy = big ? 8 : 9;
  const lumps = [[-r * 1.4, 0.25, 0.6], [-r * 0.5, -0.35, 0.9], [r * 0.45, -0.2, 0.8], [r * 1.3, 0.25, 0.6]];
  const inside = (x, y) => y <= cy + r * 0.4 && lumps.some(([dx, dy, s]) => Math.hypot(x - (cx + dx), y - (cy + dy * r)) <= r * s);
  g.fill(inside, (x, y) => (inside(x, y + 1.5) ? top : under));
  return g;
}
writeSprite('backgrounds/cloud.sprite.json', ['day', 'dusk', 'night'].flatMap((l) => [cloudFrame(true, l), cloudFrame(false, l)]), { durations: [100], pivot: { x: 20, y: 13 } });
