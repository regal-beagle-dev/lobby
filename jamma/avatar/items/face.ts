import type { Art } from '../item';
import { dot, filled, star, stroke } from '../shapes';

// An open eye. A figure that moves blinks the ones marked this way.
const eye = (cx: number) =>
  `<g class="jamma-eye"><ellipse cx="${cx}" cy="104" rx="7" ry="9" fill="{line}"/>${dot(cx + 2.5, 100.5, 2.6, '#ffffff')}</g>`;
const eyes = eye(98) + eye(142);
const cheeks = dot(82, 123, 9, '#ff6b6b', 0.35) + dot(158, 123, 9, '#ff6b6b', 0.35);
const smile = stroke('M106 127 Q120 140 134 127', '{line}', 4);
// A mouth open in a laugh, with the tongue showing.
const laughing =
  filled('M102 123 H138 Q136 148 120 148 Q104 148 102 123 Z', '#8a2f43', 4) +
  '<path d="M110 141 Q120 133 130 141 Q126 147 120 147 Q114 147 110 141 Z" fill="#ff6b8a"/>';
// An eye shut in a smile.
const shut = (cx: number) => stroke(`M${cx - 8} 106 Q${cx} 96 ${cx + 8} 106`, '{line}', 4);
// A brow from the outside of an eye to the inside, each end at its own height.
const brow = (side: number, outer: number, inner: number) =>
  stroke(`M${120 + side * 32} ${outer} L${120 + side * 12} ${inner}`, '{line}', 5);

// An expression: eyes and a mouth.
export const face: Record<string, Art> = {
  'face.smile': { front: eyes + cheeks + smile },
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
  'face.laugh': { front: shut(98) + shut(142) + cheeks + laughing },
  'face.gap-tooth': {
    front:
      eyes +
      cheeks +
      filled('M102 124 H138 Q136 146 120 146 Q104 146 102 124 Z', '#8a2f43', 4) +
      '<path d="M106 126 H117 V132 H106 Z M123 126 H134 V132 H123 Z" fill="#ffffff"/>',
  },
  'face.starry': {
    front:
      filled(star(98, 104, 11), '#fcbf49', 3) +
      filled(star(142, 104, 11), '#fcbf49', 3) +
      cheeks +
      laughing,
  },
  'face.cat': {
    front: eyes + cheeks + stroke('M104 128 Q112 139 120 128 Q128 139 136 128', '{line}', 4),
  },
  'face.shy': {
    front:
      eyes +
      dot(82, 123, 11, '#ff6b6b', 0.6) +
      dot(158, 123, 11, '#ff6b6b', 0.6) +
      stroke('M111 131 Q120 137 129 131', '{line}', 4),
  },
  'face.sleepy': {
    front:
      '<path d="M90 104 A8 9 0 0 0 106 104 Z M134 104 A8 9 0 0 0 150 104 Z" fill="{line}"/>' +
      stroke('M88 103 H108 M132 103 H152', '{line}', 4) +
      cheeks +
      '<ellipse cx="120" cy="133" rx="5" ry="6" fill="#8a2f43" stroke="{line}" stroke-width="3"/>',
  },
  'face.grumpy': {
    front:
      eyes + brow(-1, 91, 98) + brow(1, 91, 98) + stroke('M106 136 Q120 125 134 136', '{line}', 4),
  },
  'face.determined': {
    front:
      eyes +
      brow(-1, 93, 97) +
      brow(1, 93, 97) +
      cheeks +
      stroke('M108 131 H130 Q134 131 136 127', '{line}', 4),
  },
};
