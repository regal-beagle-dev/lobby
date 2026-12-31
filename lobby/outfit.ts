// What a player wears, and the changes the dressing room makes to it.
//
// The contract: an avatar is one item in a slot, and a color where the player chose one. A
// change replaces the whole avatar, so each function here gives back a whole new one.

import { BRIGHT, EYES, HAIR, SKIN } from '../jamma/avatar/colors';
import { buildOf, PLAIN } from '../jamma/avatar/draw';
import type { Item } from '../jamma/avatar/item';
import { itemCalled, itemsIn, slotOf } from '../jamma/avatar/items';
import { HIGHEST_NUMBER } from '../jamma/avatar/numbers';
import { type Slot, VIEWS } from '../jamma/avatar/rig';

/** An avatar as the contract keeps it. Only the body has a `tall` and a `wide`. */
export type Avatar = Record<
  string,
  { item: string; color?: string; tall?: number; wide?: number; number?: number }
>;

/**
 * The heights the dressing room offers, in percent, with the ones that have names. Past
 * `tallest` is for grown-ups: the slider only goes on after a PIN.
 */
export const HEIGHTS = {
  smallest: 80,
  tallest: 100,
  grownUp: 140,
  named: [
    { at: 80, name: 'Small' },
    { at: 90, name: 'Middle' },
    { at: 100, name: 'Tall' },
  ],
} as const;

/** The widths it offers, to anybody. */
export const WIDTHS = { thinnest: 85, widest: 135 } as const;

export type Size = { tall: number; wide: number };

/** How tall and how wide a body is, in percent. */
export function sizeOf(avatar: Avatar): Size {
  const { tall, wide } = buildOf(avatar);
  return { tall: Math.round(tall * 100), wide: Math.round(wide * 100) };
}

/**
 * Makes the body a size. It becomes the one body every size is a size of, in the skin it
 * was, and a size that is the usual isn't written down.
 */
export function sized(avatar: Avatar, size: Partial<Size>): Avatar {
  const { tall, wide } = { ...sizeOf(avatar), ...size };
  const { color, number } = avatar.body ?? {};
  return {
    ...avatar,
    body: {
      item: PLAIN.body as string,
      ...(color ? { color } : {}),
      ...(tall === 100 ? {} : { tall }),
      ...(wide === 100 ? {} : { wide }),
      ...(number === undefined ? {} : { number }),
    },
  };
}

/** The number a player likes on a shirt, if they have picked one. */
export const numberOn = (avatar: Avatar): number | undefined => {
  const { number } = avatar.body ?? {};
  return number !== undefined && Number.isInteger(number) && number >= 0 && number <= HIGHEST_NUMBER
    ? number
    : undefined;
};

/** The avatar with a number on its body, or with none. The rest of the body is as it was. */
export function numbered(avatar: Avatar, number: number | undefined): Avatar {
  const { number: _was, ...body } = avatar.body ?? { item: PLAIN.body as string };
  const whole = number === undefined ? undefined : Math.round(number);
  const kept = whole !== undefined && whole >= 0 && whole <= HIGHEST_NUMBER;
  return { ...avatar, body: { ...body, ...(kept ? { number: whole } : {}) } };
}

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

// A body's size and its number are the player's, whatever else changes about the body.
const sizeIn = (avatar: Avatar, slot: Slot) => {
  const { tall, wide, number } = avatar[slot] ?? {};
  return {
    ...(tall === undefined ? {} : { tall }),
    ...(wide === undefined ? {} : { wide }),
    ...(number === undefined ? {} : { number }),
  };
};

/** Puts an item on. A color already chosen for that slot is kept, if the item takes one. */
export function wear(avatar: Avatar, item: Item): Avatar {
  const slot = slotOf(item);
  const chosen = avatar[slot]?.color;
  return {
    ...avatar,
    [slot]: {
      item: item.id,
      ...(item.color && chosen ? { color: chosen } : {}),
      ...sizeIn(avatar, slot),
    },
  };
}

export function takeOff(avatar: Avatar, slot: Slot): Avatar {
  const { [slot]: _off, ...rest } = avatar;
  return rest;
}

/** Colors what is in a slot, if it takes a color. */
export function tint(avatar: Avatar, slot: Slot, color: string): Avatar {
  const item = worn(avatar, slot);
  return item?.color
    ? { ...avatar, [slot]: { item: item.id, color, ...sizeIn(avatar, slot) } }
    : avatar;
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
