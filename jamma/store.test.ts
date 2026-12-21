import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, expect, test } from 'vitest';
import {
  close,
  device,
  forget,
  giveRunTo,
  held,
  keepSave,
  knownSave,
  queue,
  queueBehindRun,
  refuse,
  rememberJoined,
  rememberSave,
} from './store';

// Each test gets a browser that has never opened the arcade.
beforeEach(() => {
  close();
  globalThis.indexedDB = new IDBFactory();
});

const session = (n: number) =>
  ({ method: 'PUT', path: `/sessions/ses_${n}`, body: { startedAt: 'now' } }) as const;

test('a device makes its own id once, and keeps it', async () => {
  const first = await device();
  expect(first.id).toMatch(/^dev_[0-9A-Za-z]{24}$/);
  expect(first.joined).toBe(false);

  // Closing stands in for the page being opened again later.
  close();
  expect(await device()).toEqual(first);
});

test('two pages opening at the same moment agree on one id', async () => {
  const [one, other] = await Promise.all([device(), device()]);
  expect(one.id).toBe(other.id);
});

test('a join is remembered', async () => {
  const { id } = await device();
  await rememberJoined();
  expect(await device()).toEqual({ id, joined: true });
});

test('writes are held in the order they were queued', async () => {
  await queue(session(1));
  await queue(session(2));
  await queue(session(3));

  const writes = await held();
  expect(writes.map((write) => write.path)).toEqual([
    '/sessions/ses_1',
    '/sessions/ses_2',
    '/sessions/ses_3',
  ]);
  const order = writes.map((write) => write.n);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(new Set(order).size).toBe(3);
  expect(writes[0]).toMatchObject({ method: 'PUT', body: { startedAt: 'now' } });
  expect(Date.parse(writes[0]?.queuedAt ?? '')).not.toBeNaN();
});

test('a write is still there after the page is opened again', async () => {
  await queue(session(1));
  close();
  expect(await held()).toHaveLength(1);
});

test('forgetting a write removes that one and no other', async () => {
  const first = await queue(session(1));
  await queue(session(2));

  await forget(first.n);

  expect((await held()).map((write) => write.path)).toEqual(['/sessions/ses_2']);
});

test('a refused write is kept, with the reason', async () => {
  const write = await queue(session(1));

  await refuse(write.n, 422, 'startedAt must be a time like 2026-12-17T18:30:00Z');

  const [kept] = await held();
  expect(kept?.path).toBe('/sessions/ses_1');
  expect(kept?.refused).toMatchObject({
    status: 422,
    reason: 'startedAt must be a time like 2026-12-17T18:30:00Z',
  });
});

test('several writes can be forgotten, or refused, at once', async () => {
  const [one, two, three] = [
    await queue(session(1)),
    await queue(session(2)),
    await queue(session(3)),
  ];

  await forget(one.n, three.n);
  expect((await held()).map((write) => write.path)).toEqual(['/sessions/ses_2']);

  const four = await queue(session(4));
  await refuse([two.n, four.n], 404, 'No such player');
  expect((await held()).map((write) => write.refused?.reason)).toEqual([
    'No such player',
    'No such player',
  ]);
});

// A run recorded with nobody playing

const run = { method: 'PUT', path: '/runs/run_a', body: { session: null } } as const;
const event = {
  method: 'POST',
  path: '/runs/run_a/events',
  body: { events: [{ seq: 1 }] },
} as const;
const waiting = async () => (await held()).map((write) => write.nobodyPlaying ?? false);

test('a run can be marked as recorded with nobody playing', async () => {
  await queue(run, true);
  await queue(session(1));
  expect(await waiting()).toEqual([true, false]);
});

test("an event waits with its run while the run is nobody's", async () => {
  await queue(run, true);
  await queueBehindRun('run_a', event);
  expect(await waiting()).toEqual([true, true]);
});

test('once the run has been given to someone, its next event waits for nobody', async () => {
  const nobodys = await queue(run, true);
  // What the lobby does when it is told whose game it was: the run is queued again, theirs.
  await forget(nobodys.n);
  await queue({ ...run, body: { session: 'ses_theirs' } });

  await queueBehindRun('run_a', event);

  expect(await waiting()).toEqual([false, false]);
});

test("another run's waiting doesn't hold an event back", async () => {
  await queue({ ...run, path: '/runs/run_b' }, true);
  await queueBehindRun('run_a', event);
  expect(await waiting()).toEqual([true, false]);
});

// The device's copy of a save

const at = (time: string, chapter: string) => ({
  savedAt: `2026-12-20T${time}Z`,
  data: { chapter },
});
const copy = async () => (await knownSave('moria', 'plr_ada'))?.data;

test('a save made here is kept with the call that sends it, or with neither', async () => {
  const write = {
    method: 'PUT',
    path: '/players/plr_ada/games/moria/saves/sav_1',
    body: {},
  } as const;

  await keepSave('moria', 'plr_ada', at('18:00:00', 'maze'), write);

  expect(await copy()).toEqual({ chapter: 'maze' });
  expect((await held()).map((held) => held.path)).toEqual([write.path]);
});

test('a save made here replaces the copy, also when both are from the same moment', async () => {
  await keepSave('moria', 'plr_ada', at('18:00:00', 'maze'));
  await keepSave('moria', 'plr_ada', at('18:00:00', 'tomb'));
  expect(await copy()).toEqual({ chapter: 'tomb' });

  await keepSave('moria', 'plr_ada', at('18:00:01', 'bridge'));
  expect(await copy()).toEqual({ chapter: 'bridge' });
});

