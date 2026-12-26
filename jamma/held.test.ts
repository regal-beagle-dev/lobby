import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

let held: typeof import('./held');
let store: typeof import('./store');
let conduit: (method: string, path: string) => Response;

const party = {
  item: 'head.party-hat',
  at: '2026-12-27T19:02:11Z',
  how: 'won',
  game: 'tic-tac-toe',
  note: null,
  cost: null,
};

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  conduit = () => Response.json({ items: [party] });
  vi.stubGlobal('fetch', async (address: string, init: RequestInit) => {
    const path = address.replace('/api/v1', '');
    if (init.method === 'PUT' && path.startsWith('/devices/'))
      return new Response(null, { status: 204 });
    return conduit(init.method ?? 'GET', path);
  });
  vi.resetModules();
  store = await import('./store');
  held = await import('./held');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('what a player has is what conduit lists for them', async () => {
  const asked: string[] = [];
  conduit = (method, path) => {
    asked.push(`${method} ${path}`);
    return Response.json({ items: [party] });
  };

  expect(await held.heldBy('plr_ada')).toEqual([party]);
  expect(asked).toEqual(['GET /players/plr_ada/items']);
});

test.each([
  ['conduit can’t be reached', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['conduit refuses', () => Response.json({ error: 'No such player' }, { status: 404 })],
  ['the answer isn’t a list', () => Response.json({ items: 'head.party-hat' })],
])('when %s there is nothing to say, and nothing throws', async (_why, answer) => {
  conduit = answer as typeof conduit;

  expect(await held.heldBy('plr_ada')).toBeUndefined();
});

test('a device that knew nothing of a player is told quietly: nothing is news', async () => {
  expect(await held.news('plr_ada', ['head.party-hat', 'hand.balloon'])).toEqual([]);
  expect(await store.knownItems('plr_ada')).toEqual(['head.party-hat', 'hand.balloon']);
});

test('something won here is news to the device once, and is on its list from then on', async () => {
  expect(await held.justWon('plr_ada', 'head.party-hat')).toBe(true);
  expect(await held.justWon('plr_ada', 'head.party-hat')).toBe(false);
  expect(await store.knownItems('plr_ada')).toEqual(['head.party-hat']);
});

test('a device that only knows what was won on it is still told the whole list quietly', async () => {
  await held.justWon('plr_ada', 'head.party-hat');

  // The crown was won long ago on another computer. It isn't news here.
  expect(await held.news('plr_ada', ['head.crown', 'head.party-hat'])).toEqual([]);
  expect(await held.news('plr_ada', ['head.crown', 'head.party-hat', 'hand.balloon'])).toEqual([
    'hand.balloon',
  ]);
});

test('after that, only what it hadn’t heard of is news, and only once', async () => {
  await held.news('plr_ada', ['head.party-hat']);

  expect(await held.news('plr_ada', ['head.party-hat', 'hand.balloon'])).toEqual(['hand.balloon']);
  expect(await held.news('plr_ada', ['head.party-hat', 'hand.balloon'])).toEqual([]);
});

test('what one player has is no news about another', async () => {
  await held.news('plr_ada', []);
  await held.news('plr_bo', []);

  expect(await held.news('plr_ada', ['head.crown'])).toEqual(['head.crown']);
  expect(await store.knownItems('plr_bo')).toEqual([]);
});
