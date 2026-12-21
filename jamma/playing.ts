// Who is playing: the five calls a game's main menu is built from.
//
// The contract: every game opens on "who is playing". The menu lists `players()`, and picking
// one calls `pick(player)`, which starts a new session. The session ends, and the game shows
// its menu again, when its Stop button calls `stop()` or after 30 minutes with no key press,
// click or tap, when jamma ends it and calls the function the game gave `onIdle`.
//
// The device's own record says who is playing, so every call here answers with no
// connection. conduit is told as well: it keeps the same fact, per device, behind its cookie.

import { callAsDevice } from './device';
import { type Id, newId } from './ids';
import { send } from './outbox';
import {
  beginPlaying,
  device,
  knownPlayers,
  type Player,
  type Playing,
  playing,
  rememberPlayers,
  stillPlaying,
  stopPlaying,
} from './store';

/** How long with no input ends a session. */
export const QUIET_MS = 30 * 60_000;

// A game's menu waits on players(). With a copy on the device, this is as long as it waits
// for conduit before showing the copy.
const WAIT_FOR_PLAYERS_MS = 2_000;

// Another tab or the next page needs to know the player is still there, but not to the
// second. Writing it down once a minute is enough.
const NOTE_INPUT_EVERY_MS = 60_000;

/** The session this page picked. Another page may have picked since: the store knows. */
let mine: Id<'ses'> | undefined;
let lastInput = 0;
let lastNoted = 0;
let clock: ReturnType<typeof setTimeout> | undefined;
let backToMenu: (() => void) | undefined;

/**
 * The group's players, for the menu. From conduit when it answers promptly, and otherwise
 * from the device's copy, so a kid can still pick themselves with no connection.
 */
export async function players(): Promise<Player[]> {
  const copy = await knownPlayers();
  // Left to finish even when it loses the race below, so the copy is newer next time.
  const fresh = fetchPlayers();
  if (!copy) return (await fresh) ?? [];
  return (await Promise.race([fresh, after(WAIT_FOR_PLAYERS_MS)])) ?? copy;
}

async function fetchPlayers(): Promise<Player[] | undefined> {
  try {
    const answer = await callAsDevice('GET', '/players');
    const list = (answer.body as { players?: unknown } | null)?.players;
    if (answer.status !== 200 || !Array.isArray(list)) return undefined;
    await rememberPlayers(list as Player[]);
    return list as Player[];
  } catch {
    return undefined;
  }
}

const after = (ms: number) => new Promise<undefined>((resolve) => setTimeout(resolve, ms));

/**
 * Starts playing as that player, in a new session. Takes a player or a player's id.
 * It answers with the player, or null if the group has no such player.
 */
export function pick(who: string | { id: string }): Promise<Player | null> {
  const picked = pickOnce(who);
  picking = picked.catch(() => {});
  return picked;
}

// A game may pick and start a run in one breath, without waiting in between. Whoever asks
// who is playing waits for a pick that is under way.
let picking: Promise<unknown> = Promise.resolve();

async function pickOnce(who: string | { id: string }): Promise<Player | null> {
  const id = typeof who === 'string' ? who : who.id;
  const player = await find(id);
  if (!player) return null;

  const session = newId('ses');
  const now = Date.now();
  const startedAt = new Date(now).toISOString();
  const { id: deviceId } = await device();

  // The session goes into the outbox whether or not there is a connection. Anything played
  // in it is queued behind it, so conduit always has the session before a run that names it.
  await beginPlaying(
    { session, player, startedAt, lastInputAt: now },
    {
      method: 'PUT',
      path: `/sessions/${session}`,
      body: { device: deviceId, player: id, startedAt },
    },
  );
  mine = session;
  lastInput = lastNoted = now;
  setClock();
  send();

  // And conduit is told who is playing now. It takes this and the session above in either
  // order, and if this one doesn't get through, the session still will.
  tellConduit('PUT', { id, session });
  return player;
}

async function find(id: string): Promise<Player | undefined> {
  const known = (await knownPlayers())?.find((player) => player.id === id);
  if (known) return known;
  // Perhaps added since the copy was made.
  return (await fetchPlayers())?.find((player) => player.id === id);
}

/** Who is playing on this device, or null. Thirty quiet minutes means nobody is. */
export async function player(): Promise<Player | null> {
  return (await nowPlaying())?.player ?? null;
}

/** The same, with the session they are playing in: what a run or a save is recorded under. */
export async function nowPlaying(): Promise<Playing | undefined> {
  await picking;
  const found = await playing();
  if (!found) return undefined;
  if (Date.now() - lastHeardFrom(found) < QUIET_MS) return found;
  await end(found.session);
  return undefined;
}

// This page hears its own player's every press. For a session another page picked, it has
// only what that page last wrote down.
const lastHeardFrom = (found: Playing) =>
  found.session === mine ? Math.max(lastInput, found.lastInputAt) : found.lastInputAt;

/** The game's Stop button. Ends the session, so the next kid can't play as the last one. */
export function stop(): void {
  const session = mine;
  (session ? end(session) : endWhoeverIsPlaying()).catch(() => {});
}

async function endWhoeverIsPlaying(): Promise<void> {
  const found = await playing();
  if (found) await end(found.session);
}

/** Gives jamma the function that returns the game to its menu when a session goes quiet. */
export function onIdle(back: () => void): void {
  backToMenu = back;
}

async function end(session: Id<'ses'>): Promise<void> {
  if (mine === session) {
    mine = undefined;
    clearTimeout(clock);
  }
  // If someone else has picked themselves on this device since, they stay picked.
  if (await stopPlaying(session)) tellConduit('DELETE');
}

// conduit hears about picks and stops in the order they happened, one at a time. Nothing
// waits on it: if conduit can't be reached it is simply not told.
let telling: Promise<unknown> = Promise.resolve();
function tellConduit(method: 'PUT' | 'DELETE', body?: unknown): void {
  telling = telling.then(() => callAsDevice(method, '/profile', body)).catch(() => {});
}

function setClock(): void {
  clearTimeout(clock);
  if (mine) clock = setTimeout(checkQuiet, Math.max(QUIET_MS - (Date.now() - lastInput), 0));
}

/**
 * Ends this page's session if it has been quiet for 30 minutes, going by the real time and
 * not by how long a timer ran: a laptop that slept for an hour has been quiet for an hour.
 */
export function checkQuiet(): void {
  const session = mine;
  if (!session) return;
  if (Date.now() - lastInput < QUIET_MS) {
    setClock();
    return;
  }
  end(session)
    .catch(() => {})
    .then(() => backToMenu?.())
    .catch(() => {});
}

function heardInput(): void {
  if (!mine) return;
  const now = Date.now();
  if (now - lastInput >= QUIET_MS) {
    // Too late: the session ended while nobody was looking. This press doesn't revive it.
    checkQuiet();
    return;
  }
  lastInput = now;
  if (now - lastNoted >= NOTE_INPUT_EVERY_MS) {
    lastNoted = now;
    stillPlaying(mine, now).catch(() => {});
  }
}

/** Starts listening for the input that keeps a session going: a key press, click or tap. */
export function listenForInput(page: EventTarget): void {
  // A click and a tap both begin with the pointer going down.
  for (const kind of ['keydown', 'pointerdown']) {
    page.addEventListener(kind, heardInput, { capture: true, passive: true });
  }
}
