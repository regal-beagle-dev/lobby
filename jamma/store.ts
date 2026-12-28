// The device's own store: the browser's IndexedDB. The lobby and every game share it,
// because they share one address.
//
// It holds two things. `settings` remembers which device this is, who is playing on it, and
// the device's copies of the players and of each player's newest save. `outbox` holds every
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
  /**
   * Set on a run recorded with nobody playing, and on its events. They wait here, unsent,
   * until the lobby has asked whose game it was.
   */
  nobodyPlaying?: true;
};

export type Refusal = {
  status: number;
  /** conduit's own sentence. */
  reason: string;
  at: string;
};

export type NewWrite = Pick<Write, 'method' | 'path' | 'body'>;

/** A player, as the contract's `GET /players` and `GET /profile` give one. */
export type Player = {
  id: string;
  nickname: string;
  avatar: Record<string, unknown>;
  timeZone: string;
  /** What they have left to spend. A conduit from before points doesn't send it. */
  points?: number;
};

/** Who is playing on this device: one player, in one session, from the moment they picked. */
export type Playing = {
  session: Id<'ses'>;
  player: Player;
  /** When they picked themselves, in UTC. */
  startedAt: string;
  /** The last key press, click or tap the device knows of, in milliseconds since 1970. */
  lastInputAt: number;
};

/** The device's copy of a save: the newest it knows of for one player in one game. */
export type Save = {
  /** When it was made, in UTC. The contract's `savedAt`. */
  savedAt: string;
  /** Whatever the game saved. */
  data: unknown;
};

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

/**
 * Writes it down, at the back of the queue. Sending is the outbox's job.
 * `nobodyPlaying` is for a run started with nobody picked: it waits until someone claims it.
 */
export async function queue(write: NewWrite, nobodyPlaying = false): Promise<Write> {
  const transaction = await changing('outbox');
  const record = {
    ...write,
    queuedAt: new Date().toISOString(),
    ...(nobodyPlaying ? { nobodyPlaying: true as const } : {}),
  };
  const n = (await answer(transaction.objectStore('outbox').add(record))) as number;
  await finished(transaction);
  return { ...record, n };
}

/**
 * Writes down an event of a run that was started with nobody playing. It waits with its run
 * for as long as the run is waiting. Once the lobby has given the run to a player, even
 * while the game is still being played, the event goes out like any other.
 */
export async function queueBehindRun(run: Id<'run'>, write: NewWrite): Promise<void> {
  const transaction = await changing('outbox');
  const outbox = transaction.objectStore('outbox');
  const writes = (await answer(outbox.getAll())) as Write[];
  const runIsWaiting = writes.some((held) => held.nobodyPlaying && held.path === `/runs/${run}`);
  outbox.add({
    ...write,
    queuedAt: new Date().toISOString(),
    ...(runIsWaiting ? { nobodyPlaying: true as const } : {}),
  });
  await finished(transaction);
}

/**
 * The lobby has been told whose game a run was. It was recorded with nobody playing, so it
 * has no session: this makes one for that player, on this device, from the moment the run
 * started, and queues the session, the run under it and the run's events, in that order.
 * It says false if no such run is waiting.
 */
export async function giveRunTo(run: Id<'run'>, player: string): Promise<boolean> {
  const { id } = await device();
  const transaction = await changing('outbox');
  const outbox = transaction.objectStore('outbox');
  const writes = (await answer(outbox.getAll())) as Write[];
  const waiting = writes.filter(
    (write) => write.nobodyPlaying && [`/runs/${run}`, `/runs/${run}/events`].includes(write.path),
  );
  const started = waiting.find((write) => write.path === `/runs/${run}`);
  if (started) {
    const about = started.body as { startedAt: string };
    const session = newId('ses');
    outbox.add({
      method: 'PUT',
      path: `/sessions/${session}`,
      body: { device: id, player, startedAt: about.startedAt },
      queuedAt: new Date().toISOString(),
    });
    // Taken out and put back behind the session, in the order they were recorded, each
    // still saying when it was first written down.
    for (const write of waiting) {
      outbox.delete(write.n);
      outbox.add({
        method: write.method,
        path: write.path,
        body: write === started ? { ...about, session } : write.body,
        queuedAt: write.queuedAt,
      });
    }
  }
  await finished(transaction);
  return started !== undefined;
}

