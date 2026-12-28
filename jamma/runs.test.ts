import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// Each test is a game's page that has just loaded jamma, in a browser that has never opened
// the arcade. The game is at /play/test-game/, unless the test says otherwise.
let runs: typeof import('./runs');
let points: typeof import('./points');
let playing: typeof import('./playing');
let store: typeof import('./store');
let view: typeof import('./view');

// The card draws on a page, which a unit test doesn't have. This stands in for it, and
// keeps what it was asked to show.
let cards: { item: { id: string }; avatar?: unknown }[];

async function openPage(address = '/play/test-game/'): Promise<void> {
  vi.stubGlobal('location', { pathname: address });
  vi.resetModules();
  cards = [];
  vi.doMock('./card', () => ({ unlocked: (shown: (typeof cards)[number]) => cards.push(shown) }));
  store = await import('./store');
  playing = await import('./playing');
  view = await import('./view');
  points = await import('./points');
  runs = await import('./runs');
}

const ada = { id: 'plr_ada', nickname: 'Ada', avatar: {}, timeZone: 'UTC' };

// A stand-in for conduit that answers the way the real one was seen to.
type Request = { method: string; path: string; body: unknown };
let requests: Request[];
let conduit: (request: Request) => Response | Promise<Response>;

const realConduit = (request: Request): Response => {
  if (request.method === 'GET' && request.path === '/players') {
    return Response.json({ players: [ada] });
  }
  if (request.method === 'PUT' && request.path === '/profile') return Response.json(ada);
  if (request.method === 'POST' && request.path.endsWith('/events')) {
    const { events } = request.body as { events: unknown[] };
    return Response.json({ accepted: events.length, setAside: [] });
  }
  return new Response(null, { status: 204 });
};

const START = Date.parse('2026-12-20T18:00:00Z');

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  requests = [];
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
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'], now: START });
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

type Event = Record<string, unknown> & { seq: number; type: string };
const sentRun = () => requests.find((r) => r.method === 'PUT' && r.path.startsWith('/runs/'));
const sentEvents = () =>
  requests
    .filter((r) => r.method === 'POST' && r.path.endsWith('/events'))
    .flatMap((r) => (r.body as { events: Event[] }).events);
const sent = () => requests.map((request) => `${request.method} ${request.path}`);
// What was played, without the points jamma pays for it. Most tests are about the first.
const played = () => sentEvents().filter((event) => event.type !== 'points');
const paid = () =>
  sentEvents()
    .filter((event) => event.type === 'points')
    .map((event) => [event.points, event.for]);

test('a run is recorded in the session of whoever is playing, behind that session', async () => {
  await playing.pick(ada.id);
  const session = (await store.playing())?.session;

  runs.startRun({ version: 'v1.0.1' });
  await settle();

  const run = sentRun();
  expect(run?.path).toMatch(/^\/runs\/run_[0-9A-Za-z]{24}$/);
  expect(run?.body).toEqual({
    session,
    room: null,
    game: 'test-game',
    version: 'v1.0.1',
    startedAt: '2026-12-20T18:00:00.000Z',
  });
  expect(sent().indexOf(`PUT /sessions/${session}`)).toBeLessThan(
    sent().indexOf(`PUT ${run?.path}`),
  );
  expect(await store.held()).toEqual([]);
});

test('a version left out or blank is sent as "unknown", so the run still counts', async () => {
  await playing.pick(ada.id);

  runs.startRun();
  runs.startRun({ version: '  ' });
  await settle();

  const versions = requests
    .filter((r) => r.method === 'PUT' && r.path.startsWith('/runs/'))
    .map((r) => (r.body as { version: string }).version);
  expect(versions).toEqual(['unknown', 'unknown']);
});

