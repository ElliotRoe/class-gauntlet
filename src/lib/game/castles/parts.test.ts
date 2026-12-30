import { describe, expect, it } from 'bun:test';
import { randomParts } from './parts';

describe('a random castle', () => {
  it('is all in the team’s colour, with matching towers', () => {
    for (let i = 0; i < 50; i++) {
      const { left, middle, right } = randomParts('vert');
      expect([left.color, middle.color, right.color]).toEqual(['vert', 'vert', 'vert']);
      expect(right).toEqual(left);
    }
  });

  it('changes from one roll to the next', () => {
    expect(new Set(Array.from({ length: 50 }, () => JSON.stringify(randomParts('vert')))).size).toBeGreaterThan(20);
  });
});
