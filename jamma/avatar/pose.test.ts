import { expect, test } from 'vitest';
import {
  after,
  bentToward,
  flipped,
  inverse,
  type Matrix,
  mix,
  moved,
  type Pose,
  pointOf,
  posed,
  REST,
  reach,
  SECOND_GRIP,
  STILL,
  skirted,
  stance,
} from './pose';
import { JOINTS, PARTS } from './rig';

const near = (m: Matrix, n: Matrix) => {
  for (const [index, value] of m.entries()) expect(value).toBeCloseTo(n[index] ?? Number.NaN, 6);
};
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

test('standing at rest, nothing is moved: every item is drawn for exactly this', () => {
  const stood = stance(REST);

  for (const part of PARTS) near(stood.parts[part], STILL);
  near(stood.held, STILL);
});

test('a pose is the few numbers that differ from standing at rest', () => {
  expect(posed({})).toEqual(REST);
  expect(posed({ crouch: 0.5 })).toEqual({ ...REST, crouch: 0.5 });
});

test('a pose part of the way between two is between them in every number', () => {
  const up = posed({ y: 40, shoulderL: 100, tall: 1.2 });

  expect(mix(REST, up, 0)).toEqual(REST);
  expect(mix(REST, up, 1)).toEqual(up);
  expect(mix(REST, up, 0.25)).toMatchObject({ y: 10, shoulderL: 25, tall: 1.05 });
});

test('a pose turned round is its mirror image, and turned round twice is itself', () => {
  const pose = posed({
    x: 5,
    torso: 8,
    shoulderR: 90,
    stepL: 1,
    armROver: 1,
    reachR: 1,
    handRX: 200,
    handRY: 150,
  });
  const other = flipped(pose);

  expect(other).toMatchObject({
    x: -5,
    torso: -8,
    shoulderL: 90,
    shoulderR: 0,
    stepR: 1,
    stepL: 0,
    armLOver: 1,
    reachL: 1,
    handLX: 40,
    handLY: 150,
  });
  expect(flipped(other)).toEqual(pose);
});

test('the same numbers on both sides make a symmetrical pose', () => {
  const stood = stance(
    posed({ shoulderL: 70, shoulderR: 70, elbowL: 30, elbowR: 30, hipL: 20, hipR: 20 }),
  );
  const left = pointOf(stood, 'hand-left');
  const right = pointOf(stood, 'hand-right');
  const footL = pointOf(stood, 'foot-left');
  const footR = pointOf(stood, 'foot-right');

  expect(left.x + right.x).toBeCloseTo(240, 6);
  expect(left.y).toBeCloseTo(right.y, 6);
  expect(footL.x + footR.x).toBeCloseTo(240, 6);
  // More is further out from the middle, on either side, and a raised arm is higher.
  expect(left.x).toBeLessThan(JOINTS.handL.x);
  expect(left.y).toBeLessThan(JOINTS.handL.y);
  expect(footL.x).toBeLessThan(JOINTS.footL.x);
});

test('the trunk and the head lean to the right of the picture', () => {
  expect(pointOf(stance(posed({ torso: 10 })), 'head').x).toBeGreaterThan(120);
  expect(pointOf(stance(posed({ turn: -10 })), 'head').x).toBeLessThan(120);
  expect(pointOf(stance(posed({ head: 10 })), 'head').turn).toBeCloseTo(10, 6);
});

test('crouching lowers the body and leaves both feet on the ground', () => {
  const stood = stance(posed({ crouch: 1 }));

  expect(pointOf(stood, 'chest').y).toBeGreaterThan(190 + 15);
  expect(pointOf(stood, 'foot-left').y).toBeCloseTo(JOINTS.ground.y, 6);
  expect(pointOf(stood, 'foot-right').y).toBeCloseTo(JOINTS.ground.y, 6);
});

