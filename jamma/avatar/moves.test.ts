import { expect, test } from 'vitest';
import {
  type ArmSlot,
  lastsOf,
  MOODS,
  MOVES,
  moveCalled,
  SLOTS,
  STANCES,
  type StanceName,
  type Style,
  USUAL,
  WINDUPS,
  type WindUp,
} from './moves';
import {
  type Bends,
  bentToward,
  CHANNELS,
  moved,
  type Pose,
  pointOf,
  REST,
  type Size,
  stance,
  USUAL as USUAL_SIZE,
} from './pose';
import { JOINTS } from './rig';
import { BAT_LONG } from './things';

const stance_ = (pose: Pose) => stance(pose, 'right', true);

// Every way there is to bat and to throw.
const STYLES: Style[] = [
  ...SLOTS.map((slot) => ({ ...USUAL, slot })),
  ...STANCES.map((stance) => ({ ...USUAL, stance })),
  ...WINDUPS.flatMap((windup) => SLOTS.map((slot) => ({ ...USUAL, windup, slot }))),
];
// The ways a move can differ: a stance only matters at the plate, a wind-up on the mound.
const waysOf = (name: string): Style[] =>
  ['bat', 'swing', 'bunt'].includes(name)
    ? STANCES.map((stance) => ({ ...USUAL, stance }))
    : name === 'wind-up'
      ? WINDUPS.map((windup) => ({ ...USUAL, windup }))
      : name === 'pitch'
        ? WINDUPS.flatMap((windup) => SLOTS.map((slot) => ({ ...USUAL, windup, slot })))
        : name === 'throw'
          ? SLOTS.map((slot) => ({ ...USUAL, slot }))
          : [USUAL];
const moments = (steps: number) => Array.from({ length: steps + 1 }, (_, step) => step / steps);
// The same pose, give or take the rounding of a sum.
const same = (pose: Pose, other: Pose) => {
  for (const channel of CHANNELS) expect(pose[channel]).toBeCloseTo(other[channel], 9);
};
const at = (
  name: string,
  share: number,
  slot: ArmSlot = 'three-quarter',
  more: Partial<Style> = {},
) => {
  const move = moveCalled(name);
  if (!move) throw new Error(`no move called ${name}`);
  return move.at(share, { ...USUAL, slot, ...more });
};

// docs/api.md, "A player that moves".
const PROMISED = [
  'idle',
  'walk',
  'run',
  'jump',
  'cheer',
  'wave',
  'flinch',
  'slump',
  'sit',
  'bat',
  'swing',
  'bunt',
  'wind-up',
  'pitch',
  'throw',
  'catch',
  'catch-high',
  'scoop',
  'dive',
  'get-up',
  'slide',
  'fist-pump',
  'clap',
  'dance',
];

test('every move the contract names is there, and nothing else answers to a name', () => {
  for (const name of PROMISED) expect(moveCalled(name)).toBeDefined();
  for (const name of ['moonwalk', 'toString', 'constructor', '', null, 7, {}]) {
    expect(moveCalled(name)).toBeUndefined();
  }
});

test('a move is a whole pose of real numbers at every moment, for every way of throwing', () => {
  const whole = [...CHANNELS].sort().join();
  for (const [name, move] of Object.entries(MOVES)) {
    // Every way there is, whether or not it matters to this move: none may break it.
    for (const style of STYLES) {
      const wrong = moments(40).filter((share) => {
        const pose = move.at(share, style);
        const real = CHANNELS.every((channel) => Number.isFinite(pose[channel]));
        return !real || Object.keys(pose).sort().join() !== whole;
      });
      expect(wrong, `${name} as ${JSON.stringify(style)}`).toEqual([]);
    }
  }
});

test('nothing jumps: from one moment to the next every part of a pose has moved only a little', () => {
  for (const [name, move] of Object.entries(MOVES)) {
    for (const style of waysOf(name)) {
      let worst = 0;
      let before = move.at(0, style);
      for (const share of moments(400)) {
        const pose = move.at(share, style);
        for (const channel of CHANNELS) {
          worst = Math.max(worst, Math.abs(pose[channel] - before[channel]));
        }
        before = pose;
      }
      expect(worst, `${name} as ${JSON.stringify(style)}`).toBeLessThan(9);
    }
  }
});

test('a move that keeps going ends each time round exactly where it began', () => {
  const looping = Object.entries(MOVES).filter(([, move]) => move.loops);

  expect(looping.map(([name]) => name).sort()).toEqual([
    'bat',
    'clap',
    'dance',
    'idle',
    'ready',
    'run',
    'walk',
  ]);
  for (const [, move] of looping) {
    for (const style of STYLES) {
      const first = move.at(0, style);
      const last = move.at(1, style);
      for (const channel of CHANNELS) expect(last[channel]).toBeCloseTo(first[channel], 6);
    }
  }
});

test.each(['jump', 'cheer', 'wave', 'flinch', 'pitch', 'throw'])(
  'a %s starts from standing and comes back to it',
  (name) => {
    if (name !== 'pitch') same(at(name, 0), REST);
    same(at(name, 1), REST);
  },
);

test.each(['slump', 'sit', 'bunt', 'wind-up', 'catch', 'swing'])(
  'a %s comes to rest somewhere other than standing, and stays there',
  (name) => {
    expect(at(name, 1)).not.toEqual(REST);
  },
);

