import { expect, test } from 'bun:test';
import { alongRoad, arcAt, castleLayout, castlePositions, FOOTPRINT, HUD_BOTTOM, roads, STAGE, type Rect } from './battle';

test('two Castles face each other across the field; more stand round it inside the stage', () => {
  const [a, b] = castlePositions(2);
  expect(a.y).toBe(b.y);
  expect(a.x).toBeGreaterThan(1300);
  expect(b.x).toBeLessThan(300);
  for (const count of [3, 4, 5, 6, 7, 8]) {
    const spots = castlePositions(count);
    expect(spots).toHaveLength(count);
    for (const { x, y } of spots) {
      expect(x).toBeGreaterThanOrEqual(150);
      expect(x).toBeLessThanOrEqual(1450);
      expect(y).toBeGreaterThanOrEqual(170);
      expect(y).toBeLessThanOrEqual(770);
    }
  }
});

test('a shot’s arc starts at the attacker, ends at the target, and rises above both', () => {
  const from = { x: 200, y: 500 };
  const to = { x: 1200, y: 500 };
  expect(arcAt(from, to, 260, 0)).toMatchObject({ x: 200, y: 500 });
  expect(arcAt(from, to, 260, 1)).toMatchObject({ x: 1200, y: 500 });
  const top = arcAt(from, to, 260, 0.5);
  expect(top.x).toBe(700);
  expect(top.y).toBe(370);
  expect(Math.round(top.angle)).toBe(0);
});

test('there’s a road between every pair of Castles, and runners follow it from either end', () => {
  const feet = castlePositions(5);
  const all = roads(feet);
  expect(all).toHaveLength(10);
  expect(alongRoad(all, 3, 1, 0)).toMatchObject({ x: feet[3].x, y: feet[3].y });
  expect(alongRoad(all, 3, 1, 1)).toMatchObject({ x: feet[1].x, y: feet[1].y });
  const mid = alongRoad(all, 1, 3, 0.5);
  const back = alongRoad(all, 3, 1, 0.5);
  expect(Math.round(mid.x)).toBe(Math.round(back.x));
});

test('the middle of the field stays clear: no Castle, flag, name or stats overlaps another, the clear middle, the HUD or the edge', () => {
  const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  for (let count = 2; count <= 8; count++) {
    const { spots, statsWest, free } = castleLayout(count);
    const boxes = spots.map(({ x, y }, i) => ({
      x0: x - FOOTPRINT.half - (statsWest[i] ? FOOTPRINT.stats - FOOTPRINT.half : 0),
      x1: x + FOOTPRINT.half + (statsWest[i] ? 0 : FOOTPRINT.stats - FOOTPRINT.half),
      y0: y - FOOTPRINT.above,
      y1: y + FOOTPRINT.below,
    }));
    boxes.forEach((box, i) => {
      expect(box.x0).toBeGreaterThanOrEqual(0);
      expect(box.x1).toBeLessThanOrEqual(STAGE.width);
      expect(box.y0).toBeGreaterThanOrEqual(HUD_BOTTOM);
      expect(box.y1).toBeLessThanOrEqual(STAGE.height);
      expect(overlap(box, free)).toBe(false);
      boxes.slice(i + 1).forEach((other) => expect(overlap(box, other)).toBe(false));
    });
    // Room for the banner at least: a band 180 units tall.
    expect(free.y1 - free.y0).toBeGreaterThanOrEqual(180);
  }
});