test('events are numbered from 1, stamped with the time, and carry what the contract lists', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun({ version: 'v1' });

  run.level('maze', 'started');
  await vi.advanceTimersByTimeAsync(1_000);
  const question = run.ask({
    skill: 'math.multiply',
    question: '7 × 8',
    choices: ['54', '56', '63', '48'],
    correct: '56',
  });
  await vi.advanceTimersByTimeAsync(4_210);
  question.pick('54');
  run.finish({ outcome: 'won', score: 1200, stats: { goblins: 12 } });
  await settle();

  const events = sentEvents();
  expect(events.map((event) => event.seq)).toEqual([1, 2, 3, 4]);
  expect(events[0]).toEqual({
    id: expect.stringMatching(/^evt_[0-9A-Za-z]{24}$/),
    seq: 1,
    at: '2026-12-20T18:00:00.000Z',
    type: 'level',
    level: 'maze',
    outcome: 'started',
  });
  expect(events[1]).toEqual({
    id: expect.stringMatching(/^evt_[0-9A-Za-z]{24}$/),
    seq: 2,
    at: '2026-12-20T18:00:05.210Z',
    type: 'answer',
    skill: 'math.multiply',
    question: '7 × 8',
    choices: ['54', '56', '63', '48'],
    correct: '56',
    picked: '54',
    attempt: 1,
    ms: 4210,
  });
  // The win pays, and its points go in just before the finish.
  expect(events[2]).toEqual({
    id: expect.stringMatching(/^evt_[0-9A-Za-z]{24}$/),
    seq: 3,
    at: '2026-12-20T18:00:05.210Z',
    type: 'points',
    points: 5,
    for: 'Won',
  });
  expect(events[3]).toEqual({
    id: expect.stringMatching(/^evt_[0-9A-Za-z]{24}$/),
    seq: 4,
    at: '2026-12-20T18:00:05.210Z',
    type: 'finish',
    outcome: 'won',
    score: 1200,
    stats: { goblins: 12 },
  });
  expect(new Set(events.map((event) => event.id)).size).toBe(4);
  expect(await store.held()).toEqual([]);
});

test('a finish with no score and no stats sends neither', async () => {
  await playing.pick(ada.id);
  runs.startRun().finish({ outcome: 'tied' });
  await settle();

  expect(Object.keys(sentEvents()[0] ?? {}).sort()).toEqual(['at', 'id', 'outcome', 'seq', 'type']);
});

test('each event is on the device before it is sent, and gone only once conduit has it', async () => {
  await playing.pick(ada.id);
  await settle();
  let heldWhileAnswering: string[] = [];
  conduit = async (request) => {
    if (request.path.endsWith('/events')) {
      heldWhileAnswering = (await store.held()).map((write) => write.path);
    }
    return realConduit(request);
  };

  runs.startRun().level('maze', 'started');
  await settle();

  expect(heldWhileAnswering).toEqual([expect.stringMatching(/^\/runs\/run_.*\/events$/)]);
  expect(await store.held()).toEqual([]);
});

test('with no connection everything is kept in order, and arrives once it is back', async () => {
  await playing.pick(ada.id);
  await settle();
  conduit = () => {
    throw new TypeError('Failed to fetch');
  };

  const run = runs.startRun();
  run.level('maze', 'started');
  run.level('maze', 'passed');
  run.finish({ outcome: 'lost' });
  await settle();
  expect((await store.held()).map((write) => write.method)).toEqual([
    'PUT',
    'POST',
    'POST',
    'POST',
  ]);

  conduit = realConduit;
  requests = [];
  (await import('./outbox')).sendNow();
  await settle();

  expect(sent()).toEqual([
    expect.stringMatching(/^PUT \/runs\/run_/),
    expect.stringMatching(/^POST \/runs\/run_.*\/events$/),
  ]);
  expect(sentEvents().map((event) => event.type)).toEqual(['level', 'level', 'finish']);
  expect(await store.held()).toEqual([]);
});

test('a burst of events is written down together, each without waiting for the one before', async () => {
  await playing.pick(ada.id);
  await settle();
  conduit = () => {
    throw new TypeError('Failed to fetch');
  };
  const run = runs.startRun();
  await settle();

  // What the last moment of a game looks like: the answer, the level and the finish at once.
  run.ask({ question: '7 × 8', correct: '56' }).pick('56');
  run.level('maze', 'passed');
  run.finish({ outcome: 'lost' });
  // One turn of the store, however many events there are: not one turn for each.
  for (let turn = 0; turn < 6; turn++) await new Promise((resolve) => setImmediate(resolve));

  const types = (await store.held())
    .filter((write) => write.method === 'POST')
    .map((write) => (write.body as { events: Event[] }).events[0]?.type);
  expect(types).toEqual(['answer', 'points', 'level', 'finish']);
});

// Answers