test('a step lifts that foot and no other part of the body', () => {
  const stood = stance(posed({ stepL: 1 }));

  expect(pointOf(stood, 'foot-left').y).toBeLessThan(JOINTS.ground.y - 15);
  expect(pointOf(stood, 'foot-right').y).toBeCloseTo(JOINTS.ground.y, 6);
  expect(pointOf(stood, 'chest').y).toBeCloseTo(190, 6);
});

test('a jump takes the whole body up, and squash and stretch keep the feet where they are', () => {
  expect(pointOf(stance(posed({ y: 30 })), 'foot-left').y).toBeCloseTo(JOINTS.ground.y - 30, 6);
  const squashed = stance(posed({ tall: 0.8, wide: 1.2 }));
  expect(pointOf(squashed, 'foot-left').y).toBeCloseTo(JOINTS.ground.y, 6);
  expect(pointOf(squashed, 'head').y).toBeGreaterThan(98);
});

test.each([
  ['in front of the chest', { x: 120, y: 190 }],
  ['up by the ear', { x: 176, y: 140 }],
  ['out to the side', { x: 200, y: 176 }],
  ['across the body', { x: 110, y: 196 }],
])('a hand sent to a spot %s gets there', (_where, spot) => {
  const stood = stance(posed({ reachR: 1, handRX: spot.x, handRY: spot.y }));

  expect(apart(pointOf(stood, 'hand-right'), spot)).toBeLessThan(0.01);
});

test('a hand reaches a spot whatever the trunk is doing, and goes down with a crouch', () => {
  const leaning = stance(posed({ torso: 12, pelvis: -4, reachL: 1, handLX: 110, handLY: 186 }));
  expect(apart(pointOf(leaning, 'hand-left'), { x: 110, y: 186 })).toBeLessThan(0.01);

  const low = stance(posed({ crouch: 1, reachL: 1, handLX: 110, handLY: 186 }));
  expect(pointOf(low, 'hand-left').y).toBeGreaterThan(186 + 15);
});

test('a spot out of reach is reached for with a straight arm', () => {
  const stood = stance(posed({ reachR: 1, handRX: 400, handRY: 172 }));
  const hand = pointOf(stood, 'hand-right');

  expect(hand.y).toBeCloseTo(JOINTS.shoulderR.y, 0);
  expect(apart(hand, JOINTS.shoulderR)).toBeCloseTo(apart(JOINTS.handR, JOINTS.shoulderR), 1);
});

test('an elbow bends down and out, not up and in', () => {
  const { shoulder, elbow } = reach('R', { x: 120, y: 190 });
  const stood = stance(posed({ shoulderR: shoulder, elbowR: elbow }));
  const bend = moved(stood.parts['armR.upper'], JOINTS.elbowR);

  expect(bend.y).toBeGreaterThan(JOINTS.shoulderR.y);
  expect(bend.x).toBeGreaterThan(120);
});

test('a hand part of the way to a spot is part of the way there', () => {
  const half = pointOf(stance(posed({ reachR: 0.5, handRX: 120, handRY: 190 })), 'hand-right');

  expect(half.x).toBeLessThan(JOINTS.handR.x);
  expect(half.x).toBeGreaterThan(120);
});

test('what the hand holds stays upright whatever the arm does, unless the pose says to turn with it', () => {
  const raised: Partial<Pose> = { shoulderR: 90, elbowR: 40 };
  const upright = stance(posed(raised));
  const turning = stance(posed({ ...raised, heldFree: 0 }));
  const angle = (m: Matrix) => Math.atan2(m[1], m[0]) * (180 / Math.PI);

  expect(angle(upright.thing)).toBeCloseTo(0, 6);
  expect(angle(turning.thing)).toBeCloseTo(-130, 6);
  // It is still in the hand.
  expect(apart(moved(upright.thing, { x: 0, y: 0 }), pointOf(upright, 'hand-right'))).toBeLessThan(
    0.01,
  );
});

test('a held thing turns by its own angle, and is drawn short when it points at you', () => {
  const stood = stance(posed({ held: 90, heldLong: 0.5 }));
  const tip = moved(stood.thing, { x: 0, y: -60 });
  const hand = pointOf(stood, 'hand-right');

  expect(tip.x - hand.x).toBeCloseTo(30, 6);
  expect(tip.y).toBeCloseTo(hand.y, 6);
});