/** Everything the device is still holding, oldest first, refused writes included. */
export async function held(): Promise<Write[]> {
  const transaction = (await open()).transaction('outbox', 'readonly');
  const writes = (await answer(transaction.objectStore('outbox').getAll())) as Write[];
  await finished(transaction);
  return writes;
}

/** Forgets writes. Only for ones conduit has confirmed. */
export async function forget(...ns: number[]): Promise<void> {
  const transaction = await changing('outbox');
  for (const n of ns) transaction.objectStore('outbox').delete(n);
  await finished(transaction);
}

/** Marks writes as refused for good, with conduit's reason, and keeps them. */
export async function refuse(ns: number | number[], status: number, reason: string): Promise<void> {
  const transaction = await changing('outbox');
  const outbox = transaction.objectStore('outbox');
  const refused = { status, reason, at: new Date().toISOString() };
  for (const n of [ns].flat()) {
    const found = (await answer(outbox.get(n))) as Write | undefined;
    if (found) outbox.put({ ...found, refused });
  }
  await finished(transaction);
}

/** The device's copy of the group's players, or nothing if it has never fetched them. */
export async function knownPlayers(): Promise<Player[] | undefined> {
  const transaction = (await open()).transaction('settings', 'readonly');
  const players = (await answer(transaction.objectStore('settings').get('players'))) as
    | Player[]
    | undefined;
  await finished(transaction);
  return players;
}

export async function rememberPlayers(players: Player[]): Promise<void> {
  const transaction = await changing('settings');
  transaction.objectStore('settings').put(players, 'players');
  await finished(transaction);
}

/** Who is playing on this device, if anyone. Whether they have gone quiet is the caller's to judge. */
export async function playing(): Promise<Playing | undefined> {
  const transaction = (await open()).transaction('settings', 'readonly');
  const found = (await answer(transaction.objectStore('settings').get('playing'))) as
    | Playing
    | undefined;
  await finished(transaction);
  return found;
}

/**
 * A player picked themselves. Records who is playing and queues the write that tells conduit
 * about the session, in one transaction, so the device never has one without the other.
 */
export async function beginPlaying(record: Playing, session: NewWrite): Promise<void> {
  const transaction = (await open()).transaction(['settings', 'outbox'], 'readwrite', {
    durability: 'strict',
  });
  transaction.objectStore('settings').put(record, 'playing');
  transaction.objectStore('outbox').add({ ...session, queuedAt: new Date().toISOString() });
  await finished(transaction);
}

/** Notes that the player is still there. Does nothing if that session is no longer the one playing. */
export async function stillPlaying(session: Id<'ses'>, lastInputAt: number): Promise<void> {
  const transaction = await changing('settings');
  const settings = transaction.objectStore('settings');
  const found = (await answer(settings.get('playing'))) as Playing | undefined;
  if (found?.session === session) settings.put({ ...found, lastInputAt }, 'playing');
  await finished(transaction);
}

/**
 * Ends that session, leaving nobody playing. If someone else has picked themselves since, it
 * leaves them be and says false.
 */
export async function stopPlaying(session: Id<'ses'>): Promise<boolean> {
  const transaction = await changing('settings');
  const settings = transaction.objectStore('settings');
  const found = (await answer(settings.get('playing'))) as Playing | undefined;
  const wasPlaying = found?.session === session;
  if (wasPlaying) settings.delete('playing');
  await finished(transaction);
  return wasPlaying;
}

/** What this device knows a player has, or nothing if it has never been told. */
export async function knownItems(player: string): Promise<string[] | undefined> {
  const transaction = (await open()).transaction('settings', 'readonly');
  const items = (await answer(transaction.objectStore('settings').get(`items:${player}`))) as
    | string[]
    | undefined;
  await finished(transaction);
  return items;
}

export async function rememberItems(player: string, items: string[]): Promise<void> {
  const transaction = await changing('settings');
  transaction.objectStore('settings').put([...new Set(items)], `items:${player}`);
  await finished(transaction);
}

/**
 * Whether this device has ever been given a player's whole list. Until it has, what it
 * knows is only what was won here, and the rest of the list would all look new.
 */
export async function heardAllItems(player: string): Promise<boolean> {
  const transaction = (await open()).transaction('settings', 'readonly');
  const heard = await answer(transaction.objectStore('settings').get(`items-heard:${player}`));
  await finished(transaction);
  return heard === true;
}