test("an answer's time leaves out the time the page was hidden", async () => {
  let changed = () => {};
  const page = {
    visibilityState: 'visible',
    addEventListener: (_kind: string, listener: () => void) => {
      changed = listener;
    },
  };
  view.watchView(page as unknown as Document);
  await playing.pick(ada.id);
  const question = runs.startRun().ask({ question: '7 × 8', correct: '56' });

  await vi.advanceTimersByTimeAsync(3_000);
  page.visibilityState = 'hidden';
  changed();
  await vi.advanceTimersByTimeAsync(60_000);
  page.visibilityState = 'visible';
  changed();
  await vi.advanceTimersByTimeAsync(1_210);
  question.pick('56');
  await settle();

  expect(sentEvents()[0]).toMatchObject({ picked: '56', ms: 4210 });
});

test('each pick is one more try, timed from when the question was shown', async () => {
  await playing.pick(ada.id);
  const question = runs.startRun().ask({ question: '7 × 8', correct: '56' });

  await vi.advanceTimersByTimeAsync(2_000);
  question.pick('54');
  await vi.advanceTimersByTimeAsync(1_500);
  question.pick('63');
  await vi.advanceTimersByTimeAsync(500);
  question.pick('56');
  await settle();

  expect(played().map(({ picked, attempt, ms }) => ({ picked, attempt, ms }))).toEqual([
    { picked: '54', attempt: 1, ms: 2000 },
    { picked: '63', attempt: 2, ms: 3500 },
    { picked: '56', attempt: 3, ms: 4000 },
  ]);
});

test('once they have it right the question is over, and another click is not another try', async () => {
  await playing.pick(ada.id);
  const question = runs.startRun().ask({ question: '7 × 8', correct: '56' });

  question.pick('56');
  question.pick('56');
  question.pick('54');
  question.timeUp();
  await settle();

  expect(played().map((event) => event.picked)).toEqual(['56']);
});

test('running out of time is an answer with nothing picked, and ends the question', async () => {
  await playing.pick(ada.id);
  const question = runs.startRun().ask({ question: '7 × 8', correct: '56' });

  question.pick('54');
  await vi.advanceTimersByTimeAsync(10_000);
  question.timeUp();
  question.pick('56');
  await settle();

  expect(sentEvents().map(({ picked, attempt, ms }) => ({ picked, attempt, ms }))).toEqual([
    { picked: '54', attempt: 1, ms: 0 },
    { picked: null, attempt: 2, ms: 10000 },
  ]);
});

test('two questions each count their own tries and time', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun();

  const first = run.ask({ question: '2 + 2', correct: '4' });
  first.pick('5');
  await vi.advanceTimersByTimeAsync(1_000);
  const second = run.ask({ question: '3 + 3', correct: '6' });
  await vi.advanceTimersByTimeAsync(700);
  second.pick('6');
  first.pick('4');
  await settle();

  expect(played().map(({ question, attempt, ms }) => ({ question, attempt, ms }))).toEqual([
    { question: '2 + 2', attempt: 1, ms: 0 },
    { question: '3 + 3', attempt: 1, ms: 700 },
    { question: '2 + 2', attempt: 2, ms: 1700 },
  ]);
});

// The end of a run

test('finish is the last event: nothing called on the run afterwards is recorded', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun();
  const question = run.ask({ question: '7 × 8', correct: '56' });

  run.finish({ outcome: 'lost' });
  question.pick('56');
  run.level('maze', 'passed');
  run.ask({ question: 'late' }).pick('x');
  run.finish({ outcome: 'won' });
  await settle();

  expect(sentEvents().map((event) => [event.seq, event.type, event.outcome])).toEqual([
    [1, 'finish', 'lost'],
  ]);
});

test('two runs on one page each number their own events', async () => {
  await playing.pick(ada.id);
  const one = runs.startRun();
  const other = runs.startRun();

  one.level('a', 'started');
  other.level('b', 'started');
  one.finish({ outcome: 'tied' });
  other.finish({ outcome: 'lost' });
  await settle();

  const byRun = new Map<string, number[]>();
  for (const request of requests.filter((r) => r.path.endsWith('/events'))) {
    const seqs = (request.body as { events: Event[] }).events.map((event) => event.seq);
    byRun.set(request.path, [...(byRun.get(request.path) ?? []), ...seqs]);
  }
  expect([...byRun.values()]).toEqual([
    [1, 2],
    [1, 2],
  ]);
});

