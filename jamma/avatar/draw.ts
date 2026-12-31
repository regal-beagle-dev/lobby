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
import { onFace, underNose } from './items/face';
import { FACES } from './moods';
import type { Mood } from './moves';
import { drawnNumber, numberOf } from './numbers';
import { REST, type Size, stance, USUAL, written } from './pose';
import { BRIM, HEIGHT, HOME, JOINTS, LIMBS, LINE, type Part, SLOTS, type Slot, WIDTH } from './rig';
import { filled, mirrored } from './shapes';

/** Nobody is drawn with no body, no face or no clothes: these stand in for a slot left empty. */
export const PLAIN: Partial<Record<Slot, string>> = {
  body: 'body.round',
  face: 'face.smile',
  iris: 'iris.round',
  nose: 'nose.button',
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
  /** Which way the character faces: at whoever is looking, unless it is `away`. */
  facing?: Facing;
};

export type Facing = 'front' | 'away';

/**
 * The picture is drawn a group at a time, from the back to the front: what hangs behind the
 * character, each leg, each arm, the trunk, the head, and what the hand holds.
 */
export const GROUPS = ['back', 'legL', 'legR', 'armL', 'armR', 'trunk', 'head', 'held'] as const;
export type Group = (typeof GROUPS)[number];

/** One run of drawing that moves as a piece: the art, the part it is on, and its slot. */
export type Layer = { group: Group; part: Part; slot: Slot; art: string };

export type Dressed = {
  /** What the layers refer to, such as the clip that hides hair under a hat. */
  defs: string;
  layers: Layer[];
  /** The color of the body, for a hand drawn over something it holds. */
  skin: string;
  /** How big the body is under the head: how tall, and how wide for its height. */
  build: Size;
  /** The player's own eyes, for a face that is put on over theirs. */
  eyes: Eyes;
  /** The hair that covers the side of a head turned away, or nothing for a bare head. */
  sideHair: string;
};

/** The player's two eyes, drawn and ready to go in a face. */
export type Eyes = { left: string; right: string };
const withEyes = (art: string, eyes: Eyes) =>
  art.replaceAll('{eyeL}', eyes.left).replaceAll('{eyeR}', eyes.right);

// A nose, a beard and glasses each say where on the face they are, as a face's own parts do,
// so a head that turns carries them round. A beard sits under the nose, with the mouth.
const onTheFace = (slot: Slot, art: string) =>
  slot === 'nose'
    ? onFace(120, art, 116, true)
    : slot === 'beard'
      ? onFace(120, underNose(art), 138)
      : slot === 'eyes'
        ? onFace(120, art)
        : slot === 'hair'
          ? `<g class="jamma-hair">${art}</g>`
          : slot === 'head'
            ? `<g class="jamma-hat">${art}</g>`
            : art;

// From behind, a head of hair covers everything its fringe leaves open at the front.
const BACK_OF_HAIR = filled(
  'M57 104 C51 58 86 34 120 34 C154 34 189 58 183 104 C182 130 158 146 120 146 C82 146 58 130 57 104 Z',
  '{tint}',
);
/** The name hair tied behind the head is drawn under. */
export const TAIL = 'jamma-tail';
/** A skirt, or the skirt of a dress, is marked too, so a figure can swing it with the legs. */
export const SKIRT = 'jamma-skirt';
const hung = (art: string | undefined) => (art ? `<g class="${SKIRT}">${art}</g>` : undefined);
// How far a head has turned, as a share of all the way, by the time a tail is right round.
const TAIL_IS_ROUND = 0.7;

/**
 * Which side of the head hair tied behind it shows on: 1 for the right of the picture, where
 * it is drawn, -1 for the left, and in between while it goes round the back. It is behind
 * the head, so it is on the side the head has turned away from, and seen from behind it is
 * on the other side from where the front shows it.
 */
export function tailSide(look: number, away: boolean): number {
  if (away) return -1;
  if (look <= 0) return 1;
  return Math.cos(Math.PI * Math.min(1, look / TAIL_IS_ROUND));
}

