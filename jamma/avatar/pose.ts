// A pose: how the character is standing, as a handful of numbers.
//
// The contract: a game asks for a move by name and never touches a limb. So everything about
// a body that bends is here, and a game only ever sees a pose as numbers to hand back.
//
// An angle is in degrees. For a joint of an arm or a leg, more is further out from the middle
// of the body, on either side, so a pose with the same numbers left and right is symmetrical.
// For the trunk and the head, more is leaning to the right of the picture.

import { JOINTS, type Part, type Point } from './rig';

const STANDING = {
  /** Where the whole character is, off the spot it stands on: to the right, and up. */
  x: 0,
  y: 0,
  /** The whole character leaning, about the spot it stands on. */
  turn: 0,
  /** Squash and stretch: how wide and how tall, as a share of its usual size. */
  wide: 1,
  tall: 1,
  /** How far the knees are bent with both feet on the ground, from 0 to 1. */
  crouch: 0,
  /**
   * How far the body is bent over at the waist, toward whoever is looking, from 0 to 1. It
   * brings the shoulders and the head down toward the hips, and so the hands toward the ground.
   */
  bow: 0,
  pelvis: 0,
  torso: 0,
  head: 0,
  shoulderL: 0,
  elbowL: 0,
  shoulderR: 0,
  elbowR: 0,
  hipL: 0,
  kneeL: 0,
  hipR: 0,
  kneeR: 0,
  /**
   * How far the body, and the head, are turned to face the right of the picture: 0 is facing
   * whoever is looking, 1 is side on, and less than 0 is to the left. A body side on is
   * narrower, with its far arm and leg behind it. A head side on is in profile.
   */
  yaw: 0,
  look: 0,
  /** How far a knee is lifted toward whoever is looking, from 0 to 1. */
  stepL: 0,
  stepR: 0,
  /**
   * How much a hand goes to a spot of its own, from 0 to 1, whatever its shoulder and elbow
   * say, and the spot: on the canvas of the character at rest, moving with the hips.
   */
  reachL: 0,
  handLX: JOINTS.handL.x,
  handLY: JOINTS.handL.y,
  reachR: 0,
  handRX: JOINTS.handR.x,
  handRY: JOINTS.handR.y,
  /** What the hand holds: its angle, upright at 0, and its length as a share of the whole. */
  held: 0,
  heldLong: 1,
  /** How much that angle is its own, whatever the arm does: 1, or 0 to turn with the forearm. */
  heldFree: 1,
  /** How much the other hand holds it too, from 0 to 1, and how far apart the hands slide. */
  grip: 0,
  gripSlide: 0,
  /**
   * Above a half an arm is in front of the trunk, and above one and a half in front of the
   * head too. Above a half the held thing is behind the head.
   */
  armLOver: 0,
  armROver: 0,
  heldBack: 0,
  /** Above a half, a leg is in front of the other leg and of the trunk: a knee lifted high. */
  legLOver: 0,
  legROver: 0,
};

export type Channel = keyof typeof STANDING;
export type Pose = Record<Channel, number>;
/** Standing at rest: the pose every item is drawn for. */
export const REST: Pose = STANDING;
export const CHANNELS = Object.keys(REST) as Channel[];

export type Hand = 'left' | 'right';

/** A pose from the few numbers that differ from standing at rest. */
export const posed = (some: Partial<Pose>): Pose => ({ ...REST, ...some });

/** The pose a share of the way from one to another. */
export function mix(from: Pose, to: Pose, share: number): Pose {
  const mixed = { ...to };
  for (const channel of CHANNELS) {
    mixed[channel] = from[channel] + (to[channel] - from[channel]) * share;
  }
  return mixed;
}

const SWAPS: [Channel, Channel][] = [
  ['shoulderL', 'shoulderR'],
  ['elbowL', 'elbowR'],
  ['hipL', 'hipR'],
  ['kneeL', 'kneeR'],
  ['stepL', 'stepR'],
  ['reachL', 'reachR'],
  ['handLY', 'handRY'],
  ['armLOver', 'armROver'],
  ['legLOver', 'legROver'],
];
const LEANS: Channel[] = ['x', 'turn', 'pelvis', 'torso', 'head', 'yaw', 'look'];