// Nobody playing

test('with nobody playing, the run and its events wait on the device and are not sent', async () => {
  const run = runs.startRun({ version: 'v1' });
  run.level('maze', 'started');
  run.finish({ outcome: 'lost' });
  await settle();

  expect(sent().filter((line) => line.includes('/runs/'))).toEqual([]);
  const held = await store.held();
  expect(held.map((write) => [write.method, write.nobodyPlaying])).toEqual([
    ['PUT', true],
    ['POST', true],
    ['POST', true],
  ]);
  expect(held[0]?.body).toMatchObject({ session: null, game: 'test-game', version: 'v1' });
});

test('a session that has gone quiet is nobody playing', async () => {
  await playing.pick(ada.id);
  await vi.advanceTimersByTimeAsync(31 * 60_000);
  await settle();
  requests = [];

  runs.startRun();
  await settle();

  expect(sentRun()).toBeUndefined();
  expect((await store.held()).map((write) => write.nobodyPlaying)).toEqual([true]);
});

test('a pick still under way counts: the run is theirs', async () => {
  playing.pick(ada.id);
  runs.startRun().finish({ outcome: 'won' });
  await settle();

  const session = (await store.playing())?.session;
  expect(session).toBeDefined();
  expect(sentRun()?.body).toMatchObject({ session });
  expect(await store.held()).toEqual([]);
});

// When things go wrong

test('a page that is not a game records nothing', async () => {
  await openPage('/');
  await playing.pick(ada.id);
  await settle();
  requests = [];

  const run = runs.startRun({ version: 'v1' });
  run.level('maze', 'started');
  run.ask({ question: '7 × 8' }).pick('56');
  run.finish({ outcome: 'won' });
  await settle();

  expect(sent()).toEqual([]);
  expect(await store.held()).toEqual([]);
});

test('what JSON cannot carry is left out of the event, not the event out of the run', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun();

  run.finish({ outcome: 'lost', stats: { goblins: 12, oops: (() => {}) as unknown as number } });
  await settle();

  expect(sentEvents()).toEqual([expect.objectContaining({ seq: 1, stats: { goblins: 12 } })]);
});

test('an event is taken down as it was when the game called, whatever the game does next', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun();
  const choices = ['54', '56', '63', '48'];
  const stats = { goblins: 12 };

  const question = run.ask({ question: '7 × 8', choices, correct: '56' });
  question.pick('56');
  choices.reverse();
  run.finish({ outcome: 'lost', stats });
  stats.goblins = 0;
  await settle();

  expect(played().map((event) => event.choices ?? event.stats)).toEqual([
    ['54', '56', '63', '48'],
    { goblins: 12 },
  ]);
});

test('a finish that cannot be written down still ends the run', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun();
  const loop: Record<string, unknown> = {};
  loop.self = loop;

  run.finish({ outcome: 'lost', stats: loop as Record<string, number> });
  run.level('maze', 'passed');
  await settle();

  expect(sentEvents()).toEqual([]);
});

test('an event that cannot be written down leaves a gap in the numbers, and the rest still go', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun();
  const loop: Record<string, unknown> = {};
  loop.self = loop;

  run.level('maze', 'started');
  run.level(loop as unknown as string, 'passed');
  run.finish({ outcome: 'lost' });
  await settle();

  expect(sentEvents().map((event) => event.seq)).toEqual([1, 3]);
});

test('no call throws, even when the store cannot be opened', async () => {
  vi.stubGlobal('indexedDB', {
    open: () => {
      throw new Error('IndexedDB is not allowed here');
    },
  });
  await openPage();

  const run = runs.startRun({ version: 'v1' });
  run.level('maze', 'started');
  const question = run.ask({ question: '7 × 8', correct: '56' });
  question.pick('54');
  question.timeUp();
  run.finish({ outcome: 'lost' });
  await settle();

  expect(sent()).toEqual([]);
});

test('an award is recorded as an event that carries its item', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun({ version: 'v1' });

  run.level('maze', 'started');
  run.award('head.party-hat');
  run.finish({ outcome: 'completed' });
  await settle();

  expect(sentEvents().map(({ seq, type, item }) => ({ seq, type, item }))).toEqual([
    { seq: 1, type: 'level', item: undefined },
    { seq: 2, type: 'award', item: 'head.party-hat' },
    { seq: 3, type: 'finish', item: undefined },
  ]);
});

