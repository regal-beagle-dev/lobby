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
export const SLOTS = ['over', 'three-quarter', 'sidearm'] as const;
export type ArmSlot = (typeof SLOTS)[number];

/** How a batter stands while they wait. */
export const STANCES = [
  'classic',
  'squat',
  'upright',
  'open',
  'high-hands',
  'low-hands',
  'lean-back',
  'waggle',
] as const;
export type StanceName = (typeof STANCES)[number];

/** What a pitcher does before they throw. */
export const WINDUPS = ['classic', 'stretch', 'high-kick', 'twist', 'quick'] as const;
export type WindUp = (typeof WINDUPS)[number];

/** How a figure feels, which shows on its face. */
export const MOODS = ['glad', 'sad', 'ouch', 'set', 'wow'] as const;
export type Mood = (typeof MOODS)[number];

/** What is a player's own about how they bat and throw. */
export type Style = { slot: ArmSlot; stance: StanceName; windup: WindUp };
export const USUAL: Style = { slot: 'three-quarter', stance: 'classic', windup: 'classic' };

/**
 * What a move is told when it is asked for a pose: the figure's style, the hand it throws
 * with, and the side of the picture the ball is to, for a move that goes after one.
 */
export type Doing = Style & {
  hand?: 'left' | 'right';
  /** Whether the pose will be turned round before it is shown, as it is for half of all figures. */
  mirrored?: boolean;
  to?: 'left' | 'right';
  /**
   * For a one-sided move seen from the side: whether the hand that throws is the one nearer
   * whoever is looking. It is, unless the move is told otherwise.
   */
  near?: boolean;
};

export type Move = {
  /** How long it takes, once through, in milliseconds. */
  lasts: number | ((style: Style) => number);
  /** Whether it keeps going, like a walk, or plays once, like a jump. */
  loops: boolean;
  /**
   * One-sided: drawn with the throwing hand on the right of the picture, and turned round for
   * a figure whose throwing hand is on the left of it.
   */
  handed?: boolean;
  /** Done with the hand that isn't holding anything: drawn with the one on the left of the picture. */
  free?: boolean;
  /** How far through it the pose is that says what the move is, for a device that reduces motion. */
  shows: number;
  /** How long the ease into it takes, in milliseconds, unless the game says. */
  eases?: number;
  /**
   * The moments in it a game can hang something on, by name, each a share of the way through:
   * the ball leaving the hand, a foot coming down.
   */
  marks?: Readonly<Record<string, number | readonly number[]>>;
  /** How it feels, from one share of the way through to another. Past the end, it lasts. */
  moods?: readonly (readonly [from: number, to: number, mood: Mood])[];
  at: (share: number, doing: Doing) => Pose;
  /**
   * The same move seen from the side, facing the right of the picture, where that is its own
   * thing. It is turned round for a figure that faces the left.
   */
  side?: (share: number, doing: Doing) => Pose;
  /** The same move as it is drawn for a figure seen from behind, where that is its own thing. */
  behind?: (share: number, doing: Doing) => Pose;
};

export const lastsOf = (move: Move, style: Style): number =>
  typeof move.lasts === 'function' ? move.lasts(style) : move.lasts;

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
      // Now and then a glance to one side, and the weight goes with it.
      look: 0.12 * wave(t, 0.3) ** 3,
      yaw: 0.04 * sway,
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

// The same walk seen from the side, going to the right of the picture. The legs swing past
// each other, each knee bends as its foot comes through, and the arms swing the other way.
const sideways =
  (reach: number, lift: number, bob: number, lean: number, pump: number, bend: number) =>
  (share: number) => {
    // A quarter of a turn on, so each foot comes down when it does in the walk seen from the front.
    const t = share + 0.25;
    const swing = wave(t);
    const through = Math.cos(TURN * t);
    return posed({
      yaw: 0.92,
      look: 0.8,
      turn: lean,
      y: (bob * (1 + Math.cos(2 * TURN * t))) / 2,
      // The near leg is back when the far one is forward.
      hipL: reach * swing,
      hipR: reach * swing,
      kneeL: lift * Math.max(0, -through),
      kneeR: -lift * Math.max(0, through),
      shoulderL: -pump * swing,
      shoulderR: -pump * swing,
      elbowL: -bend - pump * 0.3 * swing,
      elbowR: bend - pump * 0.3 * swing,
      head: -1.5 * wave(t * 2, 0.1),
      // The shoulders turn a little against the hips, as they do in a walk.
      torso: -1.2 * swing,
      // Whatever is carried is held out ahead, clear of the body.
      held: 30,
    });
  };

// A foot comes down half way round, and the other as the walk comes round again.
const STEPS = { step: [0.5, 1] } as const;

/**
 * A number that goes round and round: through each `[when, value]` in turn, from 0 up to 1
 * and back to the first, without ever stopping on the way as an eased one would.
 */
const round = (keys: readonly (readonly [when: number, value: number])[]) => {
  const count = keys.length;
  // Any of them, counting on past the end and back before the start.
  const key = (nth: number): readonly [number, number] => {
    const [when, value] = keys[((nth % count) + count) % count] ?? [0, 0];
    return [when + Math.floor(nth / count), value];
  };
  return (share: number): number => {
    const t = share - Math.floor(share);
    let nth = count - 1;
    while (nth > 0 && key(nth)[0] > t) nth -= 1;
    const [[t0, v0], [t1, v1], [t2, v2], [t3, v3]] = [
      key(nth - 1),
      key(nth),
      key(nth + 1),
      key(nth + 2),
    ];
    const u = (t - t1) / (t2 - t1);
    // As fast through each as from the one before it to the one after.
    const [m1, m2] = [((v2 - v0) / (t2 - t0)) * (t2 - t1), ((v3 - v1) / (t3 - t1)) * (t2 - t1)];
    return (
      (2 * u ** 3 - 3 * u ** 2 + 1) * v1 +
      (u ** 3 - 2 * u ** 2 + u) * m1 +
      (3 * u ** 2 - 2 * u ** 3) * v2 +
      (u ** 3 - u ** 2) * m2
    );
  };
};

// A run seen from the front, or from behind. The knees come up high, each hand comes up to
// the chest as the other knee does and goes back down past the hip, and the body is off the
// ground between one foot and the next.
const sprint = (t: number): Pose => {
  const swing = wave(t);
  const left = lifted(swing);
  const right = lifted(-swing);
  // In the air twice each time round, a little after each knee is at its highest.
  const air = wave(t, 0.03) ** 2;
  const hand = (up: number, side: -1 | 1): Spot => [120 + side * (58 - 36 * up), 218 - 34 * up];
  return posed({
    stepL: 0.95 * left,
    stepR: 0.95 * right,
    hipL: 6 * left,
    hipR: 6 * right,
    crouch: 0.14,
    bow: 0.1,
    y: 13 * air,
    tall: 0.985 + 0.04 * air,
    wide: 1.01 - 0.025 * air,
    x: 4 * swing,
    turn: 3.5 * swing,
    torso: -2.5 * wave(t, 0.04),
    head: -3 * wave(t, 0.1),
    ...hands(hand(right, -1), hand(left, 1)),
    ...IN_FRONT,
    // Whatever is carried is held out to the side, clear of the face.
    held: 38 + 8 * swing,
  });
};

