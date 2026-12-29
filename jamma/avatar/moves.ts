// The moves every figure knows, by name.
//
// The contract: a game asks for a walk or a swing by name, so every game gets the same
// quality of movement. A move here is a pose for each moment of it, from 0 at its start to
// 1 at its end. Each one is written for whoever bats and throws with the right hand, the
// hand on the right of the picture, and turned round for the left.
//
// What makes them read as alive is the same in each: a move starts by going a little the
// other way, the body squashes and stretches, things arrive a little late and overshoot,
// and nothing starts or stops all at once.

import { mix, type Pose, posed } from './pose';

/** How a ball is thrown: over the top, in between, or from the side. */
export type ArmSlot = 'over' | 'three-quarter' | 'sidearm';

export type Move = {
  /** How long it takes, once through, in milliseconds. */
  lasts: number;
  /** Whether it keeps going, like a walk, or plays once, like a jump. */
  loops: boolean;
  /** One-sided, so it is turned round for a left hand. */
  handed?: boolean;
  /** How far through it the pose is that says what the move is, for a device that reduces motion. */
  shows: number;
  /** How long the ease into it takes, in milliseconds, unless the game says. */
  eases?: number;
  at: (share: number, slot: ArmSlot) => Pose;
};

type Ease = (share: number) => number;
const steady: Ease = (t) => t;
const gathering: Ease = (t) => t * t * t;
const settling: Ease = (t) => 1 - (1 - t) ** 3;
const smooth: Ease = (t) => t * t * (3 - 2 * t);
// Goes a little past, and comes back.
const springy: Ease = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

const TURN = Math.PI * 2;
/** A wave that is 0 at the start of each turn, up to 1 a quarter of the way round. */
const wave = (share: number, late = 0) => Math.sin(TURN * (share - late));

type Key = readonly [at: number, pose: Partial<Pose>, ease?: Ease];

/** A move from the poses it passes through. Each is eased into, from the one before. */
function keyed(keys: readonly Key[]): (share: number) => Pose {
  const poses = keys.map(([at, some, ease]) => ({ at, pose: posed(some), ease: ease ?? smooth }));
  return (share) => {
    const next = poses.findIndex((key) => key.at >= share);
    const to = poses[next === -1 ? poses.length - 1 : next];
    const from = poses[next - 1];
    if (!to) return posed({});
    if (!from || next === -1 || to.at === from.at) return to.pose;
    return mix(from.pose, to.pose, to.ease((share - from.at) / (to.at - from.at)));
  };
}

type Spot = readonly [x: number, y: number];
/** Hands that go to spots of their own. */
const hands = (left?: Spot, right?: Spot): Partial<Pose> => ({
  ...(left ? { reachL: 1, handLX: left[0], handLY: left[1] } : {}),
  ...(right ? { reachR: 1, handRX: right[0], handRY: right[1] } : {}),
});
const IN_FRONT = { armLOver: 1, armROver: 1 };
/** Arms that hang straight down, not out a little as they do at rest. */
const DOWN = -22;

// How a foot comes up and goes down again over half a turn: quickly up, and planted.
const lifted = (swing: number) => Math.max(0, swing) ** 0.8;

const idle: Move = {
  lasts: 6400,
  loops: true,
  shows: 0,
  eases: 320,
  at: (t) => {
    const breath = wave(t * 2);
    const sway = wave(t);
    return posed({
      tall: 1 + 0.012 * breath,
      wide: 1 - 0.008 * breath,
      x: 1.6 * sway,
      pelvis: 1.2 * sway,
      torso: -1.8 * sway,
      head: 1.6 * wave(t, 0.08) + 0.8 * wave(t * 2, 0.1),
      shoulderL: -3 + 2 * breath,
      shoulderR: -3 + 2 * breath,
      elbowL: -4 - 2 * sway,
      elbowR: -4 + 2 * sway,
    });
  },
};

// A walk seen from the front: each knee comes up toward you in turn, the weight rocks onto
// the other foot, and the head stays a little behind the body.
const stride =
  (lift: number, bob: number, rock: number, pump: number, bend: number) => (t: number) => {
    const swing = wave(t);
    const left = lifted(swing);
    const right = lifted(-swing);
    return posed({
      stepL: lift * left,
      stepR: lift * right,
      hipL: 5 * left,
      hipR: 5 * right,
      y: bob * swing * swing,
      x: rock * swing,
      turn: rock * 0.8 * swing,
      torso: -rock * 0.5 * wave(t, 0.04),
      head: -rock * 0.7 * wave(t, 0.1),
      shoulderL: -10 - pump * swing,
      shoulderR: -10 + pump * swing,
      elbowL: -bend - pump * 1.6 * swing,
      elbowR: -bend + pump * 1.6 * swing,
      armLOver: bend > 90 ? 1 : 0,
      armROver: bend > 90 ? 1 : 0,
    });
  };

