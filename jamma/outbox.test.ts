import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { pass, send, sendNow } from './outbox';
import { close, device, held, queue, queueBehindRun } from './store';

// A stand-in for conduit. Each test says how it answers; by default it takes everything.
type Request = { method: string; path: string; body: unknown };
let requests: Request[];
let conduit: (request: Request) => Response | Promise<Response>;

const taken = () => new Response(null, { status: 204 });
const error = (status: number, sentence: string, headers?: HeadersInit) =>
  Response.json({ error: sentence }, { status, ...(headers ? { headers } : {}) });
const noConnection = () => {
  throw new TypeError('Failed to fetch');
};

beforeEach(() => {
  // A browser that has never opened the arcade.
  close();
  globalThis.indexedDB = new IDBFactory();

  requests = [];
  conduit = taken;
  vi.stubGlobal('fetch', async (address: string, init: RequestInit) => {
    const request = {
      method: init.method ?? 'GET',
      path: address.replace('/api/v1', ''),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    requests.push(request);
    return conduit(request);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const session = (name: string) =>
  ({ method: 'PUT', path: `/sessions/ses_${name}`, body: { player: `plr_${name}` } }) as const;
const paths = async () => (await held()).map((write) => write.path);
const sent = () => requests.map((request) => `${request.method} ${request.path}`);

test('it joins, then sends each write in order, and forgets each one conduit takes', async () => {
  await queue(session('a'));
  await queue(session('b'));

  expect(await pass()).toEqual({ finished: true });

  const { id } = await device();
  expect(sent()).toEqual([`PUT /devices/${id}`, 'PUT /sessions/ses_a', 'PUT /sessions/ses_b']);
  expect(requests[1]?.body).toEqual({ player: 'plr_a' });
  expect(await paths()).toEqual([]);
});

test('a write is still held while conduit is answering, and forgotten only after', async () => {
  await queue(session('a'));
  let heldWhileAnswering: string[] = [];
  conduit = async (request) => {
    if (request.path.startsWith('/sessions/')) heldWhileAnswering = await paths();
    return taken();
  };

  await pass();

  expect(heldWhileAnswering).toEqual(['/sessions/ses_a']);
  expect(await paths()).toEqual([]);
});

test('with no connection everything stays, and nothing jumps the queue', async () => {
  await queue(session('a'));
  await queue(session('b'));
  conduit = noConnection;

  expect(await pass()).toEqual({ finished: false });

  expect(await paths()).toEqual(['/sessions/ses_a', '/sessions/ses_b']);
  expect((await held()).some((write) => write.refused)).toBe(false);
});

test('when the first write gets no answer, the ones behind it are not tried', async () => {
  await queue(session('a'));
  await queue(session('b'));
  conduit = (request) => (request.path === '/sessions/ses_a' ? noConnection() : taken());

  await pass();

  expect(sent()).not.toContain('PUT /sessions/ses_b');
});

test('a server error keeps the write, unmarked, for the next pass', async () => {
  await queue(session('a'));
  conduit = (request) =>
    request.path.startsWith('/sessions/') ? error(503, 'Try again soon') : taken();

  expect(await pass()).toEqual({ finished: false });
  expect((await held())[0]?.refused).toBeUndefined();

  conduit = taken;
  expect(await pass()).toEqual({ finished: true });
  expect(await paths()).toEqual([]);
});

test.each([
  [422, 'startedAt must be a time like 2026-12-17T18:30:00Z'],
  [404, 'No such player, or it belongs to another group'],
  [413, 'A save can be 64 KB at most'],
])(
  'a write conduit refuses with %i is kept with its reason, and the next still goes',
  async (status, reason) => {
    await queue(session('bad'));
    await queue(session('good'));
    conduit = (request) => (request.path === '/sessions/ses_bad' ? error(status, reason) : taken());

    expect(await pass()).toEqual({ finished: true });

    const writes = await held();
    expect(writes.map((write) => write.path)).toEqual(['/sessions/ses_bad']);
    expect(writes[0]?.refused).toMatchObject({ status, reason });
    expect(sent()).toContain('PUT /sessions/ses_good');
  },
);

test('a refused write is never sent again', async () => {
  await queue(session('bad'));
  conduit = (request) =>
    request.path.startsWith('/sessions/') ? error(422, 'Not a session') : taken();
  await pass();
  requests = [];

  expect(await pass()).toEqual({ finished: true });

  expect(sent()).toEqual([]);
  expect(await paths()).toEqual(['/sessions/ses_bad']);
});

test('when the cookie has run out, it joins again with the same id and tries once more', async () => {
  await queue(session('a'));
  await pass();
  await queue(session('b'));
  requests = [];

  let cookie = false;
  conduit = (request) => {
    if (request.path.startsWith('/devices/')) {
      cookie = true;
      return taken();
    }
    return cookie ? taken() : error(401, "This device hasn't joined the arcade");
  };

  expect(await pass()).toEqual({ finished: true });

  const { id } = await device();
  expect(sent()).toEqual(['PUT /sessions/ses_b', `PUT /devices/${id}`, 'PUT /sessions/ses_b']);
  expect(await paths()).toEqual([]);
});

test('a 401 that is about who is playing does not make the device join again', async () => {
  await queue(session('a'));
  conduit = (request) =>
    request.path.startsWith('/sessions/')
      ? error(401, 'Nobody is playing on this device')
      : taken();

  expect(await pass()).toEqual({ finished: false });

  expect(sent().filter((line) => line.startsWith('PUT /devices/'))).toHaveLength(1);
  expect((await held())[0]?.refused).toBeUndefined();
});

test('a join that fails never marks the write as refused', async () => {
  await queue(session('a'));
  conduit = (request) =>
    request.path.startsWith('/devices/') ? error(422, 'Not a device id') : taken();

  expect(await pass()).toEqual({ finished: false });

  expect(sent()).not.toContain('PUT /sessions/ses_a');
  expect((await held())[0]?.refused).toBeUndefined();
});

test('when conduit says how long to wait, the outcome carries it', async () => {
  await queue(session('a'));
  conduit = (request) =>
    request.path.startsWith('/sessions/')
      ? error(429, 'Too many tries', { 'Retry-After': '7' })
      : taken();

  expect(await pass()).toEqual({ finished: false, waitMs: 7000 });
  expect(await paths()).toEqual(['/sessions/ses_a']);
});

// A run's events

const run = (name: string) =>
  ({ method: 'PUT', path: `/runs/run_${name}`, body: { game: 'test-game' } }) as const;
const event = (name: string, seq: number, more: Record<string, unknown> = {}) =>
  ({
    method: 'POST',
    path: `/runs/run_${name}/events`,
    body: { events: [{ id: `evt_${name}${seq}`, seq, ...more }] },
  }) as const;
const takenEvents = (request: Request) =>
  request.path.endsWith('/events')
    ? Response.json({
        accepted: (request.body as { events: unknown[] }).events.length,
        setAside: [],
      })
    : taken();
const seqsSent = () =>
  requests
    .filter((request) => request.path.endsWith('/events'))
    .map((request) => (request.body as { events: { seq: number }[] }).events.map((e) => e.seq));

test("a run's events go out together in one call, after the run, in the order recorded", async () => {
  conduit = takenEvents;
  await queue(run('a'));
  await queue(event('a', 1));
  await queue(event('a', 2));
  await queue(event('a', 3));

  expect(await pass()).toEqual({ finished: true });

  expect(sent().slice(1)).toEqual(['PUT /runs/run_a', 'POST /runs/run_a/events']);
  expect(seqsSent()).toEqual([[1, 2, 3]]);
  expect(await paths()).toEqual([]);
});

test('more than a hundred events take more than one call', async () => {
  conduit = takenEvents;
  for (let seq = 1; seq <= 230; seq++) await queue(event('a', seq));

  expect(await pass()).toEqual({ finished: true });

  expect(seqsSent().map((seqs) => seqs.length)).toEqual([100, 100, 30]);
  expect(seqsSent().flat()).toEqual(Array.from({ length: 230 }, (_, i) => i + 1));
  expect(await paths()).toEqual([]);
});

test('one call stays under the size conduit takes', async () => {
  conduit = takenEvents;
  const big = 'x'.repeat(400_000);
  for (let seq = 1; seq <= 3; seq++) await queue(event('a', seq, { big }));

  await pass();

  expect(seqsSent()).toEqual([[1, 2], [3]]);
});

test('an event too big by itself is still sent, for conduit to judge', async () => {
  await queue(event('a', 1, { big: 'x'.repeat(1_000_000) }));
  await queue(event('a', 2));
  conduit = (request) =>
    JSON.stringify(request.body ?? null).length > 1_000_000
      ? error(413, 'Too big')
      : takenEvents(request);

  expect(await pass()).toEqual({ finished: true });

  expect(seqsSent()).toEqual([[1], [2]]);
  const kept = await held();
  expect(kept).toHaveLength(1);
  expect(kept[0]?.refused).toMatchObject({ status: 413, reason: 'Too big' });
});

test('the events of two runs each go to their own run', async () => {
  conduit = takenEvents;
  await queue(event('a', 1));
  await queue(event('b', 1));
  await queue(event('a', 2));
  await queue(event('b', 2));

  await pass();

  expect(sent().slice(1)).toEqual(['POST /runs/run_a/events', 'POST /runs/run_b/events']);
  expect(seqsSent()).toEqual([
    [1, 2],
    [1, 2],
  ]);
});

test('events conduit set aside are forgotten with the rest: it has kept every one', async () => {
  await queue(event('a', 1));
  await queue(event('a', 2));
  conduit = (request) =>
    request.path.endsWith('/events')
      ? Response.json({ accepted: 1, setAside: [{ id: 'evt_a2', reason: 'seq 2 is taken' }] })
      : taken();

  expect(await pass()).toEqual({ finished: true });

  expect(await paths()).toEqual([]);
});

test('events conduit refuses are each kept, with its reason', async () => {
  await queue(event('gone', 1));
  await queue(event('gone', 2));
  await queue(session('after'));
  conduit = (request) =>
    request.path.endsWith('/events')
      ? error(404, 'No such run, or it belongs to another group')
      : taken();

  expect(await pass()).toEqual({ finished: true });

  const kept = await held();
  expect(kept.map((write) => write.path)).toEqual([
    '/runs/run_gone/events',
    '/runs/run_gone/events',
  ]);
  for (const write of kept) expect(write.refused).toMatchObject({ status: 404 });
  expect(sent()).toContain('PUT /sessions/ses_after');
});

test('with no connection the events all stay, unmarked', async () => {
  await queue(event('a', 1));
  await queue(event('a', 2));
  conduit = noConnection;

  expect(await pass()).toEqual({ finished: false });

  expect(await paths()).toEqual(['/runs/run_a/events', '/runs/run_a/events']);
  expect((await held()).some((write) => write.refused)).toBe(false);
});

test('a run recorded with nobody playing is left where it is, with its events', async () => {
  conduit = takenEvents;
  await queue(run('nobodys'), true);
  await queueBehindRun('run_nobodys', event('nobodys', 1));
  await queue(session('someone'));

  expect(await pass()).toEqual({ finished: true });

  expect(sent().slice(1)).toEqual(['PUT /sessions/ses_someone']);
  expect(await paths()).toEqual(['/runs/run_nobodys', '/runs/run_nobodys/events']);
  expect((await held()).some((write) => write.refused)).toBe(false);
});

// `send` and `sendNow` keep their own clock, so these let the pass under way finish, then
// move the clock by hand.
const settle = async () => {
  for (let turn = 0; turn < 50; turn++) await vi.advanceTimersByTimeAsync(0);
};

test('after a failure it tries again by itself, and a new write does not hurry it', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await queue(session('a'));
  conduit = noConnection;

  send();
  await settle();
  const triesAfterFirst = requests.length;
  expect(triesAfterFirst).toBeGreaterThan(0);

  // More play with no connection: each write asks to be sent.
  await queue(session('b'));
  send();
  send();
  await settle();
  expect(requests.length).toBe(triesAfterFirst);

  conduit = taken;
  await vi.advanceTimersByTimeAsync(5_000);
  await settle();
  expect(await paths()).toEqual([]);
});

test('when the connection comes back it goes at once, without waiting its turn', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await queue(session('a'));
  conduit = noConnection;
  send();
  await settle();

  conduit = taken;
  sendNow();
  await settle();

  expect(await paths()).toEqual([]);
});
