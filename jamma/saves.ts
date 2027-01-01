// Saves: where a player has got to in a game.
//
// The contract: one save per player per game, and only the game reads what is in it. conduit
// keeps every version, and the current one is whichever was made last, so an old save sent
// late never replaces a newer one from another computer.
//
// The device keeps a copy of the newest save it knows of. `save` writes that copy and queues
// the call to conduit together, and `load` answers with whichever is newer, conduit's or the
// copy, so a game can be saved and continued with no connection.

import { callAsDevice } from './device';
import { gameHere } from './game';
import { newId } from './ids';
import { send } from './outbox';
import { nowPlaying } from './playing';
import { keepSave, knownSave, rememberSave, type Save } from './store';

// A game's menu waits on load(). With a copy on the device, this is as long as it waits for
// conduit before going with the copy. It is longer than the wait for the players: continuing
// from an old save, and then saving, would bury what was done on another computer.
const WAIT_FOR_SAVE_MS = 5_000;

// One at a time, in the order the game called.
let saving: Promise<void> = Promise.resolve();

/**
 * Keeps a new version of the save for whoever is playing, in this game.
 * With nobody picked it is kept on this device only, for `load` to give back here.
 */
export function save(data: unknown): void {
  const game = gameHere();
  if (!game) return;

  // As the game's state is now. A game goes on changing it after it calls save.
  const kept: Save = {
    savedAt: new Date().toISOString(),
    data: JSON.parse(JSON.stringify(data ?? null)),
  };

  saving = saving
    .then(async () => {
      const playing = await nowPlaying();
      if (!playing) return keepSave(game, undefined, kept);

      const player = playing.player.id;
      await keepSave(game, player, kept, {
        method: 'PUT',
        path: `/players/${player}/games/${game}/saves/${newId('sav')}`,
        body: { session: playing.session, ...kept },
      });
      send();
    })
    .catch(() => {});
}

/** What this game last saved for whoever is playing, or null. */
export async function load(): Promise<unknown> {
  const game = gameHere();
  if (!game) return null;

  // A save still being written down is the newest there is.
  await saving;
  return newestFor(game, (await nowPlaying())?.player.id);
}

/**
 * What this game last saved for somebody else, or null: any player of the arcade. It is
 * only read. A save is always made for whoever is playing.
 */
export async function loadFor(player: unknown): Promise<unknown> {
  const game = gameHere();
  const id = (player as { id?: unknown } | null)?.id;
  if (!game || typeof id !== 'string' || !/^\w+$/.test(id)) return null;

  // Whoever is playing may be the one asked after, with a save still being written down.
  await saving;
  return newestFor(game, id);
}

// The newer of conduit's save for a player and the device's copy of it. With nobody, it is
// the one this device keeps for a game nobody was picked for.
async function newestFor(game: string, player: string | undefined): Promise<unknown> {
  const copy = await knownSave(game, player);
  if (!player) return copy?.data ?? null;

  // Left to finish even when it loses the race below, so the copy is newer next time.
  const newest = askConduit(game, player);
  const save = copy ? await Promise.race([newest, after(WAIT_FOR_SAVE_MS, copy)]) : await newest;
  return save?.data ?? null;
}

// Asks conduit for the current save, keeps it if it is newer than the device's copy, and
// answers with whichever is now the newer. With no connection, that is the copy.
async function askConduit(game: string, player: string): Promise<Save | undefined> {
  try {
    const answer = await callAsDevice('GET', `/players/${player}/games/${game}/saves/current`);
    const current = answer.body as Partial<Save> | null;
    if (answer.status === 200 && typeof current?.savedAt === 'string') {
      await rememberSave(game, player, { savedAt: current.savedAt, data: current.data ?? null });
    }
  } catch {
    // No connection, or no answer in time.
  }
  return knownSave(game, player);
}

const after = <T>(ms: number, value: T) =>
  new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));