test('the other hand takes hold of a long thing too, just below the first', () => {
  const pose = posed({ reachR: 1, handRX: 130, handRY: 186, held: 40, grip: 1 });
  const both = stance(pose, 'right', true);
  const second = moved(both.thing, { x: 0, y: SECOND_GRIP });

  expect(apart(pointOf(both, 'hand-left'), second)).toBeLessThan(0.01);
  // Something small is held in one hand, whatever the pose says.
  expect(pointOf(stance(pose, 'right', false), 'hand-left').x).toBeCloseTo(JOINTS.handL.x, 6);
});

test('in the left hand, a held thing is the mirror image of the same pose in the right', () => {
  const pose = posed({ reachR: 1, handRX: 150, handRY: 180, held: 30 });
  const right = stance(pose, 'right');
  const left = stance(flipped(pose), 'left');
  const tip = { x: 0, y: -60 };

  expect(moved(left.thing, tip).x).toBeCloseTo(240 - moved(right.thing, tip).x, 6);
  expect(moved(left.thing, tip).y).toBeCloseTo(moved(right.thing, tip).y, 6);
  // The player's own things are drawn at the right hand, and turned over for the left.
  expect(moved(left.held, JOINTS.handR).x).toBeCloseTo(240 - moved(right.held, JOINTS.handR).x, 6);
});

test('a game can ask where a hand, a foot, the head or the chest is', () => {
  const stood = stance(REST);

  expect(pointOf(stood, 'hand-right')).toEqual({ ...JOINTS.handR, turn: 0 });
  expect(pointOf(stood, 'hand-left')).toEqual({ ...JOINTS.handL, turn: 0 });
  expect(pointOf(stood, 'foot-left').y).toBe(JOINTS.ground.y);
  expect(pointOf(stood, 'head')).toEqual({ x: 120, y: 98, turn: 0 });
  expect(pointOf(stood, 'chest')).toEqual({ x: 120, y: 190, turn: 0 });
});

test('a taller body stands on the same spot, with its head higher and the size it always is', () => {
  const tall = stance(REST, 'right', false, { tall: 1.4, wide: 1 });

  expect(pointOf(tall, 'foot-left').y).toBeCloseTo(JOINTS.ground.y, 6);
  const up = (JOINTS.ground.y - JOINTS.neck.y) * 0.4;
  expect(pointOf(tall, 'head').y).toBeCloseTo(98 - up, 6);
  near(tall.parts.head, [1, 0, 0, 1, 0, -up]);
  expect(tall.parts.torso[0]).toBeCloseTo(1.4, 6);
  expect(tall.held[0]).toBeCloseTo(1, 6);
});

