import 'fake-indexeddb/auto';
import { afterEach, expect, test, vi } from 'vitest';
import * as jammaModule from './index';

const { jamma } = jammaModule;

afterEach(() => {
  vi.unstubAllGlobals();
});

test('the module exports jamma, the one name a game imports', () => {
  expect(Object.keys(jammaModule)).toEqual(['jamma']);
});

test('jamma has the calls the contract gives a game so far', () => {
  // docs/api.md, "For games". The rest arrive in later stages.
  expect(Object.keys(jamma).sort()).toEqual([
    'avatar',
    'avatarUrl',
    'figure',
    'gloves',
    'load',
    'loadFor',
    'math',
    'moods',
    'moves',
    'onIdle',
    'pick',
    'player',
    'players',
    'save',
    'settings',
    'stances',
    'start',
    'stop',
    'things',
    'windups',
  ]);
  const { moves, stances, windups, moods, things, gloves, ...calls } = jamma;
  expect(gloves).toEqual(['web', 'h-web', 'cross']);
  expect(things).toEqual(['bat', 'ball']);
  expect(stances).toContain('squat');
  expect(windups).toContain('high-kick');
  expect(moods).toContain('glad');
  for (const call of Object.values(calls)) expect(call).toBeTypeOf('function');
  // The moves are a list of names, and a game can't change it.
  expect(moves).toContain('walk');
  expect(moves).toContain('pitch');
  expect(Object.isFrozen(moves)).toBe(true);
});

test('a run has the calls the contract gives it, and so does a question', () => {
  const run = jamma.start({ version: 'v1' });
  expect(Object.keys(run).sort()).toEqual(['ask', 'award', 'finish', 'level', 'points']);
  expect(Object.keys(run.ask({})).sort()).toEqual(['pick', 'timeUp']);
});

test('no call throws or rejects, even when nothing works', async () => {
  // No connection, and a store that can't be opened: the worst a game could meet.
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
  vi.stubGlobal('indexedDB', {
    open: () => {
      throw new Error('IndexedDB is not allowed here');
    },
  });

  expect(await jamma.players()).toEqual([]);
  expect(await jamma.pick('plr_anyone')).toBeNull();
  expect(await jamma.player()).toBeNull();
  expect(jamma.stop()).toBeUndefined();
  expect(jamma.onIdle(() => {})).toBeUndefined();
  // Not in a browser at all, so there is nothing to make an element with.
  expect(jamma.avatar({ avatar: {} })).toBeUndefined();
  expect(await jamma.avatarUrl(null)).toMatch(/^data:image\/svg\+xml/);

  vi.stubGlobal('location', { pathname: '/play/test-game/' });
  const run = jamma.start({ version: 'v1' });
  expect(run.level('maze', 'started')).toBeUndefined();
  expect(run.award('head.party-hat')).toBeUndefined();
  expect(run.points(10, 'Found a secret door')).toBeUndefined();
  const question = run.ask({ question: '7 × 8', correct: '56' });
  expect(question.pick('54')).toBeUndefined();
  expect(question.timeUp()).toBeUndefined();
  expect(run.finish({ outcome: 'lost' })).toBeUndefined();

  expect(jamma.save({ chapter: 'bridge' })).toBeUndefined();
  expect(await jamma.load()).toBeNull();
  expect(await jamma.settings()).toEqual({});
  const math = await jamma.math();
  expect(math.skills).toHaveLength(4);
  expect(math.ask('math.add')?.choices).toHaveLength(4);
  await new Promise((resolve) => setTimeout(resolve, 20));
});

test('saving what JSON cannot carry does not throw, and saves nothing', async () => {
  vi.stubGlobal('location', { pathname: '/play/test-game/' });
  const loop: Record<string, unknown> = {};
  loop.self = loop;

  expect(jamma.save(loop)).toBeUndefined();
  expect(jamma.save(10n)).toBeUndefined();
  expect(await jamma.load()).toBeNull();
});
