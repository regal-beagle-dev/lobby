import type { Art } from '../item';
import { dot, filled, stroke } from '../shapes';

const eye = (cx: number) =>
  `<ellipse cx="${cx}" cy="104" rx="7" ry="9" fill="{line}"/>${dot(cx + 2.5, 100.5, 2.6, '#ffffff')}`;
const eyes = eye(98) + eye(142);
const cheeks = dot(82, 123, 9, '#ff6b6b', 0.35) + dot(158, 123, 9, '#ff6b6b', 0.35);

// An expression: eyes and a mouth.
export const face: Record<string, Art> = {
  'face.smile': { front: eyes + cheeks + stroke('M106 127 Q120 140 134 127', '{line}', 4) },
  'face.grin': {
    front:
      eyes +
      cheeks +
      filled('M102 124 H138 Q136 146 120 146 Q104 146 102 124 Z', '#8a2f43', 4) +
      '<path d="M106 126 H134 V131 H106 Z" fill="#ffffff"/>',
  },
  'face.wink': {
    front:
      eye(98) +
      stroke('M134 106 Q142 98 150 106', '{line}', 4) +
      cheeks +
      stroke('M106 127 Q120 140 134 127', '{line}', 4),
  },
  'face.wow': {
    front:
      `<circle cx="98" cy="103" r="10" fill="#ffffff" stroke="{line}" stroke-width="3"/>${dot(98, 104, 5, '{line}')}` +
      `<circle cx="142" cy="103" r="10" fill="#ffffff" stroke="{line}" stroke-width="3"/>${dot(142, 104, 5, '{line}')}` +
      cheeks +
      '<ellipse cx="120" cy="133" rx="8" ry="10" fill="#8a2f43" stroke="{line}" stroke-width="4"/>',
  },
  'face.freckles': {
    front:
      eyes +
      cheeks +
      [
        [84, 116],
        [92, 121],
        [78, 124],
        [156, 116],
        [148, 121],
        [162, 124],
      ]
        .map(([x, y]) => dot(x as number, y as number, 2.2, '#a0522d', 0.75))
        .join('') +
      stroke('M106 127 Q120 140 134 127', '{line}', 4),
  },
  'face.silly': {
    front:
      eye(98) +
      stroke('M134 106 Q142 98 150 106', '{line}', 4) +
      cheeks +
      stroke('M104 126 Q120 138 136 126', '{line}', 4) +
      filled('M113 131 H127 V140 Q127 148 120 148 Q113 148 113 140 Z', '#ff6b8a', 3),
  },
  'face.cool': {
    front:
      eyes +
      stroke('M88 96 H108', '{line}', 5) +
      stroke('M132 96 H152', '{line}', 5) +
      stroke('M108 130 Q124 136 136 124', '{line}', 4),
  },
};
