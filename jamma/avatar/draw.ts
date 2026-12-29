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
import { BRIM, HEIGHT, LINE, SLOTS, type Slot, WIDTH } from './rig';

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

/** The whole picture, as the text of one `<svg>` element. */
export function picture(avatar: unknown, { view, label, size }: Drawing = {}): string {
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

  const layer = (slot: Slot, side: 'back' | 'front' | 'over') => {
    const found = worn.get(slot);
    const art = found?.item[side];
    if (!found || !art) return '';
    const drawn = painted(art, found.tint, skin);
    return slot === 'hair' && underHat ? `<g clip-path="url(#${clip})">${drawn}</g>` : drawn;
  };

  const says = label
    ? ` role="img" aria-label="${label.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')}"`
    : ' aria-hidden="true"';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view ?? `0 0 ${WIDTH} ${HEIGHT}`}"` +
    (size ? ` width="${size.width}" height="${size.height}"` : '') +
    `${says}>` +
    (underHat
      ? `<clipPath id="${clip}"><rect x="0" y="${brim}" width="${WIDTH}" height="${HEIGHT - brim}"/></clipPath>`
      : '') +
    SLOTS.map((slot) => layer(slot, 'back')).join('') +
    // What goes over the bottoms comes straight after them: a tall boot's leg, over trousers.
    SLOTS.map(
      (slot) => layer(slot, 'front') + (slot === 'bottom' ? layer('feet', 'over') : ''),
    ).join('') +
    '</svg>'
  );
}
