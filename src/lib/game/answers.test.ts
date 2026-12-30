import { describe, expect, test } from 'bun:test';
import {
  answerText,
  cleanTyped,
  formatNumber,
  groupTyped,
  isRight,
  matchKey,
  missesToReview,
  numberMatches,
  parseNumber,
  teamNumber,
  voteWinner,
  TYPED_MAX,
} from './answers';
import type { Question } from './types';

const short = (accepted: string[]): Question => ({ id: 's', prompt: 'Who?', kind: 'short', choices: [], correct: -1, accepted });
const number = (value: number, margin?: number, ...more: number[]): Question => ({
  id: 'n',
  prompt: 'How many?',
  kind: 'number',
  choices: [],
  correct: -1,
  numbers: [{ value, ...(margin !== undefined ? { margin } : {}) }, ...more.map((v) => ({ value: v }))],
});

describe('Short Answer matching', () => {
  test('capitals, spacing and punctuation don’t matter', () => {
    const q = short(['Abraham Lincoln']);
    for (const typed of ['abraham lincoln', 'ABRAHAM LINCOLN', '  Abraham   Lincoln ', 'Abraham Lincoln!', 'abraham-lincoln', 'Abraham.Lincoln', 'abrahamlincoln'])
      expect(isRight(q, { text: typed })).toBe(true);
  });

  test('a different word, a misspelling or an empty answer doesn’t match', () => {
    const q = short(['Abraham Lincoln']);
    for (const typed of ['abe lincon', 'Lincoln', '', '   ', '!!!']) expect(isRight(q, { text: typed })).toBe(false);
    expect(isRight(q, { text: null })).toBe(false);
  });

  test('any Accepted Answer counts', () => {
    const q = short(['Abraham Lincoln', 'Lincoln', 'Abe']);
    expect(isRight(q, { text: 'lincoln' })).toBe(true);
    expect(isRight(q, { text: 'ABE' })).toBe(true);
  });

  test('accents and other alphabets are kept: they are part of the word', () => {
    expect(matchKey('Café')).toBe('café');
    expect(matchKey('Cafe')).not.toBe(matchKey('Café'));
    expect(matchKey('Привет, мир')).toBe('приветмир');
    expect(isRight(short(['東京']), { text: '東京' })).toBe(true);
  });

  test('answers the teacher accepted count, by match key', () => {
    const q = short(['Abraham Lincoln']);
    expect(isRight(q, { text: 'Abe Lincon' }, [matchKey('abe lincon')])).toBe(true);
    expect(isRight(q, { text: 'George' }, [matchKey('abe lincon')])).toBe(false);
  });

  test('typed answers are tidied and kept to 80 characters', () => {
    expect(cleanTyped('  two   words \n')).toBe('two words');
    expect(cleanTyped('x'.repeat(200))).toHaveLength(TYPED_MAX);
    expect(cleanTyped(undefined)).toBe('');
  });
});

describe('Number Answer parsing', () => {
  test('equal values read the same however they’re written', () => {
    for (const text of ['0.5', '.5', '1/2', '2/4', ' 0.50 ', '+0.5', '0,5']) expect(parseNumber(text)).toBe(0.5);
    for (const text of ['1200', '1,200', '1 200', '1200.0', '12e2']) expect(parseNumber(text)).toBe(1200);
    expect(parseNumber('1,234,567.5')).toBe(1234567.5);
    expect(parseNumber('1 1/2')).toBe(1.5);
  });

  test('negatives, with a hyphen or a real minus sign', () => {
    expect(parseNumber('-3')).toBe(-3);
    expect(parseNumber('−3')).toBe(-3);
    expect(parseNumber('- 3/4')).toBe(-0.75);
    expect(parseNumber('−.25')).toBe(-0.25);
    expect(parseNumber('-0')).toBe(0);
    expect(Object.is(parseNumber('-0'), -0)).toBe(false);
  });

  test('units after the number and a currency sign before it are ignored', () => {
    expect(parseNumber('12 cm')).toBe(12);
    expect(parseNumber('12cm')).toBe(12);
    expect(parseNumber('50%')).toBe(50);
    expect(parseNumber('$5')).toBe(5);
    expect(parseNumber('-$5.25')).toBe(-5.25);
    expect(parseNumber('90°')).toBe(90);
    expect(parseNumber('3 eggs')).toBe(3);
  });

  test('things that aren’t a number', () => {
    for (const text of ['', 'abc', 'twelve', '1/0', '12 13', '1..2', '/2', '-', '.']) expect(parseNumber(text)).toBeNull();
  });

  test('numbers are written for people', () => {
    expect(formatNumber(1200)).toBe('1,200');
    expect(formatNumber(0.5)).toBe('0.5');
    expect(formatNumber(-3)).toBe('−3');
  });
});

