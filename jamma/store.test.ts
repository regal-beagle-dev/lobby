import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, expect, test } from 'vitest';
import { close, device, forget, held, queue, refuse, rememberJoined } from './store';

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
