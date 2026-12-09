// @ts-nocheck: a standalone Node drawing script, not app code.
// Castles pieces the shared-art pass added: the dithered glow pool under the
// castle whose turn it is (Team tones, so one sheet per Team colour), and the
// small Raise Shield icon (the Shield's own magic blues, as a heater shield).
//   node src/lib/art/castles/tools/draw-pieces.mjs && bun src/lib/art/build.ts
import { Grid, writeSprite, checker } from '../../tools/kit.mjs';

// ── Glow pool: 120×34, centred under a castle. A bright core, a ring of the Team colour,
// a checker-dithered halo; four frames swell and settle (STYLE.md §3.5: glow is drawn).
function pool(grow) {
  const w = 120, h = 34, g = new Grid(w, h), cx = w / 2, cy = h / 2;
  const e = (x, y, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
  g.fill((x, y) => e(x, y, 58, 16.5) <= 1, (x, y, px, py) => {
    const core = e(x, y, 26 + grow * 2, 6 + grow * 0.6), ring = e(x, y, 40 + grow * 3, 10 + grow), halo = e(x, y, 50 + grow * 3, 14 + grow * 0.8);
    if (core <= 1) return core <= 0.2 ? 'S0' : 'TL';
    if (ring <= 1) return checker(px, py) || ring <= 0.8 ? 'T' : 'TL';
    if (halo <= 1) return checker(px, py) ? 'T' : null;
    return checker(px, py) && (px + py) % 4 === 0 ? 'TD' : null;
  });
  return g;
}
writeSprite('effects/glow-pool.sprite.json', [pool(0), pool(1), pool(2), pool(1)], { durations: [260, 200, 360, 200], tags: [{ name: 'pulse', from: 0, to: 3 }], pivot: { x: 60, y: 17 } });

// ── Raise Shield icon (12×12): a heater shield in the Shield's magic blues with a bright cross.
{
  const rows = [
    '............',
    'ooooooooooo.',
    'ohhqqwqqqro.',
    'ohqqqwqqqro.',
    'oqqqqwqqqro.',
    'owwwwwwwwwo.',
    'oqqqqwqqqro.',
    '.oqqqwqqro..',
    '.oqqqwqqro..',
    '..oqqwqro...',
    '...oowoo....',
    '.....o......',
  ];
  const L = { o: 'O', h: 'Q1', q: 'Q2', r: 'Q3', w: 'F1' };
  const g = new Grid(12, 12);
  rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && g.set(x, y, L[ch])));
  writeSprite('ui/shield-icon.sprite.json', [g], { pivot: { x: 6, y: 6 } });
}
