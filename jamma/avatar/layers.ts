// What is in front of what, as a figure is drawn.

import type { Group } from './draw';
import type { Pose } from './pose';

/** What is put on the page as one piece: a group of the picture, a hand that holds something, or a glove. */
export type Layered = Group | 'fist' | 'gloveL' | 'gloveR';

/**
 * Where a piece goes, from the back of the picture to the front. An arm moves in front of
 * the trunk, or of the head too, and a held thing behind the head, when the pose says so.
 * A body turned to the side has a near arm and leg, in front, and a far arm and leg,
 * behind. Seen from behind, the arms stay behind the trunk, which hides what the hands do
 * in front of the chest.
 *
 * A hand that is `tucked` is in the glove: the glove is then in front of both arms, and of
 * the hand and whatever small thing is in it, as a pitcher's is before they throw. A thigh
 * that is `skirted` is under a skirt, and stays under it when the knee comes up in front
 * of the body: the shin is what shows.
 */
export const order = (
  group: Layered,
  pose: Pose,
  away: boolean,
  { tucked = false, skirted = false } = {},
): number => {
  // Which side is nearer whoever is looking: the left of the picture, the right, or neither.
  const facing = pose.yaw > 0.2 ? 1 : pose.yaw < -0.2 ? -1 : 0;
  const near = facing === 0 ? '' : facing > 0 !== away ? 'L' : 'R';
  const arm = (side: 'L' | 'R', said: number, behind: number) => {
    const turned = near === side ? 6.5 : behind;
    if (away) return turned;
    return Math.max(turned, said > 1.5 ? behind + 7.5 : said > 0.5 ? behind + 3 : behind);
  };
  // A leg in front of the body is hidden by it when the body is seen from behind.
  const leg = (side: 'L' | 'R', said: number, usual: number) =>
    said > 0.5 && !away && !skirted ? 5.5 : near === '' ? usual : near === side ? 2 : 1;
  // Whichever arm is nearer the front.
  const inFront = Math.max(arm('L', pose.armLOver, 3), arm('R', pose.armROver, 4));
  switch (group) {
    case 'back':
      return 0;
    case 'legL':
      return leg('L', pose.legLOver, 1);
    case 'legR':
      return leg('R', pose.legROver, 2);
    case 'armL':
      return arm('L', pose.armLOver, 3);
    case 'armR':
      return arm('R', pose.armROver, 4);
    // A glove is on its arm, just in front of it, and in front of the other arm as well
    // when that arm's hand is in it.
    case 'gloveL':
      return (tucked ? inFront : arm('L', pose.armLOver, 3)) + 0.45;
    case 'gloveR':
      return (tucked ? inFront : arm('R', pose.armROver, 4)) + 0.45;
    case 'trunk':
      return 5;
    case 'held':
      if (tucked) return inFront + 0.25;
      return pose.heldBack > 0.5 ? 8 : 12;
    case 'fist':
      if (tucked) return inFront + 0.35;
      return pose.heldBack > 0.5 ? 9 : 13;
    case 'head':
      return 10;
  }
};