test('a wider body has a wider trunk, thicker limbs and joints further apart, and is no taller', () => {
  const wide = stance(REST, 'right', false, { tall: 1, wide: 1.3 });
  const usual = stance(REST);

  // The trunk is that much wider about its middle, and no taller. The head is as it was.
  expect(wide.parts.torso[0]).toBeCloseTo(1.3, 6);
  expect(wide.parts.torso[3]).toBeCloseTo(1, 6);
  expect(pointOf(wide, 'chest')).toEqual(pointOf(usual, 'chest'));
  near(wide.parts.head, usual.parts.head);
  // The shoulders and the hips are that much further from the middle.
  expect(moved(wide.parts['armL.upper'], JOINTS.shoulderL).x).toBeCloseTo(120 - 34 * 1.3, 6);
  expect(moved(wide.parts['armR.upper'], JOINTS.shoulderR).x).toBeCloseTo(120 + 34 * 1.3, 6);
  expect(moved(wide.parts['legL.upper'], JOINTS.hipL).x).toBeCloseTo(120 - 14 * 1.3, 6);
  expect(pointOf(wide, 'foot-left').y).toBeCloseTo(JOINTS.ground.y, 6);
  expect(pointOf(wide, 'hand-left').x).toBeLessThan(pointOf(usual, 'hand-left').x);
  expect(pointOf(wide, 'hand-left').y).toBeCloseTo(pointOf(usual, 'hand-left').y, 6);
  // Each limb is as long as it was, and still meets the next one at the joint.
  for (const [upper, lower, top, bend, end] of [
    ['armL.upper', 'armL.lower', JOINTS.shoulderL, JOINTS.elbowL, JOINTS.handL],
    ['legR.upper', 'legR.lower', JOINTS.hipR, JOINTS.kneeR, JOINTS.footR],
  ] as const) {
    expect(apart(moved(wide.parts[upper], bend), moved(wide.parts[lower], bend))).toBeCloseTo(0, 6);
    expect(apart(moved(wide.parts[upper], top), moved(wide.parts[upper], bend))).toBeCloseTo(
      apart(top, bend),
      6,
    );
    expect(apart(moved(wide.parts[lower], bend), moved(wide.parts[lower], end))).toBeCloseTo(
      apart(bend, end),
      6,
    );
    // A spot ten to one side of the limb is thirteen to that side of it.
    const far = apart(top, bend);
    const beside = {
      x: top.x - ((bend.y - top.y) / far) * 10,
      y: top.y + ((bend.x - top.x) / far) * 10,
    };
    expect(apart(moved(wide.parts[upper], beside), moved(wide.parts[upper], top))).toBeCloseTo(
      13,
      6,
    );
  }
  // What it holds is the size it always was.
  near(
    wide.held,
    usual.held.map((value, index) => (index === 4 ? value + 34 * 0.3 : value)) as unknown as Matrix,
  );
});

test('a wider body reaches for a spot as far out from its middle as it is wider', () => {
  const spot = { x: 150, y: 150 };
  const pose = posed({ reachR: 1, handRX: spot.x, handRY: spot.y });
  const wide = stance(pose, 'right', false, { tall: 1, wide: 1.3 });

  expect(apart(pointOf(wide, 'hand-right'), { x: 120 + 30 * 1.3, y: 150 })).toBeLessThan(0.01);
  // So a hand beside a shoulder is still beside it, and not on top of it.
  const beside = posed({ reachL: 1, handLX: 90, handLY: 176 });
  const thin = stance(beside, 'right', false, { tall: 1, wide: 0.85 });
  const shoulder = moved(thin.parts['armL.upper'], JOINTS.shoulderL);
  expect(pointOf(thin, 'hand-left').x - shoulder.x).toBeCloseTo(4 * 0.85, 6);
});

test('a smaller body stands on the same spot, with shorter arms and the same head', () => {
  const small = stance(REST, 'right', false, { tall: 0.8, wide: 1 });

  expect(pointOf(small, 'foot-left').y).toBeCloseTo(JOINTS.ground.y, 6);
  expect(pointOf(small, 'chest').y).toBeGreaterThan(190 + 15);
  const [across, , , down] = small.parts.head;
  expect(across).toBeCloseTo(1, 6);
  expect(down).toBeCloseTo(1, 6);
  // What it holds is the size it always was, in a hand that is lower down.
  expect(small.held[0]).toBeCloseTo(1, 6);
  expect(moved(small.held, JOINTS.handR).y).toBeCloseTo(pointOf(small, 'hand-right').y, 6);
  expect(pointOf(small, 'hand-right').y).toBeGreaterThan(JOINTS.handR.y);
});