// One leg of a run seen from the side, from the moment its foot comes down: how far forward
// the thigh is, and how far the knee is bent. The foot is on the ground for the first
// quarter. Then the heel comes up behind, the knee drives through, and the leg reaches out.
const THIGH_RUNS = round([
  [0, 28],
  [0.125, 2],
  [0.25, -28],
  [0.38, -24],
  [0.6, 30],
  [0.8, 55],
  [0.92, 46],
]);
const KNEE_RUNS = round([
  [0, 14],
  [0.125, 38],
  [0.25, 10],
  [0.42, 80],
  [0.6, 104],
  [0.8, 60],
  [0.92, 22],
]);
// The same run seen from the side, going to the right of the picture: leaning into it, and
// in the air between one foot pushing off and the other coming down.
const sprintSideways = (share: number): Pose => {
  // The far foot comes down as the move starts, and the near one half way round.
  const [far, near] = [share, share + 0.5];
  // Lowest over the foot that is down, and highest half way to the next.
  const air = (1 - Math.cos(2 * TURN * (share - 0.125))) / 2;
  // Each arm drives forward as the other leg does.
  const drive = Math.cos(TURN * (share - 0.8));
  const arm = (forward: number) => ({ shoulder: -8 + 46 * forward, elbow: 85 + 18 * forward });
  const [nearArm, farArm] = [arm(drive), arm(-drive)];
  return posed({
    yaw: 0.92,
    look: 0.8,
    turn: 12,
    y: 14 * air - 7,
    tall: 0.975 + 0.05 * air,
    wide: 1.012 - 0.024 * air,
    hipL: -THIGH_RUNS(near),
    kneeL: KNEE_RUNS(near),
    hipR: THIGH_RUNS(far),
    kneeR: -KNEE_RUNS(far),
    shoulderL: -nearArm.shoulder,
    elbowL: -nearArm.elbow,
    shoulderR: farArm.shoulder,
    elbowR: farArm.elbow,
    // The shoulders turn a little against the hips, and the head stays up.
    torso: -1.5 * drive,
    head: -4 - 1.5 * Math.cos(2 * TURN * (share - 0.2)),
    // Whatever is carried is held out ahead, clear of the body.
    held: 30,
  });
};

const walk: Move = {
  lasts: 760,
  loops: true,
  shows: 0.25,
  eases: 180,
  marks: STEPS,
  at: stride(0.5, 4, 3, 9, 12),
  side: sideways(24, 36, 3, 2, 22, 14),
};
const run: Move = {
  lasts: 460,
  loops: true,
  shows: 0.25,
  eases: 140,
  marks: STEPS,
  at: sprint,
  side: sprintSideways,
};

