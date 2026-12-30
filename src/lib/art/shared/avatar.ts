/**
 * Student avatars: a 12×12 pixel tile made from a hash of the nickname (STYLE.md §5), so a student
 * can spot themselves on the projector. Not a person: a symmetric 5×5 pattern of 2×2 blocks with two
 * eyes and a mouth, on an ink-outlined tile in one of a few colour ramps (the same idea as the game's first
 * avatars, redrawn in pixels). Every colour is from the master palette.
 */
import { PAL, type PaletteKey } from '../palette';

export const AVATAR_SIZE = 12;

/** A tile's colours: [pattern, tile, face]. */
type Ramp = [pattern: PaletteKey, tile: PaletteKey, face: PaletteKey];

const RAMPS: Ramp[] = [
  ['B1', 'B3', 'B4'], // blue
  ['Y1', 'Y3', 'Y4'], // gold
  ['M1', 'K4', 'K5'], // heather
  ['G0', 'G2', 'G4'], // green
  ['K1', 'E2', 'E4'], // clay
  ['F2', 'F4', 'F5'], // orange
  ['R1', 'R2', 'R3'], // red
  ['S0', 'S3', 'S4'], // stone
];

export type AvatarLook = {
  ramp: Ramp;
  /** The pattern's left half and middle: 5 rows of 3 blocks (true = lit), mirrored onto the right. */
  cells: boolean[][];
};

/** The nickname's look: the same name (ignoring case and spaces at the ends) always gives the same one. */
export function avatarLook(name: string): AvatarLook {
  let state = 2166136261;
  for (const c of name.trim().toLowerCase()) {
    state ^= c.charCodeAt(0);
    state = Math.imul(state, 16777619);
  }
  state = state >>> 0 || 1;
  const ramp = RAMPS[state % RAMPS.length];
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  const cells = Array.from({ length: 5 }, () => Array.from({ length: 3 }, () => random() > 0.5));
  return { ramp, cells };
}

/** The avatar's pixels, row by row: a palette key, or null for see-through (only the corners). */
export function avatarPixels(name: string): (PaletteKey | null)[][] {
  const { ramp, cells } = avatarLook(name);
  const [pattern, tile, face] = ramp;
  const N = AVATAR_SIZE;
  const px: (PaletteKey | null)[][] = Array.from({ length: N }, () => Array<PaletteKey | null>(N).fill(tile));
  const set = (x: number, y: number, c: PaletteKey | null) => {
    if (x >= 0 && y >= 0 && x < N && y < N) px[y][x] = c;
  };
  // ink round the outside, the corners cut
  for (let i = 0; i < N; i++) {
    set(i, 0, 'O');
    set(i, N - 1, 'O');
    set(0, i, 'O');
    set(N - 1, i, 'O');
  }
  for (const [x, y] of [
    [0, 0],
    [N - 1, 0],
    [0, N - 1],
    [N - 1, N - 1],
  ])
    set(x, y, null);
  // the pattern: 2×2 blocks on a 5×5 grid filling the 10×10 middle, the left half mirrored onto the right
  cells.forEach((row, r) =>
    row.forEach((lit, c) => {
      if (!lit) return;
      for (const col of [c, 4 - c])
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) set(1 + col * 2 + dx, 1 + r * 2 + dy, pattern);
    }),
  );
  // the face, over the pattern in the ramp's darkest step: two eyes and a mouth
  set(4, 5, face);
  set(7, 5, face);
  for (let x = 4; x <= 7; x++) set(x, 8, face);
  return px;
}

const luma = (key: PaletteKey) => {
  const n = parseInt(PAL[key].slice(1), 16);
  return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255);
};
const GREYS: PaletteKey[] = ['S0', 'S1', 'S2', 'S3', 'S4'];
/** A colour's nearest stone grey (ink stays ink): for a faded avatar, drawn rather than filtered. */
export function grey(key: PaletteKey): PaletteKey {
  if (key === 'O' || key === 'O2' || key === 'D') return key;
  return GREYS.reduce((a, b) => (Math.abs(luma(b) - luma(key)) < Math.abs(luma(a) - luma(key)) ? b : a));
}

/** The avatar as one SVG path per colour, in art pixels: `[hex, d][]`. `faded` draws it in stone greys (the Comeback Crew). */
export function avatarPaths(name: string, faded = false): [string, string][] {
  const byColour = new Map<PaletteKey, string>();
  avatarPixels(name).forEach((row, y) =>
    row.forEach((c, x) => {
      if (!c) return;
      const k = faded ? grey(c) : c;
      byColour.set(k, (byColour.get(k) ?? '') + `M${x} ${y}h1v1h-1z`);
    }),
  );
  return [...byColour].map(([c, d]) => [PAL[c], d]);
}
