import { expect, test } from 'vitest';
import { type ArmSlot, MOVES, moveCalled } from './moves';
import { CHANNELS, moved, type Pose, pointOf, REST, stance } from './pose';

const SLOTS: ArmSlot[] = ['over', 'three-quarter', 'sidearm'];
const moments = (steps: number) => Array.from({ length: steps + 1 }, (_, step) => step / steps);
// The same pose, give or take the rounding of a sum.
const same = (pose: Pose, other: Pose) => {
  for (const channel of CHANNELS) expect(pose[channel]).toBeCloseTo(other[channel], 9);
};
const at = (name: string, share: number, slot: ArmSlot = 'three-quarter') => {
  const move = moveCalled(name);
  if (!move) throw new Error(`no move called ${name}`);
  return move.at(share, slot);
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
];

test('every move the contract names is there, and nothing else answers to a name', () => {
  for (const name of PROMISED) expect(moveCalled(name)).toBeDefined();
  for (const name of ['moonwalk', 'toString', 'constructor', '', null, 7, {}]) {
    expect(moveCalled(name)).toBeUndefined();
  }
});

test('a move is a whole pose of real numbers at every moment, for every way of throwing', () => {
  for (const move of Object.values(MOVES)) {
    for (const slot of SLOTS) {
      for (const share of moments(40)) {
        const pose = move.at(share, slot);
        expect(Object.keys(pose).sort()).toEqual([...CHANNELS].sort());
        for (const channel of CHANNELS) expect(Number.isFinite(pose[channel])).toBe(true);
      }
    }
  }
});

test('nothing jumps: from one moment to the next every part of a pose has moved only a little', () => {
  for (const [name, move] of Object.entries(MOVES)) {
    for (const slot of SLOTS) {
      const steps = moments(400).map((share) => move.at(share, slot));
      for (const [index, pose] of steps.entries()) {
        const before = steps[index - 1];
        if (!before) continue;
        for (const channel of CHANNELS) {
          const change = Math.abs(pose[channel] - before[channel]);
          expect(change, `${name} ${channel} at ${index / 400}`).toBeLessThan(9);
        }
      }
    }
  }
});

test('a move that keeps going ends each time round exactly where it began', () => {
  const looping = Object.entries(MOVES).filter(([, move]) => move.loops);

  expect(looping.map(([name]) => name).sort()).toEqual(['bat', 'idle', 'ready', 'run', 'walk']);
  for (const [, move] of looping) {
    const first = move.at(0, 'over');
    const last = move.at(1, 'over');
    for (const channel of CHANNELS) expect(last[channel]).toBeCloseTo(first[channel], 6);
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
  for (const slot of SLOTS) expect(at('pitch', 0, slot)).toEqual(at('wind-up', 1));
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
  expect(moveCalled('wave')?.handed).toBe(true);
});

test('each move says which pose tells what it is, for a device that reduces motion', () => {
  for (const move of Object.values(MOVES)) {
    expect(move.shows).toBeGreaterThanOrEqual(0);
    expect(move.shows).toBeLessThanOrEqual(1);
    expect(move.lasts).toBeGreaterThan(0);
  }
  expect(MOVES.jump?.at(MOVES.jump.shows, 'over').y).toBeGreaterThan(30);
});