test('a body turned side on is narrower, with its shoulders and hips together and its limbs unsqueezed', () => {
  const side = stance(posed({ yaw: 1 }));
  const [across] = side.parts.torso;

  expect(across).toBeCloseTo(0.6, 6);
  // An arm keeps its own width, hangs straight down, and both hang from the middle.
  expect(side.parts['armL.upper'][0] ** 2 + side.parts['armL.upper'][1] ** 2).toBeCloseTo(1, 6);
  const left = pointOf(side, 'hand-left');
  const right = pointOf(side, 'hand-right');
  expect(left.x).toBeCloseTo(120, 0);
  expect(right.x).toBeCloseTo(120, 0);
  expect(left.y).toBeGreaterThan(JOINTS.handL.y);
  expect(Math.abs(pointOf(side, 'foot-left').x - pointOf(side, 'foot-right').x)).toBeLessThan(10);
  // Half way round is half way there.
  expect(stance(posed({ yaw: 0.5 })).parts.torso[0]).toBeGreaterThan(0.8);
  expect(pointOf(stance(posed({ yaw: 0.5 })), 'hand-left').x).toBeGreaterThan(JOINTS.handL.x);
});

test('a hand still gets to its spot on a body that is turned', () => {
  const spot = { x: 140, y: 186 };
  const turned = stance(posed({ yaw: 0.7, reachL: 1, handLX: spot.x, handLY: spot.y }));

  expect(apart(pointOf(turned, 'hand-left'), spot)).toBeLessThan(0.01);
});

test('a pose turned round faces the other way', () => {
  const other = flipped(posed({ yaw: 0.8, look: 0.5, legLOver: 1 }));

  expect(other).toMatchObject({ yaw: -0.8, look: -0.5, legROver: 1, legLOver: 0 });
});

test('an arm stays bent the way it was, until the other way is clearly better', () => {
  // Straight out from the shoulder along the line where both ways are as good as each other.
  const spot = { x: JOINTS.shoulderR.x + 12, y: JOINTS.shoulderR.y + 12 };
  const nudged = (by: number) => ({ x: spot.x + by, y: spot.y - by });
  const fresh = (by: number) => reach('R', nudged(by)).wants;

  // Worked out afresh each time, a nudge either way tips it over.
  expect(fresh(2)).not.toBe(fresh(-2));
  // Told how it was bent, it stays.
  for (const was of [1, -1] as const) {
    expect(reach('R', nudged(2), 0, undefined, 0, was).wants).toBe(was);
    expect(reach('R', nudged(-2), 0, undefined, 0, was).wants).toBe(was);
  }
  // It still wants to go over when the other way is plainly the natural one.
  expect(reach('R', { x: 118, y: 190 }, 0, undefined, 0, 1).wants).toBe(-1);
  expect(reach('R', { x: 176, y: 140 }, 0, undefined, 0, -1).wants).toBe(1);
});

test('an elbow going over to the other side swings there a little at a time', () => {
  const spot = { x: 176, y: 140 };
  const elbowAt = (bent: number) => {
    const { shoulder, elbow } = reach('R', spot, 0, undefined, 0, bent);
    return moved(
      stance(posed({ shoulderR: shoulder, elbowR: elbow })).parts['armR.upper'],
      JOINTS.elbowR,
    );
  };
  const steps = [-1, -0.5, 0, 0.5, 1].map(elbowAt);

  for (const [index, at] of steps.entries()) {
    const was = steps[index - 1];
    if (was) expect(apart(at, was)).toBeLessThan(apart(steps[0] ?? at, steps[4] ?? at));
  }
  // What a figure hands back moves toward what was wanted, and no further.
  expect(bentToward({ R: -1 }, { R: 1 }, 0.5)).toEqual({ R: -0.5 });
  expect(bentToward({ R: 0.9 }, { R: 1 }, 0.5)).toEqual({ R: 1 });
  // An arm that has only just started reaching is bent as wanted, and one that has stopped is forgotten.
  expect(bentToward({}, { L: -1 }, 0.1)).toEqual({ L: -1 });
  expect(bentToward({ L: -1, R: 1 }, { R: 1 }, 0.1)).toEqual({ R: 1 });
});

test('a stance hands back how its reaching arms are bent, and only those', () => {
  expect(stance(REST).bends).toEqual({});
  const reaching = stance(posed({ reachR: 1, handRX: 150, handRY: 190 }));
  expect(Object.keys(reaching.bends)).toEqual(['R']);
  const held = stance(posed({ reachR: 1, handRX: 140, handRY: 186, grip: 1 }), 'right', true);
  expect(Object.keys(held.bends).sort()).toEqual(['L', 'R']);
});

