import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

let settings: typeof import('./settings');
let store: typeof import('./store');

type Asked = { method: string; address: string };
let asked: Asked[];
let conduit: (path: string) => Response | Promise<Response>;
let arcadeJson: () => Response | Promise<Response>;

const speed = {
  key: 'speed.divide',
  name: 'Dividing: how fast the stars fall',
  choices: ['slow', 'normal', 'fast'],
  default: 'normal',
};
const questions = { key: 'questions', name: 'Questions in a round', min: 5, max: 20, default: 10 };

async function openPage(address = '/play/test-game/'): Promise<void> {
  vi.stubGlobal('location', { pathname: address });
  vi.resetModules();
  store = await import('./store');
  settings = await import('./settings');
}

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  asked = [];
  conduit = () => Response.json({ settings: {} });
  arcadeJson = () => Response.json({ title: 'Test game', settings: [speed, questions] });
  vi.stubGlobal('fetch', async (address: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    if (!address.startsWith('/api/v1')) {
      asked.push({ method, address });
      return arcadeJson();
    }
    const path = address.replace('/api/v1', '');
    if (method === 'PUT' && path.startsWith('/devices/'))
      return new Response(null, { status: 204 });
    asked.push({ method, address: path });
    return conduit(path);
  });
  await openPage();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('a choice takes one of its words, and a number a whole number in its range', () => {
  expect(['slow', 'normal', 'fast'].map((value) => settings.fits(speed, value))).toEqual([
    true,
    true,
    true,
  ]);
  for (const not of ['quick', '', 'FAST', 2, null, undefined]) {
    expect(settings.fits(speed, not)).toBe(false);
  }

  expect([5, 10, 20].map((value) => settings.fits(questions, value))).toEqual([true, true, true]);
  for (const not of [4, 21, 7.5, '10', Number.NaN, null, undefined, true]) {
    expect(settings.fits(questions, not)).toBe(false);
  }
});

const tables = {
  key: 'tables',
  name: 'Which times tables',
  choices: ['2', '5', '10'],
  several: true,
  default: ['2', '5'],
};

test('an arcade.json’s settings are read as the contract shapes them', () => {
  expect(settings.declared([speed, questions, tables])).toEqual([speed, questions, tables]);
});

test('several of a set takes any of its words, each once, and never none', () => {
  const several = settings.declared([tables])[0];
  if (!several) throw new Error('the setting was not read');

  for (const fine of [['2'], ['2', '5', '10'], ['10', '2']]) {
    expect(settings.fits(several, fine)).toBe(true);
  }
  for (const not of [[], ['2', '2'], ['3'], '2', 2, null, undefined]) {
    expect(settings.fits(several, not)).toBe(false);
  }
});

test('several of a set are kept as one text with commas, and read back as a list', () => {
  const several = settings.declared([tables])[0];
  if (!several) throw new Error('the setting was not read');

  expect(settings.keep(['2', '10'])).toBe('2,10');
  expect(settings.keep('fast')).toBe('fast');
  expect(settings.keep(12)).toBe(12);
  expect(settings.read(several, '2,10')).toEqual(['2', '10']);
  expect(settings.read(several, '2,7')).toBeUndefined();
  expect(settings.read(several, '')).toBeUndefined();
});

test('two lists of the same words are the same whatever their order', () => {
  expect(settings.same(['2', '10'], ['10', '2'])).toBe(true);
  expect(settings.same(['2', '10'], ['2'])).toBe(false);
  expect(settings.same('fast', 'fast')).toBe(true);
  expect(settings.same(10, '10')).toBe(false);
});

test.each([
  ['has a choice with a comma in it', { ...tables, choices: ['2', '5,10'], default: ['2'] }],
  ['has a default that isn’t a list', { ...tables, default: '2' }],
  ['has a default with a word it doesn’t offer', { ...tables, default: ['3'] }],
  ['has an empty default', { ...tables, default: [] }],
])('several of a set that %s is left out', (_why, broken) => {
  expect(settings.declared([broken, questions])).toEqual([questions]);
});

