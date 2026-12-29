// The rig: the one character every item is drawn to fit.
//
// The contract: an avatar is one character with slots, and a slot holds one item. Every item
// is drawn on this same canvas, at this same size, around these same limbs. So nothing has to
// be placed when a player wears it, and any hat fits any player.

/** The canvas every item is drawn on. */
export const WIDTH = 240;
export const HEIGHT = 320;

/** The contract's slots, from the back of the picture to the front. */
export const SLOTS = [
  'body',
  'socks',
  'feet',
  'bottom',
  'top',
  'waist',
  'face',
  'beard',
  'hair',
  'eyes',
  'head',
  'hand',
] as const;

export type Slot = (typeof SLOTS)[number];

/** The part of the canvas that shows a slot's items close up, as `x y width height`. */
export const VIEWS: Record<Slot, string> = {
  body: '0 0 240 320',
  hair: '10 4 220 220',
  face: '50 34 140 140',
  beard: '50 34 140 140',
  top: '40 130 160 160',
  bottom: '50 180 140 140',
  feet: '70 216 100 100',
  socks: '70 216 100 100',
  head: '10 -10 220 220',
  eyes: '50 34 140 140',
  waist: '60 160 120 120',
  hand: '80 50 160 270',
};

/** The dark line around every shape, so the character reads on a light page or a dark one. */
export const LINE = '#1d2136';

/** Where a hat's brim sits. Hair above it is hidden under a hat that covers the hair. */
export const BRIM = 74;

// The limbs, as the lines they are drawn along. Clothes follow the same lines.
export const ARM_LEFT = 'M86 172 L64 220';
export const ARM_RIGHT = 'M154 172 L176 220';
export const LEG_LEFT = 'M106 232 V284';
export const LEG_RIGHT = 'M134 232 V284';

/** The torso, from the shoulders to a hem at this height. */
export const torso = (hem: number) => `M82 180 Q82 150 110 150 H130 Q158 150 158 180 V${hem} H82 Z`;

/** The hand that holds things. */
export const GRIP = { x: 176, y: 220 };
