import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// Each test is a page that has just loaded jamma, in a browser that has never opened the
// arcade. `openPage` loads the module afresh, which is what opening another tab does: its
// own memory, the same store.
type Page = typeof import('./playing');
let page: Page;
let store: typeof import('./store');

async function openPage(): Promise<Page> {
  vi.resetModules();
  store = await import('./store');
  return import('./playing');
}

const ada = { id: 'plr_ada', nickname: 'Ada', avatar: {}, timeZone: 'UTC' };
const bo = { id: 'plr_bo', nickname: 'Bo', avatar: {}, timeZone: 'America/Chicago' };

// A stand-in for conduit that answers the way the real one was seen to.
type Request = { method: string; path: string; body: unknown };
let requests: Request[];
let group: (typeof ada)[];
let conduit: (request: Request) => Response | Promise<Response>;

const realConduit = (request: Request): Response => {
  if (request.method === 'GET' && request.path === '/players') {
    return Response.json({ players: group });
  }
  if (request.method === 'PUT' && request.path === '/profile') {
    return Response.json(group.find((player) => player.id === (request.body as { id: string }).id));
  }
  return new Response(null, { status: 204 });
};
const noConnection = () => {
  throw new TypeError('Failed to fetch');
};

const MINUTE = 60_000;
const START = Date.parse('2026-12-20T18:00:00Z');

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  requests = [];
  group = [ada, bo];
  conduit = realConduit;
  vi.stubGlobal('fetch', async (address: string, init: RequestInit) => {
    const request = {
      method: init.method ?? 'GET',
      path: address.replace('/api/v1', ''),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    requests.push(request);
    return conduit(request);
  });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: START });
  page = await openPage();
});

/** Lets everything already under way finish: the store's work and calls to conduit. */
const settle = async () => {
  for (let turn = 0; turn < 30; turn++) {
    await new Promise((resolve) => setImmediate(resolve));
    await vi.advanceTimersByTimeAsync(0);
  }
};

