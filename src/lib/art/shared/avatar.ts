/**
 * Student avatars: a 12×12 pixel head and shoulders made from a hash of the
 * nickname (STYLE.md §5), so a student can spot themselves on the projector.
 * Skin tone, hair style and colour, top, backdrop and sometimes a hat all come
 * from the hash; every colour is from the master palette.
 */
import { PAL, type PaletteKey } from '../palette';

export const AVATAR_SIZE = 12;

type Ramp = [hi: PaletteKey, mid: PaletteKey, lo: PaletteKey];

const BACKDROPS: PaletteKey[] = ['B1', 'G0', 'K1', 'Q1', 'M2', 'K2', 'Y1', 'C1'];
/** Skin: [mid, shade]. */
const SKINS: [PaletteKey, PaletteKey][] = [
  ['H1', 'H2'],
  ['E0', 'E1'],
  ['H2', 'H3'],
  ['H3', 'E4'],
];
/** Hair: [lit, mid]. */
const HAIRS: [PaletteKey, PaletteKey][] = [
  ['C3', 'C4'],
  ['O2', 'O'],
  ['W2', 'W3'],
  ['E2', 'E3'],
  ['Y2', 'Y3'],
  ['F4', 'F5'],
  ['S2', 'S3'],
  ['C4', 'D2'],
];
const TOPS: Ramp[] = [
  ['R1', 'R2', 'R3'],
  ['B2', 'B3', 'B4'],
  ['G1', 'G2', 'G3'],
  ['Y2', 'Y3', 'Y4'],
  ['Q2', 'Q3', 'Q4'],
  ['K4', 'K5', 'O2'],
  ['F3', 'F4', 'F5'],
  ['TL', 'T', 'TD'],
  ['W1', 'W2', 'W3'],
  ['I1', 'I2', 'I3'],
];
const HAIR_STYLES = ['short', 'parted', 'long', 'spiky', 'bun', 'buzz', 'curly', 'bob'] as const;
const HATS = ['crown', 'helmet', 'hood', 'cap'] as const;

export type AvatarLook = {
  backdrop: PaletteKey;
  skin: [PaletteKey, PaletteKey];
  hair: [PaletteKey, PaletteKey];
  hairStyle: (typeof HAIR_STYLES)[number];
  top: Ramp;
  hat: (typeof HATS)[number] | null;
};

/** The nickname's look: the same name (ignoring case and spaces at the ends) always gives the same one. */
export function avatarLook(name: string): AvatarLook {
  let state = 2166136261;
  for (const c of name.trim().toLowerCase()) {
    state ^= c.charCodeAt(0);
    state = Math.imul(state, 16777619);
  }
  state = state >>> 0 || 1;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const look: AvatarLook = {
    backdrop: pick(BACKDROPS),
    skin: pick(SKINS),
    hair: pick(HAIRS),
    hairStyle: pick(HAIR_STYLES),
    top: pick(TOPS),
    hat: null,
  };
  if (random() < 0.3) look.hat = pick(HATS);
  return look;
}

