import { expect, test } from 'vitest';
import { Motion, poseFrom } from './motion';
import { lastsOf, MOVES, type Style, USUAL } from './moves';
import { CHANNELS, flipped, type Pose, pointOf, REST, stance } from './pose';

// A promise that is kept says so by the next turn of the loop.
async function kept(promise: Promise<void>): Promise<boolean> {
  let done = false;
  void promise.then(() => {
    done = true;
  });
  await new Promise((soon) => setTimeout(soon, 0));
  return done;
}

const move = (name: string) => {
  const found = MOVES[name];
  if (!found) throw new Error(`no move called ${name}`);
  return found;
};
const as = (slot: Style['slot']): Style => ({ ...USUAL, slot });
// A one-sided move as a right-hander who faces you does it: the other way round from how it
// is drawn, since their right hand is on the left of the picture.
const seen = flipped;
const lasting = (name: string) => lastsOf(move(name), USUAL);

test('a figure that has been asked for nothing stands at rest', () => {
  const motion = new Motion();

  expect(motion.at(0)).toEqual(REST);
  expect(motion.busy).toBe(false);
});

test('a move that plays once is over when its time is up, and whoever waited is told', async () => {
  const motion = new Motion();
  const jumped = motion.play('jump', undefined, 1000);
  const lasts = lasting('jump');

  expect(motion.busy).toBe(true);
  expect(motion.at(1000 + lasts / 2).y).toBeGreaterThan(30);
  expect(await kept(jumped)).toBe(false);

  expect(motion.at(1000 + lasts)).toEqual(REST);
  expect(motion.busy).toBe(false);
  expect(await kept(jumped)).toBe(true);
});

test('a move eases in from whatever the figure was doing', () => {
  const motion = new Motion();
  void motion.play('sit', { over: 0 }, 0);
  const sat = motion.at(10_000);
  expect(sat.crouch).toBe(1);

  void motion.play('cheer', { over: 200 }, 10_000);
  expect(motion.at(10_000)).toEqual(sat);
  const partWay = motion.at(10_100).crouch;
  expect(partWay).toBeLessThan(1);
  expect(partWay).toBeGreaterThan(move('cheer').at(100 / lasting('cheer'), as('over')).crouch);
  expect(motion.at(10_200)).toEqual(move('cheer').at(200 / lasting('cheer'), as('over')));
});

test('a move that keeps going goes round and round, until another takes its place', async () => {
  const motion = new Motion();
  const walking = motion.play('walk', { over: 0 }, 0);
  const lasts = lasting('walk');

  expect(motion.at(lasts * 3.25).stepL).toBeCloseTo(move('walk').at(0.25, as('over')).stepL, 6);
  expect(motion.busy).toBe(true);
  expect(await kept(walking)).toBe(false);

  void motion.play('idle', undefined, lasts * 4);
  expect(await kept(walking)).toBe(true);
});

test('a game can play a walk once, or keep a jump going', async () => {
  const motion = new Motion();
  const once = motion.play('walk', { loop: false }, 0);
  motion.at(lasting('walk'));
  expect(await kept(once)).toBe(true);

  const again = motion.play('jump', { loop: true, over: 0 }, 0);
  expect(motion.at(lasting('jump') * 2.5).y).toBeGreaterThan(30);
  expect(await kept(again)).toBe(false);
});

test('speed is a share of the move’s usual speed', () => {
  const fast = new Motion();
  void fast.play('jump', { speed: 2, over: 0 }, 0);
  expect(fast.at(lasting('jump') / 4).y).toBeGreaterThan(30);

  const slow = new Motion();
  void slow.play('jump', { speed: 0.5, over: 0 }, 0);
  expect(slow.at(lasting('jump'))).toEqual(move('jump').at(0.5, as('over')));
  expect(slow.busy).toBe(true);
});

test('`next` names the move to go on to when this one ends', async () => {
  const motion = new Motion();
  const jumped = motion.play('jump', { next: 'walk' }, 0);
  motion.at(lasting('jump'));

  expect(await kept(jumped)).toBe(true);
  expect(motion.busy).toBe(true);
  expect(motion.at(lasting('jump') + lasting('walk') * 5.25).stepL).toBeGreaterThan(0.3);
});