const jump: Move = {
  lasts: 880,
  loops: false,
  shows: 0.5,
  marks: { off: 0.3, land: 0.78 },
  moods: [[0.26, 0.86, 'glad']],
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

const ARMS_UP = { shoulderL: 112, shoulderR: 112, elbowL: 16, elbowR: 16 };
const cheered = keyed([
  [0, {}],
  [0.1, { crouch: 0.35, tall: 0.94, wide: 1.04, shoulderL: -16, shoulderR: -16 }, settling],
  [0.22, { ...ARMS_UP, y: 20, tall: 1.07, wide: 0.95 }, settling],
  [
    0.34,
    {
      ...ARMS_UP,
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
    {
      ...ARMS_UP,
      shoulderL: 118,
      shoulderR: 118,
      elbowL: 6,
      elbowR: 6,
      y: 15,
      tall: 1.05,
      wide: 0.96,
    },
    settling,
  ],
  [
    0.6,
    {
      ...ARMS_UP,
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
  [0.8, { ...ARMS_UP }, springy],
  // The arms come down bent, hands first, not straight out to the sides.
  [0.9, { shoulderL: 52, shoulderR: 52, elbowL: -64, elbowR: -64, crouch: 0.08 }, smooth],
  [1, {}, settling],
]);
const cheer: Move = {
  lasts: 1500,
  loops: false,
  shows: 0.22,
  moods: [[0.1, 0.92, 'glad']],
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
  free: true,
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
  moods: [[0, 0.8, 'ouch']],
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
  bow: 0.24,
  tall: 0.98,
  wide: 1.01,
  crouch: 0.1,
  shoulderL: DOWN,
  shoulderR: DOWN,
  elbowL: -5,
  elbowR: -5,
};
const slump: Move = {
  lasts: 900,
  loops: false,
  shows: 1,
  moods: [[0.25, 2, 'sad']],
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

// A fielder waiting for the ball: knees bent, bent over at the waist with the hands down by
// the knees, shifting from foot to foot.
const ready: Move = {
  lasts: 1500,
  loops: true,
  shows: 0,
  at: (t) => {
    const shift = wave(t);
    const bounce = wave(t * 2);
    return posed({
      crouch: 0.5 + 0.05 * bounce,
      bow: 0.34 + 0.03 * bounce,
      x: 2.5 * shift,
      turn: 1.5 * shift,
      torso: -1.5 * shift,
      head: -1.2 * wave(t, 0.1),
      hipL: 12,
      hipR: 12,
      kneeL: -8,
      kneeR: -8,
      ...hands([95 + shift, 231], [145 + shift, 231]),
      ...IN_FRONT,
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

// A stance: where the hands and the bat are, how the body stands, and how it fidgets while
// it waits. `beats` is how many times it bounces in one turn of the move.
type Stood = {
  hand: Spot;
  angle: number;
  /** Where the hands and the bat are for whoever is behind the plate, and how long the bat looks. */
  behind?: { hand: Spot; angle: number; long?: number };
  body: Partial<Pose>;
  beats: number;
  bounce: number;
  waggle: number;
  sway: number;
  tap?: number;
};
// Most stances are side on to the pitcher, so a batter seen from behind the plate is seen from
// the side. The open one is turned to face the pitcher, and shows its back from there. Seen
// from the front, every one has the hands out in front of the chest and holds the bat out far
// enough that it never crosses the head, which would hide it. Seen from behind the plate the
// bat is this side of the head, so it is where a batter has it: the hands by the back
// shoulder and the bat laid back over it, more in some stances than in others.
const STOOD: Record<StanceName, Stood> = {
  classic: {
    hand: [146, 184],
    angle: 55,
    behind: { hand: [152, 178], angle: -42 },
    body: { bow: 0.08, yaw: 0.88, crouch: 0.2, torso: 2, hipL: 6, hipR: 6, kneeL: -4, kneeR: -4 },
    beats: 2,
    bounce: 0.035,
    waggle: 4,
    sway: 1.2,
  },
  // Feet far apart and sat right down, with the bat held still.
  squat: {
    hand: [144, 190],
    angle: 60,
    behind: { hand: [150, 186], angle: -52 },
    body: {
      bow: 0.2,
      yaw: 0.6,
      crouch: 0.64,
      torso: 2,
      hipL: 26,
      hipR: 26,
      kneeL: -20,
      kneeR: -20,
      wide: 1.03,
    },
    beats: 1,
    bounce: 0.02,
    waggle: 2,
    sway: 0.6,
  },
  // Standing tall and side on, feet together, the bat as near to straight up as it goes.
  upright: {
    hand: [148, 178],
    angle: 47,
    behind: { hand: [150, 172], angle: -12 },
    body: { yaw: 0.95, crouch: 0.03, torso: 1, hipL: 2, hipR: 2, tall: 1.02 },
    beats: 1,
    bounce: 0.012,
    waggle: 2.5,
    sway: 1.6,
  },
  // Chest turned to the pitcher, the front foot out to the side and tapping.
  open: {
    hand: [140, 188],
    angle: 58,
    behind: { hand: [160, 188], angle: 34 },
    body: {
      bow: 0.08,
      yaw: 0.15,
      crouch: 0.22,
      torso: -2,
      pelvis: -3,
      head: 2,
      hipL: 22,
      hipR: 5,
      kneeL: -14,
      kneeR: -3,
      x: 2,
    },
    beats: 2,
    bounce: 0.03,
    waggle: 4,
    sway: 1,
    tap: 0.3,
  },
  // Hands up by the ear and the bat laid back flat.
  'high-hands': {
    hand: [150, 170],
    angle: 80,
    behind: { hand: [154, 164], angle: -68, long: 0.85 },
    body: {
      bow: 0.05,
      yaw: 0.88,
      crouch: 0.18,
      torso: 3,
      head: -2,
      hipL: 8,
      hipR: 8,
      kneeL: -5,
      kneeR: -5,
    },
    beats: 2,
    bounce: 0.03,
    waggle: 5,
    sway: 1,
  },
  // Hands down at the belt, and the bat going round in big lazy circles.
  'low-hands': {
    hand: [140, 200],
    angle: 62,
    behind: { hand: [150, 198], angle: -30 },
    body: { bow: 0.16, yaw: 0.82, crouch: 0.3, torso: 2, hipL: 10, hipR: 10, kneeL: -7, kneeR: -7 },
    beats: 2,
    bounce: 0.04,
    waggle: 9,
    sway: 1.5,
  },
  // Turned well away, all the weight on the back foot, the front toe just touching.
  'lean-back': {
    hand: [142, 188],
    angle: 62,
    behind: { hand: [150, 184], angle: -48 },
    body: {
      bow: 0.04,
      yaw: 1,
      crouch: 0.26,
      x: 4,
      turn: 4,
      torso: 5,
      head: -4,
      hipL: 12,
      hipR: 8,
      kneeL: -6,
      kneeR: -8,
    },
    beats: 2,
    bounce: 0.03,
    waggle: 4,
    sway: 0.8,
    tap: 0.22,
  },
  // Never still: bouncing knees and the bat whipping back and forth.
  waggle: {
    hand: [146, 184],
    angle: 70,
    behind: { hand: [152, 180], angle: -32 },
    body: {
      bow: 0.1,
      yaw: 0.85,
      crouch: 0.24,
      torso: 2,
      head: -2,
      hipL: 8,
      hipR: 8,
      kneeL: -5,
      kneeR: -5,
    },
    beats: 4,
    bounce: 0.07,
    waggle: 15,
    sway: 2.2,
  },
};

// Where a stance has the hands and the bat, from in front or from behind the plate.
const gripped = (stance: StanceName, behind: boolean) => {
  const { hand, angle, behind: near } = STOOD[stance];
  return behind && near ? { long: 1, ...near } : { hand, angle, long: 1 };
};

/** Where a stance holds still: what a swing and a bunt start from. */
const stood = (stance: StanceName, behind = false): Partial<Pose> => {
  const { hand, angle, long } = gripped(stance, behind);
  return batting(hand, angle, { ...STOOD[stance].body, heldLong: long });
};

const waiting =
  (behind: boolean) =>
  (t: number, { stance }: Doing): Pose => {
    const { body, beats, bounce, waggle, sway, tap = 0 } = STOOD[stance];
    const { hand, angle } = gripped(stance, behind);
    const beat = t * beats;
    const rock = wave(beat);
    return posed({
      ...stood(stance, behind),
      crouch: (body.crouch ?? 0) + bounce * wave(beat * 2),
      held: angle + waggle * wave(beat, 0.1) + waggle * 0.3 * wave(beat * 2),
      handRX: hand[0] + 1.5 * rock,
      handRY: hand[1] + 1.5 * wave(beat * 2, 0.2),
      x: (body.x ?? 0) + sway * rock,
      torso: (body.torso ?? 0) + sway * rock,
      stepL: tap * Math.max(0, wave(beat * 2)) ** 2,
    });
  };

const bat: Move = {
  lasts: 2600,
  loops: true,
  handed: true,
  shows: 0,
  at: waiting(false),
  behind: waiting(true),
};

// A long swing. The bat goes back, then the hands go out over the plate until the arms are
// nearly straight, with the bat on past them, and it comes all the way round in front of the
// body at arm's length and out past the other shoulder. As it comes through the middle it
// points at whoever is looking, so it is drawn short.
// Seen from behind it points away from them there, on the far side of the body, so the bat
// goes round over the top of the hands and not down past the knees.
type Seen = `${StanceName}/${'front' | 'behind'}`;
const seenAs = (seen: Seen) => {
  const [stance, view] = seen.split('/') as [StanceName, 'front' | 'behind'];
  return { stance, behind: view === 'behind' && STOOD[stance].behind !== undefined };
};
const swung = (seen: Seen) => {
  const { stance, behind } = seenAs(seen);
  return keyed([
    [0, stood(stance, behind)],
    [
      0.24,
      batting(behind ? [150, 174] : [150, 180], behind ? -26 : 66, {
        yaw: 0.72,
        bow: 0.1,
        crouch: 0.28,
        torso: 7,
        turn: 3,
        x: 6,
        head: -5,
        stepL: 0.6,
        hipL: 8,
        hipR: 6,
        kneeR: -4,
      }),
      settling,
    ],
    [
      0.37,
      batting([172, 194], 104, {
        yaw: 0.66,
        bow: 0.16,
        crouch: 0.32,
        torso: 4,
        pelvis: -3,
        x: 3,
        head: -3,
        hipL: 14,
        hipR: 6,
      }),
      gathering,
    ],
    [
      0.44,
      batting([130, 205], behind ? 2 : 178, {
        yaw: 0.2,
        bow: 0.22,
        crouch: 0.32,
        torso: -3,
        pelvis: -7,
        x: -3,
        head: 2,
        hipL: 14,
        heldLong: behind ? 0.35 : 0.5,
        wide: 1.03,
      }),
      steady,
    ],
    [
      0.51,
      batting([88, 196], behind ? -98 : 262, {
        yaw: -0.3,
        bow: 0.2,
        crouch: 0.28,
        torso: -10,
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
      0.64,
      batting([86, 184], behind ? -56 : 304, {
        yaw: -0.55,
        bow: 0.12,
        crouch: 0.22,
        torso: -12,
        pelvis: -5,
        x: -9,
        head: 8,
        hipL: 12,
        stepR: 0.5,
        hipR: 8,
      }),
      settling,
    ],
    [
      1,
      batting([90, 186], behind ? -68 : 292, {
        yaw: -0.5,
        bow: 0.06,
        crouch: 0.18,
        torso: -9,
        pelvis: -3,
        x: -7,
        head: 6,
        hipL: 10,
        stepR: 0.35,
        hipR: 6,
      }),
      smooth,
    ],
  ]);
};

// Squared part of the way round to the pitcher and bent over, with the bat held out level over
// the plate, away from the body: one hand at the handle and the other slid up the barrel.
const BUNTING = batting([150, 198], 88, {
  gripSlide: 1,
  yaw: 0.35,
  bow: 0.3,
  crouch: 0.36,
  hipL: 10,
  hipR: 10,
  kneeL: -6,
  kneeR: -6,
  torso: 2,
  head: -2,
});
const bunted = (seen: Seen) => {
  const { stance, behind } = seenAs(seen);
  return keyed([
    [0, stood(stance, behind)],
    [0.8, { ...BUNTING, crouch: 0.44, bow: 0.36 }, smooth],
    [1, BUNTING, smooth],
  ]);
};

// One of each, made the first time it is asked for.
const each = <Kind extends string, Made>(make: (kind: Kind) => Made) => {
  const made = new Map<Kind, Made>();
  return (kind: Kind): Made => {
    const before = made.get(kind);
    if (before) return before;
    const now = make(kind);
    made.set(kind, now);
    return now;
  };
};
const swings = each(swung);
const bunts = each(bunted);

const swing: Move = {
  lasts: 700,
  loops: false,
  handed: true,
  shows: 0.5,
  eases: 70,
  // The bat is out over the plate.
  marks: { contact: 0.4 },
  moods: [[0.2, 0.75, 'set']],
  at: (t, { stance }) => swings(`${stance}/front`)(t),
  behind: (t, { stance }) => swings(`${stance}/behind`)(t),
};

const bunt: Move = {
  lasts: 420,
  loops: false,
  handed: true,
  shows: 1,
  eases: 80,
  at: (t, { stance }) => bunts(`${stance}/front`)(t),
  behind: (t, { stance }) => bunts(`${stance}/behind`)(t),
};

// A pitcher, facing the batter. A wind-up ends balanced, and the pitch starts from there, so
// a game can wait at the top for as long as it likes. Most turn the body side on and lift
// the front knee, which is in front of the body, and then the pitch unwinds it all. Hands
// held `UP` are in front of the face, the way a pitcher looks in over the glove.
const BELT = { ...hands([117, 204], [123, 204]), ...IN_FRONT };
const CHEST = { ...hands([118, 190], [124, 190]), ...IN_FRONT };
const UP = { ...hands([117, 137], [123, 137]), armLOver: 2, armROver: 2 };
// Side on, with the hands together in front of the chest.
const SIDE_ON = (hands_: Partial<Pose>, yaw = 0.85): Partial<Pose> => ({
  ...hands_,
  ...IN_FRONT,
  yaw,
  look: 0.12,
});
// A knee lifted, seen from the side: the thigh comes up in front and the shin hangs from it.
const KNEE = (thigh: number, shin: number): Partial<Pose> => ({
  hipL: -thigh,
  kneeL: shin,
  legLOver: 1,
});

// How a pitcher stands in the stretch: side on and leaning in, the glove down on the front
// leg and the ball behind the back. Then standing set, the hands together at the chest.
const SIGN: Partial<Pose> = {
  ...hands([144, 239], [95, 211]),
  armLOver: 1,
  yaw: 1,
  look: 0.1,
  bow: 0.3,
  crouch: 0.24,
  turn: -4,
};
const SET = SIDE_ON(hands([129, 188], [135, 188]), 0.9);

type Wound = { lasts: number; balanced: Partial<Pose>; keys: (balanced: Partial<Pose>) => Key[] };
const WOUND: Record<WindUp, Wound> = {
  // Facing the batter, a step back, the hands up over the face, then a turn side on and the
  // knee up to the belt.
  classic: {
    lasts: 1450,
    balanced: { ...SIDE_ON(hands([132, 184], [138, 184])), ...KNEE(84, 86), turn: -3, tall: 1.02 },
    keys: (balanced) => [
      [0, {}],
      [0.14, { ...BELT, crouch: 0.05 }, smooth],
      [
        0.34,
        {
          ...hands([116, 152], [122, 152]),
          armLOver: 2,
          armROver: 2,
          hipL: 10,
          x: -4,
          turn: -2,
          tall: 1.02,
        },
        smooth,
      ],
      [0.48, { ...UP, x: -3, tall: 1.04, yaw: 0.1 }, settling],
      [
        0.68,
        { ...SIDE_ON(hands([128, 180], [134, 180]), 0.7), hipL: -24, kneeL: 30, x: 1 },
        smooth,
      ],
      [0.9, { ...balanced, ...KNEE(96, 90), tall: 1.05, turn: -5 }, settling],
      [1, balanced, smooth],
    ],
  },
  // With a runner on there is no wind-up, and the pitcher stands another way: side on to the
  // batter from the first moment, leaning in with the glove on the front leg. Then up straight
  // with the hands together, which is coming set, and a short lift of the knee.
  stretch: {
    lasts: 1250,
    balanced: {
      ...SIDE_ON(hands([130, 190], [136, 190])),
      ...KNEE(64, 74),
      turn: -2,
      tall: 1.01,
    },
    keys: (balanced) => [
      [0, SIGN],
      [0.26, SIGN, steady],
      // The throwing hand comes round by the hip on its way up to the glove.
      [
        0.33,
        {
          ...hands([139, 216], [118, 222]),
          armLOver: 1,
          yaw: 0.95,
          look: 0.1,
          bow: 0.14,
          crouch: 0.1,
          turn: -2,
        },
        gathering,
      ],
      [0.44, { ...SET, tall: 1.03 }, settling],
      [0.5, SET, smooth],
      [0.68, SET, steady],
      [0.93, { ...balanced, ...KNEE(72, 78), tall: 1.03 }, settling],
      [1, balanced, smooth],
    ],
  },
  // Everything bigger: the hands right up, a long lean back, and the knee up past the belt.
  'high-kick': {
    lasts: 1600,
    balanced: {
      ...SIDE_ON(hands([126, 178], [132, 178])),
      ...KNEE(116, 100),
      turn: -7,
      torso: -3,
      tall: 1.04,
    },
    keys: (balanced) => [
      [0, {}],
      [0.14, BELT, smooth],
      [0.34, { ...UP, hipL: 8, x: -3, tall: 1.03 }, settling],
      [0.52, { ...SIDE_ON(hands([128, 184], [134, 184]), 0.75), hipL: -34, kneeL: 44 }, smooth],
      [0.82, { ...balanced, ...KNEE(130, 96), turn: -10, tall: 1.07 }, settling],
      [1, balanced, smooth],
    ],
  },
  // Turned right round, back half to the batter and looking away, before it all unwinds.
  twist: {
    lasts: 1500,
    balanced: {
      ...SIDE_ON(hands([122, 188], [128, 188]), 1),
      ...KNEE(74, 96),
      look: 0.85,
      pelvis: -4,
      turn: -2,
    },
    keys: (balanced) => [
      [0, {}],
      [0.16, BELT, smooth],
      [
        0.45,
        { ...SIDE_ON(hands([126, 190], [132, 190]), 0.9), look: 0.5, hipL: -38, kneeL: 48 },
        smooth,
      ],
      [0.76, { ...balanced, ...KNEE(84, 100), torso: -3 }, settling],
      [1, balanced, smooth],
    ],
  },
  // No wind-up to speak of: hands to the chest, half a turn, and a slide of the front foot.
  quick: {
    lasts: 540,
    balanced: {
      ...SIDE_ON(hands([123, 192], [129, 192]), 0.45),
      look: 0.05,
      hipL: -12,
      kneeL: 14,
      crouch: 0.14,
    },
    keys: (balanced) => [
      [0, {}],
      [0.55, { ...CHEST, yaw: 0.25, crouch: 0.1 }, smooth],
      [1, balanced, settling],
    ],
  },
};

const woundUp = each((windup: WindUp) => keyed(WOUND[windup].keys(WOUND[windup].balanced)));

const windUp: Move = {
  lasts: ({ windup }) => WOUND[windup].lasts,
  loops: false,
  handed: true,
  shows: 1,
  eases: 220,
  moods: [[0.55, 2, 'set']],
  at: (t, { windup }) => woundUp(windup)(t),
};

// Where the throwing hand is when the arm is back, as the ball leaves it, just after, and on
// its way down across the body, and how the body leans to get it there. Just after, the hand
// goes round the outside of its own shoulder, not straight through it.
type Thrown = { back: Spot; lets: Spot; past: Spot; through: Spot; lean: number };
const THROWN: Record<ArmSlot, Thrown> = {
  over: { back: [174, 140], lets: [150, 114], past: [166, 146], through: [146, 186], lean: -13 },
  'three-quarter': {
    back: [182, 148],
    lets: [184, 131],
    past: [170, 158],
    through: [146, 186],
    lean: -7,
  },
  sidearm: { back: [186, 170], lets: [211, 180], past: [186, 190], through: [152, 200], lean: 6 },
};

// The throw itself, from wherever the body is: the arm goes back, whips through its slot,
// and comes down across the body, with the back leg coming up behind it.
const thrown = (slot: ArmSlot, from: Partial<Pose>, quick: boolean) => {
  const { back, lets, past, through, lean } = THROWN[slot];
  const stride = { crouch: 0.34, hipL: 12, hipR: 6 };
  // A pitcher finishes bent right over the front leg. A fielder's throw is shorter than that.
  const over = quick ? 0.55 : 1;
  return keyed([
    [0, from],
    [
      quick ? 0.14 : 0.18,
      {
        ...hands([78, 200], [172, 226]),
        armLOver: 1,
        yaw: 0.6,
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
        yaw: 0.35,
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
        yaw: -0.05,
        bow: 0.12,
        x: -5,
        torso: lean,
        pelvis: -6,
        head: -lean * 0.5,
        crouch: 0.3,
        wide: 1.03,
        tall: 1.03,
      },
      gathering,
    ],
    [
      0.475,
      {
        ...stride,
        ...hands([105, 205], past),
        ...IN_FRONT,
        yaw: -0.13,
        bow: 0.26 * over,
        x: -5.5,
        torso: lean * 0.65 - 4.5 * over,
        pelvis: -6,
        head: -lean * 0.25 + 2,
        crouch: 0.32,
        tall: 1.01,
        wide: 1.03,
        stepR: 0.15,
        hipR: 8,
      },
      steady,
    ],
    [
      0.5,
      {
        ...stride,
        ...hands([105, 205], through),
        ...IN_FRONT,
        yaw: -0.2 * over,
        bow: 0.4 * over,
        x: -6,
        torso: lean * 0.3 - 9 * over,
        pelvis: -6,
        head: 4,
        crouch: 0.34,
        wide: 1.03,
        stepR: 0.3,
        hipR: 10,
      },
      steady,
    ],
    // Bent right over the front leg, the arm across the body and the back foot off the ground.
    [
      0.62,
      {
        ...hands([106, 206], quick ? [102, 226] : [100, 236]),
        ...IN_FRONT,
        yaw: -0.35 * over,
        bow: 0.62 * over,
        x: -7,
        torso: -13 * over,
        pelvis: -5 * over,
        head: 8 * over,
        crouch: 0.3,
        wide: 1.03,
        stepR: 0.6,
        hipR: 14,
        hipL: 12,
      },
      settling,
    ],
    [
      0.8,
      {
        ...hands([104, 208], [106, 232]),
        ...IN_FRONT,
        yaw: -0.15 * over,
        bow: 0.3 * over,
        x: -5,
        torso: -8 * over,
        pelvis: -3 * over,
        head: 4 * over,
        crouch: 0.24,
        stepR: 0.25,
        hipR: 8,
        hipL: 8,
      },
      smooth,
    ],
    [1, {}, smooth],
  ]);
};

// A fielder's throw seen from the side, to the right of the picture, which is where the ball
// goes. The body leans back with the arm behind it and the glove out in front, steps into
// it, and comes over the front leg as the arm comes through, with the back foot coming on
// behind. The arm that throws is the near one, or the far one, which comes out from behind
// the body.
const SIDEWAYS = { yaw: 0.9, look: 0.8 };
const thrownSideways = (near: boolean) => {
  const arms = (throwing: Spot, glove: Spot, over = 0): Partial<Pose> =>
    near
      ? { ...hands(throwing, glove), armLOver: over, armROver: 0 }
      : { ...hands(glove, throwing), armLOver: 0, armROver: 0 };
  // The front leg is the glove's, so many degrees forward and its knee bent so far, and the
  // back leg so many degrees behind.
  const legs = (front: number, bent: number, back: number, trailing: number): Partial<Pose> =>
    near
      ? { hipR: front, kneeR: -bent, hipL: back, kneeL: trailing }
      : { hipL: -front, kneeL: bent, hipR: -back, kneeR: -trailing };
  return keyed([
    [0, SIDEWAYS],
    [
      0.16,
      {
        ...SIDEWAYS,
        ...arms([148, 190], [154, 186]),
        ...legs(30, 44, 4, 0),
        turn: -3,
        x: -3,
        crouch: 0.08,
      },
      smooth,
    ],
    // The hand goes down past the hip on its way back, as the front foot goes out.
    [
      0.26,
      {
        ...SIDEWAYS,
        ...arms([110, 226], [166, 182]),
        ...legs(36, 30, 8, 0),
        turn: -6,
        x: -4,
        crouch: 0.12,
      },
      steady,
    ],
    [
      0.36,
      {
        ...SIDEWAYS,
        ...arms([62, 154], [172, 178], 2),
        ...legs(34, 6, 16, 10),
        turn: -9,
        x: -5,
        torso: -3,
        head: 4,
        crouch: 0.16,
      },
      smooth,
    ],
    // The arm comes over the top, out straight, and doesn't cut across the shoulder.
    [
      0.415,
      {
        ...SIDEWAYS,
        ...arms([104, 116], [158, 188], 2),
        ...legs(32, 14, 20, 8),
        turn: -2,
        x: -1,
        torso: 1,
        head: 1,
        crouch: 0.18,
        tall: 1.02,
      },
      steady,
    ],
    [
      0.45,
      {
        ...SIDEWAYS,
        ...arms([172, 128], [136, 200], 2),
        ...legs(30, 22, 22, 6),
        turn: 5,
        x: 3,
        torso: 4,
        head: -2,
        crouch: 0.2,
        tall: 1.03,
        wide: 0.98,
      },
      steady,
    ],
    [
      0.5,
      {
        ...SIDEWAYS,
        ...arms([188, 168], [134, 202], 1),
        ...legs(28, 26, 10, 40),
        turn: 9,
        x: 5,
        torso: 6,
        head: -4,
        crouch: 0.22,
      },
      steady,
    ],
    [
      0.62,
      {
        ...SIDEWAYS,
        ...arms([162, 226], [132, 204], 1),
        ...legs(24, 30, -14, 56),
        bow: 0.18,
        turn: 10,
        x: 8,
        torso: 6,
        head: -6,
        crouch: 0.24,
      },
      settling,
    ],
    [
      0.82,
      {
        ...SIDEWAYS,
        ...arms([150, 208], [140, 206]),
        ...legs(12, 12, -4, 16),
        bow: 0.1,
        turn: 4,
        x: 4,
        crouch: 0.1,
      },
      smooth,
    ],
    [1, SIDEWAYS, smooth],
  ]);
};
const throwsSideways = each((near: 'near' | 'far') => thrownSideways(near === 'near'));

const pitches = each((key: `${WindUp}/${ArmSlot}`) => {
  const [windup, slot] = key.split('/') as [WindUp, ArmSlot];
  return thrown(slot, WOUND[windup].balanced, false);
});
const throws = each((slot: ArmSlot) => thrown(slot, {}, true));

// The ball leaves the hand a little under half way through a pitch or a throw.
const LETS_GO = { release: 0.45 } as const;

const pitch: Move = {
  lasts: 980,
  loops: false,
  handed: true,
  shows: 0.45,
  eases: 60,
  marks: LETS_GO,
  moods: [[0, 0.62, 'set']],
  at: (t, { slot, windup }) => pitches(`${windup}/${slot}`)(t),
};

const toss: Move = {
  lasts: 620,
  loops: false,
  handed: true,
  shows: 0.45,
  eases: 80,
  marks: LETS_GO,
  moods: [[0.25, 0.62, 'set']],
  at: (t, { slot }) => throws(slot)(t),
  side: (t, { near }) => throwsSideways(near === false ? 'far' : 'near')(t),
};

// Catching is with the glove, which is on the hand that doesn't throw: the left of the
// picture. The glove goes out to the ball, gives as it arrives, and comes in to the chest,
// where the other hand closes over it. Every catch ends there, ready to throw.
const CAUGHT = { ...hands([108, 192], [121, 190]), ...IN_FRONT, crouch: 0.2, bow: 0.06 };

// A throw, caught in front of the chest.
const caught: Move = {
  lasts: 640,
  loops: false,
  handed: true,
  shows: 0.5,
  eases: 80,
  marks: { caught: 0.5 },
  moods: [[0.1, 0.5, 'set']],
  at: keyed([
    [0, {}],
    [
      0.3,
      {
        ...hands([90, 176], undefined),
        armLOver: 1,
        shoulderR: -6,
        elbowR: -22,
        yaw: -0.14,
        crouch: 0.24,
        bow: 0.1,
        tall: 1.02,
        head: -2,
      },
      settling,
    ],
    [
      0.5,
      {
        ...hands([102, 188], [116, 186]),
        ...IN_FRONT,
        crouch: 0.4,
        bow: 0.18,
        tall: 0.96,
        wide: 1.04,
        head: 3,
      },
      settling,
    ],
    [0.74, { ...hands([106, 192], [120, 190]), ...IN_FRONT, crouch: 0.26, bow: 0.1 }, smooth],
    [1, CAUGHT, springy],
  ]),
};

// A ball in the air: the glove up beside the head, a shuffle to get under it, and down.
const caughtHigh: Move = {
  lasts: 1050,
  loops: false,
  handed: true,
  shows: 0.7,
  marks: { caught: 0.7 },
  moods: [[0.1, 0.7, 'set']],
  at: keyed([
    [0, {}],
    [
      0.22,
      {
        ...hands([62, 128], undefined),
        armLOver: 2,
        shoulderR: 30,
        elbowR: 34,
        x: 4,
        tall: 1.05,
        head: -5,
        stepL: 0.25,
      },
      settling,
    ],
    [
      0.48,
      {
        ...hands([60, 126], undefined),
        armLOver: 2,
        shoulderR: 34,
        elbowR: 34,
        x: -4,
        tall: 1.05,
        head: -6,
        stepR: 0.25,
      },
      smooth,
    ],
    [
      0.64,
      {
        ...hands([62, 126], undefined),
        armLOver: 2,
        shoulderR: 30,
        elbowR: 34,
        x: -1,
        tall: 1.06,
        head: -6,
      },
      smooth,
    ],
    [
      0.7,
      {
        ...hands([68, 140], undefined),
        armLOver: 2,
        shoulderR: 18,
        elbowR: 16,
        crouch: 0.24,
        tall: 0.97,
        wide: 1.03,
        head: -2,
      },
      settling,
    ],
    [0.86, { ...hands([98, 180], [116, 182]), ...IN_FRONT, crouch: 0.22, bow: 0.08 }, smooth],
    [1, CAUGHT, springy],
  ]),
};

// Which side of the body a ball is to, for the figure that goes after it: -1 for the glove's
// own side, 1 for the other, where the glove has to come across, and 0 for straight ahead.
// A move is drawn with the glove on the left of the picture, and turned round for a figure
// whose glove is on the right of it, so the side is worked out before it is turned.
const across = ({ to, mirrored }: Doing): -1 | 0 | 1 => {
  if (!to) return 0;
  const left = to === 'left';
  return left === !mirrored ? -1 : 1;
};

// A ball along the ground: right down over it, the glove to the grass, and up.
const scooped = keyed([
  [0, {}],
  [
    0.3,
    {
      ...hands([100, 238], [130, 234]),
      ...IN_FRONT,
      crouch: 0.8,
      bow: 0.7,
      hipL: 14,
      hipR: 14,
      kneeL: -10,
      kneeR: -10,
      head: 2,
    },
    settling,
  ],
  [
    0.5,
    {
      ...hands([104, 250], [120, 246]),
      ...IN_FRONT,
      crouch: 1,
      bow: 0.92,
      hipL: 18,
      hipR: 18,
      kneeL: -12,
      kneeR: -12,
      wide: 1.04,
    },
    settling,
  ],
  [
    0.74,
    { ...hands([106, 214], [120, 212]), ...IN_FRONT, crouch: 0.5, bow: 0.34, hipL: 10, hipR: 10 },
    smooth,
  ],
  [1, CAUGHT, springy],
]);
// One to the glove's own side: a lunge that way, and the glove out along the grass.
const scoopedOpen = keyed([
  [0, {}],
  [
    0.3,
    {
      ...hands([78, 236], [112, 232]),
      ...IN_FRONT,
      x: -10,
      turn: -5,
      yaw: -0.3,
      crouch: 0.8,
      bow: 0.7,
      hipL: 26,
      hipR: 4,
      kneeL: -16,
      head: -4,
    },
    settling,
  ],
  [
    0.5,
    {
      ...hands([70, 246], [104, 240]),
      ...IN_FRONT,
      x: -16,
      turn: -8,
      yaw: -0.35,
      crouch: 1,
      bow: 0.92,
      hipL: 30,
      hipR: 6,
      kneeL: -18,
      wide: 1.04,
      head: -6,
    },
    settling,
  ],
  [
    0.74,
    {
      ...hands([100, 214], [116, 212]),
      ...IN_FRONT,
      x: -8,
      turn: -3,
      crouch: 0.5,
      bow: 0.34,
      hipL: 14,
      hipR: 8,
    },
    smooth,
  ],
  [1, CAUGHT, springy],
]);
// One to the other side: turned right round that way, and the glove brought across, backhand.
const scoopedBack = keyed([
  [0, {}],
  [
    0.3,
    {
      ...hands([138, 236], [150, 220]),
      ...IN_FRONT,
      x: 10,
      turn: 5,
      yaw: 0.8,
      look: 0.4,
      crouch: 0.8,
      bow: 0.7,
      hipR: 14,
      head: 4,
    },
    settling,
  ],
  [
    0.5,
    {
      ...hands([146, 244], [156, 226]),
      ...IN_FRONT,
      x: 16,
      turn: 8,
      yaw: 0.9,
      look: 0.5,
      crouch: 1,
      bow: 0.92,
      hipR: 20,
      wide: 1.04,
      head: 6,
    },
    settling,
  ],
  [
    0.74,
    {
      ...hands([112, 214], [124, 212]),
      ...IN_FRONT,
      x: 8,
      turn: 3,
      yaw: 0.4,
      crouch: 0.5,
      bow: 0.34,
      hipR: 10,
    },
    smooth,
  ],
  [1, CAUGHT, springy],
]);
const scoop: Move = {
  lasts: 820,
  loops: false,
  handed: true,
  shows: 0.5,
  marks: { caught: 0.5 },
  moods: [[0.1, 0.5, 'set']],
  at: (t, doing) => [scoopedOpen, scooped, scoopedBack][across(doing) + 1]?.(t) ?? scooped(t),
};

// A throw taken at a base at full stretch: a long step toward it with the glove right out
// in front, the other foot left behind on the base, and back up with the ball. To the
// glove's own side it is an open reach, and to the other the glove comes across the body.
const reached = (way: -1 | 1) => {
  const open = way < 0;
  const out: Spot = open ? [34, 170] : [172, 166];
  const taken: Spot = open ? [42, 176] : [164, 172];
  const lunge = {
    armLOver: 1,
    x: 20 * way,
    turn: 9 * way,
    // Across the body the glove only gets there with the body turned to face the throw.
    yaw: (open ? 0.28 : 0.8) * way,
    crouch: 0.32,
    bow: 0.14,
    // The leg on the side of the throw strides out, and the other stays back on the base.
    hipL: open ? 40 : 30,
    hipR: open ? 30 : 40,
    kneeL: open ? -18 : 0,
    kneeR: open ? 0 : -18,
    shoulderR: open ? 44 : -30,
    elbowR: 26,
    head: 5 * way,
    look: (open ? 0.3 : 0.15) * way,
  };
  return keyed([
    [0, {}],
    [
      0.2,
      {
        ...hands(open ? [70, 186] : [140, 184], undefined),
        armLOver: 1,
        x: 6 * way,
        crouch: 0.2,
        hipL: 10,
        hipR: 10,
      },
      smooth,
    ],
    [0.45, { ...hands(out, undefined), ...lunge, tall: 0.98, wide: 1.03 }, settling],
    [0.58, { ...hands(taken, undefined), ...lunge, x: 18 * way, crouch: 0.38 }, settling],
    [
      0.82,
      {
        ...hands([104, 190], [120, 188]),
        ...IN_FRONT,
        x: 6 * way,
        turn: 2 * way,
        crouch: 0.2,
        hipL: 10,
        hipR: 10,
      },
      smooth,
    ],
    [1, CAUGHT, springy],
  ]);
};
const reachedOpen = reached(-1);
const reachedAcross = reached(1);
const reach: Move = {
  lasts: 780,
  loops: false,
  handed: true,
  shows: 0.45,
  eases: 80,
  marks: { caught: 0.45 },
  moods: [[0.1, 0.5, 'set']],
  // With nowhere said, it is to the glove's own side.
  at: (t, doing) => (across(doing) > 0 ? reachedAcross : reachedOpen)(t),
};

// A dive: a step the other way, a push off both feet, then laid right out in the air with
// the glove reaching and the feet trailing, down on the grass, a skid, and it stays down
// with the glove up to show the ball. The whole body goes the way of the dive, not only
// the head: it comes down most of its own length from where it stood.
const DOVE = (way: -1 | 1): Partial<Pose> => ({
  turn: 86 * way,
  y: 50,
  x: 96 * way,
  shoulderL: 118,
  elbowL: 8,
  armLOver: 2,
  shoulderR: 26,
  elbowR: -26,
  hipL: 5,
  hipR: 12,
  kneeR: -20,
  head: -16 * way,
});
const dived = (way: -1 | 1) =>
  keyed([
    [0, {}],
    [
      0.16,
      { crouch: 0.6, bow: 0.22, turn: -7 * way, x: -7 * way, shoulderL: 20, shoulderR: 20 },
      settling,
    ],
    // Off both feet, the body going over and the arms going out.
    [
      0.3,
      {
        turn: 34 * way,
        y: 26,
        x: 12 * way,
        tall: 1.06,
        wide: 0.96,
        shoulderL: 84,
        elbowL: 10,
        armLOver: 2,
        shoulderR: 30,
        elbowR: -14,
        head: -6 * way,
      },
      gathering,
    ],
    [
      0.45,
      {
        ...DOVE(way),
        turn: 74 * way,
        y: 80,
        x: 52 * way,
        tall: 1.08,
        wide: 0.95,
        shoulderL: 126,
        elbowR: -10,
        hipL: 2,
        hipR: 4,
        kneeR: -4,
        head: -8 * way,
      },
      steady,
    ],
    [0.6, { ...DOVE(way), turn: 88 * way, y: 51, x: 80 * way, tall: 0.94, wide: 1.07 }, steady],
    [0.8, { ...DOVE(way), turn: 84 * way, y: 53, x: 92 * way }, settling],
    [1, DOVE(way), smooth],
  ]);
const divedOpen = dived(-1);
const divedAcross = dived(1);
const dive: Move = {
  lasts: 900,
  loops: false,
  handed: true,
  shows: 0.45,
  eases: 70,
  marks: { caught: 0.5, down: 0.6 },
  moods: [[0, 2, 'set']],
  // With nowhere said, it is to the glove's own side.
  at: (t, doing) => (across(doing) > 0 ? divedAcross : divedOpen)(t),
};

// Back on the feet after a dive or a slide. Whatever it was lying in, it comes up on to its
// hands and knees first, then to its feet, hands on the knees, and straightens.
const KNELT = {
  ...hands([92, 262], [148, 262]),
  ...IN_FRONT,
  crouch: 0.95,
  bow: 0.5,
  hipL: 14,
  hipR: 14,
  kneeL: -10,
  kneeR: -10,
  tall: 0.96,
  wide: 1.04,
  head: 3,
};
const getUp: Move = {
  lasts: 680,
  loops: false,
  shows: 0.3,
  eases: 260,
  moods: [[0, 0.6, 'set']],
  at: keyed([
    [0, KNELT],
    [0.36, { ...KNELT, bow: 0.56, tall: 0.95, head: 5 }, smooth],
    [
      0.64,
      { ...hands([96, 236], [144, 236]), ...IN_FRONT, crouch: 0.42, bow: 0.22, hipL: 8, hipR: 8 },
      smooth,
    ],
    [0.86, { tall: 1.03, wide: 0.98, shoulderL: -6, shoulderR: -6 }, settling],
    [1, {}, smooth],
  ]),
};

// A slide into a base, feet first. Seen from the side, going to the right of the picture, it
// is a low step, then down on one hip, leaning right back, with the near leg out along the
// ground, the far knee up and the hands up behind. It stays down.
const SLID = {
  yaw: 0.9,
  look: 0.7,
  turn: -40,
  y: -40,
  x: 26,
  hipL: -50,
  kneeL: 0,
  hipR: 80,
  kneeR: -92,
  legLOver: 1,
  shoulderL: 100,
  elbowL: 20,
  shoulderR: 64,
  elbowR: 30,
  head: 22,
};
// The same slide coming straight at whoever is looking, or going straight away from them:
// down on the seat with the legs out in front, which is toward them, and the hands up.
const SLID_TOWARD = {
  y: -32,
  crouch: 1,
  bow: 0.25,
  hipL: 30,
  kneeL: 66,
  hipR: 18,
  kneeR: 42,
  legLOver: 1,
  legROver: 1,
  shoulderL: 102,
  elbowL: 26,
  shoulderR: 90,
  elbowR: 32,
  turn: -4,
  head: -3,
  tall: 0.96,
  wide: 1.04,
};
const slide: Move = {
  lasts: 760,
  loops: false,
  shows: 1,
  eases: 90,
  marks: { down: 0.5 },
  moods: [[0, 2, 'set']],
  at: keyed([
    [0, { crouch: 0.2 }],
    [0.2, { crouch: 0.6, bow: 0.1, y: -6, shoulderL: 30, shoulderR: 30 }, smooth],
    [
      0.5,
      { ...SLID_TOWARD, y: -37, tall: 0.9, wide: 1.08, shoulderL: 100, shoulderR: 86 },
      gathering,
    ],
    [0.7, { ...SLID_TOWARD, y: -30 }, settling],
    [1, SLID_TOWARD, smooth],
  ]),
  side: keyed([
    [0, { yaw: 0.9, look: 0.8, turn: 6, hipL: 10, kneeL: 6, hipR: 10, kneeR: -20 }],
    [
      0.2,
      {
        yaw: 0.9,
        look: 0.75,
        turn: -8,
        y: -8,
        x: 6,
        hipL: -30,
        kneeL: 34,
        hipR: 34,
        kneeR: -30,
        shoulderL: 30,
        shoulderR: 30,
        head: 6,
      },
      smooth,
    ],
    [0.5, { ...SLID, turn: -47, y: -43, shoulderL: 116, shoulderR: 80 }, gathering],
    [0.7, { ...SLID, turn: -37, y: -39 }, settling],
    [1, SLID, smooth],
  ]),
};

// A small celebration: the fist drawn back by the shoulder and pulled down hard.
// A hand up to slap somebody else's, on the side of the picture they are, with a little
// hop into it.
const slapped = (way: -1 | 1) => {
  const hand = (spot: Spot) => (way > 0 ? hands(undefined, spot) : hands(spot, undefined));
  const up: Spot = way > 0 ? [198, 98] : [42, 98];
  return keyed([
    [0, {}],
    [
      0.3,
      { ...hand(way > 0 ? [176, 152] : [64, 152]), crouch: 0.24, turn: -2 * way, head: 3 * way },
      settling,
    ],
    [
      0.5,
      { ...hand(up), y: 9, tall: 1.04, turn: 4 * way, head: -4 * way, look: 0.25 * way },
      gathering,
    ],
    [0.64, { ...hand(up), y: 3, turn: 3 * way, look: 0.25 * way }, settling],
    [1, {}, smooth],
  ]);
};
const slappedLeft = slapped(-1);
const slappedRight = slapped(1);
const highFive: Move = {
  lasts: 720,
  loops: false,
  shows: 0.5,
  eases: 70,
  marks: { clap: 0.5 },
  moods: [[0, 1, 'glad']],
  // With nowhere said, it is to the right of the picture.
  at: (t, doing) => (doing.to === 'left' ? slappedLeft : slappedRight)(t),
};

const fistPump: Move = {
  lasts: 760,
  loops: false,
  handed: true,
  shows: 0.45,
  eases: 70,
  moods: [[0.05, 0.85, 'set']],
  at: keyed([
    [0, {}],
    [
      0.22,
      {
        ...hands(undefined, [180, 140]),
        crouch: 0.1,
        torso: 4,
        head: -3,
        tall: 1.03,
        shoulderL: -8,
      },
      settling,
    ],
    [
      0.42,
      {
        ...hands(undefined, [150, 190]),
        armROver: 1,
        crouch: 0.36,
        bow: 0.16,
        torso: -3,
        head: 5,
        tall: 0.96,
        wide: 1.04,
        shoulderL: 14,
        elbowL: -30,
      },
      gathering,
    ],
    [
      0.62,
      {
        ...hands(undefined, [152, 186]),
        armROver: 1,
        crouch: 0.28,
        bow: 0.12,
        torso: -2,
        head: 3,
        shoulderL: 10,
        elbowL: -24,
      },
      springy,
    ],
    [1, {}, smooth],
  ]),
};

// Clapping, for the dugout: the hands come together in front of the chest, again and again.
const clap: Move = {
  lasts: 460,
  loops: true,
  shows: 0.5,
  marks: { clap: 0.5 },
  moods: [[0, 2, 'glad']],
  at: (t) => {
    // Together half way round. They come together faster than they part.
    const apart = Math.abs(Math.cos(Math.PI * t)) ** 1.6;
    const bounce = 1 - apart;
    return posed({
      ...hands([112 - 20 * apart, 186 - 4 * apart], [128 + 20 * apart, 186 - 4 * apart]),
      ...IN_FRONT,
      crouch: 0.06 + 0.05 * bounce,
      head: 2 * wave(t),
      tall: 1 + 0.01 * bounce,
    });
  },
};

// A happy dance, for after a home run. The hips go from side to side, an arm goes right up
// on the side they go to as the other comes down, and the knees dip on every beat, with
// the foot they have swung away from coming off the ground.
const dance: Move = {
  lasts: 880,
  loops: true,
  shows: 0.25,
  eases: 160,
  moods: [[0, 2, 'glad']],
  at: (t) => {
    const sway = wave(t);
    // Down on each beat: twice every time round.
    const down = (1 - Math.cos(2 * TURN * t)) / 2;
    const up = (side: -1 | 1) => (1 + side * sway) / 2;
    // Right up and out, as far as the arm goes, and down across the hip.
    const fist = (side: -1 | 1): Spot => [120 + side * (50 + 26 * up(side)), 224 - 102 * up(side)];
    return posed({
      ...hands(fist(-1), fist(1)),
      x: 9 * sway,
      turn: 2.5 * sway,
      pelvis: 8 * sway,
      torso: -6 * sway,
      head: 6 * wave(t, 0.08),
      crouch: 0.1 + 0.2 * down,
      y: 4 * (1 - down),
      tall: 1 - 0.025 * down,
      wide: 1 + 0.02 * down,
      stepL: 0.28 * Math.max(0, sway) ** 2,
      stepR: 0.28 * Math.max(0, -sway) ** 2,
    });
  },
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
  'catch-high': caughtHigh,
  scoop,
  reach,
  dive,
  'get-up': getUp,
  slide,
  'fist-pump': fistPump,
  'high-five': highFive,
  clap,
  dance,
};

export const moveCalled = (name: unknown): Move | undefined =>
  typeof name === 'string' && Object.hasOwn(MOVES, name) ? MOVES[name] : undefined;