const walk: Move = {
  lasts: 760,
  loops: true,
  shows: 0.25,
  eases: 180,
  at: stride(0.5, 4, 3, 9, 12),
};
const run: Move = {
  lasts: 460,
  loops: true,
  shows: 0.25,
  eases: 140,
  at: (t) => ({
    ...stride(0.95, 8, 4, 14, 150)(t),
    crouch: 0.12,
    tall: 1 + 0.02 * wave(t * 2, 0.1),
    // Whatever is carried is held out to the side, clear of the face.
    held: 38 + 8 * wave(t),
  }),
};

const jump: Move = {
  lasts: 880,
  loops: false,
  shows: 0.5,
  eases: 90,
  at: keyed([
    [0, {}],
    [
      0.2,
      {
        crouch: 0.6,
        tall: 0.9,
        wide: 1.07,
        shoulderL: -14,
        shoulderR: -14,
        elbowL: 16,
        elbowR: 16,
        head: 0,
      },
      settling,
    ],
    [
      0.3,
      { y: 10, tall: 1.1, wide: 0.93, shoulderL: 96, shoulderR: 96, elbowL: 24, elbowR: 24 },
      gathering,
    ],
    [
      0.5,
      {
        y: 50,
        tall: 1.02,
        shoulderL: 112,
        shoulderR: 112,
        elbowL: 18,
        elbowR: 18,
        stepL: 0.4,
        stepR: 0.4,
        hipL: 9,
        hipR: 9,
      },
      settling,
    ],
    [
      0.7,
      { y: 8, tall: 1.07, wide: 0.95, shoulderL: 104, shoulderR: 104, elbowL: 8, elbowR: 8 },
      gathering,
    ],
    [
      0.78,
      {
        crouch: 0.5,
        tall: 0.9,
        wide: 1.08,
        shoulderL: 24,
        shoulderR: 24,
        elbowL: -12,
        elbowR: -12,
      },
      settling,
    ],
    [0.92, { tall: 1.025, wide: 0.985, shoulderL: -6, shoulderR: -6 }, smooth],
    [1, {}],
  ]),
};

const UP = { shoulderL: 112, shoulderR: 112, elbowL: 16, elbowR: 16 };
const cheered = keyed([
  [0, {}],
  [0.1, { crouch: 0.35, tall: 0.94, wide: 1.04, shoulderL: -16, shoulderR: -16 }, settling],
  [0.22, { ...UP, y: 20, tall: 1.07, wide: 0.95 }, settling],
  [
    0.34,
    {
      ...UP,
      shoulderL: 96,
      shoulderR: 96,
      elbowL: 36,
      elbowR: 36,
      crouch: 0.28,
      tall: 0.95,
      wide: 1.04,
    },
    gathering,
  ],
  [
    0.48,
    { ...UP, shoulderL: 118, shoulderR: 118, elbowL: 6, elbowR: 6, y: 15, tall: 1.05, wide: 0.96 },
    settling,
  ],
  [
    0.6,
    {
      ...UP,
      shoulderL: 98,
      shoulderR: 98,
      elbowL: 34,
      elbowR: 34,
      crouch: 0.22,
      tall: 0.96,
      wide: 1.03,
    },
    gathering,
  ],
  [0.8, { ...UP }, springy],
  [0.92, { shoulderL: 34, shoulderR: 34, elbowL: -22, elbowR: -22 }, gathering],
  [1, {}, settling],
]);
const cheer: Move = {
  lasts: 1500,
  loops: false,
  shows: 0.22,
  eases: 90,
  at: (t) => {
    const pose = cheered(t);
    const glee = Math.sin(Math.PI * t) ** 2;
    return { ...pose, head: 5 * glee * wave(t * 4), turn: 1.5 * glee * wave(t * 4, 0.1) };
  },
};