test('a move this script doesn’t know leaves the figure as it is, and is not an error', async () => {
  const motion = new Motion();
  void motion.play('walk', { over: 0 }, 0);
  const before = motion.at(100);

  for (const name of ['moonwalk', '', null, 7, undefined, {}]) {
    expect(await kept(motion.play(name, undefined, 100))).toBe(true);
  }
  expect(motion.at(100)).toEqual(before);
  expect(motion.busy).toBe(true);
});

test('what a game says about how to play a move is used only where it makes sense', () => {
  const motion = new Motion();
  const odd = { speed: Number.NaN, over: -5, loop: 'yes', next: 7, hand: 'both', slot: 'underarm' };
  void motion.play('pitch', odd as never, 0);

  expect(motion.hand).toBe('right');
  expect(motion.at(lasting('pitch') * 0.45)).toEqual(
    seen(move('pitch').at(0.45, as('three-quarter'))),
  );
  expect(motion.at(lasting('pitch'))).toEqual(seen(REST));
  expect(motion.busy).toBe(false);
});

test('the slot is how a pitch is thrown', () => {
  const release = (slot: 'over' | 'sidearm') => {
    const motion = new Motion();
    void motion.play('pitch', { slot, over: 0 }, 0);
    return motion.at(lasting('pitch') * 0.45);
  };

  expect(release('over')).toEqual(seen(move('pitch').at(0.45, as('over'))));
  expect(release('sidearm')).toEqual(seen(move('pitch').at(0.45, as('sidearm'))));
  expect(release('over')).not.toEqual(release('sidearm'));
});

test('left and right are the player’s own hands, so facing you a right hand is on the left of the picture', () => {
  const motion = new Motion();
  expect(motion.lead).toBe('left');
  // A move is drawn with the throwing hand on the right of the picture, so it is turned round.
  void motion.play('swing', { over: 0 }, 0);
  expect(motion.at(lasting('swing'))).toEqual(flipped(move('swing').at(1, as('over'))));

  // A left-hander's throwing hand is on the right of the picture, as drawn. The hand stays said.
  void motion.play('bat', { hand: 'left', over: 0 }, 5000);
  expect(motion.lead).toBe('right');
  expect(motion.at(5000)).toEqual(move('bat').at(0, as('over')));
  void motion.play('swing', { over: 0 }, 6000);
  expect(motion.hand).toBe('left');

  // Seen from behind, the sides are the other way round: a right hand is on the right.
  motion.away = true;
  expect(motion.lead).toBe('left');
  void motion.play('bat', { hand: 'right', over: 0 }, 7000);
  expect(motion.lead).toBe('right');
  expect(motion.at(7000)).toEqual(move('bat').behind?.(0, as('over')));
  // A move with no sides to it is the same whichever hand.
  void motion.play('jump', { hand: 'left', over: 0 }, 8000);
  expect(motion.at(8000 + lasting('jump') / 2)).toEqual(move('jump').at(0.5, as('over')));
});

test('a wave is with the hand that isn’t holding anything', () => {
  const waving = (carrying: boolean) => {
    const motion = new Motion();
    motion.carrying = carrying;
    void motion.play('wave', { over: 0 }, 0);
    return motion.at(lasting('wave') * 0.5);
  };

  // What a player holds of their own is in the hand on the right of the picture.
  expect(waving(false).shoulderL).toBeGreaterThan(60);
  expect(waving(false).shoulderR).toBeLessThan(10);
  // A ball a game hands a right-hander is in their right hand, on the left of the picture.
  expect(waving(true).shoulderR).toBeGreaterThan(60);
  expect(waving(true).shoulderL).toBeLessThan(10);
});

test('a bat comes back to the shoulder the short way round, not back through the swing', () => {
  const motion = new Motion();
  void motion.play('swing', { over: 0 }, 0);
  const finished = motion.at(lasting('swing')).held;
  expect(finished).toBeGreaterThan(200);

  // From up and to the left, over the top, to up and to the right: never pointing down.
  void motion.play('bat', { over: 200 }, 1000);
  const halfway = (((motion.at(1100).held % 360) + 540) % 360) - 180;
  expect(Math.abs(halfway)).toBeLessThan(40);
});

