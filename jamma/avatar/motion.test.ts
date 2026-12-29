import { expect, test } from 'vitest';
import { Motion, poseFrom } from './motion';
import { MOVES } from './moves';
import { flipped, REST } from './pose';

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

test('a figure that has been asked for nothing stands at rest', () => {
  const motion = new Motion();

  expect(motion.at(0)).toEqual(REST);
  expect(motion.busy).toBe(false);
});

test('a move that plays once is over when its time is up, and whoever waited is told', async () => {
  const motion = new Motion();
  const jumped = motion.play('jump', undefined, 1000);
  const lasts = move('jump').lasts;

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
  expect(partWay).toBeGreaterThan(move('cheer').at(100 / move('cheer').lasts, 'over').crouch);
  expect(motion.at(10_200)).toEqual(move('cheer').at(200 / move('cheer').lasts, 'over'));
});

test('a move that keeps going goes round and round, until another takes its place', async () => {
  const motion = new Motion();
  const walking = motion.play('walk', { over: 0 }, 0);
  const lasts = move('walk').lasts;

  expect(motion.at(lasts * 3.25).stepL).toBeCloseTo(move('walk').at(0.25, 'over').stepL, 6);
  expect(motion.busy).toBe(true);
  expect(await kept(walking)).toBe(false);

  void motion.play('idle', undefined, lasts * 4);
  expect(await kept(walking)).toBe(true);
});

test('a game can play a walk once, or keep a jump going', async () => {
  const motion = new Motion();
  const once = motion.play('walk', { loop: false }, 0);
  motion.at(move('walk').lasts);
  expect(await kept(once)).toBe(true);

  const again = motion.play('jump', { loop: true, over: 0 }, 0);
  expect(motion.at(move('jump').lasts * 2.5).y).toBeGreaterThan(30);
  expect(await kept(again)).toBe(false);
});

test('speed is a share of the move’s usual speed', () => {
  const fast = new Motion();
  void fast.play('jump', { speed: 2, over: 0 }, 0);
  expect(fast.at(move('jump').lasts / 4).y).toBeGreaterThan(30);

  const slow = new Motion();
  void slow.play('jump', { speed: 0.5, over: 0 }, 0);
  expect(slow.at(move('jump').lasts)).toEqual(move('jump').at(0.5, 'over'));
  expect(slow.busy).toBe(true);
});

test('`next` names the move to go on to when this one ends', async () => {
  const motion = new Motion();
  const jumped = motion.play('jump', { next: 'walk' }, 0);
  motion.at(move('jump').lasts);

  expect(await kept(jumped)).toBe(true);
  expect(motion.busy).toBe(true);
  expect(motion.at(move('jump').lasts + move('walk').lasts * 5.25).stepL).toBeGreaterThan(0.3);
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
  expect(motion.at(move('pitch').lasts * 0.45)).toEqual(move('pitch').at(0.45, 'three-quarter'));
  expect(motion.at(move('pitch').lasts)).toEqual(REST);
  expect(motion.busy).toBe(false);
});

test('the slot is how a pitch is thrown', () => {
  const release = (slot: 'over' | 'sidearm') => {
    const motion = new Motion();
    void motion.play('pitch', { slot, over: 0 }, 0);
    return motion.at(move('pitch').lasts * 0.45);
  };

  expect(release('over')).toEqual(move('pitch').at(0.45, 'over'));
  expect(release('sidearm')).toEqual(move('pitch').at(0.45, 'sidearm'));
  expect(release('over')).not.toEqual(release('sidearm'));
});

test('a left hand turns a one-sided move round, and stays the hand until a game says otherwise', () => {
  const motion = new Motion();
  void motion.play('swing', { hand: 'left', over: 0 }, 0);
  expect(motion.at(move('swing').lasts)).toEqual(flipped(move('swing').at(1, 'over')));

  void motion.play('bat', { over: 0 }, 5000);
  expect(motion.hand).toBe('left');
  expect(motion.at(5000)).toEqual(flipped(move('bat').at(0, 'over')));

  void motion.play('bat', { hand: 'right', over: 0 }, 6000);
  expect(motion.at(6000)).toEqual(move('bat').at(0, 'over'));
  // A move with no sides to it is the same in either hand.
  void motion.play('jump', { hand: 'left', over: 0 }, 7000);
  expect(motion.at(7000 + move('jump').lasts / 2)).toEqual(move('jump').at(0.5, 'over'));
});

test('a bat comes back to the shoulder the short way round, not back through the swing', () => {
  const motion = new Motion();
  void motion.play('swing', { over: 0 }, 0);
  const finished = motion.at(move('swing').lasts).held;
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
  expect(motion.at(100)).toEqual(move('sit').at(1, 'over'));
  expect(await kept(sat)).toBe(true);
  expect(motion.busy).toBe(false);
  expect(motion.at(99_999)).toEqual(move('sit').at(1, 'over'));
});

test('a move that keeps going is held at the pose that tells what it is', () => {
  const motion = new Motion();
  void motion.hold('walk', { over: 0 }, 0);

  expect(motion.at(0)).toEqual(move('walk').at(move('walk').shows, 'over'));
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
  const lasts = move('jump').lasts;
  const telling = move('jump').at(move('jump').shows, 'over');

  expect(motion.at(0)).toEqual(telling);
  expect(motion.at(lasts * 0.9)).toEqual(telling);
  expect(await kept(jumped)).toBe(false);
  expect(motion.at(lasts)).toEqual(REST);
  expect(await kept(jumped)).toBe(true);
});

test('on a device that reduces motion a walk is one still pose, and needs no more drawing', () => {
  const motion = new Motion(() => true);
  void motion.play('walk', undefined, 0);

  expect(motion.at(0)).toEqual(move('walk').at(move('walk').shows, 'over'));
  expect(motion.at(12_345)).toEqual(motion.at(0));
  expect(motion.busy).toBe(false);
});