export async function noteAllItemsHeard(player: string): Promise<void> {
  const transaction = await changing('settings');
  transaction.objectStore('settings').put(true, `items-heard:${player}`);
  await finished(transaction);
}

/**
 * How many wins this device has paid a player for, in one game, on one of their days. A
 * new day starts the count again.
 */
export async function winsPaid(
  player: string | undefined,
  game: string,
  day: string,
): Promise<number> {
  const transaction = (await open()).transaction('settings', 'readonly');
  const paid = (await answer(transaction.objectStore('settings').get(winsKey(game, player)))) as
    | { day: string; wins: number }
    | undefined;
  await finished(transaction);
  return paid?.day === day ? paid.wins : 0;
}

export async function noteWinPaid(
  player: string | undefined,
  game: string,
  day: string,
): Promise<void> {
  const transaction = await changing('settings');
  const settings = transaction.objectStore('settings');
  const paid = (await answer(settings.get(winsKey(game, player)))) as
    | { day: string; wins: number }
    | undefined;
  settings.put({ day, wins: (paid?.day === day ? paid.wins : 0) + 1 }, winsKey(game, player));
  await finished(transaction);
}

const winsKey = (game: string, player: string | undefined) => `wins:${game}:${player ?? 'nobody'}`;

/**
 * The device's copy of what a grown-up has changed in one place: the arcade's own settings
 * or one game's, for everyone or for one player. Nothing if it has never been told.
 */
export async function knownSettings(
  game: string | undefined,
  player?: string,
): Promise<Record<string, number | string> | undefined> {
  const transaction = (await open()).transaction('settings', 'readonly');
  const kept = transaction.objectStore('settings').get(adjustedKey(game, player));
  const changed = (await answer(kept)) as Record<string, number | string> | undefined;
  await finished(transaction);
  return changed;
}

export async function rememberSettings(
  game: string | undefined,
  changed: Record<string, number | string>,
  player?: string,
): Promise<void> {
  const transaction = await changing('settings');
  transaction.objectStore('settings').put(changed, adjustedKey(game, player));
  await finished(transaction);
}

// The store's own name for where it keeps things is "settings", from before grown-ups had
// any. These are theirs.
const adjustedKey = (game: string | undefined, player: string | undefined) =>
  `adjusted:${game ?? ''}${player ? `:${player}` : ''}`;

// One copy for each player in each game, and one for a game played with nobody picked.
const saveKey = (game: string, player: string | undefined) => `save:${game}:${player ?? 'nobody'}`;

/** The newest save the device knows of for that player in that game. */
export async function knownSave(
  game: string,
  player: string | undefined,
): Promise<Save | undefined> {
  const transaction = (await open()).transaction('settings', 'readonly');
  const save = (await answer(transaction.objectStore('settings').get(saveKey(game, player)))) as
    | Save
    | undefined;
  await finished(transaction);
  return save;
}

/**
 * Keeps a save made here as the device's copy, and queues `write`, the call that tells
 * conduit about it, in the same transaction: the device never has a save of a player's that
 * isn't also on its way. A save made with nobody picked has no `write`, and stays here.
 */
export async function keepSave(
  game: string,
  player: string | undefined,
  save: Save,
  write?: NewWrite,
): Promise<void> {
  const transaction = (await open()).transaction(['settings', 'outbox'], 'readwrite', {
    durability: 'strict',
  });
  const settings = transaction.objectStore('settings');
  const key = saveKey(game, player);
  const known = (await answer(settings.get(key))) as Save | undefined;
  // Made at the same moment as the copy, it is still the later of the two.
  if (!known || Date.parse(known.savedAt) <= Date.parse(save.savedAt)) settings.put(save, key);
  if (write)
    transaction.objectStore('outbox').add({ ...write, queuedAt: new Date().toISOString() });
  await finished(transaction);
}

/**
 * Takes conduit's current save as the device's copy, if it is newer than the copy. One from
 * the same moment changes nothing: conduit may simply not have this device's newest yet.
 */
export async function rememberSave(game: string, player: string, save: Save): Promise<void> {
  const transaction = await changing('settings');
  const settings = transaction.objectStore('settings');
  const key = saveKey(game, player);
  const known = (await answer(settings.get(key))) as Save | undefined;
  if (!known || Date.parse(known.savedAt) < Date.parse(save.savedAt)) settings.put(save, key);
  await finished(transaction);
}