test('holding a pose eases to it and stays: a move’s name is where that move comes to rest', async () => {
  const motion = new Motion();
  const sat = motion.hold('sit', { over: 100 }, 0);

  expect(motion.at(50).crouch).toBeGreaterThan(0);
  expect(motion.at(50).crouch).toBeLessThan(1);
  expect(motion.at(100)).toEqual(move('sit').at(1, as('over')));
  expect(await kept(sat)).toBe(true);
  expect(motion.busy).toBe(false);
  expect(motion.at(99_999)).toEqual(move('sit').at(1, as('over')));
});

test('a move that keeps going is held at the pose that tells what it is', () => {
  const motion = new Motion();
  void motion.hold('walk', { over: 0 }, 0);

  expect(motion.at(0)).toEqual(move('walk').at(move('walk').shows, as('over')));
});

test('a pose can be the numbers themselves, and only this script’s own numbers are taken', () => {
  const motion = new Motion();
  void motion.hold(
    { shoulderL: 90, y: 12, nonsense: 5, head: 'tilted', torso: Number.NaN },
    { over: 0 },
    0,
  );

  expect(motion.at(0)).toEqual({ ...REST, shoulderL: 90, y: 12 });
  expect(poseFrom(null)).toEqual(REST);
  expect(poseFrom('sit')).toEqual(REST);
  // What it answers with is a copy: a game can't change the figure by changing it.
  motion.pose.y = 99;
  expect(motion.pose.y).toBe(12);
});

test('stopping leaves the figure where it is, and tells whoever was waiting', async () => {
  const motion = new Motion();
  const walking = motion.play('walk', { over: 0 }, 0);
  const where = motion.at(200);

  motion.stop();
  expect(await kept(walking)).toBe(true);
  expect(motion.busy).toBe(false);
  expect(motion.at(5000)).toEqual(where);
});

test('on a device that reduces motion a move is one pose, for as long as the move lasts', async () => {
  const motion = new Motion(() => true);
  const jumped = motion.play('jump', undefined, 0);
  const lasts = lasting('jump');
  const telling = move('jump').at(move('jump').shows, as('over'));

  expect(motion.at(0)).toEqual(telling);
  expect(motion.at(lasts * 0.9)).toEqual(telling);
  expect(await kept(jumped)).toBe(false);
  expect(motion.at(lasts)).toEqual(REST);
  expect(await kept(jumped)).toBe(true);
});

test('on a device that reduces motion a walk is one still pose, and needs no more drawing', () => {
  const motion = new Motion(() => true);
  void motion.play('walk', undefined, 0);

  expect(motion.at(0)).toEqual(move('walk').at(move('walk').shows, as('over')));
  expect(motion.at(12_345)).toEqual(motion.at(0));
  expect(motion.busy).toBe(false);
});

test('a stance, a wind-up and an arm slot are the figure’s own, and stay until a game says otherwise', () => {
  const motion = new Motion();
  void motion.play('bat', { stance: 'squat', over: 0 }, 0);
  expect(motion.at(0)).toEqual(seen(move('bat').at(0, { ...USUAL, stance: 'squat' })));

  void motion.play('swing', { over: 0 }, 1000);
  expect(motion.at(1000)).toEqual(seen(move('swing').at(0, { ...USUAL, stance: 'squat' })));

  void motion.play('wind-up', { windup: 'high-kick', slot: 'sidearm', over: 0 }, 2000);
  const wound = lastsOf(move('wind-up'), { ...USUAL, windup: 'high-kick' });
  // The knee is up past the belt, and the body side on.
  expect(motion.at(2000 + wound - 1).hipR).toBeLessThan(-100);
  expect(motion.at(2000 + wound - 1).yaw).toBeLessThan(-0.8);
  motion.at(2000 + wound);
  void motion.play('pitch', { over: 0 }, 5000);
  expect(motion.at(5000 + lasting('pitch') * 0.45)).toEqual(
    seen(move('pitch').at(0.45, { stance: 'squat', windup: 'high-kick', slot: 'sidearm' })),
  );
  expect(motion.style).toEqual({ stance: 'squat', windup: 'high-kick', slot: 'sidearm' });

  void motion.play('bat', { stance: 'moonwalk', windup: 7 as never, over: 0 }, 9000);
  expect(motion.style.stance).toBe('squat');
});