test('a save made here does not replace a newer copy, just as conduit would not make it current', async () => {
  // From a computer whose clock runs ahead, say.
  await rememberSave('moria', 'plr_ada', at('19:00:00', 'balrog'));

  await keepSave('moria', 'plr_ada', at('18:00:00', 'maze'));

  expect(await copy()).toEqual({ chapter: 'balrog' });
});

test("conduit's save replaces the copy only when it is newer", async () => {
  await keepSave('moria', 'plr_ada', at('18:00:00', 'tomb'));

  await rememberSave('moria', 'plr_ada', at('17:00:00', 'maze'));
  expect(await copy()).toEqual({ chapter: 'tomb' });

  // From the same moment: conduit may not have this device's newest yet.
  await rememberSave('moria', 'plr_ada', at('18:00:00', 'maze'));
  expect(await copy()).toEqual({ chapter: 'tomb' });

  await rememberSave('moria', 'plr_ada', at('19:00:00', 'balrog'));
  expect(await copy()).toEqual({ chapter: 'balrog' });
});

test('a copy is kept for each player in each game, and one for nobody', async () => {
  await keepSave('moria', 'plr_ada', at('18:00:00', 'tomb'));
  await keepSave('moria', 'plr_bo', at('18:00:00', 'maze'));
  await keepSave('moria', undefined, at('18:00:00', 'bridge'));
  await keepSave('tic-tac-toe', 'plr_ada', at('18:00:00', 'none'));

  expect((await knownSave('moria', 'plr_ada'))?.data).toEqual({ chapter: 'tomb' });
  expect((await knownSave('moria', 'plr_bo'))?.data).toEqual({ chapter: 'maze' });
  expect((await knownSave('moria', undefined))?.data).toEqual({ chapter: 'bridge' });
  expect((await knownSave('tic-tac-toe', 'plr_ada'))?.data).toEqual({ chapter: 'none' });
  expect(await knownSave('tic-tac-toe', 'plr_bo')).toBeUndefined();
});

// Whose game was it?

const nobodysRun = {
  method: 'PUT',
  path: '/runs/run_a',
  body: {
    session: null,
    room: null,
    game: 'moria',
    version: 'v1',
    startedAt: '2026-12-20T18:00:00Z',
  },
} as const;
const nobodysEvent = (seq: number) =>
  ({ method: 'POST', path: '/runs/run_a/events', body: { events: [{ seq }] } }) as const;

test('a run given to a player is queued behind a session of theirs, with its events', async () => {
  await queue(nobodysRun, true);
  await queueBehindRun('run_a', nobodysEvent(1));
  await queue(session(9));
  await queueBehindRun('run_a', nobodysEvent(2));
  const { id } = await device();

  expect(await giveRunTo('run_a', 'plr_ada')).toBe(true);

  const writes = await held();
  expect(writes.map((write) => write.path)).toEqual([
    '/sessions/ses_9',
    expect.stringMatching(/^\/sessions\/ses_[0-9A-Za-z]{24}$/),
    '/runs/run_a',
    '/runs/run_a/events',
    '/runs/run_a/events',
  ]);
  const [, made, run, first, second] = writes;
  // A session for them on this device, from the moment the run started.
  expect(made?.body).toEqual({ device: id, player: 'plr_ada', startedAt: '2026-12-20T18:00:00Z' });
  expect(run?.body).toEqual({ ...nobodysRun.body, session: made?.path.replace('/sessions/', '') });
  expect([first?.body, second?.body]).toEqual([nobodysEvent(1).body, nobodysEvent(2).body]);
  expect(writes.some((write) => write.nobodyPlaying)).toBe(false);
});

test('each write still says when it was first written down', async () => {
  const run = await queue(nobodysRun, true);

  await giveRunTo('run_a', 'plr_ada');

  expect((await held()).find((write) => write.path === '/runs/run_a')?.queuedAt).toBe(run.queuedAt);
});

test("giving one run away leaves another nobody's run waiting", async () => {
  await queue(nobodysRun, true);
  await queue({ ...nobodysRun, path: '/runs/run_b' }, true);
  await queueBehindRun('run_b', { ...nobodysEvent(1), path: '/runs/run_b/events' });

  await giveRunTo('run_a', 'plr_ada');

  const stillWaiting = (await held()).filter((write) => write.nobodyPlaying);
  expect(stillWaiting.map((write) => write.path)).toEqual(['/runs/run_b', '/runs/run_b/events']);
});

test('a run that is not waiting cannot be given away, and nothing changes', async () => {
  await queue({ ...nobodysRun, body: { ...nobodysRun.body, session: 'ses_theirs' } });
  const before = await held();

  expect(await giveRunTo('run_a', 'plr_ada')).toBe(false);
  expect(await giveRunTo('run_never', 'plr_ada')).toBe(false);

  expect(await held()).toEqual(before);
});

test('a run can only be given away once', async () => {
  await queue(nobodysRun, true);

  expect(await giveRunTo('run_a', 'plr_ada')).toBe(true);
  expect(await giveRunTo('run_a', 'plr_bo')).toBe(false);

  const sessions = (await held()).filter((write) => write.path.startsWith('/sessions/'));
  expect(sessions.map((write) => (write.body as { player: string }).player)).toEqual(['plr_ada']);
});