// What there is to see of a face from behind.
const FACE_SLOTS: readonly Slot[] = ['face', 'iris', 'nose', 'beard', 'eyes'];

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

// A size is a whole number of percent, as the contract has it. Anything else is the usual.
const SMALLEST = 50;
const BIGGEST = 200;
const share = (percent: unknown, usual: number): number =>
  typeof percent === 'number' &&
  Number.isInteger(percent) &&
  percent >= SMALLEST &&
  percent <= BIGGEST
    ? percent / 100
    : usual;

/**
 * How big an avatar's body is. The body says, in percent. One of the smaller bodies is its
 * own height until it does.
 */
export function buildOf(avatar: unknown): Size {
  const body = isRecord(avatar) && isRecord(avatar.body) ? avatar.body : {};
  return {
    tall: share(body.tall, wornIn(avatar, 'body')?.item.build ?? 1),
    wide: share(body.wide, 1),
  };
}

// A shirt's number is the color of whatever is light on it.
const NUMBER_COLOR = '#f2f4fb';

const painted = (art: string, tint: string, skin: string, number?: number) =>
  art
    .replaceAll('{number}', drawnNumber(number, NUMBER_COLOR))
    .replaceAll('{tint}', tint)
    .replaceAll('{shade}', turned(tint, -0.25))
    .replaceAll('{light}', turned(tint, 0.35))
    .replaceAll('{skindark}', turned(skin, -0.24))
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
export function dressed(avatar: unknown, facing: Facing = 'front'): Dressed {
  const away = facing === 'away';
  const worn = new Map<Slot, Worn>();
  for (const slot of SLOTS) {
    if (away && FACE_SLOTS.includes(slot)) continue;
    const found = wornIn(avatar, slot);
    if (found) worn.set(slot, found);
  }
  const skin = worn.get('body')?.tint ?? LINE;
  const number = numberOf(avatar);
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

  // The player's own eyes, which a face with open eyes shows: one, and its mirror image.
  const iris = worn.get('iris');
  const eye = iris ? painted(iris.item.front, iris.tint, skin) : '';
  const eyes: Eyes = {
    left: onFace(98, `<g class="jamma-eye">${eye}</g>`),
    right: onFace(142, `<g class="jamma-eye">${mirrored(eye)}</g>`),
  };

  const layers: Layer[] = [];
  // A hat hides the hair above its brim, but not hair that is `loose` of it.
  const add = (group: Group, part: Part, slot: Slot, art: string | undefined, loose = false) => {
    const found = worn.get(slot);
    // The eyes are drawn by the face that shows them, not as a layer of their own.
    if (!found || !art || slot === 'iris') return;
    const drawn = onTheFace(slot, withEyes(painted(art, found.tint, skin, number), eyes));
    const hidden = slot === 'hair' && underHat && !loose;
    // Hair tied behind is marked, so a figure can bring it round as the head turns.
    const tail = loose ? `<g class="${TAIL}">${drawn}</g>` : drawn;
    layers.push({
      group,
      part,
      slot,
      art: hidden ? `<g clip-path="url(#${clip})">${tail}</g>` : tail,
    });
  };
  // From behind an item shows its back, and what hung behind the character hangs over it.
  const facingArt = (slot: Slot): string | undefined => {
    const item = worn.get(slot)?.item;
    if (!item || !away) return item?.front;
    if (item.rear !== undefined) return item.rear;
    // Hair tied behind is drawn by itself, after the rest, so a hat can leave it showing.
    const behind = item.tied ? '' : (item.back ?? '');
    return (slot === 'hair' ? item.front + BACK_OF_HAIR : item.front) + behind;
  };
  // What an item puts on these parts: every outline first, then every color, so two lengths
  // of a limb meet with no line across the joint.
  const pieces = (group: Group, slot: Slot, parts: readonly Part[]) => {
    const on = worn.get(slot)?.item.parts;
    if (!on) return;
    for (const part of parts) add(group, part, slot, on[part]?.outline);
    for (const part of parts) add(group, part, slot, on[part]?.fill);
  };

  if (!away) {
    for (const slot of order) {
      const item = worn.get(slot)?.item;
      add('back', HOME[slot], slot, item?.back, item?.tied === true);
    }
  }
  for (const limb of LIMBS) {
    for (const slot of order) pieces(limb, slot, [`${limb}.upper`, `${limb}.lower`]);
  }
  const cover = hair && !hair.item.bare ? painted(BACK_OF_HAIR, hair.tint, skin) : '';
  const sideHair = cover && underHat ? `<g clip-path="url(#${clip})">${cover}</g>` : cover;

  for (const slot of order) {
    pieces('trunk', slot, TRUNK);
    const item = worn.get(slot)?.item;
    // The skirt of a dress hangs from the hips, under the rest of the dress.
    add('trunk', 'pelvis', slot, hung(away ? (item?.skirtRear ?? item?.skirt) : item?.skirt));
    if (!TRUNK.includes(HOME[slot])) continue;
    add('trunk', HOME[slot], slot, item?.sways ? hung(facingArt(slot)) : facingArt(slot));
  }
  for (const slot of order) {
    pieces('head', slot, ['head']);
    if (HOME[slot] !== 'head') continue;
    add('head', 'head', slot, facingArt(slot));
    const item = worn.get(slot)?.item;
    if (away && item?.tied && item.rear === undefined) add('head', 'head', slot, item.back, true);
  }
  add('held', HOME.hand, 'hand', facingArt('hand'));

  return {
    defs: underHat
      ? `<clipPath id="${clip}"><rect x="0" y="${brim}" width="${WIDTH}" height="${HEIGHT - brim}"/></clipPath>`
      : '',
    layers,
    skin,
    build: buildOf(avatar),
    eyes,
    sideHair,
  };
}