test('an award made after the finish is lost, as the contract warns', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun({ version: 'v1' });

  run.finish({ outcome: 'completed' });
  run.award('head.party-hat');
  await settle();

  expect(sentEvents().map((event) => event.type)).toEqual(['finish']);
  expect(cards).toEqual([]);
});

test('the card shows the first time a player gets an item, wearing it, and not again', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun({ version: 'v1' });

  run.award('head.party-hat');
  await settle();
  run.award('head.party-hat');
  await settle();

  expect(cards.map((card) => card.item.id)).toEqual(['head.party-hat']);
  expect(cards[0]?.avatar).toEqual(ada.avatar);
  // Both are recorded all the same.
  expect(sentEvents().filter((event) => event.type === 'award')).toHaveLength(2);
  expect(await store.knownItems(ada.id)).toEqual(['head.party-hat']);
});

test('a device that already knows the player has the item shows no card', async () => {
  await store.rememberItems(ada.id, ['head.party-hat']);
  await playing.pick(ada.id);

  runs.startRun({ version: 'v1' }).award('head.party-hat');
  await settle();

  expect(cards).toEqual([]);
});

test('a free item, and one the list doesn’t have, are recorded and shown no card', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun({ version: 'v1' });

  run.award('top.tee');
  run.award('tail.fox');
  await settle();

  expect(sentEvents().map((event) => event.item)).toEqual(['top.tee', 'tail.fox']);
  expect(cards).toEqual([]);
});

test('with nobody picked the award waits in the held run, and no card shows', async () => {
  const run = runs.startRun({ version: 'v1' });

  run.award('head.party-hat');
  await settle();

  expect(cards).toEqual([]);
  expect(sentEvents()).toEqual([]);
  const waiting = (await store.held()).filter((write) => write.path.endsWith('/events'));
  expect(waiting).toHaveLength(1);
});

// Points

test('a right answer pays 2 on the first try and 1 on a later one, straight after the answer', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun();

  run.ask({ question: '2 + 2', correct: '4' }).pick('4');
  const second = run.ask({ question: '7 × 8', correct: '56' });
  second.pick('54');
  second.pick('56');
  await settle();

  expect(sentEvents().map(({ seq, type }) => [seq, type])).toEqual([
    [1, 'answer'],
    [2, 'points'],
    [3, 'answer'],
    [4, 'answer'],
    [5, 'points'],
  ]);
  expect(paid()).toEqual([
    [2, 'Right first time'],
    [1, 'Right in the end'],
  ]);
});

test('a wrong answer, running out of time, and a question with no right answer pay nothing', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun();

  run.ask({ question: '7 × 8', correct: '56' }).pick('54');
  run.ask({ question: '7 × 8', correct: '56' }).timeUp();
  run.ask({ question: 'Which do you like best?' }).pick('cats');
  await settle();

  expect(paid()).toEqual([]);
});

test('a win pays 5, and losing, tying or just finishing pays nothing', async () => {
  await playing.pick(ada.id);

  for (const outcome of ['lost', 'tied', 'completed', 'won'] as const) {
    runs.startRun().finish({ outcome });
    await settle();
  }

  expect(paid()).toEqual([[5, 'Won']]);
});

test('a win pays for the first three of a player’s day in a game, and again the next day', async () => {
  await playing.pick(ada.id);
  const win = async () => {
    runs.startRun().finish({ outcome: 'won' });
    await settle();
  };

  for (let game = 0; game < 5; game += 1) await win();
  expect(paid()).toHaveLength(3);
  // Every one of the five is still a finished, won run.
  expect(played().map((event) => event.outcome)).toEqual(Array(5).fill('won'));

  // Tomorrow, with the same session kept going by a key press now and then.
  await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
  await playing.pick(ada.id);
  await win();
  expect(paid()).toHaveLength(4);
});

test('the three wins are each game’s own, and each player’s', async () => {
  await playing.pick(ada.id);
  for (let game = 0; game < 4; game += 1) {
    runs.startRun().finish({ outcome: 'won' });
    await settle();
  }
  expect(paid()).toHaveLength(3);

  await openPage('/play/another-game/');
  runs.startRun().finish({ outcome: 'won' });
  await settle();
  expect(paid()).toHaveLength(4);
});

