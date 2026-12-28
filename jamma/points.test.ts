import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

let points: typeof import('./points');
let store: typeof import('./store');
let conduit: () => Response | Promise<Response>;

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  conduit = () => Response.json({ settings: {} });
  vi.stubGlobal('fetch', async (address: string, init: RequestInit) => {
    const path = address.replace('/api/v1', '');
    if (init.method === 'PUT' && path.startsWith('/devices/'))
      return new Response(null, { status: 204 });
    return conduit();
  });
  vi.resetModules();
  store = await import('./store');
  points = await import('./points');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const pays = () => [
  points.payFor('points.first-try')?.points,
  points.payFor('points.later-try')?.points,
  points.payFor('points.win')?.points,
  points.winsPaidADay(),
];

test('until a grown-up changes it, playing pays what the contract’s table says', () => {
  expect(pays()).toEqual([2, 1, 5, 3]);
  expect(points.PAY.map((each) => [each.key, each.default])).toEqual([
    ['points.first-try', 2],
    ['points.later-try', 1],
    ['points.win', 5],
    ['points.wins-a-day', 3],
    ['points.seconds-a-bonus', 10],
  ]);
});

test('each payment says what it was for, in words a player reads', () => {
  expect(points.payFor('points.first-try')).toEqual({ points: 2, for: 'Right first time' });
  expect(points.payFor('points.later-try')).toEqual({ points: 1, for: 'Right in the end' });
  expect(points.payFor('points.win')).toEqual({ points: 5, for: 'Won' });
});

test('what a grown-up changed is what playing pays, and the rest stays as it shipped', () => {
  points.hear({ 'points.first-try': 4, 'points.wins-a-day': 1, 'cost.head.crown': 80 });

  expect(pays()).toEqual([4, 1, 5, 1]);
});

test('something set to 0 pays nothing at all', () => {
  points.hear({ 'points.later-try': 0, 'points.win': 0 });

  expect(points.payFor('points.later-try')).toBeUndefined();
  expect(points.payFor('points.win')).toBeUndefined();
  expect(points.payFor('points.first-try')?.points).toBe(2);
});

test('a value that doesn’t fit is ignored, and what shipped is paid', () => {
  points.hear({
    'points.first-try': 101,
    'points.later-try': '4',
    'points.win': 2.5,
    'points.wins-a-day': -1,
  });

  expect(pays()).toEqual([2, 1, 5, 3]);
});

test('a setting put back pays what shipped again', () => {
  points.hear({ 'points.win': 20 });
  points.hear({});

  expect(pays()).toEqual([2, 1, 5, 3]);
});

test('a page learns what playing pays from conduit when it opens, and keeps a copy', async () => {
  conduit = () => Response.json({ settings: { 'points.win': 20 } });

  await points.learnPay();

  expect(pays()).toEqual([2, 1, 20, 3]);
  expect(await store.knownSettings(undefined)).toEqual({ 'points.win': 20 });
});

test('with no connection it pays what this device last heard', async () => {
  await store.rememberSettings(undefined, { 'points.first-try': 3 });
  conduit = () => Promise.reject(new TypeError('Failed to fetch'));

  await points.learnPay();

  expect(pays()).toEqual([3, 1, 5, 3]);
});

test('with no connection and no copy it pays what shipped, and nothing throws', async () => {
  conduit = () => Promise.reject(new TypeError('Failed to fetch'));

  await points.learnPay();

  expect(pays()).toEqual([2, 1, 5, 3]);
});

test.each([
  [7, 1],
  [5, 1],
  [4.9, 0],
  [14, 1],
  [15, 2],
  [26, 3],
  [0, 0],
  [-3, 0],
  [Number.NaN, 0],
])('with %s seconds left a fast answer pays %s more', (secondsLeft, bonus) => {
  expect(points.payForSpeed(secondsLeft)?.points ?? 0).toBe(bonus);
});

test('the bonus for speed says what it was for', () => {
  expect(points.payForSpeed(12)).toEqual({ points: 1, for: 'Fast answer' });
});

test('a grown-up sets how many seconds left earn a point, and 0 pays no bonus', () => {
  points.hear({ 'points.seconds-a-bonus': 2 });
  expect(points.payForSpeed(7)?.points).toBe(4);

  points.hear({ 'points.seconds-a-bonus': 0 });
  expect(points.payForSpeed(7)).toBeUndefined();
});

test('the bonus for speed is never more than a game’s own bonus can be', () => {
  points.hear({ 'points.seconds-a-bonus': 1 });

  expect(points.payForSpeed(5000)?.points).toBe(100);
});

test.each([1, 2, 50, 100])('%s is a bonus a game can give', (bonus) => {
  expect(points.isBonus(bonus)).toBe(true);
});

test.each([0, -1, 101, 2.5, Number.NaN, Number.POSITIVE_INFINITY, '10', null, undefined, true])(
  '%s is not',
  (bonus) => {
    expect(points.isBonus(bonus)).toBe(false);
  },
);

test('a player’s day is the day where they live', () => {
  const lateAtNightInChicago = new Date('2026-12-28T04:30:00Z');

  expect(points.dayIn('America/Chicago', lateAtNightInChicago)).toBe('2026-12-27');
  expect(points.dayIn('UTC', lateAtNightInChicago)).toBe('2026-12-28');
  expect(points.dayIn('Pacific/Kiritimati', lateAtNightInChicago)).toBe('2026-12-28');
});

test('a zone that isn’t known, or isn’t one, counts the day in UTC', () => {
  const now = new Date('2026-12-28T04:30:00Z');

  expect(points.dayIn(undefined, now)).toBe('2026-12-28');
  expect(points.dayIn('', now)).toBe('2026-12-28');
  expect(points.dayIn('Not/AZone', now)).toBe('2026-12-28');
});