test('a pitch starts where the wind-up ends, so a game can wait at the top', () => {
  for (const windup of WINDUPS) {
    for (const slot of SLOTS) {
      expect(at('pitch', 0, slot, { windup })).toEqual(at('wind-up', 1, slot, { windup }));
    }
  }
});

test('a swing and a bunt both start from the batting stance', () => {
  expect(at('swing', 0)).toEqual(at('bunt', 0));
  expect(at('bat', 0)).toMatchObject({ grip: 1, reachR: 1, armLOver: 1, armROver: 1 });
});

test('walking and running lift one foot at a time, and each in turn', () => {
  for (const name of ['walk', 'run']) {
    const steps = moments(40).map((share) => at(name, share));
    for (const pose of steps) expect(pose.stepL * pose.stepR).toBe(0);
    expect(Math.max(...steps.map((pose) => pose.stepL))).toBeGreaterThan(0.4);
    expect(Math.max(...steps.map((pose) => pose.stepR))).toBeGreaterThan(0.4);
  }
  expect(at('run', 0.25).stepL).toBeGreaterThan(at('walk', 0.25).stepL);
});

test('a jump crouches first, leaves the ground, and lands with a squash', () => {
  expect(at('jump', 0.2).crouch).toBeGreaterThan(0.4);
  expect(at('jump', 0.2).y).toBe(0);
  expect(at('jump', 0.5).y).toBeGreaterThan(30);
  expect(at('jump', 0.78)).toMatchObject({ y: 0 });
  expect(at('jump', 0.78).tall).toBeLessThan(1);
});

test('sitting leaves the feet on the ground', () => {
  const sat = stance(at('sit', 1));

  expect(pointOf(sat, 'foot-left').y).toBeCloseTo(300, 0);
  expect(pointOf(sat, 'chest').y).toBeGreaterThan(205);
});

test('a swing takes the bat from one side of the body right round to the other', () => {
  const tip = (share: number) => {
    const stood = stance(at('swing', share), 'right', true);
    return moved(stood.thing, { x: 0, y: -90 }).x - pointOf(stood, 'hand-right').x;
  };

  expect(tip(0)).toBeGreaterThan(40);
  expect(tip(0.24)).toBeGreaterThan(tip(0));
  expect(tip(1)).toBeLessThan(-40);
  // Both hands are on it the whole way round.
  for (const share of moments(20)) {
    const stood = stance(at('swing', share), 'right', true);
    const lower = moved(stood.thing, { x: 0, y: 13 / at('swing', share).heldLong });
    const hand = pointOf(stood, 'hand-left');
    expect(Math.hypot(hand.x - lower.x, hand.y - lower.y)).toBeLessThan(1.5);
  }
});

test('the ball leaves the hand highest over the top, lowest from the side', () => {
  const hand = (slot: ArmSlot) => pointOf(stance(at('pitch', 0.45, slot)), 'hand-right');

  expect(hand('over').y).toBeLessThan(hand('three-quarter').y - 10);
  expect(hand('three-quarter').y).toBeLessThan(hand('sidearm').y - 20);
  expect(hand('sidearm').x).toBeGreaterThan(hand('over').x + 30);
});

test('after the ball is gone the throwing hand comes down across the body', () => {
  for (const slot of SLOTS) {
    for (const name of ['pitch', 'throw']) {
      const hand = pointOf(stance(at(name, 0.59, slot)), 'hand-right');
      expect(hand.x).toBeLessThan(120);
      expect(hand.y).toBeGreaterThan(220);
    }
  }
});

test('every catch is with the glove hand, and ends with both hands at the chest, ready to throw', () => {
  const glove = (name: string, share: number) => pointOf(stance(at(name, share)), 'hand-left');
  // A throw is met out in front. A fly ball is met up beside the head. A grounder, at the grass.
  expect(glove('catch', 0.3).x).toBeLessThan(100);
  expect(glove('catch-high', 0.5).y).toBeLessThan(140);
  expect(glove('scoop', 0.5).y).toBeGreaterThan(262);
  expect(at('scoop', 0.5).bow).toBeGreaterThan(0.8);
  for (const name of ['catch', 'catch-high', 'scoop']) {
    expect(at(name, 1)).toEqual(at('catch', 1));
    expect(Object.keys(MOVES[name]?.marks ?? {})).toEqual(['caught']);
  }
});

test('a catch brings both hands together in front of the chest', () => {
  const stood = stance(at('catch', 1));
  const left = pointOf(stood, 'hand-left');
  const right = pointOf(stood, 'hand-right');

  expect(Math.abs(right.x - left.x)).toBeLessThan(20);
  expect(left.y).toBeGreaterThan(175);
  expect(at('catch', 1)).toMatchObject({ armLOver: 1, armROver: 1 });
});

test('a wave is with the hand that isn’t holding anything', () => {
  const waving = stance(at('wave', 0.5));

  expect(pointOf(waving, 'hand-left').y).toBeLessThan(170);
  expect(pointOf(waving, 'hand-right').y).toBeGreaterThan(210);
  expect(moveCalled('wave')?.free).toBe(true);
});

test('each move says which pose tells what it is, for a device that reduces motion', () => {
  for (const move of Object.values(MOVES)) {
    expect(move.shows).toBeGreaterThanOrEqual(0);
    expect(move.shows).toBeLessThanOrEqual(1);
    for (const style of STYLES) expect(lastsOf(move, style)).toBeGreaterThan(0);
  }
  expect(MOVES.jump?.at(MOVES.jump.shows, USUAL).y).toBeGreaterThan(30);
});