/** The same pose the other way round, for whoever bats or throws with the other hand. */
export function flipped(pose: Pose): Pose {
  const other = { ...pose };
  for (const [left, right] of SWAPS) {
    other[left] = pose[right];
    other[right] = pose[left];
  }
  for (const lean of LEANS) other[lean] = -pose[lean];
  other.handLX = 2 * JOINTS.ground.x - pose.handRX;
  other.handRX = 2 * JOINTS.ground.x - pose.handLX;
  return other;
}

/** A turn and a slide of the canvas, as SVG's `matrix(a b c d e f)`. */
export type Matrix = readonly [number, number, number, number, number, number];

export const STILL: Matrix = [1, 0, 0, 1, 0, 0];

/** The second, then the first. */
export const after = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

const chain = (...matrices: Matrix[]): Matrix => matrices.reduce(after);

const RADIANS = Math.PI / 180;

/** A turn about a spot, clockwise as the picture is seen. */
export function about(spot: Point, degrees: number): Matrix {
  const cos = Math.cos(degrees * RADIANS);
  const sin = Math.sin(degrees * RADIANS);
  return [
    cos,
    sin,
    -sin,
    cos,
    spot.x - cos * spot.x + sin * spot.y,
    spot.y - sin * spot.x - cos * spot.y,
  ];
}

const slide = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y];

const scaled = (spot: Point, wide: number, tall: number): Matrix => [
  wide,
  0,
  0,
  tall,
  spot.x * (1 - wide),
  spot.y * (1 - tall),
];

/** The canvas flipped left to right, which puts the right hand's things in the left. */
const MIRROR: Matrix = [-1, 0, 0, 1, 240, 0];

export const moved = (m: Matrix, spot: Point): Point => ({
  x: m[0] * spot.x + m[2] * spot.y + m[4],
  y: m[1] * spot.x + m[3] * spot.y + m[5],
});

/** A matrix as SVG writes one, for a `transform`. */
export const written = (m: Matrix) =>
  `matrix(${m.map((n) => Math.round(n * 1000) / 1000).join(' ')})`;

/**
 * How a moving figure's arms are bent now: what they were, moved toward what the stance just
 * worked out wants, by `step`. An arm that has only just started reaching is bent as wanted.
 */
export function bentToward(was: Bends, wants: { L?: Bend; R?: Bend }, step: number): Bends {
  const now: Bends = {};
  for (const side of ['L', 'R'] as const) {
    const wanted = wants[side];
    if (wanted === undefined) continue;
    const before = was[side];
    now[side] =
      before === undefined ? wanted : before + Math.max(-step, Math.min(step, wanted - before));
  }
  return now;
}

/** How far a matrix turns what it moves, in degrees. */
export const turnOf = (m: Matrix): number => Math.atan2(m[1], m[0]) / RADIANS;

/** What undoes a turn and a slide. */
export function inverse([a, b, c, d, e, f]: Matrix): Matrix {
  const size = a * d - b * c;
  return [d / size, -b / size, -c / size, a / size, (c * f - d * e) / size, (b * e - a * f) / size];
}

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

// A thigh is this long, and a knee lifted all the way hides this share of it.
const THIGH = JOINTS.kneeL.y - JOINTS.hipL.y;
const LIFT = 0.86;
// From a knee down to the ground under the foot.
const SHIN = JOINTS.ground.y - JOINTS.kneeL.y;
// Side on, how many degrees the knees come forward in a full crouch, which brings the body
// down as far as a crouch seen from the front, and how far a knee lifted all the way comes up.
const SQUATS = 65;
const KNEE_UP = 80;
// How far a shin leans back in a crouch seen side on, at most, in degrees.
const SHIN_LEANS = 9;
// Bent right over side on, the trunk leans this many degrees.
const TIPS = 52;
// Bent right over, the trunk looks this much shorter.
const BOWS = 0.55;

// How far out from straight down an arm hangs at rest, in degrees.
const SPLAY =
  Math.atan2(JOINTS.shoulderL.x - JOINTS.elbowL.x, JOINTS.elbowL.y - JOINTS.shoulderL.y) / RADIANS;

const ARM = Math.hypot(JOINTS.elbowL.x - JOINTS.shoulderL.x, JOINTS.elbowL.y - JOINTS.shoulderL.y);

