import { describe, expect, it } from 'bun:test';
// @ts-expect-error: the kit is an untyped Node script
import { PAL as KIT } from './tools/kit.mjs';
import { PAL } from './palette';

describe('palette', () => {
  it('is the kit’s master palette, colour for colour', () => {
    expect(PAL).toEqual(KIT);
  });
});