test('there are eight stances, and each stands differently and keeps both hands on the bat', () => {
  expect(STANCES).toHaveLength(8);
  const seen = new Set<string>();
  for (const stance of STANCES) {
    const pose = at('bat', 0, 'over', { stance });
    seen.add(JSON.stringify(pose));
    for (const share of moments(20)) {
      const waiting = at('bat', share, 'over', { stance });
      const placed = stance_(waiting);
      const lower = moved(placed.thing, { x: 0, y: 13 });
      const hand = pointOf(placed, 'hand-left');
      expect(Math.hypot(hand.x - lower.x, hand.y - lower.y), stance).toBeLessThan(1.5);
    }
    // A swing and a bunt start from the stance, wherever it stands.
    expect(at('swing', 0, 'over', { stance })).toEqual(at('bunt', 0, 'over', { stance }));
    expect(at('swing', 0, 'over', { stance }).grip).toBe(1);
  }
  expect(seen.size).toBe(STANCES.length);
  const low = (stance: StanceName) => at('bat', 0, 'over', { stance }).crouch;
  expect(low('squat')).toBeGreaterThan(low('classic') + 0.3);
  expect(low('upright')).toBeLessThan(low('classic'));
});

test('whatever the stance, a swing ends in the same place', () => {
  for (const stance of STANCES) {
    expect(at('swing', 1, 'over', { stance })).toEqual(at('swing', 1));
  }
});

test('there are five wind-ups, each its own length, and each ends balanced somewhere of its own', () => {
  expect(WINDUPS).toHaveLength(5);
  const wind = MOVES['wind-up'];
  if (!wind) throw new Error('no wind-up');
  const lengths = WINDUPS.map((windup: WindUp) => lastsOf(wind, { ...USUAL, windup }));
  expect(new Set(lengths).size).toBe(WINDUPS.length);
  expect(lastsOf(wind, { ...USUAL, windup: 'quick' })).toBeLessThan(600);
  const ends = WINDUPS.map((windup) => JSON.stringify(at('wind-up', 1, 'over', { windup })));
  expect(new Set(ends).size).toBe(WINDUPS.length);
  // A full wind-up brings the hands up in front of the face on the way.
  expect(at('wind-up', 0.48, 'over', { windup: 'classic' })).toMatchObject({
    armLOver: 2,
    armROver: 2,
  });
  // Every one ends turned at least part of the way side on, with the front leg forward.
  for (const windup of WINDUPS) {
    const balanced = at('wind-up', 1, 'over', { windup });
    expect(balanced.yaw).toBeGreaterThan(0.4);
    expect(balanced.hipL).toBeLessThan(-10);
  }
  // The ones that lift the knee lift it in front of the body, not behind the other leg.
  for (const windup of ['classic', 'high-kick', 'twist'] as const) {
    expect(at('wind-up', 1, 'over', { windup }).legLOver).toBe(1);
  }
  expect(at('wind-up', 1, 'over', { windup: 'high-kick' }).hipL).toBeLessThan(
    at('wind-up', 1, 'over', { windup: 'classic' }).hipL - 20,
  );
  expect(at('wind-up', 0.3, 'over', { windup: 'classic' }).yaw).toBe(0);
});

test('the stretch stands side on from the start, comes set and lifts the knee a little', () => {
  const stretch = (share: number) => at('wind-up', share, 'over', { windup: 'stretch' });
  // From the first moment it is side on and leaning in: the glove down in front and the ball
  // behind the back. A wind-up starts facing the batter.
  for (const share of [0, 0.2]) {
    const stood = stretch(share);
    expect(stood.yaw).toBeGreaterThan(0.8);
    expect(stood.bow).toBeGreaterThan(0.2);
    expect(stood.handLX).toBeGreaterThan(135);
    expect(stood.handRX).toBeLessThan(105);
  }
  expect(at('wind-up', 0, 'over', { windup: 'classic' }).yaw).toBe(0);
  // Set: up straight and still, the hands together at the chest, looking at the batter.
  for (const share of [0.5, 0.6, 0.68]) {
    const set = stretch(share);
    expect(set.bow).toBe(0);
    expect(Math.abs(set.handLX - set.handRX)).toBeLessThan(10);
    expect(set.handLY).toBeLessThan(195);
    expect(set.hipL).toBe(0);
    expect(set.look).toBeLessThan(0.2);
  }
  // The knee comes up in front, and not as far as it does in a full wind-up.
  const balanced = stretch(1);
  expect(balanced.legLOver).toBe(1);
  expect(balanced.hipL).toBeLessThan(-50);
  expect(balanced.hipL).toBeGreaterThan(at('wind-up', 1, 'over', { windup: 'classic' }).hipL + 10);
});

test('a move that has a feeling says which, and when', () => {
  const felt = (name: string) => MOVES[name]?.moods?.map(([, , mood]) => mood);
  expect(felt('cheer')).toEqual(['glad']);
  expect(felt('flinch')).toEqual(['ouch']);
  expect(felt('slump')).toEqual(['sad']);
  expect(felt('swing')).toEqual(['set']);
  expect(felt('idle')).toBeUndefined();
  for (const move of Object.values(MOVES)) {
    for (const [from, to, mood] of move.moods ?? []) {
      expect(from).toBeLessThan(to);
      expect(MOODS).toContain(mood);
    }
  }
});