afterEach(async () => {
  // Whatever a test left under way finishes here, not in the middle of the next test.
  await settle();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const pass = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  await settle();
};
const sent = () => requests.map((request) => `${request.method} ${request.path}`);
const toldConduit = (line: string) => sent().filter((entry) => entry === line).length;

// players

test('players come from conduit, and the device keeps a copy', async () => {
  expect(await page.players()).toEqual([ada, bo]);
  expect(await store.knownPlayers()).toEqual([ada, bo]);
});

test('with no connection the players come from the copy', async () => {
  await page.players();
  conduit = noConnection;

  expect(await page.players()).toEqual([ada, bo]);
});

test('with no connection and no copy there are no players, and nothing breaks', async () => {
  conduit = noConnection;
  expect(await page.players()).toEqual([]);
});

test('a slow conduit holds the menu up for two seconds, then the copy is shown', async () => {
  await page.players();
  group = [ada, bo, { ...bo, id: 'plr_cy', nickname: 'Cy' }];
  let answer: (response: Response) => void = () => {};
  conduit = (request) =>
    request.path === '/players'
      ? new Promise<Response>((resolve) => {
          answer = resolve;
        })
      : realConduit(request);

  let shown: unknown;
  page.players().then((list) => {
    shown = list;
  });
  await settle();
  await pass(1_900);
  expect(shown).toBeUndefined();
  await pass(200);
  expect(shown).toEqual([ada, bo]);

  // The slow answer still lands in the copy, for next time.
  answer(Response.json({ players: group }));
  await settle();
  expect((await store.knownPlayers())?.map((player) => player.nickname)).toEqual([
    'Ada',
    'Bo',
    'Cy',
  ]);
});

// pick

test('picking starts a session: recorded on the device, queued for conduit, and conduit told', async () => {
  await page.players();

  expect(await page.pick(ada.id)).toEqual(ada);
  const playing = await store.playing();
  expect(playing).toMatchObject({ player: ada, startedAt: '2026-12-20T18:00:00.000Z' });
  expect(playing?.session).toMatch(/^ses_[0-9A-Za-z]{24}$/);
  expect(await page.player()).toEqual(ada);

  await settle();
  const { id: deviceId } = await store.device();
  const session = requests.find((request) => request.path === `/sessions/${playing?.session}`);
  expect(session).toMatchObject({
    method: 'PUT',
    body: { device: deviceId, player: ada.id, startedAt: '2026-12-20T18:00:00.000Z' },
  });
  const profile = requests.find((request) => request.path === '/profile');
  expect(profile).toMatchObject({ method: 'PUT', body: { id: ada.id, session: playing?.session } });
  expect(await store.held()).toEqual([]);
});

test('a player can be picked by handing over the player', async () => {
  const [first] = await page.players();
  expect(await page.pick(first ?? { id: '' })).toEqual(ada);
});

test('picking someone the group does not have picks nobody', async () => {
  await page.players();

  expect(await page.pick('plr_nobody')).toBeNull();
  await settle();

  expect(await page.player()).toBeNull();
  expect(await store.held()).toEqual([]);
  expect(toldConduit('PUT /profile')).toBe(0);
});

test('a player added since the copy was made can still be picked', async () => {
  await page.players();
  const cy = { ...bo, id: 'plr_cy', nickname: 'Cy' };
  group = [ada, bo, cy];

  expect(await page.pick(cy.id)).toEqual(cy);
});

test('with no connection a kid can still pick themselves, and the session waits', async () => {
  await page.players();
  conduit = noConnection;

  expect(await page.pick(bo.id)).toEqual(bo);
  await settle();

  expect(await page.player()).toEqual(bo);
  const held = await store.held();
  expect(held.map((write) => write.path)).toEqual([
    `/sessions/${(await store.playing())?.session}`,
  ]);
});

test('picking again starts another session, for whoever picked', async () => {
  await page.players();
  await page.pick(ada.id);
  const first = (await store.playing())?.session;

  await page.pick(bo.id);

  expect(await page.player()).toEqual(bo);
  expect((await store.playing())?.session).not.toBe(first);
});

// player

test('nobody is playing until someone picks themselves', async () => {
  expect(await page.player()).toBeNull();
});

// stop

test('stop ends the session and tells conduit', async () => {
  await page.players();
  await page.pick(ada.id);
  await settle();

  page.stop();
  await settle();

  expect(await page.player()).toBeNull();
  expect(await store.playing()).toBeUndefined();
  expect(toldConduit('DELETE /profile')).toBe(1);
});

test('conduit hears a pick and a stop in the order they happened', async () => {
  await page.players();
  await page.pick(ada.id);
  page.stop();
  await page.pick(bo.id);
  await settle();

  const profile = sent().filter((line) => line.endsWith(' /profile'));
  expect(profile).toEqual(['PUT /profile', 'DELETE /profile', 'PUT /profile']);
  expect(await page.player()).toEqual(bo);
});

// going idle

async function pickAndListen(who = ada) {
  const input = new EventTarget();
  const back = vi.fn();
  page.listenForInput(input);
  page.onIdle(back);
  await page.players();
  await page.pick(who.id);
  await settle();
  return { input, back };
}

test('after 30 minutes with no input the session ends and the game is sent back to its menu', async () => {
  const { back } = await pickAndListen();

  await pass(30 * MINUTE - 1_000);
  expect(back).not.toHaveBeenCalled();
  expect(await page.player()).toEqual(ada);

  await pass(1_000);
  expect(back).toHaveBeenCalledTimes(1);
  expect(await page.player()).toBeNull();
  expect(toldConduit('DELETE /profile')).toBe(1);
});

test.each(['keydown', 'pointerdown'])(
  'a %s keeps the session going for another 30 minutes',
  async (kind) => {
    const { input, back } = await pickAndListen();

    await pass(20 * MINUTE);
    input.dispatchEvent(new Event(kind));
    await pass(29 * MINUTE);
    expect(back).not.toHaveBeenCalled();
    expect(await page.player()).toEqual(ada);

    await pass(1 * MINUTE);
    expect(back).toHaveBeenCalledTimes(1);
  },
);

test('moving the mouse does not count as input', async () => {
  const { input, back } = await pickAndListen();

  await pass(20 * MINUTE);
  input.dispatchEvent(new Event('pointermove'));
  input.dispatchEvent(new Event('mousemove'));
  await pass(10 * MINUTE);

  expect(back).toHaveBeenCalledTimes(1);
});

test('a laptop that slept is judged by the real time, and a key press then is too late', async () => {
  const { input, back } = await pickAndListen();

  // Two hours pass without a single timer running.
  vi.setSystemTime(START + 120 * MINUTE);
  input.dispatchEvent(new Event('keydown'));
  await settle();

  expect(back).toHaveBeenCalledTimes(1);
  expect(await page.player()).toBeNull();
});

test('waking the page checks the time at once', async () => {
  const { back } = await pickAndListen();

  vi.setSystemTime(START + 45 * MINUTE);
  page.checkQuiet();
  await settle();

  expect(back).toHaveBeenCalledTimes(1);
});

test('a menu that breaks when sent back does not break jamma', async () => {
  const input = new EventTarget();
  page.listenForInput(input);
  page.onIdle(() => {
    throw new Error('the game fell over');
  });
  await page.players();
  await page.pick(ada.id);

  await pass(30 * MINUTE);

  expect(await page.player()).toBeNull();
});

test('with no onIdle given, a quiet session still ends', async () => {
  await page.players();
  await page.pick(ada.id);

  await pass(30 * MINUTE);

  expect(await page.player()).toBeNull();
});

// more than one page

test('another page sees who is playing', async () => {
  await pickAndListen();

  const other = await openPage();

  expect(await other.player()).toEqual(ada);
});

test('input is written down for other pages about once a minute, not on every press', async () => {
  const { input } = await pickAndListen();
  const pickedAt = (await store.playing())?.lastInputAt;

  await pass(10_000);
  input.dispatchEvent(new Event('keydown'));
  await settle();
  expect((await store.playing())?.lastInputAt).toBe(pickedAt);

  await pass(51_000);
  input.dispatchEvent(new Event('keydown'));
  await settle();
  expect((await store.playing())?.lastInputAt).toBe(START + 61_000);
});

test('another page stops counting someone as playing once they have been quiet for 30 minutes', async () => {
  // The page that picked was closed without Stop, so nothing there is counting.
  await page.players();
  await page.pick(ada.id);
  await settle();
  const other = await openPage();

  vi.setSystemTime(START + 29 * MINUTE);
  expect(await other.player()).toEqual(ada);

  vi.setSystemTime(START + 31 * MINUTE);
  expect(await other.player()).toBeNull();
  await settle();
  expect(await store.playing()).toBeUndefined();
  expect(toldConduit('DELETE /profile')).toBe(1);
});

test('stopping an old page does not end a session picked since on another', async () => {
  const first = page;
  await first.players();
  await first.pick(ada.id);
  await settle();

  const second = await openPage();
  await second.pick(bo.id);
  await settle();

  first.stop();
  await settle();

  expect(await second.player()).toEqual(bo);
  expect(toldConduit('DELETE /profile')).toBe(0);
});
