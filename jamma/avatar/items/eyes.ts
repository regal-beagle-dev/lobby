import type { Art } from '../item';
import { dot, ellipse, filled, star, stroke } from '../shapes';

const arms = (color: string) =>
  stroke('M80 100 L60 96', color, 5) + stroke('M160 100 L180 96', color, 5);
const bridge = (color: string) => stroke('M115 102 Q120 97 125 102', color, 5);
const lens = (cx: number) =>
  `<circle cx="${cx}" cy="104" r="17" fill="#ffffff" fill-opacity="0.2" stroke="{tint}" stroke-width="5"/>`;
const dark = (x: number) =>
  `<rect x="${x}" y="92" width="38" height="25" rx="10" fill="{tint}" stroke="{line}" stroke-width="3"/>` +
  stroke(`M${x + 8} 99 L${x + 16} 99`, '#ffffff', 3);

const pane = (x: number) =>
  `<rect x="${x}" y="89" width="36" height="29" rx="7" fill="#ffffff" fill-opacity="0.2" stroke="{tint}" stroke-width="5"/>`;

// Glasses, goggles or a mask.
export const eyes: Record<string, Art> = {
  'eyes.square-glasses': {
    color: '#20222e',
    front: arms('{tint}') + bridge('{tint}') + pane(80) + pane(124),
  },
  'eyes.round-glasses': {
    color: '#20222e',
    front: arms('{tint}') + bridge('{tint}') + lens(98) + lens(142),
  },
  'eyes.shades': {
    color: '#20222e',
    front: arms('{line}') + bridge('{line}') + dark(79) + dark(123),
  },
  'eyes.star-glasses': {
    color: '#fcbf49',
    front:
      arms('{shade}') +
      bridge('{shade}') +
      filled(star(98, 104, 22, 11), '{tint}', 3) +
      filled(star(142, 104, 22, 11), '{tint}', 3) +
      dot(98, 105, 7, '{line}', 0.85) +
      dot(142, 105, 7, '{line}', 0.85),
  },
  'eyes.eye-patch': {
    front: stroke('M60 82 L182 114', '{line}', 4) + ellipse(142, 104, 16, 18, '#20222e', 3),
  },
};
