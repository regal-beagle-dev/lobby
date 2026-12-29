// The list of items: everything an avatar can wear or hold.
//
// The contract: the lobby keeps this list, at `/avatar/items.json`, and nothing else keeps
// one. An item goes there before a game awards it, and its id never changes afterwards.
//
// `items.json` is that list, served as it is: each item's id, name and cost. How each one is
// drawn is in `items/`, under the same id.

import type { Art, Item } from './item';
import { beard } from './items/beard';
import { body } from './items/body';
import { bottom, feet, top, waist } from './items/clothes';
import { eyes } from './items/eyes';
import { face } from './items/face';
import { hair } from './items/hair';
import { hand } from './items/hand';
import { head } from './items/head';
import { iris } from './items/iris';
import { noses } from './items/nose';
import { socks } from './items/socks';
import list from './items.json' with { type: 'json' };
import type { Slot } from './rig';

/** Every drawing there is, by its item's id. */
export const art: Record<string, Art> = {
  ...body,
  ...hair,
  ...face,
  ...iris,
  ...noses,
  ...beard,
  ...top,
  ...bottom,
  ...socks,
  ...feet,
  ...head,
  ...eyes,
  ...waist,
  ...hand,
};

// An item on the list that nobody has drawn can't be worn, so it isn't offered.
export const items: readonly Item[] = list.items.flatMap((listed) => {
  const drawn = art[listed.id];
  return drawn ? [{ ...listed, ...drawn }] : [];
});

const byId = new Map(items.map((item) => [item.id, item]));

export const itemCalled = (id: unknown): Item | undefined =>
  typeof id === 'string' ? byId.get(id) : undefined;

/** The slot an item goes in: the part of its id before the dot. */
export const slotOf = (item: Item): Slot => item.id.slice(0, item.id.indexOf('.')) as Slot;

export const itemsIn = (slot: Slot): Item[] => items.filter((item) => slotOf(item) === slot);