test('a fast right answer on the first try pays more, by the seconds that were left', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun();

  const question = run.ask({ question: '7 × 8', correct: '56', seconds: 9 });
  await vi.advanceTimersByTimeAsync(2_000);
  question.pick('56');
  await settle();

  expect(sentEvents().map(({ seq, type }) => [seq, type])).toEqual([
    [1, 'answer'],
    [2, 'points'],
    [3, 'points'],
  ]);
  expect(paid()).toEqual([
    [2, 'Right first time'],
    [1, 'Fast answer'],
  ]);
  expect(sentEvents()[0]).toMatchObject({ seconds: 9, ms: 2000 });
});

test('a slow answer, a later try, and a question with no time pay no bonus', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun();

  const slow = run.ask({ question: '7 × 8', correct: '56', seconds: 9 });
  await vi.advanceTimersByTimeAsync(6_000);
  slow.pick('56');
  const second = run.ask({ question: '6 × 7', correct: '42', seconds: 9 });
  second.pick('40');
  second.pick('42');
  run.ask({ question: '2 + 2', correct: '4' }).pick('4');
  for (const not of [0, -5, Number.NaN, '9' as unknown as number]) {
    run.ask({ question: '1 + 1', correct: '2', seconds: not }).pick('2');
  }
  await settle();

  expect(paid().map(([, why]) => why)).not.toContain('Fast answer');
  // Three answers were given a time: the slow one, and both tries at the second.
  expect(played().filter((event) => 'seconds' in event)).toHaveLength(3);
});

test('what a grown-up set is what a right answer and a win pay', async () => {
  points.hear({ 'points.first-try': 4, 'points.later-try': 3, 'points.win': 20 });
  await playing.pick(ada.id);
  const run = runs.startRun();

  run.ask({ question: '2 + 2', correct: '4' }).pick('4');
  const second = run.ask({ question: '7 × 8', correct: '56' });
  second.pick('54');
  second.pick('56');
  run.finish({ outcome: 'won' });
  await settle();

  expect(paid()).toEqual([
    [4, 'Right first time'],
    [3, 'Right in the end'],
    [20, 'Won'],
  ]);
});

test('what is set to pay nothing records no points at all', async () => {
  points.hear({ 'points.first-try': 0, 'points.win': 0 });
  await playing.pick(ada.id);
  const run = runs.startRun();

  run.ask({ question: '2 + 2', correct: '4' }).pick('4');
  run.finish({ outcome: 'won' });
  await settle();

  expect(sentEvents().map(({ seq, type }) => [seq, type])).toEqual([
    [1, 'answer'],
    [2, 'finish'],
  ]);
});

test('a grown-up sets how many wins a day are paid for', async () => {
  points.hear({ 'points.wins-a-day': 1 });
  await playing.pick(ada.id);

  for (let game = 0; game < 3; game += 1) {
    runs.startRun().finish({ outcome: 'won' });
    await settle();
  }

  expect(paid()).toEqual([[5, 'Won']]);
  expect(played().map((event) => event.outcome)).toEqual(Array(3).fill('won'));
});

test('a game’s bonus is recorded with what it was for, and only if it is 1 to 100', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun();

  run.points(10, 'Found a secret door');
  run.points(100);
  for (const not of [0, -5, 101, 2.5, Number.NaN, '10' as unknown as number]) run.points(not);
  await settle();

  expect(paid()).toEqual([
    [10, 'Found a secret door'],
    [100, undefined],
  ]);
});

test('points asked for after the finish are not recorded', async () => {
  await playing.pick(ada.id);
  const run = runs.startRun();

  run.finish({ outcome: 'completed' });
  run.points(10, 'Too late');
  await settle();

  expect(paid()).toEqual([]);
});

test('with nobody picked the points wait in the held run, for whoever it is given to', async () => {
  const run = runs.startRun();
  run.ask({ question: '2 + 2', correct: '4' }).pick('4');
  run.finish({ outcome: 'won' });
  await settle();

  expect(sentEvents()).toEqual([]);
  const types = (await store.held())
    .filter((write) => write.method === 'POST')
    .map((write) => (write.body as { events: Event[] }).events[0]?.type);
  expect(types).toEqual(['answer', 'points', 'points', 'finish']);
});
