import { expect, test } from 'vitest';
import { drawnNumber, numberOf } from './numbers';

test('a player’s number is the one on their body, from 0 to 99', () => {
  expect(numberOf({ body: { item: 'body.round', number: 12 } })).toBe(12);
  expect(numberOf({ body: { item: 'body.round', number: 0 } })).toBe(0);
  expect(numberOf({ body: { item: 'body.round' } })).toBeUndefined();
  expect(numberOf({})).toBeUndefined();
  expect(numberOf(null)).toBeUndefined();
  for (const odd of [-1, 100, 7.5, '7', true, null]) {
    expect(numberOf({ body: { item: 'body.round', number: odd } })).toBeUndefined();
  }
});

test('a number that came with the top is shown in place of the player’s own', () => {
  const avatar = {
    body: { item: 'body.round', number: 12 },
    top: { item: 'top.jersey', number: 3 },
  };
  expect(numberOf(avatar)).toBe(3);
  // A top with no number of its own, or one that isn't a number, leaves the player's.
  expect(numberOf({ ...avatar, top: { item: 'top.jersey' } })).toBe(12);
  expect(numberOf({ ...avatar, top: { item: 'top.jersey', number: 'three' } })).toBe(12);
});

const lines = (art: string) => art.match(/<path/g)?.length ?? 0;

test('a number is drawn a digit at a time, in the color it is given, and no number is nothing', () => {
  expect(drawnNumber(undefined, '#fff')).toBe('');
  expect(drawnNumber(140, '#fff')).toBe('');
  expect(lines(drawnNumber(7, '#fff'))).toBe(1);
  expect(lines(drawnNumber(42, '#fff'))).toBe(2);
  expect(drawnNumber(7, '#f2f4fb')).toContain('stroke="#f2f4fb"');
  // Every digit is a line of its own, and no two are the same.
  const each = Array.from({ length: 10 }, (_, digit) => drawnNumber(digit, '#fff'));
  expect(new Set(each).size).toBe(10);
  // Two digits are each smaller than one, and sit either side of the middle.
  expect(drawnNumber(42, '#fff')).toMatch(/translate\(-[\d.]+ -[\d.]+\) scale\(0\.78\)/);
  expect(drawnNumber(42, '#fff')).toMatch(/translate\(2\.5 -[\d.]+\) scale\(0\.78\)/);
});
