// The device's own store: the browser's IndexedDB. The lobby and every game share it,
// because they share one address.
//
// It holds two things. `settings` remembers which device this is. `outbox` holds every
// write, in the order it was made, from before it is sent until conduit says it has it.
// The contract calls the device a waiting room, not a store: this is the waiting room.

import { type Id, newId } from './ids';

const NAME = 'jamma';
const VERSION = 1;

export type Device = {
  id: Id<'dev'>;
  /** Whether conduit has answered a join from this device. Its cookie can still run out. */
  joined: boolean;
};

export type Write = {
  /** The order it was queued in, given by the store. Writes are sent in this order. */
  n: number;
  method: 'PUT' | 'POST';
  /** Where it goes under /api/v1, such as `/sessions/ses_…`. */
  path: string;
  body: unknown;
  /** When it was queued, in UTC. */
  queuedAt: string;
  /** Set once conduit has refused it for good. It is kept, and never sent again. */
  refused?: Refusal;
};

export type Refusal = {
  status: number;
  /** conduit's own sentence. */
  reason: string;
  at: string;
};

export type NewWrite = Pick<Write, 'method' | 'path' | 'body'>;

let opening: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('settings');
      request.result.createObjectStore('outbox', { keyPath: 'n', autoIncrement: true });
    };
    request.onsuccess = () => {
      const database = request.result;
      // A newer jamma in another tab wants to change the stores. Step out of its way.
      database.onversionchange = close;
      resolve(database);
    };
    request.onerror = () => {
      opening = undefined;
      reject(request.error);
    };
  });
  return opening;
}

/** Lets go of the database, so the next call opens it again. */
export function close(): void {
  const was = opening;
  opening = undefined;
  was?.then(
    (database) => database.close(),
    () => {},
  );
}

function answer<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function finished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

// "strict" asks the browser to have the write on disk before it says the write is done.
// The outbox is where results wait, so it is worth the few milliseconds.
async function changing(store: 'settings' | 'outbox'): Promise<IDBTransaction> {
  return (await open()).transaction(store, 'readwrite', { durability: 'strict' });
}

/** This device, which makes its own id the first time it is asked. */
export async function device(): Promise<Device> {
  // Almost always it is already there, and every write asks, so look without locking first.
  const reading = (await open()).transaction('settings', 'readonly');
  const known = (await answer(reading.objectStore('settings').get('device'))) as Device | undefined;
  await finished(reading);
  if (known) return known;

  // Look again and make it inside one transaction, so two tabs opening at the same moment
  // still agree on a single id.
  const transaction = await changing('settings');
  const settings = transaction.objectStore('settings');
  let found = (await answer(settings.get('device'))) as Device | undefined;
  if (!found) {
    found = { id: newId('dev'), joined: false };
    settings.put(found, 'device');
  }
  await finished(transaction);
  return found;
}

export async function rememberJoined(): Promise<void> {
  const transaction = await changing('settings');
  const settings = transaction.objectStore('settings');
  const found = (await answer(settings.get('device'))) as Device | undefined;
  if (found) settings.put({ ...found, joined: true }, 'device');
  await finished(transaction);
}

/** Writes it down, at the back of the queue. Sending is the outbox's job. */
export async function queue(write: NewWrite): Promise<Write> {
  const transaction = await changing('outbox');
  const record = { ...write, queuedAt: new Date().toISOString() };
  const n = (await answer(transaction.objectStore('outbox').add(record))) as number;
  await finished(transaction);
  return { ...record, n };
}

/** Everything the device is still holding, oldest first, refused writes included. */
export async function held(): Promise<Write[]> {
  const transaction = (await open()).transaction('outbox', 'readonly');
  const writes = (await answer(transaction.objectStore('outbox').getAll())) as Write[];
  await finished(transaction);
  return writes;
}

/** Forgets a write. Only for one conduit has confirmed. */
export async function forget(n: number): Promise<void> {
  const transaction = await changing('outbox');
  transaction.objectStore('outbox').delete(n);
  await finished(transaction);
}

/** Marks a write as refused for good, with conduit's reason, and keeps it. */
export async function refuse(n: number, status: number, reason: string): Promise<void> {
  const transaction = await changing('outbox');
  const outbox = transaction.objectStore('outbox');
  const found = (await answer(outbox.get(n))) as Write | undefined;
  if (found) {
    outbox.put({ ...found, refused: { status, reason, at: new Date().toISOString() } });
  }
  await finished(transaction);
}