const SIDES = {
  L: { sign: 1, shoulder: JOINTS.shoulderL, elbow: JOINTS.elbowL, hand: JOINTS.handL },
  R: { sign: -1, shoulder: JOINTS.shoulderR, elbow: JOINTS.elbowR, hand: JOINTS.handR },
} as const;
type Side = keyof typeof SIDES;

const wrapped = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

/** Which of the two ways an arm bends to reach a spot. */
export type Bend = 1 | -1;
/**
 * How each reaching arm is bent: 1 or -1, or somewhere between while it goes over from one to
 * the other. A figure hands back what it was given, moved a little toward what was wanted.
 */
export type Bends = { L?: number; R?: number };
// How much better the other way has to be before an arm bends over to it.
const STAYS_BENT = 0.6;
// How far back from straight down an elbow points on a body turned side on, in degrees.
const DOWN_AND_BACK = 24;

/**
 * The shoulder and elbow that put a hand on a spot, with the trunk where `trunk` puts it and
 * leaning `lean` degrees. `hang` is what a turned body takes off the shoulder, and `turned`
 * is how far round it is, from -1 to 1. Of the two ways an arm can bend to get there, it
 * takes the one whose elbow points more down and out. A spot out of reach is reached for
 * with a straight arm.
 */
export function reach(
  side: Side,
  spot: Point,
  lean = 0,
  trunk: Matrix = about(JOINTS.waist, lean),
  hang = 0,
  before?: number,
  turned = 0,
) {
  const { sign, shoulder, elbow } = SIDES[side];
  const from = moved(trunk, shoulder);
  const far = clamp(Math.hypot(spot.x - from.x, spot.y - from.y), 0.5, ARM * 2 - 0.01);
  const toward = Math.atan2(spot.y - from.y, spot.x - from.x);
  const open = Math.acos(far / (ARM * 2));
  // Out from a body turned side on is toward or away from whoever is looking, so there an
  // elbow points down, and a little back from the way the body faces.
  const out = side === 'R' ? 45 : 135;
  const downAndOut =
    (out + (90 + DOWN_AND_BACK * Math.sign(turned) - out) * Math.abs(turned)) * RADIANS;
  const good = (way: Bend) => Math.cos(toward + way * open - downAndOut);
  // An arm that is already bent one way stays that way until the other is clearly better.
  // Without that, a hand resting where the two are as good as each other flops between them.
  const better: Bend = good(1) >= good(-1) ? 1 : -1;
  const was = before === undefined || before === 0 ? undefined : before > 0 ? 1 : -1;
  const wants: Bend = was !== undefined && good(better) - good(was) < STAYS_BENT ? was : better;
  // On its way over from one to the other the elbow swings through, a little at a time.
  const upper = toward + clamp(before ?? wants, -1, 1) * open;
  const bend = { x: from.x + ARM * Math.cos(upper), y: from.y + ARM * Math.sin(upper) };
  const lower = Math.atan2(spot.y - bend.y, spot.x - bend.x);
  const hanging = Math.atan2(elbow.y - shoulder.y, elbow.x - shoulder.x);
  const atShoulder = wrapped((upper - hanging) / RADIANS - lean);
  const atElbow = wrapped((lower - hanging) / RADIANS - lean - atShoulder);
  return { shoulder: sign * atShoulder + hang, elbow: sign * atElbow, wants };
}

/** Where the other hand takes hold of what is held, down from the hand that holds it. */
export const SECOND_GRIP = 13;
/** How much further apart the two hands can slide, for a bunt. */
export const GRIP_SLIDE = 26;

type Bent = { shoulder: number; elbow: number };

// From one way of bending an arm a share of the way to another, the short way round.
const toward = (from: Bent, to: Bent, share: number): Bent => ({
  shoulder: from.shoulder + wrapped(to.shoulder - from.shoulder) * share,
  elbow: from.elbow + wrapped(to.elbow - from.elbow) * share,
});

/**
 * How big a body is under its head, as shares of the usual: how `tall`, and how `wide` for
 * its height, so a taller body of the same width is the same build.
 */
export type Size = { tall: number; wide: number };

export const USUAL: Size = { tall: 1, wide: 1 };

