import { FLAG_STYLES, KEEP_SHAPES, TOP_STYLES, TOWER_SHAPES, type CastleColor, type CastleParts, type TowerPart } from './types';

const pick = <T,>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)];

/** A random Castle in the Team's colour, so every Team starts with something to cheer for. */
export function randomParts(color: CastleColor, random: () => number = Math.random): CastleParts {
  const tower = (): TowerPart => ({ shape: pick(TOWER_SHAPES, random), top: pick(TOP_STYLES, random), flag: pick(FLAG_STYLES, random), color });
  const left = tower();
  return {
    left,
    middle: { shape: pick(KEEP_SHAPES, random), top: pick(TOP_STYLES, random), flag: pick(FLAG_STYLES, random), color },
    // Matching towers look like a castle; the Team can change either.
    right: { ...left },
  };
}
