// Draws a player, as SVG.
//
// The contract: an avatar is what a player wears, one item in a slot and a color where they
// chose one. A player whose avatar is `{}` is drawn as the plain character, and an item this
// script doesn't know is left off, not an error. A game never reads an avatar itself.
//
// So everything here copes with whatever an avatar holds. Only this list's own art and a
// checked color ever reach the picture, never a word a player or another script wrote.

import { isColor, turned } from './colors';
import type { Item } from './item';
import { itemCalled, slotOf } from './items';
import { BRIM, HEIGHT, HOME, LIMBS, LINE, type Part, SLOTS, type Slot, WIDTH } from './rig';

/** Nobody is drawn with no body, no face or no clothes: these stand in for a slot left empty. */
export const PLAIN: Partial<Record<Slot, string>> = {
  body: 'body.round',
  face: 'face.smile',
  top: 'top.tee',
  bottom: 'bottom.shorts',
};

type Worn = { item: Item; tint: string; chose: boolean };

export type Drawing = {
  /** The part of the canvas to show, as `x y width height`. All of it unless given. */
  view?: string;
  /** What a screen reader calls the picture. Without it the picture is decoration. */
  label?: string;
  /** How big the picture says it is, for an image. An element is sized by its page. */
  size?: { width: number; height: number };
};

/**
 * The picture is drawn a group at a time, from the back to the front: what hangs behind the
 * character, each leg, each arm, the trunk, the head, and what the hand holds.
 */
export const GROUPS = ['back', 'legL', 'legR', 'armL', 'armR', 'trunk', 'head', 'held'] as const;
export type Group = (typeof GROUPS)[number];

/** One run of drawing that moves as a piece: the art, and the part of the body it is on. */
export type Layer = { group: Group; part: Part; art: string };

export type Dressed = {
  /** What the layers refer to, such as the clip that hides hair under a hat. */
  defs: string;
  layers: Layer[];
  /** The color of the body, for a hand drawn over something it holds. */
  skin: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

function wornIn(avatar: unknown, slot: Slot): Worn | undefined {
  const sent = isRecord(avatar) ? avatar[slot] : undefined;
  const named = isRecord(sent) ? itemCalled(sent.item) : undefined;
  const known = named && slotOf(named) === slot ? named : undefined;
  const item = known ?? itemCalled(PLAIN[slot]);
  if (!item) return undefined;
  const chosen =
    known && item.color && isRecord(sent) && isColor(sent.color) ? sent.color : undefined;
  return { item, tint: chosen ?? item.color ?? LINE, chose: chosen !== undefined };
}

const painted = (art: string, tint: string, skin: string) =>
  art
    .replaceAll('{tint}', tint)
    .replaceAll('{shade}', turned(tint, -0.25))
    .replaceAll('{light}', turned(tint, 0.35))
    .replaceAll('{skin}', skin)
    .replaceAll('{line}', LINE);

// Each picture's clip has a name of its own, so one picture leaving the page can't undress
// another.
let pictures = 0;

const TRUNK: readonly Part[] = ['torso', 'pelvis'];

/**
 * Everything an avatar wears, as layers from the back of the picture to the front. Each is
 * drawn where it sits on the character standing at rest, and belongs to one part of the body.
 */
export function dressed(avatar: unknown): Dressed {
  const worn = new Map<Slot, Worn>();
  for (const slot of SLOTS) {
    const found = wornIn(avatar, slot);
    if (found) worn.set(slot, found);
  }
  const skin = worn.get('body')?.tint ?? LINE;
  // A mustache or a beard is the color of the hair, until the player gives it one of its own.
  const beard = worn.get('beard');
  const hair = worn.get('hair');
  if (beard && hair && !beard.chose) beard.tint = hair.tint;
  const hat = worn.get('head')?.item;
  const underHat = hat?.coversHair === true;
  const brim = hat?.brim ?? BRIM;
  pictures += 1;
  const clip = `jamma-under-hat-${pictures}`;

  // A boot that goes on over the trousers is drawn after them.
  const order: Slot[] = [...SLOTS];
  if (worn.get('feet')?.item.overTrousers) {
    order.splice(order.indexOf('feet'), 1);
    order.splice(order.indexOf('bottom') + 1, 0, 'feet');
  }

  const layers: Layer[] = [];
  const add = (group: Group, part: Part, slot: Slot, art: string | undefined) => {
    const found = worn.get(slot);
    if (!found || !art) return;
    const drawn = painted(art, found.tint, skin);
    layers.push({
      group,
      part,
      art: slot === 'hair' && underHat ? `<g clip-path="url(#${clip})">${drawn}</g>` : drawn,
    });
  };
  // What an item puts on these parts: every outline first, then every color, so two lengths
  // of a limb meet with no line across the joint.
  const pieces = (group: Group, slot: Slot, parts: readonly Part[]) => {
    const on = worn.get(slot)?.item.parts;
    if (!on) return;
    for (const part of parts) add(group, part, slot, on[part]?.outline);
    for (const part of parts) add(group, part, slot, on[part]?.fill);
  };

  for (const slot of order) add('back', HOME[slot], slot, worn.get(slot)?.item.back);
  for (const limb of LIMBS) {
    for (const slot of order) pieces(limb, slot, [`${limb}.upper`, `${limb}.lower`]);
  }
  for (const slot of order) {
    pieces('trunk', slot, TRUNK);
    if (TRUNK.includes(HOME[slot])) add('trunk', HOME[slot], slot, worn.get(slot)?.item.front);
  }
  for (const slot of order) {
    pieces('head', slot, ['head']);
    if (HOME[slot] === 'head') add('head', 'head', slot, worn.get(slot)?.item.front);
  }
  add('held', HOME.hand, 'hand', worn.get('hand')?.item.front);

  return {
    defs: underHat
      ? `<clipPath id="${clip}"><rect x="0" y="${brim}" width="${WIDTH}" height="${HEIGHT - brim}"/></clipPath>`
      : '',
    layers,
    skin,
  };
}

/** The whole picture, as the text of one `<svg>` element. */
export function picture(avatar: unknown, { view, label, size }: Drawing = {}): string {
  const { defs, layers } = dressed(avatar);
  const says = label
    ? ` role="img" aria-label="${label.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')}"`
    : ' aria-hidden="true"';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view ?? `0 0 ${WIDTH} ${HEIGHT}`}"` +
    (size ? ` width="${size.width}" height="${size.height}"` : '') +
    `${says}>` +
    defs +
    layers.map((layer) => layer.art).join('') +
    '</svg>'
  );
}