// A limb drawn from one joint to the next, made as much thicker across as the body is wider.
// Its joints stay where they are.
function thicker(from: Point, to: Point, wide: number): Matrix {
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  const across = { x: -(to.y - from.y) / far, y: (to.x - from.x) / far };
  const more = wide - 1;
  const [a, b, d] = [
    1 + more * across.x ** 2,
    more * across.x * across.y,
    1 + more * across.y ** 2,
  ];
  return [a, b, b, d, from.x - a * from.x - b * from.y, from.y - b * from.x - d * from.y];
}

/** Where each part of the body is, for a pose: a matrix for the art drawn on it. */
export type Stance = {
  parts: Record<Part, Matrix>;
  /** What the hand holds, when it was drawn at the right hand of the character at rest. */
  held: Matrix;
  /** The same, for a thing drawn upright with its grip at the origin. */
  thing: Matrix;
  /** Which way each reaching arm wants to be bent: what `before` should move toward. */
  bends: { L?: Bend; R?: Bend };
};

/**
 * Works a pose out into where everything is. `hand` is the one that holds things, and
 * `both` says whether what it holds is long enough for the other hand to take hold of too.
 * `size` is how big the body is under the head: a smaller player has the same head, and
 * holds the same sword, and a wider one has a wider trunk, thicker limbs, and shoulders and
 * hips further apart. `before` is how each reaching arm
 * was bent the last time, for a figure that is moving, so an elbow never flops over: it stays
 * as it was, or swings across a little at a time.
 */
