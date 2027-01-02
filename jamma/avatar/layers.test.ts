import { expect, test } from 'vitest';
import { order } from './layers';
import { type Pose, REST } from './pose';

const posed = (some: Partial<Pose>): Pose => ({ ...REST, ...some });
// Both hands in front of the chest, as a pitcher's are before they throw.
const AT_THE_CHEST = posed({ armLOver: 1, armROver: 1 });

test('at rest the legs and the arms are behind the trunk, and what is held is in front of everything', () => {
  const ranks = (
    ['back', 'legL', 'legR', 'armL', 'armR', 'trunk', 'head', 'held', 'fist'] as const
  ).map((group) => order(group, REST, false));
  expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  expect(new Set(ranks).size).toBe(ranks.length);
  // A glove is on its arm, just in front of it, and behind the trunk with it.
  expect(order('gloveL', REST, false)).toBeGreaterThan(order('armL', REST, false));
  expect(order('gloveL', REST, false)).toBeLessThan(order('armR', REST, false));
  expect(order('gloveR', REST, false)).toBeGreaterThan(order('armR', REST, false));
  expect(order('gloveR', REST, false)).toBeLessThan(order('trunk', REST, false));
});

test('a hand in the glove is behind it, with the ball, and the glove is in front of both arms', () => {
  for (const glove of ['gloveL', 'gloveR'] as const) {
    const tucked = (group: Parameters<typeof order>[0]) =>
      order(group, AT_THE_CHEST, false, { tucked: true });
    // From the back: both arms, the ball, the hand round it, and the glove over them all.
    expect(tucked('held')).toBeGreaterThan(Math.max(tucked('armL'), tucked('armR')));
    expect(tucked('fist')).toBeGreaterThan(tucked('held'));
    expect(tucked(glove)).toBeGreaterThan(tucked('fist'));
    // The hands are in front of the chest, and so is all of it.
    expect(tucked('held')).toBeGreaterThan(tucked('trunk'));
    // Nothing else moves for it.
    for (const group of ['back', 'legL', 'legR', 'armL', 'armR', 'trunk', 'head'] as const) {
      expect(tucked(group)).toBe(order(group, AT_THE_CHEST, false));
    }
  }
});

test('a hand that is out of the glove is in front of it again, with what it holds', () => {
  for (const glove of ['gloveL', 'gloveR'] as const) {
    expect(order('held', AT_THE_CHEST, false)).toBeGreaterThan(order(glove, AT_THE_CHEST, false));
    expect(order('fist', AT_THE_CHEST, false)).toBeGreaterThan(order('held', AT_THE_CHEST, false));
  }
  // Something long held up and over is behind the head, glove or no glove.
  const over = posed({ heldBack: 1 });
  expect(order('held', over, false)).toBeLessThan(order('head', over, false));
});

test('a knee that comes up is in front of the body, but a thigh under a skirt stays under it', () => {
  const up = posed({ legLOver: 1 });
  expect(order('legL', up, false)).toBeGreaterThan(order('trunk', up, false));
  expect(order('legL', up, false, { skirted: true })).toBeLessThan(order('trunk', up, false));
  // It is where it is at rest, so the skirt hangs over it as it did.
  expect(order('legL', up, false, { skirted: true })).toBe(order('legL', REST, false));
  expect(order('legR', posed({ legROver: 1 }), false, { skirted: true })).toBe(
    order('legR', REST, false),
  );
  // A leg that isn't lifted is the same either way, and so is one seen from behind.
  expect(order('legR', up, false, { skirted: true })).toBe(order('legR', up, false));
  expect(order('legL', up, true, { skirted: true })).toBe(order('legL', up, true));
});
