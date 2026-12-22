import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { callAsDevice, join } from './device';
import { close, device } from './store';

let joins: number;
let answerJoin: () => Response;

beforeEach(() => {
  // A browser that has never opened the arcade.
  close();
  globalThis.indexedDB = new IDBFactory();
  joins = 0;
  answerJoin = () => new Response(null, { status: 204 });
  vi.stubGlobal('fetch', async (address: string) => {
    if (address.startsWith('/api/v1/devices/')) {
      joins += 1;
      return answerJoin();
    }
    return Response.json({ players: [] });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('joining tells conduit this device, and the device remembers it has joined', async () => {
  await join();

  expect(joins).toBe(1);
  expect((await device()).joined).toBe(true);
});

test('two things that need the device joined at the same moment share one join', async () => {
  // A page that has just opened joins because it opened, and its menu asks for the players.
  await Promise.all([join(), callAsDevice('GET', '/players'), callAsDevice('GET', '/players')]);

  expect(joins).toBe(1);
});

test('a join conduit turns down rejects with its sentence, and can be tried again', async () => {
  answerJoin = () => Response.json({ error: 'This write came from another site' }, { status: 403 });
  await expect(join()).rejects.toThrow('This write came from another site');
  expect((await device()).joined).toBe(false);

  answerJoin = () => new Response(null, { status: 204 });
  await join();
  expect((await device()).joined).toBe(true);
});