// Whether a spot is on the head or an ear, with room for half the width of a bat.
const onHead = (placed: ReturnType<typeof stance>, spot: { x: number; y: number }) => {
  const room = 9;
  const middle = pointOf(placed, 'head');
  const across = spot.x - middle.x;
  const down = spot.y - middle.y;
  const onFace = (across / (64 + room)) ** 2 + (down / (60 + room)) ** 2 < 1;
  const onEar = Math.hypot(Math.abs(across) - 63, down - 4) < 11 + room;
  return onFace || onEar;
};

test('in no stance, at any moment of waiting, does the bat cross the head', () => {
  for (const stance of STANCES) {
    for (const share of moments(60)) {
      const placed = stance_(at('bat', share, 'over', { stance }));
      for (let up = 20; up <= BAT_LONG; up += 8) {
        const spot = moved(placed.thing, { x: 0, y: -up });
        expect(onHead(placed, spot), `${stance} at ${share}, ${up} up the bat`).toBe(false);
      }
    }
  }
});

test('a pitch unwinds the turn: side on at the top, chest to the batter as the ball goes', () => {
  for (const windup of ['classic', 'stretch', 'high-kick', 'twist'] as const) {
    expect(at('pitch', 0, 'over', { windup }).yaw).toBeGreaterThan(0.8);
    expect(Math.abs(at('pitch', 0.45, 'over', { windup }).yaw)).toBeLessThan(0.1);
  }
});

test('a swing turns the body through, from side on to past square', () => {
  expect(at('swing', 0.24).yaw).toBeGreaterThan(0.6);
  expect(at('swing', 0.63).yaw).toBeLessThan(-0.4);
});

test('walking sideways swings the legs past each other and bends the knee coming through', () => {
  const side = MOVES.walk?.side;
  if (!side) throw new Error('a walk has no way of going sideways');
  const back = side(0, USUAL);
  const forward = side(0.5, USUAL);
  expect(back.yaw).toBeGreaterThan(0.9);
  expect(back.hipL).toBeGreaterThan(15);
  expect(forward.hipL).toBeLessThan(-15);
  // The near leg bends as it comes through, and the far one as it does.
  expect(side(0.25, USUAL).kneeL).toBeGreaterThan(20);
  expect(side(0.75, USUAL).kneeR).toBeLessThan(-20);
  // Each foot is down again when the walk seen from the front puts it down.
  expect(side(0.5, USUAL).kneeL).toBeCloseTo(0, 6);
  expect(side(1, USUAL).kneeR).toBeCloseTo(0, 6);
  for (const channel of CHANNELS) {
    expect(side(1, USUAL)[channel]).toBeCloseTo(side(0, USUAL)[channel], 6);
  }
});

test('running sideways leans into it, drives each knee through, and is off the ground between steps', () => {
  const side = MOVES.run?.side;
  if (!side) throw new Error('a run has no way of going sideways');
  const feet = (share: number) => {
    const stood = stance(side(share, USUAL));
    return [pointOf(stood, 'foot-left').y, pointOf(stood, 'foot-right').y];
  };
  for (const share of moments(40)) {
    expect(side(share, USUAL).yaw).toBeGreaterThan(0.9);
    expect(side(share, USUAL).turn).toBeGreaterThan(8);
  }
  // Each foot comes down when the run seen from the front puts it down: reaching out in
  // front, with the knee nearly straight, while the other heel is up behind.
  const [farDown, nearDown] = [side(0, USUAL), side(0.5, USUAL)];
  expect(nearDown.hipL).toBeLessThan(-15);
  expect(Math.abs(nearDown.kneeL)).toBeLessThan(25);
  expect(nearDown.kneeR).toBeLessThan(-60);
  expect(farDown.hipR).toBeGreaterThan(15);
  expect(Math.abs(farDown.kneeR)).toBeLessThan(25);
  expect(farDown.kneeL).toBeGreaterThan(60);
  // A quarter of the way round that foot is pushing off behind.
  expect(side(0.25, USUAL).hipR).toBeLessThan(-15);
  expect(side(0.75, USUAL).hipL).toBeGreaterThan(15);
  // The body is lowest over the foot that is down, and highest half way to the next, with
  // both feet clear of the ground.
  expect(side(0.375, USUAL).y).toBeGreaterThan(side(0.125, USUAL).y + 8);
  expect(side(0.875, USUAL).y).toBeGreaterThan(side(0.625, USUAL).y + 8);
  for (const inTheAir of [0.375, 0.875]) {
    for (const foot of feet(inTheAir)) expect(foot).toBeLessThan(JOINTS.ground.y - 6);
  }
  // Each arm drives forward as the other leg does.
  expect(side(0.8, USUAL).shoulderL).toBeLessThan(-25);
  expect(side(0.3, USUAL).shoulderR).toBeGreaterThan(25);
  for (const channel of CHANNELS) {
    expect(side(1, USUAL)[channel]).toBeCloseTo(side(0, USUAL)[channel], 6);
  }
});

test('running at you, each hand comes up as the other knee does, and the body leaves the ground', () => {
  const hand = (share: number, which: 'hand-left' | 'hand-right') =>
    pointOf(stance(at('run', share)), which).y;
  // The left knee is up a quarter of the way round, and the right hand with it.
  expect(at('run', 0.25).stepL).toBeGreaterThan(0.8);
  expect(hand(0.25, 'hand-right')).toBeLessThan(hand(0.25, 'hand-left') - 15);
  expect(hand(0.75, 'hand-left')).toBeLessThan(hand(0.75, 'hand-right') - 15);
  expect(at('run', 0.28).y).toBeGreaterThan(10);
  expect(at('run', 0.03).y).toBeLessThan(1);
});

