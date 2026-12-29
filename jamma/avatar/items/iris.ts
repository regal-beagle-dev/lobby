import type { Art } from '../item';
import { dot, stroke } from '../shapes';

const DARK = '#1d2136';

// The eyes themselves: their shape, and their color. Each is drawn as the eye on the left of
// the picture, and the other is its mirror image. The color is the part round the pupil, so
// the darkest one looks all dark, the way every eye was drawn before they could be chosen.
const eye = (rx: number, ry: number, pupil: number, shine: number) =>
  `<ellipse cx="98" cy="104" rx="${rx}" ry="${ry}" fill="{tint}" stroke="{line}" stroke-width="2.5"/>` +
  `<ellipse cx="98" cy="${104 + ry * 0.1}" rx="${pupil}" ry="${pupil * 1.3}" fill="{line}"/>` +
  dot(98 + rx * 0.36, 104 - ry * 0.4, shine, '#ffffff');

export const iris: Record<string, Art> = {
  'iris.round': { color: DARK, front: eye(7, 9, 3.4, 2.6) },
  'iris.big': { color: DARK, front: eye(9, 11, 4.4, 3.3) + dot(94.5, 109, 1.6, '#ffffff', 0.9) },
  'iris.wide': { color: DARK, front: eye(9.5, 7, 3.2, 2.4) },
  'iris.almond': {
    color: DARK,
    front:
      '<path d="M87 105 Q98 92 109 105 Q98 114 87 105 Z" fill="{tint}" stroke="{line}" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<circle cx="98" cy="104" r="4" fill="{line}"/>' +
      dot(100.5, 101.5, 2.2, '#ffffff'),
  },
  'iris.lashes': {
    color: DARK,
    front: eye(7, 9, 3.4, 2.6) + stroke('M92.5 97 L88.5 92.5 M95.5 95 L93.5 89.5', '{line}', 2.5),
  },
  'iris.small': { color: DARK, front: eye(4.8, 5.6, 2.4, 1.6) },
};
