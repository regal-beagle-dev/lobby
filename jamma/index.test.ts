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
  expect(Object.keys(jamma).sort()).toEqual(['onIdle', 'pick', 'player', 'players', 'stop']);
  for (const call of Object.values(jamma)) expect(call).toBeTypeOf('function');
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
});