// How far the elbows jump at most, from one moment to the next, played as a figure plays it:
// each arm told how it was bent the moment before, and swinging over when it has to.
const worstElbowJump = (poses: Pose[], both: boolean, size: Size = USUAL_SIZE) => {
  let bends: Bends = {};
  let before: { x: number; y: number }[] | undefined;
  let worst = 0;
  for (const pose of poses) {
    const placed = stance(pose, 'right', both, size, bends);
    bends = bentToward(bends, placed.bends, 0.05);
    const elbows = [
      moved(placed.parts['armL.upper'], JOINTS.elbowL),
      moved(placed.parts['armR.upper'], JOINTS.elbowR),
    ];
    for (const [index, elbow] of elbows.entries()) {
      const was = before?.[index];
      if (was) worst = Math.max(worst, Math.hypot(elbow.x - was.x, elbow.y - was.y));
    }
    before = elbows;
  }
  return worst;
};

test('a bigger, wider body and a smaller, thinner one keep their elbows where they were too', () => {
  const sizes: Size[] = [
    { tall: 1.4, wide: 1.35 },
    { tall: 0.8, wide: 0.85 },
  ];
  for (const name of ['bat', 'swing', 'bunt', 'wind-up', 'pitch', 'throw', 'catch', 'scoop']) {
    const move = MOVES[name];
    if (!move) throw new Error(`no ${name}`);
    for (const style of waysOf(name)) {
      const poses = moments(400).map((share) => move.at(share, style));
      for (const size of sizes) {
        const told = `${name} as ${JSON.stringify(style)} at ${JSON.stringify(size)}`;
        // A body that much taller moves its elbows that much further in the same moment.
        expect(worstElbowJump(poses, true, size), told).toBeLessThan(10 * Math.max(1, size.tall));
      }
    }
  }
});

test('no arm flops: in every move, every way, an elbow never jumps from one side to the other', () => {
  for (const [name, move] of Object.entries(MOVES)) {
    for (const style of waysOf(name)) {
      // Twice round, so a move that keeps going is checked where it starts again.
      const poses = [...moments(400), ...moments(400)].map((share) => move.at(share, style));
      const once = move.loops ? poses : poses.slice(0, 401);
      for (const both of [false, true]) {
        expect(worstElbowJump(once, both), `${name} as ${JSON.stringify(style)}`).toBeLessThan(10);
      }
    }
    const side = move.side;
    if (side) {
      // With the hand that throws nearer whoever is looking, and with it on the far side.
      for (const near of [true, false]) {
        const round = moments(400).map((share) => side(share, { ...USUAL, near }));
        const poses = move.loops ? [...round, ...round] : round;
        expect(worstElbowJump(poses, false), `${name} sideways`).toBeLessThan(10);
      }
    }
    const behind = move.behind;
    if (behind) {
      for (const style of waysOf(name)) {
        const round = moments(400).map((share) => behind(share, style));
        const poses = move.loops ? [...round, ...round] : round;
        expect(worstElbowJump(poses, true), `${name} from behind`).toBeLessThan(10);
      }
    }
  }
});

test('seen from behind the plate, a batter has the bat up by the back shoulder', () => {
  const waiting = MOVES.bat;
  const behind = waiting?.behind;
  if (!waiting || !behind) throw new Error('no stance from behind');
  for (const stance of STANCES) {
    for (const share of [0, 0.2, 0.4, 0.6, 0.8]) {
      const front = waiting.at(share, { ...USUAL, stance });
      const back = behind(share, { ...USUAL, stance });
      // Up, or laid back over the shoulder: not held out over the plate, as it is from the
      // front to keep it clear of the head.
      expect(back.held, `${stance} at ${share}`).toBeLessThan(front.held - 10);
      expect(back.held, `${stance} at ${share}`).toBeGreaterThan(-90);
      expect(back.held, `${stance} at ${share}`).toBeLessThan(50);
      // The body stands the same way. Only the hands and the bat are somewhere else.
      expect(back.yaw).toBe(front.yaw);
      expect(back.crouch).toBe(front.crouch);
      expect(back.grip).toBe(1);
    }
    // The hands are by the shoulder, which is in to the body from where the front has them.
    const still = behind(0, { ...USUAL, stance });
    expect(still.handRX, stance).toBeGreaterThan(140);
    expect(still.handRX, stance).toBeLessThan(164);
  }
  // The bat isn't at the same angle in every stance.
  const angles = STANCES.map((stance) => Math.round(behind(0, { ...USUAL, stance }).held / 5));
  expect(new Set(angles).size).toBeGreaterThan(5);
});

