import type { Art } from '../item';
import { GRIP } from '../rig';
import { circle, dot, ellipse, filled, limb, star, stroke } from '../shapes';

// The fingers closed around whatever is held, drawn over it in the player's own skin.
const fist = circle(GRIP.x, GRIP.y, 13, '{skin}');
const tilted = (art: string, by = 8) =>
  `<g transform="rotate(${by} ${GRIP.x} ${GRIP.y})">${art}</g>${fist}`;

// Something to hold: a sword, a staff, a wand.
export const hand: Record<string, Art> = {
  'hand.balloon': {
    color: '#d62828',
    front:
      stroke('M176 218 Q190 176 202 130', '#9aa3c0', 2.5) +
      ellipse(204, 94, 27, 32, '{tint}') +
      filled('M199 126 L209 126 L204 134 Z', '{tint}', 3) +
      `<ellipse cx="194" cy="82" rx="7" ry="10" fill="#ffffff" opacity="0.45"/>` +
      fist,
  },
  'hand.wooden-sword': {
    color: '#b5722f',
    front: tilted(
      filled('M168 206 V122 L176 104 L184 122 V206 Z', '{light}') +
        stroke('M176 122 V200', '{tint}', 3) +
        '<rect x="158" y="200" width="36" height="10" rx="4" fill="{shade}" stroke="{line}" stroke-width="4"/>' +
        '<rect x="170" y="210" width="12" height="26" rx="4" fill="{tint}" stroke="{line}" stroke-width="4"/>' +
        circle(176, 240, 7, '{shade}'),
    ),
  },
  'hand.magic-wand': {
    color: '#fcbf49',
    front: tilted(
      limb('M176 238 V152', 5, '#20222e') +
        stroke('M176 158 V152', '#f2f4fb', 5) +
        filled(star(176, 136, 17), '{tint}', 3) +
        filled(star(200, 150, 6), '#f2f4fb', 1.5) +
        filled(star(154, 118, 5), '#f2f4fb', 1.5) +
        filled(star(198, 112, 4), '#f2f4fb', 1.5),
      14,
    ),
  },
  'hand.oak-staff': {
    color: '#7b4a24',
    front: tilted(
      limb('M176 118 V302', 8, '{tint}') +
        limb(
          'M176 124 C156 122 152 100 164 90 C176 80 196 86 196 102 C196 114 182 118 176 108',
          7,
          '{tint}',
        ) +
        circle(176, 102, 6, '#4fd1b5', 3),
      4,
    ),
  },
  'hand.laser-sword': {
    color: '#37d67a',
    front: tilted(
      `<g opacity="0.3">${stroke('M176 200 V92', '{tint}', 20)}</g>` +
        `<g opacity="0.65">${stroke('M176 200 V92', '{tint}', 12)}</g>` +
        stroke('M176 200 V92', '#ffffff', 5) +
        '<rect x="169" y="202" width="14" height="36" rx="4" fill="#9aa3c0" stroke="{line}" stroke-width="4"/>' +
        stroke('M171 212 H181', '{line}', 3) +
        stroke('M171 228 H181', '{line}', 3) +
        dot(176, 220, 2.5, '{tint}'),
    ),
  },
};