test('bending over brings the shoulders, the head and the hands down, and leaves the feet', () => {
  const bent = stance(posed({ bow: 1 }));

  expect(pointOf(bent, 'head').y).toBeGreaterThan(98 + 35);
  expect(pointOf(bent, 'hand-left').y).toBeGreaterThan(JOINTS.handL.y + 25);
  expect(pointOf(bent, 'foot-left').y).toBeCloseTo(JOINTS.ground.y, 6);
  // The trunk is drawn shorter, from the waist, and the head stays the size it is.
  expect(bent.parts.torso[3]).toBeCloseTo(0.45, 6);
  expect(bent.parts.head[3]).toBeCloseTo(1, 6);
  // So a hand gets to a spot it couldn't reach standing up.
  const low = { x: 104, y: 250 };
  expect(
    apart(pointOf(stance(posed({ reachL: 1, handLX: low.x, handLY: low.y })), 'hand-left'), low),
  ).toBeGreaterThan(10);
  expect(
    apart(
      pointOf(stance(posed({ bow: 0.9, reachL: 1, handLX: low.x, handLY: low.y })), 'hand-left'),
      low,
    ),
  ).toBeLessThan(0.01);
});

test('bent over side on, a body leans the way it faces, and isn’t drawn shorter', () => {
  const right = stance(posed({ bow: 1, yaw: 1 }));
  const left = stance(posed({ bow: 1, yaw: -1 }));

  expect(pointOf(right, 'head').x).toBeGreaterThan(120 + 40);
  expect(pointOf(left, 'head').x).toBeLessThan(120 - 40);
  expect(right.parts.torso[3] ** 2 + right.parts.torso[2] ** 2).toBeCloseTo(1, 6);
  // Half turned, it is some of each.
  const half = stance(posed({ bow: 1, yaw: 0.5 }));
  expect(pointOf(half, 'head').x).toBeGreaterThan(130);
  expect(pointOf(half, 'head').y).toBeGreaterThan(98 + 15);
});

test('side on, a crouch brings the knees forward and the body down as far, feet where they were', () => {
  const front = stance(posed({ crouch: 1 }));
  const side = stance(posed({ crouch: 1, yaw: 1 }));
  const knee = moved(side.parts['legL.upper'], JOINTS.kneeL);
  const hip = moved(side.parts['legL.upper'], JOINTS.hipL);

  // The thighs aren't drawn short: they turn, and the knees are out in front of the hips.
  expect(side.parts['legL.upper'][3] ** 2 + side.parts['legL.upper'][2] ** 2).toBeCloseTo(1, 6);
  expect(knee.x).toBeGreaterThan(hip.x + 15);
  expect(pointOf(side, 'chest').y).toBeCloseTo(pointOf(front, 'chest').y, 0);
  expect(pointOf(side, 'foot-left').y).toBeCloseTo(JOINTS.ground.y, 0);
  expect(Math.abs(pointOf(side, 'foot-left').x - 120)).toBeLessThan(8);
  // Facing the other way, they are out in front that way.
  const turned = stance(posed({ crouch: 1, yaw: -1 }));
  const other = moved(turned.parts['legL.upper'], JOINTS.kneeL);
  expect(other.x).toBeLessThan(moved(turned.parts['legL.upper'], JOINTS.hipL).x - 15);
});

