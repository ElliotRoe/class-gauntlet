import { expect, test } from 'bun:test';
import { alongRoad, arcAt, castlePositions, roads } from './battle';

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
