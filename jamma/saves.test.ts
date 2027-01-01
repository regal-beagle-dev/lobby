import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// Each test is a game's page that has just loaded jamma, in a browser that has never opened
// the arcade. The game is at /play/test-game/, unless the test says otherwise.
let saves: typeof import('./saves');
let playing: typeof import('./playing');
let store: typeof import('./store');

async function openPage(address = '/play/test-game/'): Promise<void> {
  vi.stubGlobal('location', { pathname: address });
  vi.resetModules();
  store = await import('./store');
  playing = await import('./playing');
  saves = await import('./saves');
}

const ada = { id: 'plr_ada', nickname: 'Ada', avatar: {}, timeZone: 'UTC' };
const bo = { id: 'plr_bo', nickname: 'Bo', avatar: {}, timeZone: 'UTC' };

// A stand-in for conduit that keeps saves the way the real one was seen to: the current one
// is whichever was made last.
type Request = { method: string; path: string; body: unknown };
type Kept = { id: string; session: string; savedAt: string; data: unknown };
let requests: Request[];
let current: Map<string, Kept>;
let conduit: (request: Request) => Response | Promise<Response>;

const realConduit = (request: Request): Response => {
  if (request.method === 'GET' && request.path === '/players') {
    return Response.json({ players: [ada, bo] });
  }
  if (request.method === 'PUT' && request.path === '/profile') return Response.json(ada);

  const save = /^(\/players\/\w+\/games\/[a-z0-9-]+\/saves)\/(\w+)$/.exec(request.path);
  if (save && request.method === 'GET') {
    const kept = current.get(save[1] ?? '');
    return kept
      ? Response.json(kept)
      : Response.json({ error: 'This player has no save for that game yet' }, { status: 404 });
  }
  if (save && request.method === 'PUT') {
    const sent = { id: save[2] ?? '', ...(request.body as Omit<Kept, 'id'>) };
    const kept = current.get(save[1] ?? '');
    if (!kept || Date.parse(kept.savedAt) <= Date.parse(sent.savedAt)) {
      current.set(save[1] ?? '', sent);
    }
    return Response.json(current.get(save[1] ?? ''));
  }
  return new Response(null, { status: 204 });
};
const noConnection = () => {
  throw new TypeError('Failed to fetch');
};
/** Puts a save at conduit as if another computer had made it. */
const elsewhere = (player: string, savedAt: string, data: unknown, game = 'test-game') =>
  current.set(`/players/${player}/games/${game}/saves`, {
    id: 'sav_elsewhere',
    session: 'ses_elsewhere',
    savedAt,
    data,
  });

const START = Date.parse('2026-12-20T18:00:00Z');

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  requests = [];
  current = new Map();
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
  await openPage();
});

/** Lets everything already under way finish: the store's work and calls to conduit. */
const settle = async () => {
  for (let turn = 0; turn < 30; turn++) {
    await new Promise((resolve) => setImmediate(resolve));
    await vi.advanceTimersByTimeAsync(0);
  }
};

