/**
 * Class Gauntlet's pixel-art sprite sheets (exported by build.ts; see
 * README.md). Each sheet is one horizontal strip of frames. Sprites drawn
 * with team colours have a sheet per colour (`<name>-<colour>.png`).
 */
import type { CastleColor } from '../game/castles/types';
import data from './sheets.json';

export type SheetMeta = {
  w: number;
  h: number;
  /** Each frame's duration (ms). */
  frames: number[];
  tags: Record<string, [number, number]>;
  pivot: { x: number; y: number };
  teamed: boolean;
  /** The folder it comes from: a Game Mode, `shared` or `brand`. */
  mode?: string;
  /** Its folder inside the mode (`characters`, `icons`, …). */
  group?: string;
};

export const sheets = data as unknown as Record<string, SheetMeta>;
const urls = import.meta.glob('./sheets/*.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

/** A sheet's metadata; an empty 1×1 sprite if it hasn't been drawn. */
export function sheet(name: string): SheetMeta {
  return sheets[name] ?? { w: 1, h: 1, frames: [100], tags: {}, pivot: { x: 0, y: 0 }, teamed: false };
}

export function sheetUrl(name: string, color: CastleColor = 'azure') {
  const m = sheets[name];
  if (!m) return '';
  return urls[`./sheets/${m.teamed ? `${name}-${color}` : name}.png`] ?? '';
}

/** The frames a tag covers, or every frame. */
export function tagRange(name: string, tag?: string): [number, number] {
  const m = sheet(name);
  return (tag && m.tags[tag]) || [0, m.frames.length - 1];
}

/** Inline CSS that shows one frame of a sheet at `scale` CSS px per art px (size, image, position). */
export function frameCss(name: string, frame: number, scale: number, color?: CastleColor) {
  const m = sheet(name);
  return `width: ${m.w * scale}px; height: ${m.h * scale}px; background-image: url(${sheetUrl(name, color)}); background-size: ${m.w * m.frames.length * scale}px ${m.h * scale}px; background-position: ${-frame * m.w * scale}px 0; background-repeat: no-repeat; image-rendering: pixelated`;
}

/**
 * Plays frames `from`–`to` of a sheet on an element showing it (frame by frame,
 * holding each for its own duration, or stretched to `ms` in all). Returns the Animation.
 */
export function playFrames(el: HTMLElement, name: string, scale: number, range: [number, number], options: { loop?: boolean; ms?: number; delay?: number } = {}) {
  const m = sheet(name);
  const [from, to] = range;
  const durations = m.frames.slice(from, to + 1);
  const natural = durations.reduce((a, b) => a + b, 0) || 1;
  const total = options.ms ?? natural;
  let at = 0;
  const keys: Keyframe[] = durations.map((d, i) => {
    const key = { backgroundPosition: `${-(from + i) * m.w * scale}px 0`, offset: at / natural, easing: 'step-end' };
    at += d;
    return key;
  });
  keys.push({ backgroundPosition: `${-to * m.w * scale}px 0`, offset: 1 });
  return el.animate(keys, { duration: total, iterations: options.loop ? Infinity : 1, fill: 'forwards', delay: options.delay ?? 0 });
}

/**
 * The scale to draw art at, given `fit`, the largest scale (CSS px per art px)
 * that would fit the space: rounded down to a whole number of device pixels,
 * so 1.5 on a 2× screen, and never below 1. See STYLE.md §4.
 */
export function pixelScale(fit: number) {
  const dpr = Math.max(1, Math.round(globalThis.devicePixelRatio || 1));
  return Math.max(1, Math.floor(dpr * fit) / dpr);
}