export function stance(
  pose: Pose,
  hand: Hand = 'right',
  both = false,
  size: Size = USUAL,
  before: Bends = {},
): Stance {
  const build = size.tall;
  const girth = size.wide;
  const crouch = clamp(pose.crouch);
  const ground = JOINTS.ground;
  const root = chain(
    slide(pose.x, -pose.y),
    about(ground, pose.turn),
    scaled(ground, pose.wide * build, pose.tall * build),
  );
  const full = 1 / build;
  // A body turned to the side is narrower, and its shoulders and hips are closer together
  // across the picture. The trunk's drawing is squeezed. The limbs are not: each hangs from
  // where the turn puts its joint.
  const side = clamp(pose.yaw, -1, 1) * 90 * RADIANS;
  const middle = ground.x;
  // Bent over toward whoever is looking, the trunk is drawn shorter, from the waist, and what
  // hangs from it comes down. Bent over side on, it leans the way the body faces.
  const bow = clamp(pose.bow);
  const tipped = bow * TIPS * Math.sin(side);
  const upright = 1 - BOWS * bow * Math.abs(Math.cos(side));
  const waist = JOINTS.waist.y;
  // Knees bent toward whoever is looking, the thighs are drawn shorter and the body comes
  // down. Bent side on, the knees come forward and the shins go back, and it comes down as far.
  const facing = Math.sin(side);
  const headOn = Math.abs(Math.cos(side));
  // The knees go forward by one angle and the shins lean back by another, so that the feet
  // stay flat where they are.
  const bent = SQUATS * crouch * Math.abs(facing) * RADIANS;
  const leant = Math.asin((THIGH * Math.sin(bent)) / SHIN);
  const down = THIGH * (1 - Math.cos(bent)) + SHIN * (1 - Math.cos(leant));
  // A shin only leans back so far, or the foot at the end of it would be up on its toes. A
  // crouch deeper than that comes down as far by sitting back: the thighs go further round
  // and the hips go back behind the feet.
  const shinsBack = Math.min(SHIN_LEANS * RADIANS, leant);
  const kneesOut =
    shinsBack === leant
      ? bent
      : Math.acos(clamp(1 - (down - SHIN * (1 - Math.cos(shinsBack))) / THIGH, 0.03, 1));
  const satBack = (THIGH * Math.sin(kneesOut) - SHIN * Math.sin(shinsBack)) * Math.sign(facing);
  const sunk = crouch * LIFT * THIGH * headOn + down;
  const pelvis = chain(slide(-satBack, sunk), about(JOINTS.waist, pose.pelvis));
  const torso = after(pelvis, about(JOINTS.waist, pose.torso + tipped));
  const lean = pose.pelvis + pose.torso + tipped;

  const squeezed = scaled({ x: middle, y: waist }, (0.6 + 0.4 * Math.cos(side)) * girth, upright);
  const brought = (joint: Point, share: number) =>
    slide((middle - joint.x) * (1 - share), (waist - joint.y) * (1 - upright));
  const shoulders = (side_: Side) =>
    after(torso, brought(SIDES[side_].shoulder, Math.cos(side) * girth));
  const hips = (0.25 + 0.75 * Math.cos(side)) * girth;

  // At rest the arms hang out a little to each side. Side on, that is toward and away from
  // whoever is looking, so they are drawn hanging straight down.
  const hang = SPLAY * (1 - Math.cos(side));

  const arm = (side_: Side, shoulder: number, elbow: number) => {
    const { sign, shoulder: top, elbow: bend } = SIDES[side_];
    const upper = after(shoulders(side_), about(top, sign * (shoulder - hang)));
    return { upper, lower: after(upper, about(bend, sign * elbow)) };
  };
  const leg = (which: Side, hipTurn: number, kneeTurn: number, step: number) => {
    const sign = SIDES[which].sign;
    const hip = which === 'L' ? JOINTS.hipL : JOINTS.hipR;
    const knee = which === 'L' ? JOINTS.kneeL : JOINTS.kneeR;
    const lifted = clamp(Math.max(step, crouch));
    // A knee lifted further than the crouch is one foot off the ground.
    const raised = lifted - crouch;
    const short = 1 - LIFT * lifted * headOn;
    // Side on, a bent knee comes forward and a lifted one comes up in front, and the shin
    // hangs back under it.
    const way = Math.sign(facing);
    const forward = (kneesOut / RADIANS) * way + KNEE_UP * raised * facing;
    const back = ((kneesOut + shinsBack) / RADIANS) * way + KNEE_UP * raised * facing;
    const swung = chain(pelvis, brought(hip, hips), about(hip, sign * hipTurn - forward));
    return {
      upper: after(swung, scaled(hip, 1, short)),
      lower: chain(swung, slide(0, (short - 1) * THIGH), about(knee, sign * kneeTurn + back)),
    };
  };

  const drop = slide(0, sunk);
  const turned = clamp(pose.yaw, -1, 1);
  const holding: Side = hand === 'left' ? 'L' : 'R';
  const other: Side = holding === 'L' ? 'R' : 'L';
  // A hand with a spot of its own to go to takes its arm there, as far as the pose says.
  const bends: { L?: Bend; R?: Bend } = {};
  const angled = (side: Side) => {
    const [shoulder, elbow, share, x, y] =
      side === 'L'
        ? [pose.shoulderL, pose.elbowL, pose.reachL, pose.handLX, pose.handLY]
        : [pose.shoulderR, pose.elbowR, pose.reachR, pose.handRX, pose.handRY];
    if (clamp(share) === 0) return { shoulder, elbow };
    // A spot is where it is on a body of the usual width. On a wider one it is as much
    // further from the middle as the shoulders are, so a hand by a shoulder stays by it.
    const to = reach(
      side,
      moved(drop, { x: middle + (x - middle) * girth, y }),
      lean,
      shoulders(side),
      hang,
      before[side],
      turned,
    );
    bends[side] = to.wants;
    return toward({ shoulder, elbow }, to, clamp(share));
  };
  const angles = { L: angled('L'), R: angled('R') };
  const first = arm(holding, angles[holding].shoulder, angles[holding].elbow);
  const sign = holding === 'R' ? 1 : -1;
  const free = clamp(pose.heldFree) * turnOf(first.lower);
  const inHand = after(first.lower, about(SIDES[holding].hand, sign * pose.held - free));
  const thing = chain(inHand, slide(SIDES[holding].hand.x, SIDES[holding].hand.y), [
    sign * full,
    0,
    0,
    clamp(pose.heldLong, 0.05, 2) * full,
    0,
    0,
  ]);

  // The other hand takes hold too, as far as the pose says, wherever the first arm puts it.
  const grip = both ? clamp(pose.grip) : 0;
  if (grip > 0) {
    const up = (SECOND_GRIP + GRIP_SLIDE * clamp(pose.gripSlide)) / clamp(pose.heldLong, 0.05, 2);
    const onto = reach(
      other,
      moved(thing, { x: 0, y: up }),
      lean,
      shoulders(other),
      hang,
      before[other],
      turned,
    );
    bends[other] = onto.wants;
    angles[other] = toward(angles[other], onto, grip);
  }
  const second = arm(other, angles[other].shoulder, angles[other].elbow);
  const arms = holding === 'L' ? { L: first, R: second } : { L: second, R: first };
  const legL = leg('L', pose.hipL, pose.kneeL, pose.stepL);
  const legR = leg('R', pose.hipR, pose.kneeR, pose.stepR);

  const placed = (m: Matrix) => after(root, m);
  const limb = (m: Matrix, from: Point, to: Point) =>
    placed(girth === 1 ? m : after(m, thicker(from, to, girth)));
  const { shoulderL, elbowL, handL, shoulderR, elbowR, handR } = JOINTS;
  const { hipL, kneeL, footL, hipR, kneeR, footR } = JOINTS;
  return {
    parts: {
      head: placed(
        chain(
          torso,
          brought(JOINTS.neck, 0),
          about(JOINTS.neck, pose.head),
          scaled(JOINTS.neck, full, full),
        ),
      ),
      torso: placed(after(torso, squeezed)),
      pelvis: placed(after(pelvis, squeezed)),
      'armL.upper': limb(arms.L.upper, shoulderL, elbowL),
      'armL.lower': limb(arms.L.lower, elbowL, handL),
      'armR.upper': limb(arms.R.upper, shoulderR, elbowR),
      'armR.lower': limb(arms.R.lower, elbowR, handR),
      'legL.upper': limb(legL.upper, hipL, kneeL),
      'legL.lower': limb(legL.lower, kneeL, footL),
      'legR.upper': limb(legR.upper, hipR, kneeR),
      'legR.lower': limb(legR.lower, kneeR, footR),
    },
    held: placed(chain(inHand, holding === 'R' ? STILL : MIRROR, scaled(JOINTS.handR, full, full))),
    thing: placed(thing),
    bends,
  };
}

