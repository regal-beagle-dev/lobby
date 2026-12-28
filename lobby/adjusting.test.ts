import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

let adjusting: typeof import('./adjusting');
let points: typeof import('../jamma/points');
let store: typeof import('../jamma/store');

type Request = { method: string; path: string; body: unknown };
let requests: Request[];
let conduit: (request: Request) => Response | Promise<Response>;

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  requests = [];
  conduit = () => Response.json({ settings: {} });
  vi.stubGlobal('fetch', async (address: string, init: RequestInit) => {
    const request = {
      method: init.method ?? 'GET',
      path: address.replace('/api/v1', ''),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    if (request.method === 'PUT' && request.path.startsWith('/devices/'))
      return new Response(null, { status: 204 });
    requests.push(request);
    return conduit(request);
  });
  vi.resetModules();
  store = await import('../jamma/store');
  points = await import('../jamma/points');
  adjusting = await import('./adjusting');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('a PIN is asked of conduit, which says whose it is', async () => {
  conduit = () => Response.json({ name: 'sam' });

  expect(await adjusting.whose('4071')).toBe('sam');
  expect(requests).toEqual([{ method: 'POST', path: '/pin', body: { pin: '4071' } }]);
});

test('a PIN that is nobody’s is said plainly', async () => {
  conduit = () => Response.json({ error: "That isn't an admin's PIN" }, { status: 403 });

  await expect(adjusting.whose('0000')).rejects.toThrow("That isn't a grown-up's PIN.");
});

test.each([
  [600, 'Try again in 10 minutes.'],
  [61, 'Try again in 2 minutes.'],
  [60, 'Try again in a minute.'],
  [1, 'Try again in a minute.'],
])('locked out for %s seconds says how long to wait', async (seconds, wait) => {
  conduit = () =>
    Response.json(
      { error: 'Too many wrong PINs' },
      { status: 429, headers: { 'Retry-After': String(seconds) } },
    );

  await expect(adjusting.whose('4071')).rejects.toThrow(`Too many wrong PINs. ${wait}`);
});

test('anything else conduit refuses is said in conduit’s own sentence', async () => {
  conduit = () => Response.json({ error: 'pin must be 4 to 8 digits' }, { status: 422 });

  await expect(adjusting.whose('12')).rejects.toThrow('pin must be 4 to 8 digits');
});

test('with no connection it says the arcade can’t be reached', async () => {
  conduit = () => Promise.reject(new TypeError('Failed to fetch'));

  await expect(adjusting.whose('4071')).rejects.toThrow("The arcade can't be reached right now.");
});

test('a change to the arcade’s own settings carries the PIN, and answers with all of them', async () => {
  conduit = () => Response.json({ settings: { 'points.win': 10, 'cost.head.crown': 80 } });

  const now = await adjusting.adjust('4071', {}, { 'points.win': 10 });

  expect(now).toEqual({ 'points.win': 10, 'cost.head.crown': 80 });
  expect(requests).toEqual([
    { method: 'PATCH', path: '/settings', body: { pin: '4071', settings: { 'points.win': 10 } } },
  ]);
});

test('a change to a game’s settings goes to that game, and null puts one back', async () => {
  conduit = () => Response.json({ settings: {} });

  await adjusting.adjust('4071', { game: 'catch-the-answer' }, { 'speed.divide': null });

  expect(requests).toEqual([
    {
      method: 'PATCH',
      path: '/games/catch-the-answer/settings',
      body: { pin: '4071', settings: { 'speed.divide': null } },
    },
  ]);
});

test('this device goes by a change at once: its copy, and what it pays', async () => {
  conduit = () => Response.json({ settings: { 'points.win': 10 } });

  await adjusting.adjust('4071', {}, { 'points.win': 10 });

  expect(await store.knownSettings(undefined)).toEqual({ 'points.win': 10 });
  expect(points.payFor('points.win')?.points).toBe(10);
});

test('a game’s change is kept as that game’s copy, and changes nothing that is paid', async () => {
  conduit = () => Response.json({ settings: { 'points.win': 99 } });

  await adjusting.adjust('4071', { game: 'catch-the-answer' }, { 'points.win': 99 });

  expect(await store.knownSettings('catch-the-answer')).toEqual({ 'points.win': 99 });
  expect(await store.knownSettings(undefined)).toBeUndefined();
  expect(points.payFor('points.win')?.points).toBe(5);
});

test('a change conduit refuses rejects, and nothing here changes', async () => {
  conduit = () => Response.json({ error: "That isn't an admin's PIN" }, { status: 403 });

  await expect(adjusting.adjust('0000', {}, { 'points.win': 10 })).rejects.toThrow(
    "That isn't a grown-up's PIN.",
  );
  expect(await store.knownSettings(undefined)).toBeUndefined();
  expect(points.payFor('points.win')?.points).toBe(5);
});

test('a change for one player goes under that player, and is kept as their copy', async () => {
  conduit = () => Response.json({ settings: { 'points.win': 9 } });

  await adjusting.adjust('4071', { player: 'plr_ada' }, { 'points.win': 9 });
  await adjusting.adjust(
    '4071',
    { game: 'catch-the-answer', player: 'plr_ada' },
    { speed: 'fast' },
  );

  expect(requests.map((request) => request.path)).toEqual([
    '/players/plr_ada/settings',
    '/players/plr_ada/games/catch-the-answer/settings',
  ]);
  expect(await store.knownSettings(undefined, 'plr_ada')).toEqual({ 'points.win': 9 });
  expect(await store.knownSettings('catch-the-answer', 'plr_ada')).toEqual({ 'points.win': 9 });
  // What one player has is not what everyone is paid.
  expect(await store.knownSettings(undefined)).toBeUndefined();
  expect(points.payFor('points.win')?.points).toBe(5);
});