/** This script's own art in one color, such as a glove in a team's. */
export const inColor = (art: string, color: unknown, otherwise: string): string =>
  painted(art, isColor(color) ? color : otherwise, otherwise);

/** A face for a feeling, in place of the player's own for a moment, with the player's eyes. */
export const moodFace = (mood: Mood, skin: string, eyes: Eyes): string =>
  withEyes(painted(FACES[mood], LINE, skin), eyes);

const WHOLE = `0 0 ${WIDTH} ${HEIGHT}`;
const NECK_UP = JOINTS.ground.y - JOINTS.neck.y;

/**
 * How much smaller a body this tall is drawn to fit the picture, from the ground up. Its
 * head stands that much higher than the picture has room for, and so does a hat on it.
 */
export const fitted = (tall: number): number =>
  Math.min(1, JOINTS.ground.y / (JOINTS.ground.y + NECK_UP * (tall - 1)));

/** The whole picture, as the text of one `<svg>` element. */
export function picture(avatar: unknown, { view, label, size, facing }: Drawing = {}): string {
  const { defs, layers, build: own } = dressed(avatar, facing);
  // A close-up is framed for the body every item is drawn on, so that is the body it shows.
  const build = view && view !== WHOLE ? USUAL : own;
  // Another size is the same drawing, moved to where a body that size puts each part.
  const stood =
    build.tall === 1 && build.wide === 1 ? undefined : stance(REST, 'right', false, build);
  const fits = fitted(build.tall);
  const { x, y } = JOINTS.ground;
  const all = (art: string) =>
    fits === 1
      ? art
      : `<g transform="matrix(${fits} 0 0 ${fits} ${x * (1 - fits)} ${y * (1 - fits)})">${art}</g>`;
  const placed = ({ group, part, art }: Layer) =>
    stood
      ? `<g transform="${written(group === 'held' ? stood.held : stood.parts[part])}">${art}</g>`
      : art;
  const says = label
    ? ` role="img" aria-label="${label.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')}"`
    : ' aria-hidden="true"';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view ?? `0 0 ${WIDTH} ${HEIGHT}`}"` +
    (size ? ` width="${size.width}" height="${size.height}"` : '') +
    `${says}>` +
    defs +
    all(layers.map(placed).join('')) +
    '</svg>'
  );
}
