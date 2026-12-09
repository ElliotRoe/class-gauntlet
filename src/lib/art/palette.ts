/**
 * The master palette (STYLE.md §2) for code that draws pixels in the browser,
 * like the avatars. A copy of `PAL` in tools/kit.mjs (the kit is Node-only);
 * palette.test.ts keeps the two the same.
 */
export const PAL = {
  // Team tones, drawn in Blue (azure) and swapped per Team at build time. Exactly tones.ts's teamTones.azure.
  T: '#2f5d8f', TD: '#1c3a5c', TL: '#5384ba',
  // Ink: a deep plum-brown, never pure black (see STYLE.md).
  O: '#2a1f2b', O2: '#4a3a48',
  // Stone, cool shadows to warm lights.
  S0: '#f4f0e6', S1: '#d8d4cf', S2: '#b0aeb4', S3: '#87859a', S4: '#5d5a73',
  // Openings, doorways, deep shade.
  D: '#1e1626', D2: '#3a2c3e',
  // Wood.
  W1: '#cf9455', W2: '#995d31', W3: '#603626',
  // Earth (mounds, roads, clearings).
  E0: '#ecc98e', E1: '#d9a86a', E2: '#b07a45', E3: '#7f4f30', E4: '#553226',
  // Grass and foliage, sunlit yellow-green to deep blue-green.
  G0: '#d2e889', G1: '#9cc95c', G2: '#68a045', G3: '#40733d', G4: '#274b37',
  // Gold and brass.
  Y1: '#fff2a6', Y2: '#f5c94b', Y3: '#c98b2b', Y4: '#8a5321',
  // Iron.
  I1: '#b4bccb', I2: '#727a90', I3: '#454960',
  // Water.
  B1: '#d4f6ff', B2: '#79cdec', B3: '#3f8dc8', B4: '#2b5c96',
  // Sky and far hills (dusk-warm at the horizon, violet above, like the vector field).
  K1: '#ffe9c4', K2: '#f6c6a2', K3: '#d6a6c2', K4: '#9c8cc6', K5: '#6a66a8', K6: '#a7b6a0', K7: '#7f9a86',
  // Skin.
  H1: '#f7cfa4', H2: '#d9996f', H3: '#9c5d44',
  // Cloth neutrals (linen, leather, hair).
  C1: '#f1e6d0', C2: '#bfa684', C3: '#7d6248', C4: '#4f3a2c',
  // Smoke and dust.
  M1: '#fdf8ec', M2: '#e6dac4', M3: '#bcab90', M4: '#877660',
  // Fire, flash, sparks.
  F1: '#ffffff', F2: '#fff4ad', F3: '#ffc94a', F4: '#ff7d2f', F5: '#c9402b',
  // Shield magic.
  Q1: '#ecfcff', Q2: '#a6e6ff', Q3: '#58b4ff', Q4: '#2f74d8',
  // Hearts and warnings.
  R1: '#ff8f8f', R2: '#e2434f', R3: '#9b2039',
} as const;

export type PaletteKey = keyof typeof PAL;
