// The games on the shelf.
//
// The arcade keeps the list, as `/games.json`: `{"games": ["tic-tac-toe", ...]}`, each name
// a game's folder under `/play/`, in the order they go on the shelf. Each game says the rest
// about itself in its own `/play/<game>/arcade.json`: a `title` and a `picture`.

export type Game = {
  /** The game's folder name, such as `tic-tac-toe`. */
  name: string;
  /** Where it is played: `/play/<game>/`. */
  address: string;
  title: string;
  /** The address of its picture, if it has one. */
  picture?: string;
};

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

// A game that can't say anything about itself still goes on the shelf, under its folder's
// name: it is in the arcade's list, so it is there to be played.
async function about(name: string): Promise<Game> {
  const address = `/play/${name}/`;
  const game: Game = { name, address, title: name };
  try {
    const response = await fetch(`${address}arcade.json`, { cache: 'no-cache' });
    const said = (await response.json()) as { title?: unknown; picture?: unknown } | null;
    if (typeof said?.title === 'string' && said.title.trim() !== '') game.title = said.title.trim();
    if (typeof said?.picture === 'string' && said.picture !== '') {
      // The picture's address is relative to the game's own folder, as its links are.
      game.picture = new URL(said.picture, new URL(address, location.href)).href;
    }
  } catch {
    // No arcade.json, or one that isn't JSON.
  }
  return game;
}