// A wave is with the hand that isn't holding anything.
const hello: Move = {
  lasts: 1700,
  loops: false,
  handed: true,
  shows: 0.5,
  at: (t) => {
    const up = t < 0.2 ? springy(t / 0.2) : t > 0.82 ? 1 - smooth((t - 0.82) / 0.18) : 1;
    const wag = wave((t - 0.2) * 5) * Math.min(1, Math.max(0, (t - 0.16) * 12)) * up;
    return posed({
      shoulderL: 80 * up,
      elbowL: (30 + 26 * wag) * up,
      shoulderR: -4 * up,
      head: -5 * up - 2 * wag,
      torso: -2.5 * up,
      x: -1.5 * up,
    });
  },
};

const flinch: Move = {
  lasts: 560,
  loops: false,
  shows: 0.2,
  eases: 50,
  at: keyed([
    [0, {}],
    [
      0.2,
      {
        x: -6,
        turn: -7,
        torso: -5,
        head: -8,
        crouch: 0.3,
        tall: 0.93,
        wide: 1.06,
        shoulderL: 50,
        shoulderR: 62,
        elbowL: -60,
        elbowR: -70,
        stepL: 0.35,
        hipL: 10,
      },
      settling,
    ],
    [
      0.5,
      {
        x: -4,
        turn: -4,
        torso: -3,
        head: -3,
        crouch: 0.22,
        tall: 0.96,
        wide: 1.03,
        shoulderL: 40,
        shoulderR: 48,
        elbowL: -48,
        elbowR: -56,
      },
      smooth,
    ],
    [1, {}, springy],
  ]),
};

const SLUMPED = {
  head: 7,
  torso: 3,
  pelvis: -1,
  tall: 0.955,
  wide: 1.02,
  crouch: 0.16,
  shoulderL: DOWN,
  shoulderR: DOWN,
  elbowL: -5,
  elbowR: -5,
};
const slump: Move = {
  lasts: 900,
  loops: false,
  shows: 1,
  at: keyed([
    [0, {}],
    [0.18, { tall: 1.02, wide: 0.99, shoulderL: 6, shoulderR: 6, head: -2 }, settling],
    [0.7, { ...SLUMPED, head: 9, crouch: 0.2, tall: 0.94 }, smooth],
    [1, SLUMPED, smooth],
  ]),
};

const SAT = {
  crouch: 1,
  hipL: 7,
  hipR: 7,
  kneeL: -7,
  kneeR: -7,
  shoulderL: -8,
  shoulderR: -8,
  elbowL: -14,
  elbowR: -14,
};
const sit: Move = {
  lasts: 620,
  loops: false,
  shows: 1,
  at: keyed([
    [0, {}],
    [0.75, { ...SAT, tall: 0.95, wide: 1.04 }, smooth],
    [1, SAT, smooth],
  ]),
};

// A fielder waiting for the ball: down low, hands out in front, shifting from foot to foot.
const ready: Move = {
  lasts: 1500,
  loops: true,
  shows: 0,
  at: (t) => {
    const shift = wave(t);
    return posed({
      crouch: 0.5 + 0.05 * wave(t * 2),
      x: 2.5 * shift,
      turn: 1.5 * shift,
      torso: -1.5 * shift,
      head: -1.2 * wave(t, 0.1),
      hipL: 9,
      hipR: 9,
      kneeL: -6,
      kneeR: -6,
      shoulderL: 10 + 2 * shift,
      shoulderR: 10 - 2 * shift,
      elbowL: -34 - 3 * wave(t * 2),
      elbowR: -34 - 3 * wave(t * 2),
    });
  },
};

// Holding a bat: the right hand is the top one, and the bat keeps its own angle.
const batting = (hand: Spot, angle: number, more: Partial<Pose> = {}): Partial<Pose> => ({
  ...hands(undefined, hand),
  held: angle,
  grip: 1,
  ...IN_FRONT,
  ...more,
});
const STANCE = batting([132, 186], 40, {
  crouch: 0.2,
  torso: 3,
  head: -2,
  hipL: 6,
  hipR: 6,
  kneeL: -4,
  kneeR: -4,
});

const bat: Move = {
  lasts: 1300,
  loops: true,
  handed: true,
  shows: 0,
  at: (t) => {
    const bounce = wave(t * 2);
    const sway = wave(t);
    return posed({
      ...STANCE,
      crouch: 0.2 + 0.035 * bounce,
      held: 40 + 6 * wave(t, 0.1) + 2 * bounce,
      handRX: 132 + 1.5 * sway,
      handRY: 186 + 1.5 * wave(t * 2, 0.2),
      x: 1.2 * sway,
      torso: 3 + 1.2 * sway,
    });
  },
};