test('a move with a feeling shows it while it lasts, and a slump stays sad until the next move', () => {
  const motion = new Motion();
  expect(motion.mood).toBeUndefined();

  void motion.play('cheer', { over: 0 }, 0);
  motion.at(lasting('cheer') * 0.5);
  expect(motion.mood).toBe('glad');
  motion.at(lasting('cheer'));
  expect(motion.mood).toBeUndefined();

  void motion.play('slump', { over: 0 }, 5000);
  motion.at(5000 + lasting('slump'));
  expect(motion.busy).toBe(false);
  expect(motion.mood).toBe('sad');

  void motion.play('idle', { over: 0 }, 9000);
  motion.at(9001);
  expect(motion.mood).toBeUndefined();
});

test('a batter seen from behind is drawn the way a batter looks from there', () => {
  const front = new Motion();
  void front.play('bat', { over: 0 }, 0);
  expect(front.at(0)).toEqual(seen(move('bat').at(0, USUAL)));

  // From behind, a right-hander's bat is on the right of the picture, and up by the shoulder.
  const behind = new Motion();
  behind.away = true;
  void behind.play('bat', { over: 0 }, 0);
  expect(behind.at(0)).toEqual(move('bat').behind?.(0, USUAL));
  expect(behind.at(0).held).toBeLessThan(40);
  void behind.play('swing', { over: 0 }, 1000);
  expect(behind.at(1000)).toEqual(move('swing').behind?.(0, USUAL));

  // A move with one way of being drawn is drawn that way from behind too.
  void behind.play('pitch', { over: 0 }, 5000);
  expect(behind.at(5000)).toEqual(move('pitch').at(0, USUAL));
});

test('a figure turned to the side does every move that way round, and a walk goes sideways', () => {
  const motion = new Motion();
  expect(motion.at(0).yaw).toBe(0);
  // Standing still, it turns when it is told to, and takes a moment over it.
  motion.toward = 'right';
  expect(motion.busy).toBe(true);
  const partWay = motion.at(100).yaw;
  expect(partWay).toBeGreaterThan(0);
  expect(partWay).toBeLessThan(0.9);
  expect(motion.at(600).yaw).toBeCloseTo(0.9, 6);
  expect(motion.at(600).look).toBeCloseTo(0.8, 6);
  expect(motion.busy).toBe(false);

  // A walk has a way of its own of going sideways: the legs swing past each other.
  void motion.play('walk', { over: 0 }, 1000);
  const striding = motion.at(1000 + lasting('walk') * 2);
  expect(striding).toEqual(move('walk').side?.(0, USUAL));
  expect(striding.hipL).toBeGreaterThan(15);
  expect(striding.stepL).toBe(0);

  motion.toward = 'left';
  expect(motion.at(1000 + lasting('walk') * 3)).toEqual(flipped(striding));
  expect(motion.at(1000 + lasting('walk') * 3).yaw).toBeLessThan(-0.9);

  motion.toward = undefined;
  expect(motion.at(1000 + lasting('walk') * 4.25)).toEqual(move('walk').at(0.25, USUAL));
});

test('a figure can be turned at once, for when its back is shown in place of its front', () => {
  const motion = new Motion();
  motion.at(0);
  motion.toward = 'right';
  motion.turnAtOnce();
  expect(motion.at(1).yaw).toBeCloseTo(0.9, 6);
  expect(motion.busy).toBe(false);

  motion.toward = undefined;
  motion.turnAtOnce();
  expect(motion.at(2).yaw).toBe(0);

  motion.toward = 'left';
  motion.turnAtOnce();
  expect(motion.at(3).yaw).toBeCloseTo(-0.9, 6);
});

test('a throw seen from the side is with the hand that throws, whichever side of the body that is', () => {
  const thrown = (hand: 'left' | 'right', toward: 'left' | 'right') => {
    const motion = new Motion();
    motion.toward = toward;
    motion.at(0);
    motion.at(1000);
    void motion.play('throw', { over: 0, hand }, 1000);
    return motion.at(1000 + lasting('throw') * 0.36);
  };
  const side = move('throw').side;
  if (!side) throw new Error('a throw has no way of being seen from the side');
  const near = side(0.36, { ...USUAL, near: true });
  const far = side(0.36, { ...USUAL, near: false });

  // A right-hander's throwing hand is on the left of the picture, which is the near side
  // of a body facing the right of it, and the far side of one facing the left.
  // The same pose, give or take the rounding of a sum.
  const alike = (pose: Pose, other: Pose) => {
    for (const channel of CHANNELS) expect(pose[channel], channel).toBeCloseTo(other[channel], 6);
  };
  alike(thrown('right', 'right'), near);
  alike(thrown('right', 'left'), flipped(far));
  alike(thrown('left', 'left'), flipped(near));
  alike(thrown('left', 'right'), far);
  // Either way the hand that is back is the one that throws: on the left of the picture
  // for a right-hander, whichever way they face.
  for (const toward of ['left', 'right'] as const) {
    const cocked = stance(thrown('right', toward));
    const back = toward === 'right' ? -1 : 1;
    expect((pointOf(cocked, 'hand-left').x - pointOf(cocked, 'chest').x) * back).toBeGreaterThan(
      35,
    );
  }
});

