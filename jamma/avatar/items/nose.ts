import type { Art } from '../item';
import { dot, stroke } from '../shapes';

// A nose is the player's own skin, with a soft line under it. It is filled in so that on a
// head turned to the side it shows as a bump past the edge of the face.
const nose = (rx: number, ry: number, more = '') =>
  `<ellipse cx="120" cy="116" rx="${rx}" ry="${ry}" fill="{skin}"/>` +
  stroke(`M${120 - rx} 116.5 Q120 ${116.5 + ry * 2} ${120 + rx} 116.5`, '{skindark}', 3) +
  more;

export const noses: Record<string, Art> = {
  'nose.button': { front: nose(4.5, 3.6) },
  'nose.round': { front: nose(6.5, 5.2) },
  'nose.wide': {
    front: nose(9, 4.4, dot(116, 118.5, 1.5, '{skindark}') + dot(124, 118.5, 1.5, '{skindark}')),
  },
  'nose.pointy': {
    front:
      '<path d="M120 107 Q127 118 120 121 Q113 118 120 107 Z" fill="{skin}"/>' +
      stroke('M120 108 Q126 118 120 121 Q116 121 114 118', '{skindark}', 3),
  },
  'nose.tiny': { front: dot(117.5, 117, 1.7, '{skindark}') + dot(122.5, 117, 1.7, '{skindark}') },
};
