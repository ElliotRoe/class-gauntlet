import type { CastleColor } from '../game/castles/types';

/**
 * Each Team colour as the art's three tones: main, shadow side, highlight.
 * Sprites are drawn in the Blue tones (kit.mjs's T, TD, TL); build.ts writes
 * one sheet per colour with those swapped for these.
 */
export const teamTones: Record<CastleColor, { name: string; main: string; dark: string; light: string }> = {
  gules: { name: 'Red', main: '#b23f2c', dark: '#6e2216', light: '#e2694d' },
  azure: { name: 'Blue', main: '#2f5d8f', dark: '#1c3a5c', light: '#5384ba' },
  or: { name: 'Gold', main: '#b38418', dark: '#6e4f0c', light: '#e0b54a' },
  vert: { name: 'Green', main: '#3c7150', dark: '#22432f', light: '#6aa07c' },
  purpure: { name: 'Purple', main: '#6f4262', dark: '#432638', light: '#9c6a8d' },
  tenne: { name: 'Orange', main: '#c0662a', dark: '#7a3d14', light: '#e39159' },
  sky: { name: 'Sky', main: '#3b8fb8', dark: '#225a76', light: '#74b9da' },
  rose: { name: 'Rose', main: '#c2577f', dark: '#7d2f4d', light: '#e38aaa' },
};