// The bat goes back, then all the way round in front of the body and out past the other
// shoulder. As it comes through it points at whoever is looking, so it is drawn short.
const swing: Move = {
  lasts: 700,
  loops: false,
  handed: true,
  shows: 0.5,
  eases: 70,
  at: keyed([
    [0, STANCE],
    [
      0.24,
      batting([138, 182], 66, {
        crouch: 0.28,
        torso: 10,
        turn: 3,
        x: 6,
        head: -6,
        stepL: 0.6,
        hipL: 8,
        hipR: 6,
        kneeR: -4,
      }),
      settling,
    ],
    [
      0.36,
      batting([134, 187], 98, {
        crouch: 0.32,
        torso: 3,
        pelvis: -5,
        x: 0,
        head: -2,
        hipL: 14,
        hipR: 6,
      }),
      gathering,
    ],
    [
      0.43,
      batting([123, 198], 178, {
        crouch: 0.32,
        torso: -5,
        pelvis: -8,
        x: -5,
        head: 3,
        hipL: 14,
        heldLong: 0.5,
        wide: 1.03,
      }),
      steady,
    ],
    [
      0.5,
      batting([106, 196], 262, {
        crouch: 0.28,
        torso: -11,
        pelvis: -8,
        x: -8,
        head: 6,
        hipL: 14,
        stepR: 0.25,
        wide: 1.04,
        tall: 1.01,
      }),
      steady,
    ],
    [
      0.63,
      batting([104, 186], 304, {
        crouch: 0.22,
        torso: -14,
        pelvis: -5,
        x: -9,
        head: 9,
        hipL: 12,
        stepR: 0.5,
        hipR: 8,
      }),
      settling,
    ],
    [
      1,
      batting([106, 188], 292, {
        crouch: 0.18,
        torso: -10,
        pelvis: -3,
        x: -7,
        head: 6,
        hipL: 10,
        stepR: 0.35,
        hipR: 6,
      }),
      smooth,
    ],
  ]),
};

const BUNTING = batting([140, 200], -84, {
  gripSlide: 1,
  crouch: 0.42,
  hipL: 10,
  hipR: 10,
  kneeL: -6,
  kneeR: -6,
  torso: -2,
  head: 2,
});
const bunt: Move = {
  lasts: 420,
  loops: false,
  handed: true,
  shows: 1,
  eases: 80,
  at: keyed([
    [0, STANCE],
    [0.8, { ...BUNTING, crouch: 0.5, tall: 0.97 }, smooth],
    [1, BUNTING, smooth],
  ]),
};

// A pitcher, facing the batter. The wind-up ends balanced on one leg, and the pitch starts
// from there, so a game can wait at the top for as long as it likes.
const SET = { ...hands([117, 198], [123, 198]), ...IN_FRONT };
const BALANCED = {
  ...hands([121, 190], [127, 190]),
  ...IN_FRONT,
  stepL: 1,
  hipL: 5,
  turn: 3,
  torso: 5,
  head: -4,
  tall: 1.02,
  x: 2,
};

const windUp: Move = {
  lasts: 900,
  loops: false,
  handed: true,
  shows: 1,
  at: keyed([
    [0, {}],
    [0.3, SET, smooth],
    [0.5, { ...SET, x: -2, turn: -2, torso: -2, crouch: 0.12 }, smooth],
    [0.88, { ...BALANCED, tall: 1.04, torso: 7 }, settling],
    [1, BALANCED, smooth],
  ]),
};

// Where the throwing hand is when the arm is back, as the ball leaves it, and on its way
// down across the body, and how the body leans to get it there.
const SLOTS: Record<ArmSlot, { back: Spot; lets: Spot; through: Spot; lean: number }> = {
  over: { back: [174, 140], lets: [150, 114], through: [134, 176], lean: -13 },
  'three-quarter': { back: [182, 148], lets: [184, 131], through: [146, 186], lean: -7 },
  sidearm: { back: [186, 170], lets: [211, 180], through: [152, 200], lean: 6 },
};

