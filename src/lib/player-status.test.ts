import { describe, expect, test } from 'bun:test';
import { afterDrop, afterView } from './player-status';

describe('player status', () => {
  test('a dropped connection mid-game reconnects', () => {
    expect(afterDrop('playing')).toBe('reconnecting');
    expect(afterDrop('connecting')).toBe('reconnecting');
  });

  test('the final view settles the device, so the host hanging up is not a drop', () => {
    expect(afterView('playing', 'ENDED')).toBe('finished');
    expect(afterView('reconnecting', 'ENDED')).toBe('finished');
    expect(afterDrop('finished')).toBe('finished');
  });

  test('a live view after the end wakes the device again', () => {
    expect(afterView('finished', 'LOBBY')).toBe('playing');
    expect(afterView('playing', 'PHASE_A')).toBe('playing');
  });

  test('an ended view does not undo a refusal or removal', () => {
    expect(afterView('denied', 'ENDED')).toBe('denied');
    expect(afterView('removed', 'ENDED')).toBe('removed');
  });
});
