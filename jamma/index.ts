/**
 * jamma: the one script every game loads, from `/jamma.js`.
 *
 * A game imports it the way the contract shows, and plays on if the import fails:
 *
 *     const { jamma } = await import('/jamma.js').catch(() => ({}));
 *
 * Loading it is enough to join this device to the arcade and to send whatever the device is
 * still holding. Its calls arrive stage by stage, each one after `docs/api.md` in the arcade
 * repository describes it.
 */

import { avatar, avatarUrl } from './avatar';
import { type Figure, figure, gloves, moods, moves, stances, things, windups } from './figure';
import { mathHere, usualMath } from './math';
import { onIdle, pick, player, players, stop } from './playing';
import { noRun, type Run, startRun } from './runs';
import { load, loadFor, save } from './saves';
import { settingsHere } from './settings';
import { start } from './start';

// A game never waits on jamma, and is never broken by it. Every call returns at once, with
// a promise where there is something to wait for, and none of them throws or rejects.
export const jamma = {
  /** The group's players, for the "who is playing" menu. */
  players: () => players().catch(() => []),
  /** Starts playing as that player, in a new session. Give it a player or a player's id. */
  pick: (who: string | { id: string }) => pick(who).catch(() => null),
  /** Who is playing on this device, or null. */
  player: () => player().catch(() => null),
  /** An element that draws a player, for the menu or anywhere else on the page. */
  avatar: (who?: { avatar?: unknown } | null): Element | undefined => {
    try {
      return avatar(who);
    } catch {
      return undefined;
    }
  },
  /** The same picture as an image's address, for a canvas or an engine. */
  avatarUrl: (who?: { avatar?: unknown } | null) => avatarUrl(who).catch(() => ''),
  /** The same player with a body that moves: it walks, jumps, swings and throws. */
  figure: (who?: { avatar?: unknown } | null): Figure | undefined => {
    try {
      return figure(who);
    } catch {
      return undefined;
    }
  },
  /** The names of the moves every figure knows. */
  moves,
  /** The ways a figure can stand at the plate, wind up to pitch, and feel. */
  stances,
  windups,
  moods,
  /** The things of its own a figure can be handed: a bat, a ball. */
  things,
  /** The webs a figure's glove can have. */
  gloves,
  /** The game's Stop button: ends the session. */
  stop: (): void => quietly(stop),
  /** Names the function that returns the game to its menu after 30 minutes with no input. */
  onIdle: (back: () => void): void => quietly(() => onIdle(back)),
  /** What this game last saved for whoever is playing, or null. */
  load: () => load().catch(() => null),
  /** What this game last saved for another player of the arcade, or null. Only to read. */
  loadFor: (player: unknown) => loadFor(player).catch(() => null),
  /** Keeps a new version of the save for whoever is playing, in this game. */
  save: (data: unknown): void => quietly(() => save(data)),
  /** Every setting this game declares, as a grown-up set them. Ask when a round starts. */
  settings: () => settingsHere().catch(() => ({})),
  /** The math facts whoever is playing practices, and a question for any of them. */
  math: () => mathHere().catch(usualMath),
  /** Starts a run: one game played once. What the game calls on it is recorded. */
  start: (about?: { version?: string }): Run => {
    try {
      return startRun(about);
    } catch {
      return noRun;
    }
  },
};

function quietly(work: () => void): void {
  try {
    work();
  } catch {
    // The game plays on without jamma.
  }
}

// Only in a browser, and never at the cost of the game that loaded it.
if (typeof window !== 'undefined') quietly(start);