test('a game is told the moments of a move as they pass, by name', () => {
  const motion = new Motion();
  const seen: string[] = [];
  const when = {
    release: () => seen.push('release'),
    nonsense: () => seen.push('nonsense'),
    step: 'not something to call',
  };
  void motion.play('pitch', { over: 0, when }, 0);

  motion.at(lasting('pitch') * 0.44);
  expect(seen).toEqual([]);
  motion.at(lasting('pitch') * 0.46);
  expect(seen).toEqual(['release']);
  motion.at(lasting('pitch'));
  expect(seen).toEqual(['release']);
});

test('a move that keeps going tells its moments every time round', () => {
  const motion = new Motion();
  let steps = 0;
  void motion.play('walk', { over: 0, when: { step: () => (steps += 1) } }, 0);

  motion.at(lasting('walk') * 0.4);
  expect(steps).toBe(0);
  motion.at(lasting('walk') * 0.6);
  expect(steps).toBe(1);
  motion.at(lasting('walk') * 1.1);
  expect(steps).toBe(2);
  motion.at(lasting('walk') * 2.6);
  expect(steps).toBe(5);
  // After a long time away, it is told about the last couple of steps, not every one it missed.
  motion.at(lasting('walk') * 500.2);
  expect(steps).toBeLessThanOrEqual(9);
});

test('a moment comes by the clock, so it is the same on a device that reduces motion', () => {
  const motion = new Motion(() => true);
  let left = 0;
  void motion.play('throw', { when: { release: () => (left += 1) } }, 0);

  motion.at(lasting('throw') * 0.3);
  expect(left).toBe(0);
  motion.at(lasting('throw') * 0.5);
  expect(left).toBe(1);
});

test('what a game does at a moment can go wrong without stopping the figure', () => {
  const motion = new Motion();
  const boom = () => {
    throw new Error('the game slipped');
  };
  void motion.play('jump', { over: 0, when: { land: boom } }, 0);

  expect(motion.at(lasting('jump'))).toEqual(REST);
});

test('the side a ball is to is a side of the picture, whichever hand the glove is on', () => {
  const gloveAt = (hand: 'left' | 'right', to: 'left' | 'right') => {
    const motion = new Motion();
    void motion.play('scoop', { hand, to, over: 0 }, 0);
    const pose = motion.at(lasting('scoop') * 0.5);
    // Facing you, a right-hander's glove is on the right of the picture.
    return pointOf(stance(pose), hand === 'right' ? 'hand-right' : 'hand-left').x;
  };

  for (const hand of ['left', 'right'] as const) {
    expect(gloveAt(hand, 'left')).toBeLessThan(105);
    expect(gloveAt(hand, 'right')).toBeGreaterThan(135);
  }
  // A dive too.
  const dove = (hand: 'left' | 'right', to: 'left' | 'right') => {
    const motion = new Motion();
    void motion.play('dive', { hand, to, over: 0 }, 0);
    return motion.at(lasting('dive')).turn;
  };
  for (const hand of ['left', 'right'] as const) {
    expect(dove(hand, 'left')).toBeLessThan(-80);
    expect(dove(hand, 'right')).toBeGreaterThan(80);
  }
});