test('a swing and a bunt seen from behind start from that stance, and the body goes on as it does from the front', () => {
  const round = (degrees: number) => ((degrees % 360) + 360) % 360;
  for (const name of ['swing', 'bunt']) {
    const move = MOVES[name];
    const behind = move?.behind;
    if (!move || !behind) throw new Error(`no ${name} from behind`);
    for (const stance of STANCES) {
      const style = { ...USUAL, stance };
      const start = behind(0, style);
      const waits = MOVES.bat?.behind?.(0, style) ?? REST;
      expect(Math.abs(start.held - waits.held), `${name} in ${stance}`).toBeLessThan(20);
      expect(Math.abs(start.handRX - waits.handRX), `${name} in ${stance}`).toBeLessThan(3);
      expect(start.held, `${name} in ${stance}`).toBeLessThan(move.at(0, style).held - 10);
      // Once the bat has left the shoulder the body and the hands do the same thing.
      for (const share of name === 'swing' ? [0.4, 0.5, 0.7, 1] : [0.8, 1]) {
        const back = behind(share, style);
        const front = move.at(share, style);
        expect({ ...back, held: 0, heldLong: 0 }, `${name} in ${stance} at ${share}`).toEqual({
          ...front,
          held: 0,
          heldLong: 0,
        });
      }
      // And it ends with the bat where the front has it.
      expect(round(behind(1, style).held)).toBeCloseTo(round(move.at(1, style).held), 6);
    }
  }
});

test('from behind, a swing takes the bat round the far side of the body, not down past the knees', () => {
  const behind = MOVES.swing?.behind;
  const front = MOVES.swing;
  if (!behind || !front) throw new Error('no swing');
  // Out over the plate first, the same from either side.
  expect(behind(0.37, USUAL).held).toBe(front.at(0.37, USUAL).held);
  // Then, where the front has it pointing at whoever is looking and so straight down, it
  // points away from them: up, and drawn short.
  expect(front.at(0.44, USUAL).held).toBeGreaterThan(170);
  expect(Math.abs(behind(0.44, USUAL).held)).toBeLessThan(10);
  expect(behind(0.44, USUAL).heldLong).toBeLessThan(0.4);
  // It never points down on the way round.
  for (let share = 0.37; share <= 1; share += 0.01) {
    const held = behind(share, USUAL).held;
    expect(held, `at ${share.toFixed(2)}`).toBeLessThan(106);
    expect(held, `at ${share.toFixed(2)}`).toBeGreaterThan(-100);
  }
});

test('a hand resting where an arm could bend either way doesn’t make it flop', () => {
  // Leaning back, the back hand is just below and outside its own shoulder.
  const waiting = moments(400).map((share) => at('bat', share, 'over', { stance: 'lean-back' }));
  expect(worstElbowJump(waiting, true)).toBeLessThan(2);
});

test('a move says the moments a game can hang something on, each a share of the way through', () => {
  const marks = (name: string) => MOVES[name]?.marks;
  expect(marks('pitch')).toEqual({ release: 0.45 });
  expect(marks('throw')).toEqual({ release: 0.45 });
  expect(marks('swing')).toEqual({ contact: 0.4 });
  expect(marks('walk')).toEqual({ step: [0.5, 1] });
  expect(marks('run')).toEqual(marks('walk'));
  expect(marks('jump')).toEqual({ off: 0.3, land: 0.78 });
  for (const move of Object.values(MOVES)) {
    for (const at of Object.values(move.marks ?? {}).flat()) {
      expect(at).toBeGreaterThan(0);
      expect(at).toBeLessThanOrEqual(1);
    }
  }
  // The ball leaves as the arm comes through its slot, and a foot comes down flat.
  expect(at('walk', 0.5).stepL).toBeCloseTo(0, 6);
  expect(at('jump', 0.78).y).toBeCloseTo(0, 6);
});

test('a slide seen from the side ends down on the ground, feet first, and stays there', () => {
  const slid = MOVES.slide?.side?.(1, USUAL) ?? REST;
  const down = stance(slid);

  expect(slid.yaw).toBeGreaterThan(0.8);
  expect(pointOf(down, 'chest').y).toBeGreaterThan(215);
  expect(pointOf(down, 'head').x).toBeLessThan(pointOf(down, 'foot-left').x - 40);
});

test('a slide coming straight at you, or going straight away, is not a slide to the side', () => {
  const slid = at('slide', 1);
  const down = stance(slid);

  // Facing out of the picture still, sat down on the ground with the legs out in front.
  expect(slid.yaw).toBe(0);
  expect(Math.abs(slid.turn)).toBeLessThan(10);
  expect(slid.crouch).toBe(1);
  expect(pointOf(down, 'chest').y).toBeGreaterThan(235);
  expect(Math.abs(pointOf(down, 'head').x - 120)).toBeLessThan(20);
  expect(slid).toMatchObject({ legLOver: 1, legROver: 1 });
  expect(slid).not.toEqual(REST);
});

test('a pitch ends bent right over, a throw less so, and a slump hangs its head', () => {
  for (const name of ['pitch', 'throw']) expect(at(name, 0.36).bow).toBe(0);
  expect(at('pitch', 0.62).bow).toBeGreaterThan(0.5);
  // A fielder's throw is shorter: it doesn't finish down over the front leg.
  expect(at('throw', 0.62).bow).toBeGreaterThan(0.25);
  expect(at('throw', 0.62).bow).toBeLessThan(0.4);
  expect(Math.abs(at('throw', 0.62).torso)).toBeLessThan(Math.abs(at('pitch', 0.62).torso));
  expect(at('slump', 1).bow).toBeGreaterThan(0.2);
  expect(at('ready', 0).bow).toBeGreaterThan(0.3);
});

test('a bunt holds the bat out level, away from the body, with the hands apart on it', () => {
  const bunting = stance(at('bunt', 1), 'right', true);
  const hand = pointOf(bunting, 'hand-right');
  const tip = moved(bunting.thing, { x: 0, y: -100 });
  const other = pointOf(bunting, 'hand-left');

  expect(tip.x - hand.x).toBeGreaterThan(90);
  expect(Math.abs(tip.y - hand.y)).toBeLessThan(15);
  expect(hand.x - other.x).toBeGreaterThan(30);
  // The barrel is out past the body, not across the chest.
  expect(tip.x).toBeGreaterThan(pointOf(bunting, 'chest').x + 100);
});

