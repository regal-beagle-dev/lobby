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
  'iris',
  'nose',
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
  iris: '50 34 140 140',
  nose: '50 34 140 140',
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

/**
 * The parts of the body, each one stiff piece that moves as a whole. A limb is two of them,
 * meeting at an elbow or a knee. `L` is the side on the left of the picture.
 */
export const PARTS = [
  'head',
  'torso',
  'pelvis',
  'armL.upper',
  'armL.lower',
  'armR.upper',
  'armR.lower',
  'legL.upper',
  'legL.lower',
  'legR.upper',
  'legR.lower',
] as const;

export type Part = (typeof PARTS)[number];

/** The limbs, in the order they are drawn: legs, then arms. */
export const LIMBS = ['legL', 'legR', 'armL', 'armR'] as const;
export type Limb = (typeof LIMBS)[number];

export type Point = { x: number; y: number };

/**
 * Where each joint is on the canvas while the character stands at rest. A limb is drawn
 * along the lines between its joints, and clothes follow the same lines.
 */
export const JOINTS = {
  ground: { x: 120, y: 300 },
  waist: { x: 120, y: 232 },
  neck: { x: 120, y: 152 },
  shoulderL: { x: 86, y: 172 },
  elbowL: { x: 75, y: 196 },
  handL: { x: 64, y: 220 },
  shoulderR: { x: 154, y: 172 },
  elbowR: { x: 165, y: 196 },
  handR: { x: 176, y: 220 },
  hipL: { x: 106, y: 232 },
  kneeL: { x: 106, y: 258 },
  footL: { x: 106, y: 284 },
  hipR: { x: 134, y: 232 },
  kneeR: { x: 134, y: 258 },
  footR: { x: 134, y: 284 },
} as const satisfies Record<string, Point>;

export type Joint = keyof typeof JOINTS;

/** The part of the body each slot's own drawing is on, and moves with. */
export const HOME: Record<Slot, Part> = {
  body: 'torso',
  socks: 'pelvis',
  feet: 'pelvis',
  bottom: 'pelvis',
  top: 'torso',
  waist: 'pelvis',
  face: 'head',
  iris: 'head',
  nose: 'head',
  beard: 'head',
  hair: 'head',
  eyes: 'head',
  head: 'head',
  hand: 'armR.lower',
};

/** The torso, from the shoulders to a hem at this height. */
export const torso = (hem: number) => `M82 180 Q82 150 110 150 H130 Q158 150 158 180 V${hem} H82 Z`;

/** The hand that holds things. */
export const GRIP: Point = JOINTS.handR;
