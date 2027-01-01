import type { Art } from '../item';
import { circle, dot, ellipse, filled, star, stroke } from '../shapes';
import { onFace } from './face';

// A cap's crown, with its seams and the button on top. Which way its peak points is the
// difference between the three caps.
const crown =
  filled('M60 78 C56 40 90 22 120 22 C150 22 184 40 180 78 Z', '{tint}') +
  stroke('M120 24 V72 M92 30 Q80 52 79 76 M148 30 Q160 52 161 76', '{shade}', 3) +
  stroke('M76 46 Q88 32 104 28', '{light}', 5) +
  circle(120, 23, 5, '{shade}', 3);

// A cap's peak, seen from the front, and the strap across the gap at the back of one.
const peak =
  filled('M62 72 Q120 52 178 72 Q184 94 120 98 Q56 94 62 72 Z', '{shade}') +
  stroke('M76 80 Q120 66 164 80', '{light}', 3);
const strap =
  filled('M100 80 Q100 56 120 56 Q140 56 140 80 Z', '{skin}', 3) +
  stroke('M100 77 H140', '{shade}', 6) +
  stroke('M62 76 Q82 70 98 77 M142 77 Q158 70 178 76', '{shade}', 5);

// A catcher's mask, the old way: a cap on backwards, and over the face a cage of bars in a
// padded frame, held on by straps that go round the back of the head. The frame, the bars
// and the straps are the same dark gray on every team, and the pads are leather.
const GEAR = '#3a4152';
const PAD = '#a8713a';
const cage =
  // The frame, with a pad across the forehead and another under the chin.
  stroke('M80 92 Q78 152 120 156 Q162 152 160 92 Q120 78 80 92 Z', '{line}', 10) +
  stroke('M80 92 Q78 152 120 156 Q162 152 160 92 Q120 78 80 92 Z', GEAR, 6) +
  stroke('M88 88 Q120 78 152 88', '{line}', 11) +
  stroke('M88 88 Q120 78 152 88', PAD, 7) +
  stroke('M98 153 Q120 159 142 153', '{line}', 11) +
  stroke('M98 153 Q120 159 142 153', PAD, 7) +
  // The bars: two across and one down.
  stroke('M80 110 H160 M83 130 H157 M120 86 V154', '{line}', 7) +
  stroke('M80 110 H160 M83 130 H157 M120 86 V154', GEAR, 3.5);
// The straps, seen from behind: one round the head and one over the top of it, meeting at
// the back.
const harness =
  stroke('M60 92 Q120 106 180 92 M120 26 V98', '{line}', 9) +
  stroke('M60 92 Q120 106 180 92 M120 26 V98', GEAR, 5) +
  circle(120, 98, 6, GEAR, 3);

// Hats. One that covers the hair sits down to the brim, and the hair above it is hidden.
export const head: Record<string, Art> = {
  'head.catchers-mask': {
    color: '#2a6f97',
    coversHair: true,
    // The cap is on backwards, so its strap is at the front and its peak at the back. The
    // cage goes round with the face, as a cap's peak does.
    front: crown + strap + onFace(120, cage, 112, true),
    rear: crown + peak + harness,
  },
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
    // The peak goes round with the face, so on a head seen from the side it sticks out in front.
    front: crown + onFace(120, peak, 86, true),
    // From behind a cap shows its strap, and one worn backwards shows its peak.
    rear: crown + strap,
  },
  'head.sideways-cap': {
    color: '#3a86ff',
    coversHair: true,
    front:
      filled('M168 56 Q212 48 226 68 Q210 88 170 80 Z', '{shade}') +
      crown +
      stroke('M62 76 Q120 66 178 76', '{shade}', 5),
    rear:
      filled('M72 56 Q28 48 14 68 Q30 88 70 80 Z', '{shade}') +
      crown +
      stroke('M62 76 Q120 66 178 76', '{shade}', 5),
  },
  'head.backwards-cap': {
    color: '#37b877',
    coversHair: true,
    front: crown + strap,
    rear: crown + peak,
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
  // A hat that sits on top of the head, with its brim above the forehead.
  'head.wizard-hat': {
    color: '#6a3fa0',
    coversHair: true,
    brim: 58,
    front:
      filled('M76 58 Q102 44 110 18 Q116 0 140 4 Q128 12 132 24 Q140 46 164 58 Z', '{tint}') +
      ellipse(120, 60, 84, 13, '{shade}') +
      filled(star(120, 38, 9), '#fcbf49', 2) +
      dot(132, 24, 3, '#fcbf49'),
    rear:
      filled('M76 58 Q102 44 110 18 Q116 0 140 4 Q128 12 132 24 Q140 46 164 58 Z', '{tint}') +
      ellipse(120, 60, 84, 13, '{shade}'),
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
    rear:
      filled('M42 76 Q58 18 120 16 Q182 18 198 76 Q150 60 120 62 Q90 60 42 76 Z', '{tint}') +
      stroke('M52 70 Q120 44 188 70', '#f2f4fb', 4),
  },
  'head.crown': {
    color: '#fcbf49',
    front:
      filled('M76 56 L66 14 L94 36 L120 6 L146 36 L174 14 L164 56 Z', '{tint}') +
      stroke('M78 48 H162', '{shade}', 4) +
      circle(94, 40, 5, '#d62828', 2) +
      circle(120, 34, 6, '#3a86ff', 2) +
      circle(146, 40, 5, '#37b877', 2),
  },
  'head.party-hat': {
    color: '#ff5fa2',
    front:
      filled('M90 50 L122 6 L152 48 Q121 60 90 50 Z', '{tint}') +
      stroke('M103 34 Q119 41 138 30', '{light}', 5) +
      stroke('M111 21 Q120 25 131 18', '{light}', 5) +
      circle(122, 9, 7, '#fcbf49', 3),
  },
};