describe('Number Answer and Margin', () => {
  test('equal values count; others don’t', () => {
    const q = number(0.5);
    for (const text of ['0.5', '.5', '1/2']) expect(isRight(q, { text })).toBe(true);
    expect(isRight(q, { text: '0.51' })).toBe(false);
    expect(isRight(q, { text: 'half' })).toBe(false);
  });

  test('a Margin lets near answers count, its edges included', () => {
    const q = number(10, 0.5);
    for (const text of ['9.5', '10.5', '10.2', '9 3/4']) expect(isRight(q, { text })).toBe(true);
    for (const text of ['9.49', '10.51', '11']) expect(isRight(q, { text })).toBe(false);
  });

  test('a negative correct number, and floating-point sums', () => {
    expect(isRight(number(-4), { text: '−4' })).toBe(true);
    expect(isRight(number(-4), { text: '4' })).toBe(false);
    expect(numberMatches(0.1 + 0.2, [{ value: 0.3 }])).toBe(true);
  });

  test('with several correct numbers, any of them counts', () => {
    const q = number(2, undefined, -2);
    expect(isRight(q, { text: '2' })).toBe(true);
    expect(isRight(q, { text: '-2' })).toBe(true);
    expect(isRight(q, { text: '0' })).toBe(false);
  });

  test('the right answer in words', () => {
    expect(answerText(number(12, 0.5))).toBe('12 (± 0.5)');
    expect(answerText(number(2, undefined, -2))).toBe('2 or −2');
    expect(answerText(short(['Abraham Lincoln', 'Lincoln']))).toBe('Abraham Lincoln (or Lincoln)');
  });
});

describe('typed answers, grouped', () => {
  test('the same words are counted together, most common first, a tie going to the one typed first', () => {
    const q = short(['Abraham Lincoln']);
    const groups = groupTyped(q, [
      { text: 'Abe Lincon', at: 1 },
      { text: 'Washington', at: 2 },
      { text: 'abe lincon', at: 3 },
      { text: 'Abraham Lincoln', at: 4 },
      { text: 'ABE LINCON!', at: 5 },
      { text: 'washington', at: 6 },
      { text: 'Grant', at: 7 },
      { text: '', at: 8 },
    ]);
    expect(groups.map((g) => [g.text, g.count, g.right])).toEqual([
      ['Abe Lincon', 3, false],
      ['Washington', 2, false],
      ['Abraham Lincoln', 1, true],
      ['Grant', 1, false],
    ]);
  });

  test('the teacher sees only the misses', () => {
    const q = short(['Paris']);
    const misses = missesToReview(q, [
      { text: 'paris', at: 1 },
      { text: 'Pariss', at: 2 },
      { text: 'pariss', at: 3 },
    ]);
    expect(misses.map((m) => [m.text, m.count])).toEqual([['Pariss', 2]]);
    expect(missesToReview(number(3), [{ text: '4', at: 1 }])).toEqual([]);
  });
});

describe('Team tallies', () => {
  test('a Number Answer settles on the value most members typed, equal values merged', () => {
    const q = number(0.5);
    const top = teamNumber(q, [
      { text: '3', at: 1 },
      { text: '1/2', at: 2 },
      { text: '0.5', at: 3 },
      { text: '3', at: 4 },
      { text: '.5', at: 5 },
    ]);
    expect(top?.text).toBe('1/2');
    expect(top?.count).toBe(3);
  });

  test('a tie goes to the value typed first; unreadable answers don’t count', () => {
    const q = number(1);
    expect(teamNumber(q, [{ text: 'banana', at: 0 }, { text: '7', at: 1 }, { text: '1', at: 2 }, { text: '1.0', at: 3 }, { text: '7', at: 4 }])?.text).toBe('7');
    expect(teamNumber(q, [{ text: 'banana', at: 0 }])).toBeNull();
  });

  test('a Team vote: most votes wins, a tie goes to the answer typed first', () => {
    const q = short(['x']);
    const options = groupTyped(q, [
      { text: 'second', at: 2 },
      { text: 'first', at: 1 },
      { text: 'third', at: 3 },
    ]);
    expect(voteWinner(options, [{ key: 'third' }, { key: 'third' }, { key: 'first' }])?.text).toBe('third');
    expect(voteWinner(options, [{ key: 'third' }, { key: 'second' }])?.text).toBe('second');
    expect(voteWinner(options, [{ key: 'third' }, { key: 'second' }, { key: 'first' }])?.text).toBe('first');
  });

  test('with no votes, the answer most members typed wins', () => {
    const q = short(['x']);
    const options = groupTyped(q, [
      { text: 'b', at: 1 },
      { text: 'a', at: 2 },
      { text: 'A', at: 3 },
    ]);
    expect(voteWinner(options, [])?.text).toBe('a');
    expect(voteWinner([], [])).toBeNull();
  });
});