test('a scoop goes straight down, to the glove’s side, or across to the other', () => {
  const glove = (to?: 'left' | 'right') =>
    pointOf(
      stance(MOVES.scoop?.at(0.5, { ...USUAL, hand: 'right', ...(to ? { to } : {}) }) ?? REST),
      'hand-left',
    );

  expect(Math.abs(glove().x - 104)).toBeLessThan(6);
  expect(glove('left').x).toBeLessThan(80);
  expect(glove('right').x).toBeGreaterThan(135);
  for (const to of [undefined, 'left', 'right'] as const) expect(glove(to).y).toBeGreaterThan(255);
  // Across the body it is a backhand: turned right round that way.
  expect(MOVES.scoop?.at(0.5, { ...USUAL, hand: 'right', to: 'right' }).yaw).toBeGreaterThan(0.8);
});

test('a dive lays the body right out to the side that was asked for, and stays down', () => {
  const down = (to?: 'left' | 'right') =>
    MOVES.dive?.at(1, { ...USUAL, hand: 'right', ...(to ? { to } : {}) }) ?? REST;

  expect(down('left').turn).toBeLessThan(-80);
  expect(down('right').turn).toBeGreaterThan(80);
  // With nowhere said, it is to the glove's own side.
  expect(down()).toEqual(down('left'));
  expect(pointOf(stance(down('left')), 'head').x).toBeLessThan(0);
  expect(pointOf(stance(down('right')), 'head').x).toBeGreaterThan(240);
  // It is in the air on the way.
  expect(MOVES.dive?.at(0.45, { ...USUAL, to: 'left' }).y).toBeGreaterThan(60);
  expect(MOVES.dive?.marks).toEqual({ caught: 0.5, down: 0.6 });
});

test('a dive goes somewhere: the feet leave the ground and come down well along from where they stood', () => {
  const dive = MOVES.dive;
  if (!dive) throw new Error('no dive');
  const feet = (share: number) =>
    pointOf(stance(dive.at(share, { ...USUAL, to: 'right' })), 'foot-left');
  // Still on the ground for the push, and then both feet are off it and behind the body.
  expect(feet(0.16).y).toBeGreaterThan(JOINTS.ground.y - 12);
  expect(feet(0.45).y).toBeLessThan(JOINTS.ground.y - 40);
  expect(dive.at(0.45, { ...USUAL, to: 'right' }).x).toBeGreaterThan(40);
  // Down, it is further along than in the air, and stops there.
  expect(dive.at(0.6, { ...USUAL, to: 'right' }).x).toBeGreaterThan(70);
  expect(dive.at(1, { ...USUAL, to: 'right' }).x).toBeGreaterThan(90);
  expect(dive.at(1, { ...USUAL, to: 'left' }).x).toBeLessThan(-90);
});

test('getting up is on to hands and knees first, and ends standing', () => {
  const up = MOVES['get-up'];
  if (!up) throw new Error('no getting up');
  expect(up.loops).toBe(false);
  const knelt = stance(up.at(0, USUAL));
  expect(up.at(0, USUAL).crouch).toBeGreaterThan(0.8);
  expect(pointOf(knelt, 'hand-left').y).toBeGreaterThan(255);
  expect(pointOf(knelt, 'hand-right').y).toBeGreaterThan(255);
  expect(pointOf(knelt, 'head').y).toBeGreaterThan(pointOf(stance(REST), 'head').y + 40);
  // It stays down long enough to be seen there, however it was lying before.
  expect(up.at(0.3, USUAL).crouch).toBeGreaterThan(0.8);
  expect(up.eases).toBeLessThan(lastsOf(up, USUAL) * 0.45);
  expect(up.at(0.64, USUAL).crouch).toBeLessThan(0.5);
  same(up.at(1, USUAL), REST);
});

test('seen from the side, a throw goes the way the figure faces, with the near arm or the far one', () => {
  const side = MOVES.throw?.side;
  if (!side) throw new Error('a throw has no way of being seen from the side');
  for (const near of [true, false]) {
    const throwing = near ? 'hand-left' : 'hand-right';
    const glove = near ? 'hand-right' : 'hand-left';
    const hand = (share: number, which: 'hand-left' | 'hand-right' = throwing) =>
      pointOf(stance(side(share, { ...USUAL, near })), which);
    const chest = (share: number) => pointOf(stance(side(share, { ...USUAL, near })), 'chest');
    for (const share of moments(20)) expect(side(share, { ...USUAL, near }).yaw).toBe(0.9);
    // Cocked, the hand is back behind the body and the glove points where the ball is to go.
    expect(hand(0.36).x).toBeLessThan(chest(0.36).x - 35);
    expect(hand(0.36, glove).x).toBeGreaterThan(chest(0.36).x + 35);
    expect(side(0.36, { ...USUAL, near }).turn).toBeLessThan(-5);
    // The ball goes from up in front, and the hand comes down past the front leg after it.
    expect(hand(0.45).x).toBeGreaterThan(chest(0.45).x + 30);
    expect(hand(0.45).y).toBeLessThan(150);
    expect(hand(0.62).x).toBeGreaterThan(chest(0.62).x);
    expect(hand(0.62).y).toBeGreaterThan(210);
    expect(side(0.62, { ...USUAL, near }).turn).toBeGreaterThan(5);
    // It steps into it with the glove's leg, which is the other one.
    const stepping = side(0.36, { ...USUAL, near });
    expect(near ? stepping.hipR : -stepping.hipL).toBeGreaterThan(25);
    same(side(1, { ...USUAL, near }), { ...REST, yaw: 0.9, look: 0.8 });
  }
});