test('turned to the side, hands that were in front of the body are in front of it still', () => {
  const hands = (way: 'left' | 'right', name: string, share: number) => {
    const motion = new Motion();
    motion.toward = way;
    motion.at(0);
    motion.at(1000);
    void motion.play(name, { over: 0 }, 1000);
    const placed = stance(motion.at(1000 + lasting(name) * share));
    return { left: pointOf(placed, 'hand-left'), right: pointOf(placed, 'hand-right') };
  };

  // Waiting for the ball, both hands are down in front, not one in front and one behind.
  const ready = hands('right', 'ready', 0);
  expect(ready.left.x).toBeGreaterThan(125);
  expect(ready.right.x).toBeGreaterThan(125);
  expect(Math.abs(ready.left.x - ready.right.x)).toBeLessThan(16);
  const readyLeft = hands('left', 'ready', 0);
  expect(readyLeft.left.x).toBeLessThan(115);
  expect(readyLeft.right.x).toBeLessThan(115);
  // A clap meets in front of the chest.
  const clap = hands('right', 'clap', 0.5);
  expect(clap.left.x).toBeGreaterThan(130);
  expect(Math.abs(clap.left.x - clap.right.x)).toBeLessThan(8);
  // A fist is pumped in front, whichever way that is. It is a right-hander's right fist.
  expect(hands('left', 'fist-pump', 0.42).left.x).toBeLessThan(110);
  expect(hands('right', 'fist-pump', 0.42).left.x).toBeGreaterThan(130);
});

test('a body a move has already turned side on is left as it is when it is seen from that side', () => {
  // A right-hander taking the sign from the stretch has turned to the left of the picture.
  const sign = (way?: 'left' | 'right') => {
    const motion = new Motion();
    if (way) motion.toward = way;
    motion.at(0);
    motion.at(1000);
    void motion.play('wind-up', { windup: 'stretch', over: 0 }, 1000);
    const stretch = lastsOf(move('wind-up'), { ...USUAL, windup: 'stretch' });
    return motion.at(1000 + stretch * 0.22);
  };
  const facing = sign();
  expect(facing.yaw).toBeLessThan(-0.9);
  // The glove is in front, which is to the left, and the ball is behind the back.
  expect(facing.handRX).toBeLessThan(105);
  expect(facing.handLX).toBeGreaterThan(135);

  const fromThatSide = sign('left');
  expect(fromThatSide.yaw).toBe(-1);
  expect(fromThatSide.handRX).toBeCloseTo(facing.handRX, 6);
  expect(fromThatSide.handLX).toBeCloseTo(facing.handLX, 6);
  expect(fromThatSide.turn).toBeCloseTo(facing.turn, 6);

  // From the other side the chest is toward whoever is looking, and the hands are in the
  // middle of it, not out to one side.
  const fromTheOther = sign('right');
  expect(Math.abs(fromTheOther.yaw)).toBeLessThan(0.2);
  expect(Math.abs(fromTheOther.handRX - 120)).toBeLessThan(8);
  expect(Math.abs(fromTheOther.handLX - 120)).toBeLessThan(8);
});

test('turned to the side, an arm lifted out to the side is lifted forward, not behind', () => {
  const waving = (way: 'left' | 'right') => {
    const motion = new Motion();
    motion.toward = way;
    motion.at(0);
    motion.at(1000);
    void motion.play('wave', { over: 0 }, 1000);
    return pointOf(stance(motion.at(1000 + lasting('wave') * 0.5)), 'hand-left');
  };

  expect(waving('right').x).toBeGreaterThan(130);
  expect(waving('left').x).toBeLessThan(110);
  expect(waving('right').y).toBeLessThan(200);
});

test('turned to the side, a lean to one side all but disappears, and a slide is its own thing', () => {
  const motion = new Motion();
  motion.toward = 'right';
  motion.at(0);
  motion.at(1000);
  void motion.hold({ torso: 20, pelvis: 10, x: 30, head: 10 }, { over: 0 }, 1000);
  const leaning = motion.at(1000);
  expect(Math.abs(leaning.torso)).toBeLessThan(4);
  expect(Math.abs(leaning.x)).toBeLessThan(6);

  // Facing out of the picture a slide comes straight on. Turned to the side it goes that way.
  void motion.play('slide', { over: 0 }, 2000);
  const sideways = motion.at(2000 + lasting('slide'));
  expect(sideways).toEqual(move('slide').side?.(1, USUAL));
  expect(sideways.turn).toBeLessThan(-30);

  const facing = new Motion();
  void facing.play('slide', { over: 0 }, 0);
  const straight = facing.at(lasting('slide'));
  expect(straight.yaw).toBe(0);
  expect(Math.abs(straight.turn)).toBeLessThan(10);
});
