import { expect, test } from 'vitest';
import { dayIn, FIRST_TRY, isBonus, LATER_TRY, WIN, WINS_PAID_A_DAY } from './points';

test('what playing pays is what the contract’s table says', () => {
  expect([FIRST_TRY.points, LATER_TRY.points, WIN.points, WINS_PAID_A_DAY]).toEqual([2, 1, 5, 3]);
});

test.each([1, 2, 50, 100])('%s is a bonus a game can give', (points) => {
  expect(isBonus(points)).toBe(true);
});

test.each([0, -1, 101, 2.5, Number.NaN, Number.POSITIVE_INFINITY, '10', null, undefined, true])(
  '%s is not',
  (points) => {
    expect(isBonus(points)).toBe(false);
  },
);

test('a player’s day is the day where they live', () => {
  const lateAtNightInChicago = new Date('2026-12-28T04:30:00Z');

  expect(dayIn('America/Chicago', lateAtNightInChicago)).toBe('2026-12-27');
  expect(dayIn('UTC', lateAtNightInChicago)).toBe('2026-12-28');
  expect(dayIn('Pacific/Kiritimati', lateAtNightInChicago)).toBe('2026-12-28');
});

test('a zone that isn’t known, or isn’t one, counts the day in UTC', () => {
  const now = new Date('2026-12-28T04:30:00Z');

  expect(dayIn(undefined, now)).toBe('2026-12-28');
  expect(dayIn('', now)).toBe('2026-12-28');
  expect(dayIn('Not/AZone', now)).toBe('2026-12-28');
});