afterEach(async () => {
  await settle();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const sentSaves = () => requests.filter((r) => r.method === 'PUT' && r.path.includes('/saves/'));

test('a save goes to conduit under the player, the game and an id of its own', async () => {
  await playing.pick(ada.id);
  const session = (await store.playing())?.session;

  saves.save({ chapter: 'bridge' });
  await settle();

  const [sent] = sentSaves();
  expect(sent?.path).toMatch(/^\/players\/plr_ada\/games\/test-game\/saves\/sav_[0-9A-Za-z]{24}$/);
  expect(sent?.body).toEqual({
    session,
    savedAt: '2026-12-20T18:00:00.000Z',
    data: { chapter: 'bridge' },
  });
  expect(await store.held()).toEqual([]);
});

test('load gives back what was saved', async () => {
  await playing.pick(ada.id);
  saves.save({ chapter: 'bridge' });
  await settle();

  expect(await saves.load()).toEqual({ chapter: 'bridge' });
});

test('a load right behind a save sees that save, however many are still being written', async () => {
  await playing.pick(ada.id);
  saves.save({ chapter: 'maze' });
  saves.save({ chapter: 'tomb' });
  saves.save({ chapter: 'bridge' });

  expect(await saves.load()).toEqual({ chapter: 'bridge' });
});

test('a player with no save gets null', async () => {
  await playing.pick(ada.id);
  expect(await saves.load()).toBeNull();
});

test('a game reads what it kept for somebody else, and whoever is playing keeps their own', async () => {
  elsewhere(bo.id, '2026-12-19T09:00:00Z', { build: { speed: 5 } });
  await playing.pick(ada.id);
  saves.save({ build: { power: 4 } });

  expect(await saves.loadFor(bo)).toEqual({ build: { speed: 5 } });
  expect(await saves.load()).toEqual({ build: { power: 4 } });
  // Whoever is playing can be asked after by name too.
  expect(await saves.loadFor(ada)).toEqual({ build: { power: 4 } });
  // It is kept here, so it is there with no connection.
  expect(await store.knownSave('test-game', bo.id)).toEqual({
    savedAt: '2026-12-19T09:00:00Z',
    data: { build: { speed: 5 } },
  });
  conduit = noConnection;
  expect(await saves.loadFor(bo)).toEqual({ build: { speed: 5 } });
  // Nothing was sent in Bo's name: it is only read.
  expect(
    requests.filter((request) => request.method === 'PUT' && request.path.includes(bo.id)),
  ).toEqual([]);
});

test('somebody with no save, and somebody who isn’t anybody, have nothing kept', async () => {
  await playing.pick(ada.id);

  expect(await saves.loadFor(bo)).toBeNull();
  for (const nobody of [undefined, null, {}, { id: 7 }, { id: '../games' }, 'plr_bo']) {
    expect(await saves.loadFor(nobody)).toBeNull();
  }
  expect(requests.some((request) => request.path.includes('..'))).toBe(false);
});

test('a save made on another computer is loaded here, and a copy is kept', async () => {
  elsewhere(ada.id, '2026-12-19T09:00:00Z', { chapter: 'tomb' });
  await playing.pick(ada.id);

  expect(await saves.load()).toEqual({ chapter: 'tomb' });
  expect(await store.knownSave('test-game', ada.id)).toEqual({
    savedAt: '2026-12-19T09:00:00Z',
    data: { chapter: 'tomb' },
  });
});

test('with no connection a save is kept, loaded from the device, and sent later', async () => {
  await playing.pick(ada.id);
  await settle();
  conduit = noConnection;

  saves.save({ chapter: 'bridge' });
  await settle();
  expect(await saves.load()).toEqual({ chapter: 'bridge' });
  expect((await store.held()).map((write) => write.method)).toEqual(['PUT']);

  conduit = realConduit;
  (await import('./outbox')).sendNow();
  await settle();
  expect(await store.held()).toEqual([]);
  expect([...current.values()].map((kept) => kept.data)).toEqual([{ chapter: 'bridge' }]);
});

test('the newer of the two wins: a save here that conduit does not have yet', async () => {
  elsewhere(ada.id, '2026-12-20T17:00:00Z', { chapter: 'tomb' });
  await playing.pick(ada.id);
  await settle();
  conduit = (request) => (request.method === 'PUT' ? noConnection() : realConduit(request));

  saves.save({ chapter: 'bridge' });
  await settle();

  expect(await saves.load()).toEqual({ chapter: 'bridge' });
});

test('the newer of the two wins: a save made elsewhere since the one here', async () => {
  await playing.pick(ada.id);
  saves.save({ chapter: 'bridge' });
  await settle();
  elsewhere(ada.id, '2026-12-20T19:00:00Z', { chapter: 'balrog' });

  expect(await saves.load()).toEqual({ chapter: 'balrog' });

  // And from then on, with no connection too.
  conduit = noConnection;
  expect(await saves.load()).toEqual({ chapter: 'balrog' });
});

test('an old save arriving from elsewhere does not replace a newer one here', async () => {
  await playing.pick(ada.id);
  saves.save({ chapter: 'bridge' });
  await settle();
  current.clear();
  elsewhere(ada.id, '2026-12-01T00:00:00Z', { chapter: 'maze' });

  expect(await saves.load()).toEqual({ chapter: 'bridge' });
});

test('saves are kept in the order they were made, and the last is the one loaded', async () => {
  await playing.pick(ada.id);
  await settle();
  conduit = noConnection;

  saves.save({ chapter: 'maze' });
  await vi.advanceTimersByTimeAsync(1);
  saves.save({ chapter: 'tomb' });
  saves.save({ chapter: 'bridge' });
  await settle();

  const chapters = (await store.held()).map(
    (write) => (write.body as { data: { chapter: string } }).data.chapter,
  );
  expect(chapters).toEqual(['maze', 'tomb', 'bridge']);
  expect(await saves.load()).toEqual({ chapter: 'bridge' });
});

test('a save is taken as it was when the game called, whatever the game does next', async () => {
  await playing.pick(ada.id);
  const state = { chapter: 'bridge', keys: ['a'] };

  saves.save(state);
  state.chapter = 'balrog';
  state.keys.push('b');
  await settle();

  expect(sentSaves()[0]?.body).toMatchObject({ data: { chapter: 'bridge', keys: ['a'] } });
  expect(await saves.load()).toEqual({ chapter: 'bridge', keys: ['a'] });
});

test('each player has their own save', async () => {
  await playing.pick(ada.id);
  saves.save({ chapter: 'bridge' });
  await settle();

  await playing.pick(bo.id);
  expect(await saves.load()).toBeNull();
  saves.save({ chapter: 'maze' });
  await settle();

  await playing.pick(ada.id);
  expect(await saves.load()).toEqual({ chapter: 'bridge' });
});

test('each game has its own save', async () => {
  await playing.pick(ada.id);
  saves.save({ chapter: 'bridge' });
  await settle();

  await openPage('/play/tic-tac-toe/');
  expect(await saves.load()).toBeNull();
  saves.save({ wins: 3 });
  await settle();
  expect(await saves.load()).toEqual({ wins: 3 });

  await openPage('/play/test-game/');
  expect(await saves.load()).toEqual({ chapter: 'bridge' });
});

test('a slow conduit holds a load up for five seconds, then the copy is given', async () => {
  await playing.pick(ada.id);
  saves.save({ chapter: 'bridge' });
  await settle();
  elsewhere(ada.id, '2026-12-20T19:00:00Z', { chapter: 'balrog' });
  let answer: () => void = () => {};
  conduit = (request) =>
    request.method === 'GET' && request.path.includes('/saves/')
      ? new Promise<Response>((resolve) => {
          answer = () => resolve(realConduit(request));
        })
      : realConduit(request);

  let loaded: unknown = 'nothing yet';
  saves.load().then((data) => {
    loaded = data;
  });
  await settle();
  await vi.advanceTimersByTimeAsync(4_900);
  await settle();
  expect(loaded).toBe('nothing yet');
  await vi.advanceTimersByTimeAsync(200);
  await settle();
  expect(loaded).toEqual({ chapter: 'bridge' });

  // The slow answer still lands in the copy, for next time.
  answer();
  await settle();
  expect((await store.knownSave('test-game', ada.id))?.data).toEqual({ chapter: 'balrog' });
});

test('with no copy on the device, a load waits for conduit rather than guess there is no save', async () => {
  elsewhere(ada.id, '2026-12-19T09:00:00Z', { chapter: 'tomb' });
  await playing.pick(ada.id);
  let answer: () => void = () => {};
  conduit = (request) =>
    request.method === 'GET' && request.path.includes('/saves/')
      ? new Promise<Response>((resolve) => {
          answer = () => resolve(realConduit(request));
        })
      : realConduit(request);

  let loaded: unknown = 'nothing yet';
  saves.load().then((data) => {
    loaded = data;
  });
  await settle();
  await vi.advanceTimersByTimeAsync(20_000);
  await settle();
  expect(loaded).toBe('nothing yet');

  answer();
  await settle();
  expect(loaded).toEqual({ chapter: 'tomb' });
});

// Nobody playing

test('with nobody picked a save stays on this device, and load gives it back here', async () => {
  saves.save({ chapter: 'maze' });
  await settle();

  expect(await saves.load()).toEqual({ chapter: 'maze' });
  expect(requests.filter((r) => r.path.includes('/saves/'))).toEqual([]);
  expect(await store.held()).toEqual([]);
});

test("nobody's save is not a player's, and a player's is not nobody's", async () => {
  saves.save({ chapter: 'maze' });
  await settle();

  await playing.pick(ada.id);
  expect(await saves.load()).toBeNull();
  saves.save({ chapter: 'bridge' });
  await settle();

  playing.stop();
  await settle();
  expect(await saves.load()).toEqual({ chapter: 'maze' });
});

// When things go wrong

test('a page that is not a game saves nothing and loads nothing', async () => {
  await openPage('/');
  await playing.pick(ada.id);
  await settle();
  requests = [];

  saves.save({ chapter: 'bridge' });
  await settle();

  expect(await saves.load()).toBeNull();
  expect(requests).toEqual([]);
  expect(await store.held()).toEqual([]);
});

test('a save conduit refuses is kept on the device with the reason, and still loads here', async () => {
  await playing.pick(ada.id);
  await settle();
  conduit = (request) =>
    request.method === 'PUT' && request.path.includes('/saves/')
      ? Response.json({ error: "A save's data can be 64 KB at most" }, { status: 413 })
      : realConduit(request);

  saves.save({ chapter: 'bridge' });
  await settle();

  const [kept] = await store.held();
  expect(kept?.refused).toMatchObject({
    status: 413,
    reason: "A save's data can be 64 KB at most",
  });
  expect(await saves.load()).toEqual({ chapter: 'bridge' });
});

test('saving nothing at all saves null', async () => {
  await playing.pick(ada.id);
  saves.save(undefined);
  await settle();

  expect(sentSaves()[0]?.body).toMatchObject({ data: null });
});
