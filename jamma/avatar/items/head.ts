import type { Art } from '../item';
import { circle, dot, ellipse, filled, star, stroke } from '../shapes';

// A cap's crown, with its seams and the button on top. Which way its peak points is the
// difference between the three caps.
const crown =
  filled('M60 78 C56 40 90 22 120 22 C150 22 184 40 180 78 Z', '{tint}') +
  stroke('M120 24 V72 M92 30 Q80 52 79 76 M148 30 Q160 52 161 76', '{shade}', 3) +
  stroke('M76 46 Q88 32 104 28', '{light}', 5) +
  circle(120, 23, 5, '{shade}', 3);

// Hats. One that covers the hair sits down to the brim, and the hair above it is hidden.
export const head: Record<string, Art> = {
  'head.beanie': {
    color: '#2a9d8f',
    coversHair: true,
    front:
      filled('M58 78 C52 38 90 20 120 20 C150 20 188 38 182 78 Z', '{tint}') +
      '<rect x="54" y="62" width="132" height="22" rx="10" fill="{shade}" stroke="{line}" stroke-width="4"/>' +
      stroke('M78 66 V80 M100 66 V80 M120 66 V80 M140 66 V80 M162 66 V80', '{tint}', 3) +
      circle(120, 18, 12, '{light}'),
  },
  'head.bow': {
    color: '#ff5fa2',
    front:
      filled('M120 46 L84 28 Q76 46 84 64 Z', '{tint}') +
      filled('M120 46 L156 28 Q164 46 156 64 Z', '{tint}') +
      circle(120, 46, 9, '{shade}'),
  },
  'head.cap': {
    color: '#d62828',
    coversHair: true,
    front:
      crown +
      filled('M62 72 Q120 52 178 72 Q184 94 120 98 Q56 94 62 72 Z', '{shade}') +
      stroke('M76 80 Q120 66 164 80', '{light}', 3),
  },
  'head.sideways-cap': {
    color: '#3a86ff',
    coversHair: true,
    front:
      filled('M168 56 Q212 48 226 68 Q210 88 170 80 Z', '{shade}') +
      crown +
      stroke('M62 76 Q120 66 178 76', '{shade}', 5),
  },
  'head.backwards-cap': {
    color: '#37b877',
    coversHair: true,
    front:
      crown +
      filled('M100 80 Q100 56 120 56 Q140 56 140 80 Z', '{skin}', 3) +
      stroke('M100 77 H140', '{shade}', 6) +
      stroke('M62 76 Q82 70 98 77 M142 77 Q158 70 178 76', '{shade}', 5),
  },
  'head.propeller-cap': {
    color: '#3a86ff',
    coversHair: true,
    front:
      filled('M60 78 C56 44 90 30 120 30 C150 30 184 44 180 78 Z', '{tint}') +
      '<path d="M120 30 C104 32 96 50 94 77 H120 Z" fill="#fcbf49"/>' +
      '<path d="M120 30 C150 30 182 44 180 78 H146 C144 50 136 32 120 30 Z" fill="#d62828"/>' +
      stroke('M60 78 C56 44 90 30 120 30 C150 30 184 44 180 78 Z', '{line}', 4) +
      stroke('M120 30 V16', '{line}', 5) +
      ellipse(102, 13, 17, 6, '#fcbf49', 3) +
      ellipse(138, 13, 17, 6, '#d62828', 3) +
      circle(120, 13, 5, '#f2f4fb', 3),
  },
  'head.wizard-hat': {
    color: '#6a3fa0',
    coversHair: true,
    front:
      filled('M72 74 Q100 58 110 22 Q118 0 142 6 Q130 14 134 30 Q142 60 168 74 Z', '{tint}') +
      ellipse(120, 76, 88, 14, '{shade}') +
      filled(star(120, 50, 10), '#fcbf49', 2) +
      dot(134, 30, 3, '#fcbf49'),
  },
  'head.pirate-hat': {
    color: '#20222e',
    coversHair: true,
    front:
      filled('M42 76 Q58 18 120 16 Q182 18 198 76 Q150 60 120 62 Q90 60 42 76 Z', '{tint}') +
      stroke('M52 70 Q120 44 188 70', '#f2f4fb', 4) +
      circle(120, 38, 10, '#f2f4fb', 3) +
      dot(116, 37, 2.4, '{line}') +
      dot(124, 37, 2.4, '{line}'),
  },
  'head.crown': {
    color: '#fcbf49',
    front:
      filled('M72 76 L62 30 L92 54 L120 20 L148 54 L178 30 L168 76 Z', '{tint}') +
      stroke('M74 68 H166', '{shade}', 4) +
      circle(92, 58, 5, '#d62828', 2) +
      circle(120, 52, 6, '#3a86ff', 2) +
      circle(148, 58, 5, '#37b877', 2),
  },
  'head.party-hat': {
    color: '#ff5fa2',
    front:
      filled('M84 64 L124 6 L158 62 Q122 76 84 64 Z', '{tint}') +
      stroke('M100 42 Q118 50 140 36', '{light}', 5) +
      stroke('M110 26 Q120 30 132 22', '{light}', 5) +
      circle(124, 8, 9, '#fcbf49', 3),
  },
};