// A skirt hangs from the waistband, and is drawn with the knees this far below it.
const WAISTBAND = 214;
const TO_THE_KNEES = JOINTS.kneeL.y - WAISTBAND;
const KNEES_APART = JOINTS.kneeR.x - JOINTS.kneeL.x;

/**
 * How a skirt hangs in a stance, for art drawn on the pelvis: leant from the waistband so
 * that its middle is over the middle of the knees, wherever the legs have taken them,
 * shorter when the knees come up, and a little wider when they are apart. So it goes with
 * the legs in a slide or a high kick, where a stiff one would be left behind.
 */
export function skirted(stood: Stance): Matrix {
  const back = inverse(stood.parts.pelvis);
  const left = moved(back, moved(stood.parts['legL.upper'], JOINTS.kneeL));
  const right = moved(back, moved(stood.parts['legR.upper'], JOINTS.kneeR));
  const across = clamp(((left.x + right.x) / 2 - JOINTS.ground.x) / TO_THE_KNEES, -2, 2);
  const down = clamp(((left.y + right.y) / 2 - JOINTS.kneeL.y) / TO_THE_KNEES, -0.6, 0.25);
  const wider = 1 + clamp((Math.abs(right.x - left.x) / KNEES_APART - 1) * 0.2, 0, 0.2);
  return [
    wider,
    0,
    across,
    1 + down,
    JOINTS.ground.x * (1 - wider) - across * WAISTBAND,
    -down * WAISTBAND,
  ];
}

/** The points of the body a game can ask after. */
export const POINTS = {
  'hand-left': { part: 'armL.lower', spot: JOINTS.handL },
  'hand-right': { part: 'armR.lower', spot: JOINTS.handR },
  'foot-left': { part: 'legL.lower', spot: { x: JOINTS.footL.x, y: JOINTS.ground.y } },
  'foot-right': { part: 'legR.lower', spot: { x: JOINTS.footR.x, y: JOINTS.ground.y } },
  head: { part: 'head', spot: { x: 120, y: 98 } },
  chest: { part: 'torso', spot: { x: 120, y: 190 } },
} as const satisfies Record<string, { part: Part; spot: Point }>;

export type BodyPoint = keyof typeof POINTS;

/** Where a point of the body is in a stance, and how far it has turned. */
export function pointOf(stood: Stance, point: BodyPoint): { x: number; y: number; turn: number } {
  const { part, spot } = POINTS[point];
  const at = moved(stood.parts[part], spot);
  return { x: at.x, y: at.y, turn: turnOf(stood.parts[part]) };
}