test('most stances are side on to the pitcher, and the open one shows its chest to them', () => {
  const turned = (stance: StanceName) => at('bat', 0, 'over', { stance }).yaw;

  // Side on: from behind the plate you see the batter's side.
  for (const stance of [
    'classic',
    'upright',
    'high-hands',
    'low-hands',
    'lean-back',
    'waggle',
  ] as const) {
    expect(turned(stance), stance).toBeGreaterThanOrEqual(0.8);
  }
  // Open: from behind the plate you see the batter's back, and the pitcher sees their chest.
  expect(turned('open')).toBeLessThan(0.3);
  // A squat is part of the way between.
  expect(turned('squat')).toBeGreaterThan(turned('open'));
  expect(turned('squat')).toBeLessThan(turned('classic'));
  // A bunt squares round to the pitcher, whatever the stance was.
  expect(at('bunt', 1).yaw).toBeLessThan(0.5);
});

test('a reach is a long step toward the throw with the glove right out, and back up with the ball', () => {
  const reach = MOVES.reach;
  if (!reach) throw new Error('no reach');
  expect(reach.marks?.caught).toBeGreaterThan(0.3);
  // To the glove's own side, which is the left of the picture as the moves are drawn.
  const open = stance(reach.at(0.45, { ...USUAL, to: 'left' }), 'right', false);
  const glove = pointOf(open, 'hand-left');
  expect(glove.x).toBeLessThan(JOINTS.handL.x - 20);
  expect(pointOf(open, 'chest').x).toBeLessThan(120 - 10);
  // The other foot is left behind, so the feet are far apart.
  expect(pointOf(open, 'foot-right').x - pointOf(open, 'foot-left').x).toBeGreaterThan(50);
  // To the other side the body turns to face the throw, and the glove comes across.
  const across = reach.at(0.45, { ...USUAL, to: 'right' });
  expect(across.yaw).toBeGreaterThan(0.6);
  expect(pointOf(stance(across, 'right', false), 'hand-left').x).toBeGreaterThan(120);
  // It ends with both hands at the chest, ready to throw, like every catch.
  const caught = MOVES.catch;
  if (!caught) throw new Error('no catch');
  expect(reach.at(1, USUAL)).toEqual(caught.at(1, USUAL));
});

test('a dance goes from side to side, with a fist up on the side it goes to and a dip on each beat', () => {
  const dance = MOVES.dance;
  if (!dance) throw new Error('no dance');
  expect(dance.loops).toBe(true);
  expect(dance.moods).toEqual([[0, 2, 'glad']]);
  const [left, right] = [dance.at(0.75, USUAL), dance.at(0.25, USUAL)];
  expect(right.x).toBeGreaterThan(5);
  expect(left.x).toBeLessThan(-5);
  // The fist on the side it has gone to is up by the head, and the other down by the hip.
  const hands = (pose: Pose) => [
    pointOf(stance(pose), 'hand-left').y,
    pointOf(stance(pose), 'hand-right').y,
  ];
  const [toTheRight, toTheLeft] = [hands(right), hands(left)];
  expect(toTheRight[1]).toBeLessThan(JOINTS.shoulderR.y - 10);
  expect(toTheRight[0]).toBeGreaterThan(JOINTS.shoulderL.y + 25);
  expect(toTheLeft[0]).toBeLessThan(JOINTS.shoulderL.y - 10);
  expect(toTheLeft[1]).toBeGreaterThan(JOINTS.shoulderR.y + 25);
  // Lowest on each beat, and up between them. Only one foot is ever off the ground.
  expect(right.crouch).toBeGreaterThan(dance.at(0, USUAL).crouch + 0.1);
  expect(left.crouch).toBeGreaterThan(dance.at(0.5, USUAL).crouch + 0.1);
  for (const share of moments(40)) {
    const pose = dance.at(share, USUAL);
    expect(pose.stepL * pose.stepR).toBe(0);
  }
});

test('a high five puts a hand up on the side it is to, off the ground, and comes back down', () => {
  const five = MOVES['high-five'];
  if (!five) throw new Error('no high five');
  const right = stance(five.at(0.5, { ...USUAL, to: 'right' }));
  const left = stance(five.at(0.5, { ...USUAL, to: 'left' }));
  expect(pointOf(right, 'hand-right').y).toBeLessThan(JOINTS.shoulderR.y - 25);
  expect(pointOf(right, 'hand-left').y).toBeGreaterThan(JOINTS.shoulderL.y);
  expect(pointOf(left, 'hand-left').y).toBeLessThan(JOINTS.shoulderL.y - 25);
  expect(pointOf(right, 'foot-left').y).toBeLessThan(JOINTS.ground.y - 5);
  expect(five.marks?.clap).toBe(0.5);
  expect(five.at(1, USUAL)).toEqual(REST);
  // With no side said it is to the right.
  expect(five.at(0.5, USUAL)).toEqual(five.at(0.5, { ...USUAL, to: 'right' }));
});
