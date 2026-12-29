import type { Art } from '../item';
import { torso } from '../rig';
import { dot, filled, limb, star, stroke } from '../shapes';

const shortSleeves = (color: string) =>
  limb('M86 172 L76 194', 26, color) + limb('M154 172 L164 194', 26, color);
const longSleeves = (color: string, width = 26) =>
  limb('M86 172 L66 214', width, color) + limb('M154 172 L174 214', width, color);
const tee = shortSleeves('{tint}') + filled(torso(224), '{tint}');
const band = (y: number) => `<rect x="84" y="${y}" width="72" height="8" fill="{light}"/>`;
// The end of each long sleeve, in another color.
const cuffs = (color: string, width = 26) =>
  limb('M68 208 L66 214', width, color) + limb('M172 208 L174 214', width, color);
const neckline = (color: string) => stroke('M106 153 Q120 165 134 153', color, 4);
// A collar's two points, either side of the neck.
const collar = (color: string) =>
  filled('M104 151 L120 168 L106 175 L97 160 Z', color, 3) +
  filled('M136 151 L120 168 L134 175 L143 160 Z', color, 3);
const buttons = (...down: number[]) => down.map((y) => dot(120, y, 2.4, '{shade}')).join('');
const line = (d: string, color: string, width: number) => stroke(d, color, width);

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
  'top.star-tee': {
    color: '#fcbf49',
    front: tee + filled(star(120, 192, 17), '#f2f4fb', 3),
  },
  'top.sweater': {
    color: '#c0392b',
    front:
      longSleeves('{tint}') +
      filled(torso(226), '{tint}') +
      '<rect x="84" y="214" width="72" height="9" fill="{shade}"/>' +
      stroke('M100 156 Q120 172 140 156', '{shade}', 6) +
      stroke('M96 186 L104 194 L112 186 L120 194 L128 186 L136 194 L144 186', '{light}', 4),
  },
  'top.dress': {
    color: '#3a86ff',
    front:
      shortSleeves('{tint}') +
      filled('M82 180 Q82 150 110 150 H130 Q158 150 158 180 L178 256 Q120 270 62 256 Z', '{tint}') +
      stroke('M84 208 H156', '{shade}', 5) +
      stroke('M68 248 Q120 260 172 248', '{light}', 4),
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
  'top.long-tee': {
    color: '#37b877',
    front:
      longSleeves('{tint}') + cuffs('{shade}') + filled(torso(224), '{tint}') + neckline('{shade}'),
  },
  'top.tank': {
    color: '#fcbf49',
    front:
      filled('M94 184 Q94 158 108 152 Q120 168 132 152 Q146 158 146 184 V224 H94 Z', '{tint}') +
      line('M98 214 H142', '{shade}', 3),
  },
  'top.polo': {
    color: '#3a86ff',
    front:
      tee +
      line('M120 168 V190', '{shade}', 3) +
      dot(120, 178, 2.4, '#f2f4fb') +
      dot(120, 187, 2.4, '#f2f4fb') +
      collar('{light}'),
  },
  'top.raglan': {
    color: '#3a86ff',
    front:
      longSleeves('{tint}') +
      filled(torso(224), '#f2f4fb') +
      filled('M84 178 Q84 152 110 150 L98 184 Z', '{tint}', 3) +
      filled('M156 178 Q156 152 130 150 L142 184 Z', '{tint}', 3) +
      neckline('{tint}'),
  },
  'top.button-shirt': {
    color: '#f2f4fb',
    front:
      longSleeves('{tint}') +
      cuffs('{shade}') +
      filled(torso(226), '{tint}') +
      line('M120 168 V224', '{shade}', 3) +
      buttons(180, 194, 208, 220) +
      filled('M130 184 H146 V198 Q138 202 130 198 Z', '{tint}', 3) +
      collar('{tint}'),
  },
  'top.flannel': {
    color: '#d62828',
    front:
      longSleeves('{tint}') +
      cuffs('{shade}') +
      filled(torso(226), '{tint}') +
      line('M84 178 H156 M84 202 H156', '{shade}', 7) +
      line('M100 158 V224 M140 158 V224', '{shade}', 7) +
      line('M84 190 H156 M84 214 H156 M120 168 V224', '{light}', 2) +
      collar('{tint}'),
  },
  'top.jersey': {
    color: '#d62828',
    front:
      tee +
      '<rect x="84" y="214" width="72" height="8" fill="{shade}"/>' +
      line('M111 178 H131 L119 208', '#f2f4fb', 7) +
      neckline('#f2f4fb'),
  },
  'top.zip-jacket': {
    color: '#3c4c7a',
    front:
      longSleeves('{tint}', 28) +
      cuffs('{shade}', 28) +
      filled(torso(228), '{tint}') +
      '<rect x="84" y="218" width="72" height="8" fill="{shade}"/>' +
      line('M94 200 L104 212 M146 200 L136 212', '{shade}', 4) +
      line('M120 160 V226', '#c9ced8', 4) +
      dot(120, 170, 3.4, '#f2f4fb') +
      collar('{shade}'),
  },
  'top.vest': {
    color: '#f77f00',
    front:
      longSleeves('#f2f4fb') +
      filled(torso(226), '{tint}') +
      line('M84 176 H156 M84 192 H156 M84 208 H156', '{shade}', 3) +
      line('M120 156 V224', '#c9ced8', 4) +
      line('M88 160 Q84 176 84 190 M152 160 Q156 176 156 190', '{shade}', 4),
  },
};

