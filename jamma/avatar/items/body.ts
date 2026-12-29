import type { Art } from '../item';
import { JOINTS, type Point } from '../rig';
import { circle, ellipse, filled, length, type Piece, whole } from '../shapes';

const {
  shoulderL,
  elbowL,
  handL,
  shoulderR,
  elbowR,
  handR,
  hipL,
  kneeL,
  footL,
  hipR,
  kneeR,
  footR,
} = JOINTS;

// A shin, with the foot on the end of it.
const shin = (knee: Point, ankle: Point, foot: number): Piece => {
  const leg = length(knee, ankle, 26, '{tint}');
  return { outline: leg.outline, fill: leg.fill + ellipse(foot, 293, 17, 9, '{tint}') };
};

// An ear is marked, so a head that turns can hide the one on its far side.
const ear = (cx: number) =>
  `<g class="jamma-ear" data-at="${cx}">${circle(cx, 102, 11, '{tint}')}</g>`;

// The character itself. Its color is the skin. A smaller one is the same drawing: the body
// under the head is that share of the tallest, and the head is the size it always is.
const drawn: Art = {
  color: '#dea77c',
  front: filled(
    'M82 180 Q82 150 110 150 H130 Q158 150 158 180 V214 Q158 240 132 240 H108 Q82 240 82 214 Z',
    '{tint}',
  ),
  parts: {
    'legL.upper': length(hipL, kneeL, 26, '{tint}'),
    'legL.lower': shin(kneeL, footL, 102),
    'legR.upper': length(hipR, kneeR, 26, '{tint}'),
    'legR.lower': shin(kneeR, footR, 138),
    'armL.upper': length(shoulderL, elbowL, 22, '{tint}'),
    'armL.lower': length(elbowL, handL, 22, '{tint}'),
    'armR.upper': length(shoulderR, elbowR, 22, '{tint}'),
    'armR.lower': length(elbowR, handR, 22, '{tint}'),
    head: whole(ear(57) + ear(183) + ellipse(120, 98, 64, 60, '{tint}')),
  },
};

export const body: Record<string, Art> = {
  'body.round': drawn,
  'body.medium': { ...drawn, build: 0.9 },
  'body.small': { ...drawn, build: 0.8 },
};
