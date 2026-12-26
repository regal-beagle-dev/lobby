import type { Art } from '../item';
import { torso } from '../rig';
import { filled, limb, star, stroke } from '../shapes';

const shortSleeves = (color: string) =>
  limb('M86 172 L76 194', 26, color) + limb('M154 172 L164 194', 26, color);
const longSleeves = (color: string, width = 26) =>
  limb('M86 172 L66 214', width, color) + limb('M154 172 L174 214', width, color);
const tee = shortSleeves('{tint}') + filled(torso(224), '{tint}');
const band = (y: number) => `<rect x="84" y="${y}" width="72" height="8" fill="{light}"/>`;

export const top: Record<string, Art> = {
  'top.tee': { color: '#3a86ff', front: tee },
  'top.stripes': { color: '#d62828', front: tee + band(180) + band(196) + band(212) },
  'top.hoodie': {
    color: '#2a9d8f',
    front:
      longSleeves('{tint}') +
      filled(torso(226), '{tint}') +
      filled('M100 200 H140 L146 224 H94 Z', '{shade}', 3) +
      stroke('M111 160 V182', '#f2f4fb', 3) +
      stroke('M129 160 V182', '#f2f4fb', 3),
  },
  'top.wizard-robe': {
    color: '#6a3fa0',
    front:
      longSleeves('{tint}', 30) +
      filled('M82 180 Q82 150 110 150 H130 Q158 150 158 180 L172 264 H68 Z', '{tint}') +
      stroke('M72 256 H168', '{light}', 5) +
      stroke('M120 160 V250', '{shade}', 3) +
      filled(star(100, 204, 9), '#fcbf49', 2) +
      filled(star(142, 232, 7), '#fcbf49', 2),
  },
};

// Hips as wide as the torso, narrowing to a leg each, with a gap between them.
const legs = (hem: number, outer: number) =>
  `M82 214 H158 V236 L${240 - outer} ${hem} H121 V248 H119 V${hem} H${outer} L82 236 Z`;

export const bottom: Record<string, Art> = {
  'bottom.trousers': { color: '#3c4c7a', front: filled(legs(284, 89), '{tint}') },
  'bottom.shorts': { color: '#f77f00', front: filled(legs(258, 86), '{tint}') },
  'bottom.skirt': {
    color: '#ff5fa2',
    front:
      filled('M84 214 H156 L174 258 Q120 270 66 258 Z', '{tint}') +
      stroke('M70 250 Q120 262 170 250', '{light}', 4),
  },
};

export const feet: Record<string, Art> = {
  'feet.sneakers': {
    color: '#f2f4fb',
    front:
      filled('M84 299 Q82 280 100 280 H114 Q120 282 120 299 Z', '{tint}') +
      filled('M120 299 Q120 282 126 280 H140 Q158 280 156 299 Z', '{tint}') +
      stroke('M88 293 H116', '{shade}', 4) +
      stroke('M124 293 H152', '{shade}', 4),
  },
  'feet.boots': {
    color: '#7b4a24',
    front:
      filled('M84 299 Q84 286 92 284 V264 H120 V299 Z', '{tint}') +
      filled('M120 299 V264 H148 V284 Q156 286 156 299 Z', '{tint}') +
      stroke('M94 270 H118', '{light}', 4) +
      stroke('M122 270 H146', '{light}', 4),
  },
};

export const waist: Record<string, Art> = {
  'waist.belt': {
    color: '#7b4a24',
    front:
      '<rect x="80" y="212" width="80" height="13" rx="4" fill="{tint}" stroke="{line}" stroke-width="4"/>' +
      '<rect x="110" y="208" width="20" height="21" rx="3" fill="#fcbf49" stroke="{line}" stroke-width="3"/>' +
      '<rect x="116" y="214" width="8" height="9" fill="{tint}"/>',
  },
  'waist.rope-belt': {
    color: '#d9b26f',
    front:
      limb('M100 222 L94 246', 5, '{tint}') +
      limb('M104 222 L110 248', 5, '{tint}') +
      limb('M83 217 Q120 226 157 217', 6, '{tint}') +
      '<circle cx="102" cy="221" r="7" fill="{tint}" stroke="{line}" stroke-width="3"/>',
  },
  'waist.hero-belt': {
    color: '#fcbf49',
    front:
      '<rect x="80" y="210" width="80" height="16" rx="4" fill="{tint}" stroke="{line}" stroke-width="4"/>' +
      '<circle cx="120" cy="218" r="14" fill="#d62828" stroke="{line}" stroke-width="4"/>' +
      filled(star(120, 218, 9), '{tint}', 2),
  },
};
