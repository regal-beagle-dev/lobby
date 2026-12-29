import type { Art } from '../item';
import { dot, filled, star, stroke } from '../shapes';

/**
 * Something on the face, and where it is: how far across, and how far down. A head that
 * turns carries each thing round with it, so each says where it starts. `out` is for a
 * nose, which sticks out past the edge of a face seen from the side.
 */
export const onFace = (at: number, art: string, down = 104, out = false) =>
  `<g class="jamma-on-face" data-at="${at}" data-down="${down}"${out ? ' data-out="1"' : ''}>${art}</g>`;

/** A mouth, or a beard round it, sits a little below where it is drawn: under the nose. */
export const underNose = (art: string) => `<g transform="translate(0 4)">${art}</g>`;

// The player's own eyes. Their shape and color are the player's to choose, so a face only
// says that they are open. A face with eyes of its own, shut or starry, draws those.
const eyes = '{eyeL}{eyeR}';
const cheek = (cx: number, r = 9, strong = 0.35) =>
  onFace(cx, dot(cx, 123, r, '#ff6b6b', strong), 123);
const cheeks = cheek(82) + cheek(158);
const mouth = (art: string) => onFace(120, underNose(art), 136);
const smile = mouth(stroke('M106 127 Q120 140 134 127', '{line}', 4));
// A mouth open in a laugh, with the tongue showing.
const laughing = mouth(
  filled('M102 123 H138 Q136 148 120 148 Q104 148 102 123 Z', '#8a2f43', 4) +
    '<path d="M110 141 Q120 133 130 141 Q126 147 120 147 Q114 147 110 141 Z" fill="#ff6b8a"/>',
);
// An eye shut in a smile.
const shut = (cx: number, top = 96) =>
  onFace(cx, stroke(`M${cx - 8} 106 Q${cx} ${top} ${cx + 8} 106`, '{line}', 4));
// A brow from the outside of an eye to the inside, each end at its own height.
const brow = (side: number, outer: number, inner: number) =>
  onFace(
    120 + side * 22,
    stroke(`M${120 + side * 32} ${outer} L${120 + side * 12} ${inner}`, '{line}', 5),
  );
const freckles = (side: number) =>
  onFace(
    120 + side * 36,
    [
      [36, 116],
      [28, 121],
      [42, 124],
    ]
      .map(([x, y]) => dot(120 + side * (x as number), y as number, 2.2, '#a0522d', 0.75))
      .join(''),
  );
const wide = (cx: number) =>
  onFace(
    cx,
    `<circle cx="${cx}" cy="103" r="10" fill="#ffffff" stroke="{line}" stroke-width="3"/>${dot(cx, 104, 5, '{line}')}`,
  );
const halfShut = (cx: number) =>
  onFace(
    cx,
    `<path d="M${cx - 8} 104 A8 9 0 0 0 ${cx + 8} 104 Z" fill="{line}"/>` +
      stroke(`M${cx - 10} 103 H${cx + 10}`, '{line}', 4),
  );

// An expression: what the eyes and the mouth are doing.
export const face: Record<string, Art> = {
  'face.smile': { front: eyes + cheeks + smile },
  'face.grin': {
    front:
      eyes +
      cheeks +
      mouth(
        filled('M102 124 H138 Q136 146 120 146 Q104 146 102 124 Z', '#8a2f43', 4) +
          '<path d="M106 126 H134 V131 H106 Z" fill="#ffffff"/>',
      ),
  },
  'face.wink': { front: `{eyeL}${shut(142, 98)}${cheeks}${smile}` },
  'face.wow': {
    front:
      wide(98) +
      wide(142) +
      cheeks +
      mouth(
        '<ellipse cx="120" cy="133" rx="8" ry="10" fill="#8a2f43" stroke="{line}" stroke-width="4"/>',
      ),
  },
  'face.freckles': { front: eyes + cheeks + freckles(-1) + freckles(1) + smile },
  'face.silly': {
    front:
      `{eyeL}${shut(142, 98)}${cheeks}` +
      mouth(
        stroke('M104 126 Q120 138 136 126', '{line}', 4) +
          filled('M113 131 H127 V140 Q127 148 120 148 Q113 148 113 140 Z', '#ff6b8a', 3),
      ),
  },
  'face.cool': {
    front:
      eyes +
      onFace(98, stroke('M88 96 H108', '{line}', 5)) +
      onFace(142, stroke('M132 96 H152', '{line}', 5)) +
      mouth(stroke('M108 130 Q124 136 136 124', '{line}', 4)),
  },
  'face.laugh': { front: shut(98) + shut(142) + cheeks + laughing },
  'face.gap-tooth': {
    front:
      eyes +
      cheeks +
      mouth(
        filled('M102 124 H138 Q136 146 120 146 Q104 146 102 124 Z', '#8a2f43', 4) +
          '<path d="M106 126 H117 V132 H106 Z M123 126 H134 V132 H123 Z" fill="#ffffff"/>',
      ),
  },
  'face.starry': {
    front:
      onFace(98, filled(star(98, 104, 11), '#fcbf49', 3)) +
      onFace(142, filled(star(142, 104, 11), '#fcbf49', 3)) +
      cheeks +
      laughing,
  },
  'face.cat': {
    front: eyes + cheeks + mouth(stroke('M104 128 Q112 139 120 128 Q128 139 136 128', '{line}', 4)),
  },
  'face.shy': {
    front:
      eyes +
      cheek(82, 11, 0.6) +
      cheek(158, 11, 0.6) +
      mouth(stroke('M111 131 Q120 137 129 131', '{line}', 4)),
  },
  'face.sleepy': {
    front:
      halfShut(98) +
      halfShut(142) +
      cheeks +
      mouth(
        '<ellipse cx="120" cy="133" rx="5" ry="6" fill="#8a2f43" stroke="{line}" stroke-width="3"/>',
      ),
  },
  'face.grumpy': {
    front:
      eyes +
      brow(-1, 91, 98) +
      brow(1, 91, 98) +
      mouth(stroke('M106 136 Q120 125 134 136', '{line}', 4)),
  },
  'face.determined': {
    front:
      eyes +
      brow(-1, 93, 97) +
      brow(1, 93, 97) +
      cheeks +
      mouth(stroke('M108 131 H130 Q134 131 136 127', '{line}', 4)),
  },
};
