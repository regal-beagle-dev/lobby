// What a player wears, and the changes the dressing room makes to it.
//
// The contract: an avatar is one item in a slot, and a color where the player chose one. A
// change replaces the whole avatar, so each function here gives back a whole new one.

import { BRIGHT, EYES, HAIR, SKIN } from '../jamma/avatar/colors';
import { PLAIN } from '../jamma/avatar/draw';
import type { Item } from '../jamma/avatar/item';
import { itemCalled, itemsIn, slotOf } from '../jamma/avatar/items';
import { type Slot, VIEWS } from '../jamma/avatar/rig';

/** An avatar as the contract keeps it. */
export type Avatar = Record<string, { item: string; color?: string }>;

/**
 * The dressing room's racks, in the order a kid dresses: themselves, their clothes, then the
 * things that are won. `view` is the part of the picture a rack's choices are shown in.
 */
export const RACKS = [
  { slot: 'body', name: 'Body', view: VIEWS.body },
  { slot: 'hair', name: 'Hair', view: VIEWS.hair },
  { slot: 'face', name: 'Face', view: VIEWS.face },
  { slot: 'iris', name: 'Eyes', view: VIEWS.iris },
  { slot: 'nose', name: 'Nose', view: VIEWS.nose },
  { slot: 'beard', name: 'Beard', view: VIEWS.beard },
  { slot: 'top', name: 'Top', view: VIEWS.top },
  { slot: 'bottom', name: 'Bottom', view: VIEWS.bottom },
  { slot: 'socks', name: 'Socks', view: VIEWS.socks },
  { slot: 'feet', name: 'Shoes', view: VIEWS.feet },
  { slot: 'head', name: 'Hat', view: VIEWS.head },
  { slot: 'eyes', name: 'Glasses', view: VIEWS.eyes },
  { slot: 'waist', name: 'Belt', view: VIEWS.waist },
  { slot: 'hand', name: 'Hold', view: VIEWS.hand },
] as const satisfies readonly { slot: Slot; name: string; view: string }[];

export type Rack = (typeof RACKS)[number];

const DRESSED_FIRST: readonly Slot[] = ['body', 'hair', 'face', 'top', 'bottom', 'feet'];
const WON: readonly Slot[] = ['head', 'eyes', 'waist', 'hand'];

/** Nobody goes without a body, a face or clothes. Anything else can come off. */
export const comesOff = (slot: Slot): boolean => PLAIN[slot] === undefined;

/** The colors a rack offers. Any other color can still be chosen. */
export const colorsFor = (slot: Slot): readonly string[] =>
  slot === 'body'
    ? SKIN
    : slot === 'hair' || slot === 'beard'
      ? HAIR
      : slot === 'iris'
        ? EYES
        : BRIGHT;

/** Whether a player can wear it: it is free, or it is among what they have. */
export const canWear = (item: Item, theirs: ReadonlySet<string>): boolean =>
  item.cost === 0 || theirs.has(item.id);

/** What is in a slot: what the avatar names, or what the plain character has there. */
export function worn(avatar: Avatar, slot: Slot): Item | undefined {
  const named = itemCalled(avatar[slot]?.item);
  return named && slotOf(named) === slot ? named : itemCalled(PLAIN[slot]);
}

/** Puts an item on. A color already chosen for that slot is kept, if the item takes one. */
export function wear(avatar: Avatar, item: Item): Avatar {
  const slot = slotOf(item);
  const chosen = avatar[slot]?.color;
  return {
    ...avatar,
    [slot]: item.color && chosen ? { item: item.id, color: chosen } : { item: item.id },
  };
}

export function takeOff(avatar: Avatar, slot: Slot): Avatar {
  const { [slot]: _off, ...rest } = avatar;
  return rest;
}

/** Colors what is in a slot, if it takes a color. */
export function tint(avatar: Avatar, slot: Slot, color: string): Avatar {
  const item = worn(avatar, slot);
  return item?.color ? { ...avatar, [slot]: { item: item.id, color } } : avatar;
}

type Pick = <Thing>(from: readonly Thing[]) => Thing | undefined;
const atRandom: Pick = (from) => from[Math.floor(Math.random() * from.length)];

function dressed(slot: Slot, among: readonly Item[], pick: Pick): Avatar {
  const item = pick(among);
  if (!item) return {};
  const color = item.color ? pick(colorsFor(slot)) : undefined;
  return { [slot]: color ? { item: item.id, color } : { item: item.id } };
}

/** A look for a new player, out of what is free: something to start from, not a blank. */
export function starter(pick: Pick = atRandom): Avatar {
  return Object.assign(
    {},
    ...DRESSED_FIRST.map((slot) =>
      dressed(
        slot,
        // Every new player starts the same size. Which body is theirs is for them to say.
        itemsIn(slot).filter(
          (item) => item.cost === 0 && (slot !== 'body' || item.id === PLAIN.body),
        ),
        pick,
      ),
    ),
  );
}

/**
 * A new outfit out of what the player can wear. Their body stays as it is, and each thing
 * they have won is as likely to be left off as put on.
 */
export function surprise(
  avatar: Avatar,
  theirs: ReadonlySet<string>,
  pick: Pick = atRandom,
): Avatar {
  const mine = (slot: Slot) => itemsIn(slot).filter((item) => canWear(item, theirs));
  const clothes = DRESSED_FIRST.filter((slot) => slot !== 'body').map((slot) =>
    dressed(slot, mine(slot), pick),
  );
  const extras = WON.map((slot) => (pick([true, false]) ? dressed(slot, mine(slot), pick) : {}));
  return Object.assign(avatar.body ? { body: avatar.body } : {}, ...clothes, ...extras);
}
