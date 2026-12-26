import type { Art } from '../item';
import { ARM_LEFT, ARM_RIGHT, LEG_LEFT, LEG_RIGHT } from '../rig';
import { circle, ellipse, filled, limb } from '../shapes';

// The character itself. Its color is the skin.
export const body: Record<string, Art> = {
  'body.round': {
    color: '#dea77c',
    front:
      limb(LEG_LEFT, 26, '{tint}') +
      limb(LEG_RIGHT, 26, '{tint}') +
      ellipse(102, 293, 17, 9, '{tint}') +
      ellipse(138, 293, 17, 9, '{tint}') +
      limb(ARM_LEFT, 22, '{tint}') +
      limb(ARM_RIGHT, 22, '{tint}') +
      filled(
        'M82 180 Q82 150 110 150 H130 Q158 150 158 180 V214 Q158 240 132 240 H108 Q82 240 82 214 Z',
        '{tint}',
      ) +
      circle(57, 102, 11, '{tint}') +
      circle(183, 102, 11, '{tint}') +
      ellipse(120, 98, 64, 60, '{tint}'),
  },
};