/** The avatar's pixels, row by row: a palette key, or null for see-through. */
export function avatarPixels(name: string): (PaletteKey | null)[][] {
  const look = avatarLook(name);
  const N = AVATAR_SIZE;
  const fig: (PaletteKey | null)[][] = Array.from({ length: N }, () => Array<PaletteKey | null>(N).fill(null));
  const set = (x: number, y: number, c: PaletteKey) => {
    if (x >= 0 && y >= 0 && x < N && y < N) fig[y][x] = c;
  };
  const rect = (x0: number, y0: number, x1: number, y1: number, c: PaletteKey) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c);
  };
  const [skin, skinShade] = look.skin;
  const [hairLit, hair] = look.hair;
  const [topHi, top, topLo] = look.top;

  // Shoulders and top, lit from the top left.
  rect(3, 9, 8, 9, top);
  rect(2, 10, 9, 11, top);
  set(3, 9, topHi);
  rect(2, 10, 2, 11, topHi);
  rect(8, 9, 8, 9, topLo);
  rect(9, 10, 9, 11, topLo);
  rect(5, 9, 6, 9, topLo); // the collar's shadow
  // Neck and head.
  rect(5, 8, 6, 8, skinShade);
  rect(3, 3, 8, 6, skin);
  rect(4, 7, 7, 7, skin);
  rect(8, 3, 8, 6, skinShade);
  set(7, 7, skinShade);
  // Eyes.
  set(4, 5, 'O');
  set(7, 5, 'O');

  // Hair.
  const hairRow = (y: number, x0: number, x1: number) => {
    rect(x0, y, x1, y, hair);
    set(x0, y, hairLit);
  };
  switch (look.hairStyle) {
    case 'short':
      hairRow(2, 4, 7);
      hairRow(3, 3, 8);
      set(3, 4, hair);
      set(8, 4, hair);
      break;
    case 'parted':
      hairRow(2, 3, 8);
      hairRow(3, 3, 6);
      set(3, 4, hair);
      set(3, 5, hair);
      break;
    case 'long':
      hairRow(2, 4, 7);
      hairRow(3, 3, 8);
      rect(2, 4, 2, 9, hair);
      rect(9, 4, 9, 9, hair);
      rect(3, 4, 3, 6, hair);
      rect(8, 4, 8, 6, hair);
      set(2, 4, hairLit);
      break;
    case 'spiky':
      set(4, 1, hairLit);
      set(6, 1, hair);
      set(8, 1, hair);
      hairRow(2, 3, 8);
      hairRow(3, 3, 8);
      break;
    case 'bun':
      rect(5, 0, 6, 1, hair);
      set(5, 0, hairLit);
      hairRow(2, 4, 7);
      hairRow(3, 3, 8);
      break;
    case 'buzz':
      hairRow(3, 3, 8);
      break;
    case 'curly':
      hairRow(1, 4, 7);
      hairRow(2, 2, 9);
      hairRow(3, 2, 9);
      rect(2, 4, 2, 6, hair);
      rect(9, 4, 9, 6, hair);
      set(4, 3, skin);
      set(6, 3, skin);
      break;
    case 'bob':
      hairRow(2, 3, 8);
      hairRow(3, 2, 9);
      rect(2, 4, 2, 7, hair);
      rect(9, 4, 9, 7, hair);
      set(3, 4, hair);
      break;
  }

  // A hat, sometimes.
  switch (look.hat) {
    case 'crown':
      for (let y = 0; y < 3; y++) rect(2, y, 9, y, 'Y2');
      fig[0][3] = fig[0][5] = fig[0][6] = fig[0][8] = null;
      set(2, 0, 'Y1');
      rect(2, 2, 9, 2, 'Y3');
      set(5, 1, 'R2');
      set(6, 1, 'R2');
      rect(9, 0, 9, 2, 'Y3');
      break;
    case 'helmet':
      rect(3, 1, 8, 3, 'I2');
      rect(2, 2, 9, 3, 'I2');
      rect(3, 1, 4, 1, 'I1');
      set(2, 2, 'I1');
      rect(9, 2, 9, 3, 'I3');
      rect(2, 4, 2, 6, 'I3');
      rect(9, 4, 9, 6, 'I3');
      rect(5, 3, 6, 4, 'I3'); // nasal guard
      break;
    case 'hood':
      rect(3, 1, 8, 2, top);
      rect(2, 2, 9, 8, top);
      rect(3, 3, 8, 6, skin);
      rect(4, 7, 7, 7, skin);
      rect(8, 3, 8, 6, skinShade);
      set(7, 7, skinShade);
      set(4, 5, 'O');
      set(7, 5, 'O');
      rect(3, 3, 8, 3, hair);
      rect(2, 2, 2, 8, topHi);
      rect(9, 2, 9, 8, topLo);
      set(3, 1, topHi);
      break;
    case 'cap':
      rect(3, 1, 8, 2, top);
      rect(2, 3, 10, 3, topLo);
      rect(3, 1, 4, 1, topHi);
      set(8, 0, 'R2');
      set(9, 0, 'R1');
      break;
  }

  // Outline the figure in ink, inside the tile.
  const out = fig.map((row) => row.slice());
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      if (fig[y][x]) continue;
      const near = [fig[y - 1]?.[x], fig[y + 1]?.[x], fig[y]?.[x - 1], fig[y]?.[x + 1]].some(Boolean);
      if (near) out[y][x] = 'O';
    }
  // The backdrop, its corners cut round.
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const corner = (x === 0 || x === N - 1) && (y === 0 || y === N - 1);
      if (!out[y][x] && !corner) out[y][x] = look.backdrop;
    }
  return out;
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