test('side on, a deep crouch sits back so the feet stay flat, and a shallow one doesn’t need to', () => {
  // How far a shin is from straight up and down, in degrees.
  const shinLeans = (pose: Pose) => {
    const placed = stance(pose);
    const knee = moved(placed.parts['legL.upper'], JOINTS.kneeL);
    const foot = pointOf(placed, 'foot-left');
    return Math.abs(Math.atan2(foot.x - knee.x, foot.y - knee.y)) * (180 / Math.PI);
  };
  const hipsBack = (pose: Pose) =>
    120 -
    (pointOf(stance(pose), 'chest').x + 0) +
    (pointOf(stance(posed({ yaw: pose.yaw })), 'chest').x - 120);

  for (const crouch of [0.1, 0.3, 0.6, 1]) {
    expect(shinLeans(posed({ crouch, yaw: 1 })), `crouch ${crouch}`).toBeLessThan(9.5);
    expect(shinLeans(posed({ crouch, yaw: -1 })), `crouch ${crouch}`).toBeLessThan(9.5);
  }
  // A little crouch keeps the hips over the feet. A deep one puts them well behind.
  expect(Math.abs(hipsBack(posed({ crouch: 0.15, yaw: 1 })))).toBeLessThan(1);
  expect(hipsBack(posed({ crouch: 0.7, yaw: 1 }))).toBeGreaterThan(6);
  expect(hipsBack(posed({ crouch: 0.7, yaw: -1 }))).toBeLessThan(-6);
  // Seen from the front nothing goes back at all.
  expect(Math.abs(hipsBack(posed({ crouch: 0.7 })))).toBeLessThan(1e-9);
});

test('side on, a lifted knee comes up in front with the shin hanging under it', () => {
  const side = stance(posed({ stepL: 1, yaw: 1 }));
  const knee = moved(side.parts['legL.upper'], JOINTS.kneeL);
  const foot = pointOf(side, 'foot-left');

  expect(knee.x).toBeGreaterThan(120 + 20);
  expect(knee.y).toBeLessThan(JOINTS.kneeL.y - 15);
  expect(Math.abs(foot.x - knee.x)).toBeLessThan(6);
  expect(foot.y).toBeLessThan(JOINTS.ground.y - 15);
  expect(pointOf(side, 'foot-right').y).toBeCloseTo(JOINTS.ground.y, 0);
});

test('a turn and a slide can be undone', () => {
  for (const pose of [
    posed({ turn: 20, x: 14, y: 9 }),
    posed({ yaw: 0.8, crouch: 0.6, bow: 0.4 }),
  ]) {
    const { pelvis } = stance(pose).parts;
    near(after(pelvis, inverse(pelvis)), STILL);
    near(after(inverse(pelvis), pelvis), STILL);
  }
});

test('a skirt hangs straight on somebody standing, and goes with the knees when they move', () => {
  near(skirted(stance(REST)), STILL);

  // Side on with both legs swung forward, as in a slide: the skirt's middle, at the height
  // of the knees, is where the middle of the knees is.
  const kneeLine = { x: 120, y: JOINTS.kneeL.y };
  const sliding = stance(posed({ yaw: 1, hipL: 50, hipR: 50 }));
  const knees = [
    moved(sliding.parts['legL.upper'], JOINTS.kneeL),
    moved(sliding.parts['legR.upper'], JOINTS.kneeR),
  ] as const;
  const middle = { x: (knees[0].x + knees[1].x) / 2, y: (knees[0].y + knees[1].y) / 2 };
  const stiff = moved(sliding.parts.pelvis, kneeLine);
  const swung = moved(after(sliding.parts.pelvis, skirted(sliding)), kneeLine);
  expect(apart(stiff, middle)).toBeGreaterThan(8);
  expect(apart(swung, middle)).toBeLessThan(0.01);
  // The waistband stays where it is.
  const band = { x: 120, y: 214 };
  expect(apart(moved(skirted(sliding), band), band)).toBeLessThan(1e-9);

  // Knees bent toward whoever is looking, the hem comes up with them.
  const crouched = skirted(stance(posed({ crouch: 1 })));
  expect(moved(crouched, { x: 120, y: 270 }).y).toBeLessThan(266);
  // Legs apart, it is a little wider, and never much.
  const astride = skirted(stance(posed({ hipL: 34, hipR: 34 })));
  expect(astride[0]).toBeGreaterThan(1.02);
  expect(astride[0]).toBeLessThanOrEqual(1.2);
});