test.each([
  ['nothing', undefined],
  ['not a list', { key: 'speed' }],
])('%s declares no settings', (_what, said) => {
  expect(settings.declared(said)).toEqual([]);
});

test.each([
  ['has no key', { ...speed, key: undefined }],
  ['has a key that isn’t one', { ...speed, key: 'Speed Divide' }],
  ['has a key longer than 60', { ...speed, key: 'a'.repeat(61) }],
  ['has no name', { ...speed, name: ' ' }],
  ['has no choices and no range', { key: 'speed', name: 'Speed', default: 'normal' }],
  ['has an empty list of choices', { ...speed, choices: [] }],
  ['has a choice that isn’t a word', { ...speed, choices: ['slow', 7] }],
  ['has a choice longer than conduit keeps', { ...speed, choices: ['normal', 'x'.repeat(41)] }],
  ['has a default that isn’t one of its choices', { ...speed, default: 'quick' }],
  ['has a range that isn’t whole numbers', { ...questions, min: 0.5 }],
  ['has a range the wrong way round', { ...questions, min: 20, max: 5 }],
  ['has a default outside its range', { ...questions, default: 50 }],
  ['is not an object', 'speed'],
])('a setting that %s is left out, and the rest are kept', (_why, broken) => {
  expect(settings.declared([broken, questions])).toEqual([questions]);
});

test('a key declared twice is the first one', () => {
  const again = { ...questions, name: 'Questions, again', default: 12 };

  expect(settings.declared([questions, again])).toEqual([questions]);
});

test('in force is every setting, at what a grown-up chose or at its default', () => {
  expect(settings.inForce([speed, questions], { 'speed.divide': 'fast' })).toEqual({
    'speed.divide': 'fast',
    questions: 10,
  });
});

test('a player’s own value wins over everyone’s, which wins over the default', () => {
  const everyones = { 'speed.divide': 'fast', questions: 12 };
  const theirs = { 'speed.divide': 'slow' };

  expect(settings.inForce([speed, questions], everyones, theirs)).toEqual({
    'speed.divide': 'slow',
    questions: 12,
  });
  expect(settings.inForce([speed, questions], {}, {})).toEqual({
    'speed.divide': 'normal',
    questions: 10,
  });
});

test('a player’s value that doesn’t fit falls through to everyone’s', () => {
  const several = settings.declared([tables])[0];
  if (!several) throw new Error('the setting was not read');

  expect(
    settings.inForce([speed, several], { 'speed.divide': 'fast' }, { 'speed.divide': 'warp' }),
  ).toEqual({ 'speed.divide': 'fast', tables: ['2', '5'] });
  expect(settings.inForce([several], { tables: '5,10' }, {})).toEqual({ tables: ['5', '10'] });
});

test('a value that no longer fits, and a key nobody declares, are left behind', () => {
  const changed = { 'speed.divide': 'ludicrous', questions: 99, 'old.setting': 1 };

  expect(settings.inForce([speed, questions], changed)).toEqual({
    'speed.divide': 'normal',
    questions: 10,
  });
});

test('what a grown-up changed is asked of conduit, and kept as the device’s copy', async () => {
  conduit = () => Response.json({ settings: { 'points.win': 10 } });

  expect(await settings.changed()).toEqual({ 'points.win': 10 });
  expect(asked).toEqual([{ method: 'GET', address: '/settings' }]);
  expect(await store.knownSettings(undefined)).toEqual({ 'points.win': 10 });
});

test('a game’s settings are asked for by its name, and kept apart from the arcade’s', async () => {
  conduit = (path) =>
    Response.json({ settings: path === '/settings' ? { 'points.win': 10 } : { questions: 12 } });

  expect(await settings.changed('catch-the-answer')).toEqual({ questions: 12 });
  expect(asked).toEqual([{ method: 'GET', address: '/games/catch-the-answer/settings' }]);
  expect(await store.knownSettings('catch-the-answer')).toEqual({ questions: 12 });
  expect(await store.knownSettings(undefined)).toBeUndefined();
});

