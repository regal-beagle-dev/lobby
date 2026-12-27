// What a player has: the items they have won, or been given, beyond the free ones.
//
// The contract: `GET /players/<player>/items` lists each item once, oldest first, with when
// and how they got it. Free items belong to everyone and are never listed.

import { callAsDevice } from './device';
import { heardAllItems, knownItems, noteAllItemsHeard, rememberItems } from './store';

export type Held = {
  item: string;
  at: string;
  /** `won` in a game, `given` by a grown-up, or `bought` with points. */
  how: string;
  /** The game whose run awarded it. */
  game: string | null;
  /** What a grown-up wrote with a gift. */
  note: string | null;
  cost: number | null;
};

/** What conduit says a player has, or nothing if it can't be asked. */
export async function heldBy(player: string): Promise<Held[] | undefined> {
  try {
    const answer = await callAsDevice('GET', `/players/${player}/items`);
    const list = (answer.body as { items?: unknown } | null)?.items;
    return answer.status === 200 && Array.isArray(list) ? (list as Held[]) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A player has just won this, here. Notes it on the device, and says whether the device
 * hadn't known they had it.
 */
export async function justWon(player: string, item: string): Promise<boolean> {
  const known = (await knownItems(player)) ?? [];
  if (known.includes(item)) return false;
  await rememberItems(player, [...known, item]);
  return true;
}

/**
 * The whole of what a player has, as conduit lists it. Notes it on the device, and says
 * which of it the device hadn't heard of. The first time a device is given a player's list
 * it is told quietly: all of it would be news, however long ago it was won.
 */
export async function news(player: string, items: string[]): Promise<string[]> {
  const known = (await knownItems(player)) ?? [];
  const heardBefore = await heardAllItems(player);
  await rememberItems(player, [...known, ...items]);
  await noteAllItemsHeard(player);
  return heardBefore ? items.filter((item) => !known.includes(item)) : [];
}
