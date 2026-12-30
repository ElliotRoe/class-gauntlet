import { describe, expect, it } from 'bun:test';
import { PAL } from '../palette';
import { AVATAR_SIZE, avatarLook, avatarPaths, avatarPixels } from './avatar';

const NAMES = ['Maya', 'Jordan', 'Ava', 'Liam', 'Noah', 'Emma', 'Olivia', 'Elijah', 'Sophia', 'Mateo', 'Isla', 'Kai', 'Zara', 'Leo', 'Priya', 'Amir', 'Chen', 'Fatima', 'Diego', 'Yuki', 'Sam', 'Alex', 'Ruby', 'Omar', 'Grace', 'Ethan', 'Mia', 'Lucas', 'Aria', 'Hugo', 'Nina', 'Theo', 'Layla', 'Felix', 'Ivy', 'Jack', 'Lena', 'Max', 'Rosa', 'Tariq'];

describe('avatars', () => {
  it('gives a name the same face every time, ignoring case and outer spaces', () => {
    expect(avatarPixels('Maya')).toEqual(avatarPixels('  maya '));
  });

  it('is 12×12, uses only master-palette colours and leaves only the corners see-through', () => {
    for (const name of NAMES) {
      const px = avatarPixels(name);
      expect(px).toHaveLength(AVATAR_SIZE);
      for (const row of px) expect(row).toHaveLength(AVATAR_SIZE);
      for (const [hex] of avatarPaths(name)) expect(Object.values(PAL)).toContain(hex);
      const clear = px.flatMap((row, y) => row.map((c, x) => (c ? null : `${x},${y}`))).filter(Boolean);
      expect(clear).toEqual(['0,0', '11,0', '0,11', '11,11']);
    }
  });

  it('gives a class of 40 mostly different faces', () => {
    const faces = new Set(NAMES.map((n) => JSON.stringify(avatarPixels(n))));
    expect(faces.size).toBeGreaterThanOrEqual(38);
    expect(new Set(NAMES.map((n) => avatarLook(n).ramp.join())).size).toBeGreaterThan(5);
  });
});
