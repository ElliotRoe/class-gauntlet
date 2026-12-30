// @ts-nocheck: a standalone Node drawing script, not app code.
// Castles pieces the shared-art pass added: the glow ring round the
// castle whose turn it is (Team tones, so one sheet per Team colour), and the
// small Raise Shield icon (the Shield's own magic blues, as a heater shield).
//   node src/lib/art/castles/tools/draw-pieces.mjs && bun src/lib/art/build.ts
import { Grid, writeSprite, checker } from '../../tools/kit.mjs';

// ── Glow ring: 120×34, centred on the castle's foot (castle row 68). One continuous ring round
// the mound, drawn as glow (STYLE.md §3.5): a bright inner line, a band of the Team colour and a
// checker-dithered halo outside it; four frames swell and settle. The game shows this one sprite
// twice, its back half behind the castle and its front half over the mound, split at the middle
// row where the ring runs straight up and down, so the two halves always meet.
function ring(grow) {
  const w = 120, h = 34, g = new Grid(w, h), cx = (w - 1) / 2, cy = (h - 1) / 2;
  const e = (x, y, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
  const rx = 50, ry = 10;
  g.fill((x, y) => e(x, y, rx + 3 + grow * 2, ry + 1.5 + grow) <= 1 && e(x, y, rx - 5, ry - 3) > 1, (x, y, px, py) => {
    if (e(x, y, rx - 3.5, ry - 2) <= 1) return 'TL';
    if (e(x, y, rx, ry) <= 1) return 'T';
    if (e(x, y, rx + 1, ry + 0.6) <= 1) return 'TD';
    return checker(px, py) ? 'T' : null;
  });
  return g;
}
writeSprite('effects/glow-ring.sprite.json', [ring(0), ring(1), ring(2), ring(1)], { durations: [260, 200, 360, 200], tags: [{ name: 'pulse', from: 0, to: 3 }], pivot: { x: 60, y: 17 } });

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