// The throw itself, from wherever the body is: the arm goes back, whips through its slot,
// and comes down across the body, with the back leg coming up behind it.
const thrown = (slot: ArmSlot, from: Partial<Pose>, quick: boolean) => {
  const { back, lets, through, lean } = SLOTS[slot];
  const stride = { crouch: 0.36, hipL: 12, hipR: 6 };
  return keyed([
    [0, from],
    [
      quick ? 0.14 : 0.18,
      {
        ...hands([78, 200], [172, 226]),
        armLOver: 1,
        stepL: quick ? 0.5 : 0.8,
        crouch: 0.1,
        turn: 3,
        torso: 6,
        head: -3,
      },
      smooth,
    ],
    [
      0.36,
      {
        ...stride,
        ...hands(undefined, back),
        shoulderL: 58,
        elbowL: -14,
        x: -2,
        turn: 2,
        torso: 10,
        pelvis: -3,
        head: -6,
        wide: 1.02,
        tall: 1.01,
      },
      settling,
    ],
    [
      0.45,
      {
        ...stride,
        ...hands([104, 204], lets),
        armLOver: 1,
        x: -5,
        torso: lean,
        pelvis: -6,
        head: -lean * 0.5,
        crouch: 0.32,
        wide: 1.04,
        tall: 1.03,
      },
      gathering,
    ],
    [
      0.5,
      {
        ...stride,
        ...hands([105, 205], through),
        ...IN_FRONT,
        x: -6,
        torso: lean * 0.3 - 9,
        pelvis: -6,
        head: 4,
        crouch: 0.4,
        tall: 0.99,
        wide: 1.04,
        stepR: 0.3,
        hipR: 10,
      },
      steady,
    ],
    [
      0.59,
      {
        ...hands([106, 206], [100, 240]),
        ...IN_FRONT,
        x: -7,
        torso: -15,
        pelvis: -5,
        head: 8,
        crouch: 0.46,
        tall: 0.95,
        wide: 1.05,
        stepR: 0.6,
        hipR: 14,
        hipL: 12,
      },
      settling,
    ],
    [
      0.78,
      {
        ...hands([104, 208], [106, 236]),
        ...IN_FRONT,
        x: -5,
        torso: -9,
        pelvis: -3,
        head: 4,
        crouch: 0.3,
        stepR: 0.25,
        hipR: 8,
        hipL: 8,
      },
      smooth,
    ],
    [1, {}, smooth],
  ]);
};

const pitches = {
  over: thrown('over', BALANCED, false),
  'three-quarter': thrown('three-quarter', BALANCED, false),
  sidearm: thrown('sidearm', BALANCED, false),
};
const throws = {
  over: thrown('over', {}, true),
  'three-quarter': thrown('three-quarter', {}, true),
  sidearm: thrown('sidearm', {}, true),
};

const pitch: Move = {
  lasts: 980,
  loops: false,
  handed: true,
  shows: 0.45,
  eases: 60,
  at: (t, slot) => pitches[slot](t),
};

const toss: Move = {
  lasts: 620,
  loops: false,
  handed: true,
  shows: 0.47,
  eases: 80,
  at: (t, slot) => throws[slot](t),
};

// Both hands come up for the ball, close on it and give a little as it arrives, and keep it.
const CAUGHT = { ...hands([113, 190], [127, 190]), ...IN_FRONT, crouch: 0.2 };
const caught: Move = {
  lasts: 560,
  loops: false,
  handed: true,
  shows: 0.5,
  eases: 80,
  at: keyed([
    [0, {}],
    [
      0.4,
      { ...hands([94, 170], [146, 170]), ...IN_FRONT, crouch: 0.3, tall: 1.02, head: -3 },
      settling,
    ],
    [
      0.55,
      {
        ...hands([113, 186], [127, 186]),
        ...IN_FRONT,
        crouch: 0.44,
        tall: 0.95,
        wide: 1.05,
        head: 3,
      },
      settling,
    ],
    [1, CAUGHT, springy],
  ]),
};

/** Every move, by the name a game asks for it with. */
export const MOVES: Record<string, Move> = {
  idle,
  walk,
  run,
  jump,
  cheer,
  wave: hello,
  flinch,
  slump,
  sit,
  ready,
  bat,
  swing,
  bunt,
  'wind-up': windUp,
  pitch,
  throw: toss,
  catch: caught,
};

export const moveCalled = (name: unknown): Move | undefined =>
  typeof name === 'string' && Object.hasOwn(MOVES, name) ? MOVES[name] : undefined;