test('one player’s settings are asked for under that player, and kept apart', async () => {
  conduit = (path) =>
    Response.json({
      settings: path.startsWith('/players/') ? { questions: 6 } : { questions: 12 },
    });

  expect(await settings.changed(undefined, 'plr_ada')).toEqual({ questions: 6 });
  expect(await settings.changed('catch-the-answer', 'plr_ada')).toEqual({ questions: 6 });
  expect(asked).toEqual([
    { method: 'GET', address: '/players/plr_ada/settings' },
    { method: 'GET', address: '/players/plr_ada/games/catch-the-answer/settings' },
  ]);
  expect(await store.knownSettings(undefined, 'plr_ada')).toEqual({ questions: 6 });
  expect(await store.knownSettings('catch-the-answer', 'plr_ada')).toEqual({ questions: 6 });
  expect(await store.knownSettings('catch-the-answer')).toBeUndefined();
});

test.each([
  ['conduit can’t be reached', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['conduit refuses', () => Response.json({ error: 'Not today' }, { status: 500 })],
  ['the answer isn’t settings', () => Response.json({ settings: null })],
])('when %s the device’s copy answers', async (_why, answer) => {
  await store.rememberSettings(undefined, { 'points.win': 10 });
  conduit = answer as typeof conduit;

  expect(await settings.changed()).toEqual({ 'points.win': 10 });
});

test('with no copy and no conduit, nothing was changed, and nothing throws', async () => {
  conduit = () => Promise.reject(new TypeError('Failed to fetch'));

  expect(await settings.changed()).toEqual({});
});

test('a game never waits long: a slow conduit loses to the copy, and still updates it', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await store.rememberSettings('test-game', { questions: 8 });
  let answer: (response: Response) => void = () => {};
  conduit = () => new Promise<Response>((resolve) => (answer = resolve));

  const asking = settings.changed('test-game');
  await vi.waitFor(() => expect(asked).toHaveLength(1));
  await vi.advanceTimersByTimeAsync(2_000);
  expect(await asking).toEqual({ questions: 8 });

  answer(Response.json({ settings: { questions: 15 } }));
  await vi.waitFor(async () =>
    expect(await store.knownSettings('test-game')).toEqual({ questions: 15 }),
  );
});

test('a game is handed every setting it declares, as a grown-up set them', async () => {
  conduit = () => Response.json({ settings: { 'speed.divide': 'fast', 'old.setting': 3 } });

  expect(await settings.settingsHere()).toEqual({ 'speed.divide': 'fast', questions: 10 });
  expect(asked).toContainEqual({ method: 'GET', address: '/play/test-game/arcade.json' });
  expect(asked).toContainEqual({ method: 'GET', address: '/games/test-game/settings' });
});

test('a game is handed the settings of whoever is playing, over everyone’s', async () => {
  const playing = await import('./playing');
  const ada = { id: 'plr_ada', nickname: 'Ada', avatar: {}, timeZone: 'UTC' };
  conduit = (path) => {
    if (path === '/players') return Response.json({ players: [ada] });
    if (path === '/profile') return Response.json(ada);
    if (path === '/games/test-game/settings')
      return Response.json({ settings: { 'speed.divide': 'fast', questions: 12 } });
    if (path === '/players/plr_ada/games/test-game/settings')
      return Response.json({ settings: { 'speed.divide': 'slow' } });
    return new Response(null, { status: 204 });
  };

  expect(await settings.settingsHere()).toEqual({ 'speed.divide': 'fast', questions: 12 });

  await playing.pick(ada.id);
  expect(await settings.settingsHere()).toEqual({ 'speed.divide': 'slow', questions: 12 });
});

test('a game that declares nothing, or has no arcade.json, is handed nothing', async () => {
  conduit = () => Response.json({ settings: { 'speed.divide': 'fast' } });

  arcadeJson = () => Response.json({ title: 'Test game' });
  expect(await settings.settingsHere()).toEqual({});

  arcadeJson = () => new Response('<h1>Not found</h1>', { status: 404 });
  expect(await settings.settingsHere()).toEqual({});
});

test('a page that isn’t a game has no settings, and asks nobody', async () => {
  await openPage('/players');

  expect(await settings.settingsHere()).toEqual({});
  expect(asked).toEqual([]);
});