// Hips as wide as the torso, narrowing to a leg each, with a gap between them.
const legs = (hem: number, outer: number) =>
  `M82 214 H158 V236 L${240 - outer} ${hem} H121 V248 H119 V${hem} H${outer} L82 236 Z`;

// A turn-up at the bottom of each trouser leg.
const turnUps = (y: number, color: string) =>
  `<rect x="89" y="${y}" width="30" height="8" fill="${color}"/><rect x="121" y="${y}" width="30" height="8" fill="${color}"/>`;
// Stitching, the way jeans have it down the outside of each leg.
const stitched = (d: string) =>
  `<path d="${d}" fill="none" stroke="#fcbf49" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round"/>`;

export const bottom: Record<string, Art> = {
  'bottom.trousers': {
    color: '#3c4c7a',
    front:
      filled(legs(284, 89), '{tint}') +
      line('M92 232 Q98 240 106 240 M148 232 Q142 240 134 240', '{shade}', 3),
  },
  'bottom.slacks': {
    color: '#495057',
    front:
      filled(legs(286, 88), '{tint}') +
      line('M104 238 V284 M136 238 V284', '{shade}', 2.5) +
      line('M90 230 L96 240 M150 230 L144 240', '{shade}', 3),
  },
  'bottom.jeans': {
    color: '#3b6fb6',
    front:
      filled(legs(284, 89), '{tint}') +
      turnUps(274, '{light}') +
      stitched('M94 238 V272 M146 238 V272') +
      stitched('M92 230 Q98 238 106 238 M148 230 Q142 238 134 238'),
  },
  'bottom.joggers': {
    color: '#6c757d',
    front:
      filled(legs(280, 87), '{tint}') +
      filled('M91 274 H118 V286 H91 Z', '{shade}', 3) +
      filled('M122 274 H149 V286 H122 Z', '{shade}', 3) +
      line('M89 238 L92 272 M151 238 L148 272', '#f2f4fb', 3) +
      line('M114 226 V238 M126 226 V238', '#f2f4fb', 2.5),
  },
  'bottom.leggings': {
    color: '#20222e',
    front:
      limb('M106 238 V284', 26, '{tint}') +
      limb('M134 238 V284', 26, '{tint}') +
      filled('M82 214 H158 V234 Q158 248 146 248 H94 Q82 248 82 234 Z', '{tint}') +
      line('M120 236 V248', '{shade}', 3),
  },
  'bottom.short-shorts': {
    color: '#ff5fa2',
    front: filled(legs(248, 84), '{tint}') + line('M84 242 H156', '{light}', 3),
  },
  'bottom.shorts': { color: '#f77f00', front: filled(legs(258, 86), '{tint}') },
  'bottom.long-shorts': {
    color: '#37b877',
    front:
      filled(legs(270, 87), '{tint}') +
      filled('M88 246 H102 V260 H88 Z', '{shade}', 3) +
      filled('M138 246 H152 V260 H138 Z', '{shade}', 3),
  },
  'bottom.long-skirt': {
    color: '#2a9d8f',
    front:
      filled('M84 214 H156 L170 282 Q120 292 70 282 Z', '{tint}') +
      stroke('M74 272 Q120 282 166 272', '{light}', 4),
  },
  'bottom.tutu': {
    color: '#ff5fa2',
    front:
      filled(
        'M84 214 H156 L186 246 Q176 262 162 250 Q150 266 136 252 Q120 268 104 252 Q90 266 78 250 Q64 262 54 246 Z',
        '{light}',
      ) + filled('M84 212 H156 L168 232 Q120 244 72 232 Z', '{tint}'),
  },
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
  'feet.sandals': {
    color: '#7b4a24',
    front:
      stroke('M86 297 H119', '{tint}', 6) +
      stroke('M121 297 H154', '{tint}', 6) +
      stroke('M92 288 Q102 280 112 288', '{tint}', 5) +
      stroke('M128 288 Q138 280 148 288', '{tint}', 5),
  },
  // Rain boots and tall boots go on over the trousers, so their legs are drawn after them.
  'feet.rain-boots': {
    color: '#fcbf49',
    front: '',
    over:
      filled('M82 299 Q82 286 90 284 V250 H120 V299 Z', '{tint}') +
      filled('M120 299 V250 H150 V284 Q158 286 158 299 Z', '{tint}') +
      stroke('M92 256 H118', '{shade}', 5) +
      stroke('M122 256 H148', '{shade}', 5),
  },
  'feet.tall-boots': {
    color: '#7b4a24',
    front: '',
    over:
      filled('M82 299 Q82 286 89 284 V244 H120 V299 Z', '{tint}') +
      filled('M120 299 V244 H151 V284 Q158 286 158 299 Z', '{tint}') +
      '<rect x="91" y="246" width="27" height="9" fill="{light}"/>' +
      '<rect x="122" y="246" width="27" height="9" fill="{light}"/>' +
      line('M84 292 H118 M122 292 H156', '{shade}', 4),
  },
  // Canvas shoes that come up over the ankle, with a white toe and laces.
  'feet.high-tops': {
    color: '#d62828',
    front:
      filled('M84 299 Q82 284 91 281 V262 H120 V299 Z', '{tint}') +
      filled('M156 299 Q158 284 149 281 V262 H120 V299 Z', '{tint}') +
      filled('M84 299 Q82 286 92 283 H103 V299 Z', '#f2f4fb', 3) +
      filled('M156 299 Q158 286 148 283 H137 V299 Z', '#f2f4fb', 3) +
      line('M103 268 H116 M103 276 H116 M124 268 H137 M124 276 H137', '#f2f4fb', 3) +
      line('M86 297 H118 M122 297 H154', '#f2f4fb', 3),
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
