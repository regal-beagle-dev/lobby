// The games on the shelf.
//
// The arcade keeps the list, as `/games.json`: `{"games": ["tic-tac-toe", ...]}`, each name
// a game's folder under `/play/`, in the order they go on the shelf. Each game says the rest
// about itself in its own `/play/<game>/arcade.json`: a `title`, a `picture`, the `awards`
// it gives, so the dressing room can show a locked item with where to win it, and the
// `settings` a grown-up can adjust.

import { declared, type Setting } from '../jamma/settings';

/** An item a game gives, and what for, in a few words a player reads. */
export type Award = { item: string; for: string };

export type Game = {
  /** The game's folder name, such as `tic-tac-toe`. */
  name: string;
  /** Where it is played: `/play/<game>/`. */
  address: string;
  title: string;
  /** The address of its picture, if it has one. */
  picture?: string;
  /** What it awards, if it awards anything. */
  awards?: Award[];
  /** What a grown-up can adjust in it, if anything. */
  settings?: Setting[];
};

/** Where each item can be won: the first game on the shelf that awards it, and what for. */
export function whereToWin(games: readonly Game[]): Map<string, { title: string; for: string }> {
  const places = new Map<string, { title: string; for: string }>();
  for (const game of games) {
    for (const award of game.awards ?? []) {
      if (!places.has(award.item)) places.set(award.item, { title: game.title, for: award.for });
    }
  }
  return places;
}

// The contract: lowercase letters, digits and hyphens, up to 63 characters.
const GAME_NAME = /^[a-z0-9-]{1,63}$/;

/**
 * The shelf, in the arcade's order. It rejects only when the list itself can't be fetched,
 * which is having no connection. A list that isn't there, or isn't a list, is an empty shelf.
 */
export async function shelf(): Promise<Game[]> {
  return Promise.all((await listed()).map(about));
}

async function listed(): Promise<string[]> {
  const response = await fetch('/games.json', { cache: 'no-cache' });
  const list = ((await response.json().catch(() => null)) as { games?: unknown } | null)?.games;
  if (!Array.isArray(list)) return [];
  const names = list.filter(
    (name): name is string => typeof name === 'string' && GAME_NAME.test(name),
  );
  return [...new Set(names)];
}

const isAward = (value: unknown): value is Award =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Award).item === 'string' &&
  typeof (value as Award).for === 'string' &&
  (value as Award).for.trim() !== '';

// A game that can't say anything about itself still goes on the shelf, under its folder's
// name: it is in the arcade's list, so it is there to be played.
async function about(name: string): Promise<Game> {
  const address = `/play/${name}/`;
  const game: Game = { name, address, title: name };
  try {
    const response = await fetch(`${address}arcade.json`, { cache: 'no-cache' });
    const said = (await response.json()) as {
      title?: unknown;
      picture?: unknown;
      awards?: unknown;
      settings?: unknown;
    } | null;
    if (typeof said?.title === 'string' && said.title.trim() !== '') game.title = said.title.trim();
    if (typeof said?.picture === 'string' && said.picture !== '') {
      // The picture's address is relative to the game's own folder, as its links are.
      game.picture = new URL(said.picture, new URL(address, location.href)).href;
    }
    const awards = (Array.isArray(said?.awards) ? said.awards : []).filter(isAward);
    if (awards.length > 0)
      game.awards = awards.map((award) => ({ item: award.item, for: award.for }));
    const settings = declared(said?.settings);
    if (settings.length > 0) game.settings = settings;
  } catch {
    // No arcade.json, or one that isn't JSON.
  }
  return game;
}
