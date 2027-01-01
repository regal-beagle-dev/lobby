import type { Art } from '../item';
import { JOINTS, type Part, torso } from '../rig';
import { dot, filled, length, limb, mirrored, star, stroke, whole } from '../shapes';

const { shoulderL, elbowL, shoulderR, elbowR } = JOINTS;
type Pieces = NonNullable<Art['parts']>;

// Where a short sleeve ends, and where a long one does, on each arm.
const SHORT_L = { x: 76, y: 194 };
const SHORT_R = { x: 164, y: 194 };
const WRIST_L = { x: 66, y: 214 };
const WRIST_R = { x: 174, y: 214 };

const shortSleeves = (color: string): Pieces => ({
  'armL.upper': length(shoulderL, SHORT_L, 26, color),
  'armR.upper': length(shoulderR, SHORT_R, 26, color),
});
// A long sleeve is two lengths, so it bends at the elbow. `cuff` is the color of its end.
const longSleeves = (color: string, width = 26, cuff?: string): Pieces => ({
  'armL.upper': length(shoulderL, elbowL, width, color),
  'armL.lower': length(
    elbowL,
    WRIST_L,
    width,
    color,
    'round',
    cuff ? limb('M68 208 L66 214', width, cuff) : '',
  ),
  'armR.upper': length(shoulderR, elbowR, width, color),
  'armR.lower': length(
    elbowR,
    WRIST_R,
    width,
    color,
    'round',
    cuff ? limb('M172 208 L174 214', width, cuff) : '',
  ),
});
// The body of a T-shirt. Its sleeves are separate, since they move with the arms.
const tee = filled(torso(224), '{tint}');
// The back of a collar, and the seam across the shoulders of a shirt.
const collarBack = (color: string) =>
  filled('M103 151 Q120 160 137 151 L134 158 Q120 166 106 158 Z', color, 3);
const yoke = stroke('M86 172 Q120 182 154 172', '{shade}', 3);
const band = (y: number) => `<rect x="84" y="${y}" width="72" height="8" fill="{light}"/>`;
const neckline = (color: string) => stroke('M106 153 Q120 165 134 153', color, 4);
// The shoulders of a shirt in another color, inside its outline, each with a seam.
const shouldersIn = (color: string) =>
  `<path d="M108 152 Q84 153 84 180 V190 Z M132 152 Q156 153 156 180 V190 Z" fill="${color}"/>` +
  stroke('M108 152 L84 190 M132 152 L156 190', '{shade}', 2.5);
// A collar's two points, either side of the neck.
const collar = (color: string) =>
  filled('M104 151 L120 168 L106 175 L97 160 Z', color, 3) +
  filled('M136 151 L120 168 L134 175 L143 160 Z', color, 3);
const buttons = (...down: number[]) => down.map((y) => dot(120, y, 2.4, '{shade}')).join('');
const line = (d: string, color: string, width: number) => stroke(d, color, width);
// A catcher's gear is the same dark gray on every team, with lighter padding.
const GEAR = '#3a4152';
const PADDING = '#5b6478';

// The top of a dress or a robe, from the shoulders down to the waist, where it is this wide.
// It has no line along the bottom, where its skirt hangs from under it.
const bodice = (left: number, right: number) =>
  `<path d="M82 180 Q82 150 110 150 H130 Q158 150 158 180 L${right} 218 H${left} Z" fill="{tint}"/>` +
  stroke(`M${left} 218 L82 180 Q82 150 110 150 H130 Q158 150 158 180 L${right} 218`, '{line}', 4);

export const top: Record<string, Art> = {
  'top.tee': { color: '#3a86ff', front: tee, parts: shortSleeves('{tint}') },
  'top.stripes': {
    color: '#d62828',
    front: tee + band(180) + band(196) + band(212),
    parts: shortSleeves('{tint}'),
  },
  'top.hoodie': {
    rear:
      filled(torso(226), '{tint}') +
      filled('M98 152 Q120 150 142 152 Q146 176 120 184 Q94 176 98 152 Z', '{shade}', 3),
    color: '#2a9d8f',
    front:
      filled(torso(226), '{tint}') +
      filled('M100 200 H140 L146 224 H94 Z', '{shade}', 3) +
      stroke('M111 160 V182', '#f2f4fb', 3) +
      stroke('M129 160 V182', '#f2f4fb', 3),
    parts: longSleeves('{tint}'),
  },
  'top.star-tee': {
    rear: tee,
    color: '#fcbf49',
    front: tee + filled(star(120, 192, 17), '#f2f4fb', 3),
    parts: shortSleeves('{tint}'),
  },
  'top.sweater': {
    color: '#c0392b',
    front:
      filled(torso(226), '{tint}') +
      '<rect x="84" y="214" width="72" height="9" fill="{shade}"/>' +
      stroke('M100 156 Q120 172 140 156', '{shade}', 6) +
      stroke('M96 186 L104 194 L112 186 L120 194 L128 186 L136 194 L144 186', '{light}', 4),
    parts: longSleeves('{tint}'),
  },
  'top.dress': {
    color: '#3a86ff',
    front: bodice(73, 167) + stroke('M84 208 H156', '{shade}', 5),
    skirt:
      filled('M72 212 H168 L178 256 Q120 270 62 256 Z', '{tint}') +
      stroke('M68 248 Q120 260 172 248', '{light}', 4),
    parts: shortSleeves('{tint}'),
  },
  'top.wizard-robe': {
    rear: bodice(76, 164) + filled(star(120, 196, 12), '#fcbf49', 2),
    skirtRear:
      filled('M75 212 H165 L172 264 H68 Z', '{tint}') + stroke('M72 256 H168', '{light}', 5),
    color: '#6a3fa0',
    front:
      bodice(76, 164) +
      stroke('M120 160 V216', '{shade}', 3) +
      filled(star(100, 198, 9), '#fcbf49', 2),
    skirt:
      filled('M75 212 H165 L172 264 H68 Z', '{tint}') +
      stroke('M72 256 H168', '{light}', 5) +
      stroke('M120 214 V250', '{shade}', 3) +
      filled(star(142, 236, 7), '#fcbf49', 2),
    parts: longSleeves('{tint}', 30),
  },
  'top.long-tee': {
    rear: filled(torso(224), '{tint}'),
    color: '#37b877',
    front: filled(torso(224), '{tint}') + neckline('{shade}'),
    parts: longSleeves('{tint}', 26, '{shade}'),
  },
  // Cut away under the arms, with a strap over each shoulder. The arms are bare.
  'top.tank': {
    rear:
      filled(
        'M82 190 Q92 180 96 152 H108 Q120 160 132 152 H144 Q148 180 158 190 V224 H82 Z',
        '{tint}',
      ) + line('M86 214 H154', '{shade}', 3),
    color: '#fcbf49',
    front:
      filled(
        'M82 190 Q92 180 96 152 H108 Q120 172 132 152 H144 Q148 180 158 190 V224 H82 Z',
        '{tint}',
      ) + line('M86 214 H154', '{shade}', 3),
  },
  'top.polo': {
    rear: tee + collarBack('{light}'),
    color: '#3a86ff',
    front:
      tee +
      line('M120 168 V190', '{shade}', 3) +
      dot(120, 178, 2.4, '#f2f4fb') +
      dot(120, 187, 2.4, '#f2f4fb') +
      collar('{light}'),
    parts: shortSleeves('{tint}'),
  },
  // A white body with colored sleeves, joined along a seam from the collar to under the arm.
  'top.raglan': {
    rear: filled(torso(224), '#f2f4fb') + shouldersIn('{tint}'),
    color: '#3a86ff',
    front: filled(torso(224), '#f2f4fb') + shouldersIn('{tint}') + neckline('{tint}'),
    parts: longSleeves('{tint}'),
  },
  'top.button-shirt': {
    rear: filled(torso(226), '{tint}') + yoke + collarBack('{tint}'),
    color: '#f2f4fb',
    front:
      filled(torso(226), '{tint}') +
      line('M120 168 V224', '{shade}', 3) +
      buttons(180, 194, 208, 220) +
      filled('M130 184 H146 V198 Q138 202 130 198 Z', '{tint}', 3) +
      collar('{tint}'),
    parts: longSleeves('{tint}', 26, '{shade}'),
  },
  'top.flannel': {
    rear:
      filled(torso(226), '{tint}') +
      line('M84 178 H156 M84 202 H156', '{shade}', 7) +
      line('M100 158 V224 M140 158 V224', '{shade}', 7) +
      line('M84 190 H156 M84 214 H156 M120 168 V224', '{light}', 2) +
      collarBack('{tint}'),
    color: '#d62828',
    front:
      filled(torso(226), '{tint}') +
      line('M84 178 H156 M84 202 H156', '{shade}', 7) +
      line('M100 158 V224 M140 158 V224', '{shade}', 7) +
      line('M84 190 H156 M84 214 H156 M120 168 V224', '{light}', 2) +
      collar('{tint}'),
    parts: longSleeves('{tint}', 26, '{shade}'),
  },
  // A catcher's chest protector, on over a shirt in the team's color. From behind it is
  // only its straps, with the wearer's number under them.
  'top.chest-protector': {
    color: '#2a6f97',
    front:
      tee +
      neckline('#f2f4fb') +
      filled('M94 160 Q120 172 146 160 L154 210 Q120 226 86 210 Z', GEAR) +
      line('M92 178 Q120 190 148 178 M89 194 Q120 207 151 194', PADDING, 3.5) +
      line('M120 170 V220', PADDING, 3),
    rear:
      tee +
      '<g transform="translate(120 194) scale(1.15)">{number}</g>' +
      line('M96 154 L120 174 L144 154 M120 174 V180', '{line}', 9) +
      line('M96 154 L120 174 L144 154 M120 174 V180', GEAR, 5) +
      '<rect x="84" y="210" width="72" height="9" fill="' +
      GEAR +
      '"/>',
    parts: shortSleeves('{tint}'),
  },
  // A jersey has its wearer's number on it: on the chest, and bigger on the back.
  'top.jersey': {
    color: '#d62828',
    front:
      tee +
      '<rect x="84" y="214" width="72" height="8" fill="{shade}"/>' +
      '<g transform="translate(121 193)">{number}</g>' +
      neckline('#f2f4fb'),
    rear:
      tee +
      '<rect x="84" y="214" width="72" height="8" fill="{shade}"/>' +
      '<g transform="translate(120 189) scale(1.3)">{number}</g>',
    parts: shortSleeves('{tint}'),
  },
  'top.zip-jacket': {
    rear:
      filled(torso(228), '{tint}') +
      '<rect x="84" y="218" width="72" height="8" fill="{shade}"/>' +
      yoke +
      collarBack('{shade}'),
    color: '#3c4c7a',
    front:
      filled(torso(228), '{tint}') +
      '<rect x="84" y="218" width="72" height="8" fill="{shade}"/>' +
      line('M94 200 L104 212 M146 200 L136 212', '{shade}', 4) +
      line('M120 160 V226', '#c9ced8', 4) +
      dot(120, 170, 3.4, '#f2f4fb') +
      collar('{shade}'),
    parts: longSleeves('{tint}', 28, '{shade}'),
  },
  'top.vest': {
    rear:
      filled(torso(226), '{tint}') +
      line('M84 176 H156 M84 192 H156 M84 208 H156', '{shade}', 3) +
      line('M88 160 Q84 176 84 190 M152 160 Q156 176 156 190', '{shade}', 4),
    color: '#f77f00',
    front:
      filled(torso(226), '{tint}') +
      line('M84 176 H156 M84 192 H156 M84 208 H156', '{shade}', 3) +
      line('M120 156 V224', '#c9ced8', 4) +
      line('M88 160 Q84 176 84 190 M152 160 Q156 176 156 190', '{shade}', 4),
    parts: longSleeves('#f2f4fb'),
  },
};

// The seat of a pair of trousers or shorts, down to where the legs part. It has no line along
// the bottom, where the legs come out of it, and its sides turn in to meet legs this wide.
const seat = (width = 30) => {
  const left = 104 - width / 2;
  const right = 240 - left;
  return (
    `<path d="M82 214 H158 V234 Q158 246 ${right} 248 H${left} Q82 246 82 234 Z" fill="{tint}"/>` +
    stroke(`M${left} 248 Q82 246 82 234 V214 H158 V234 Q158 246 ${right} 248`, '{line}', 4)
  );
};

// What is drawn on one trouser leg: `x` is the middle of the leg, and it runs from `from`
// down to `to`.
type OnALeg = (x: number, from: number, to: number) => string;

/**
 * The legs of a pair of trousers or shorts, down to a hem. A leg that goes past the knee is
 * two lengths, so it bends there. One that stops short of it is all on the thigh.
 */
function trouserLegs(hem: number, width = 30, more: OnALeg = () => ''): Pieces {
  const KNEE = 258;
  const leg = (x: number, upper: Part, lower: Part): Pieces =>
    hem <= KNEE
      ? {
          [upper]: length({ x, y: 236 }, { x, y: hem }, width, '{tint}', 'flat', more(x, 236, hem)),
        }
      : {
          [upper]: length(
            { x, y: 236 },
            { x, y: KNEE },
            width,
            '{tint}',
            'round',
            more(x, 236, KNEE),
          ),
          [lower]: length(
            { x, y: KNEE },
            { x, y: hem },
            width,
            '{tint}',
            'flat',
            more(x, KNEE, hem),
          ),
        };
  return { ...leg(106, 'legL.upper', 'legL.lower'), ...leg(134, 'legR.upper', 'legR.lower') };
}

// Which way is out, for a leg: left of the left one, right of the right one.
const out = (x: number) => (x < 120 ? -1 : 1);
const crease: OnALeg = (x, from, to) => line(`M${x} ${from + 4} V${to}`, '{shade}', 2.5);
// Stitching, the way jeans have it down the outside of each leg, and a turn-up at the hem.
const denim: OnALeg = (x, from, to) =>
  `<path d="M${x + out(x) * 10} ${from + 4} V${to - 8}" fill="none" stroke="#fcbf49" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round"/>` +
  (to > 270 ? `<rect x="${x - 15}" y="${to - 9}" width="30" height="9" fill="{light}"/>` : '');
// A white stripe down the outside, and a gathered cuff at the ankle.
const jogger: OnALeg = (x, from, to) =>
  line(`M${x + out(x) * 11} ${from + 2} V${to > 270 ? to - 8 : to}`, '#f2f4fb', 3) +
  (to > 270
    ? `<rect x="${x - 14}" y="${to - 8}" width="28" height="10" rx="3" fill="{shade}" stroke="{line}" stroke-width="3"/>`
    : '');
// A light edge along the hem.
const piped: OnALeg = (x, _from, to) => line(`M${x - 13} ${to - 3} H${x + 13}`, '{light}', 3);
const pocket: OnALeg = (x, from, to) =>
  to - from > 20
    ? `<rect x="${x + out(x) * 4 - 7}" y="${from + 14}" width="14" height="9" fill="{shade}" stroke="{line}" stroke-width="3"/>`
    : '';

export const bottom: Record<string, Art> = {
  'bottom.trousers': { color: '#3c4c7a', front: seat(), parts: trouserLegs(284) },
  'bottom.slacks': { color: '#495057', front: seat(), parts: trouserLegs(286, 30, crease) },
  'bottom.jeans': {
    rear:
      seat() +
      '<path d="M92 224 H110 V238 L101 243 L92 238 Z M130 224 H148 V238 L139 243 L130 238 Z" fill="{shade}" stroke="#fcbf49" stroke-width="1.5" stroke-dasharray="3 3"/>',
    color: '#3b6fb6',
    front: seat(),
    parts: trouserLegs(284, 30, denim),
  },
  'bottom.joggers': {
    rear: seat(),
    color: '#6c757d',
    front: seat() + line('M114 226 V240 M126 226 V240', '#f2f4fb', 2.5),
    parts: trouserLegs(282, 30, jogger),
  },
  'bottom.leggings': { color: '#20222e', front: seat(26), parts: trouserLegs(284, 26) },
  'bottom.short-shorts': {
    color: '#ff5fa2',
    front: seat(34),
    parts: trouserLegs(252, 34, piped),
  },
  'bottom.shorts': { color: '#f77f00', front: seat(34), parts: trouserLegs(258, 34) },
  'bottom.long-shorts': { color: '#37b877', front: seat(32), parts: trouserLegs(268, 32, pocket) },
  'bottom.long-skirt': {
    sways: true,
    color: '#2a9d8f',
    front:
      filled('M84 214 H156 L170 282 Q120 292 70 282 Z', '{tint}') +
      stroke('M74 272 Q120 282 166 272', '{light}', 4),
  },
  'bottom.tutu': {
    sways: true,
    color: '#ff5fa2',
    front:
      filled(
        'M84 214 H156 L186 246 Q176 262 162 250 Q150 266 136 252 Q120 268 104 252 Q90 266 78 250 Q64 262 54 246 Z',
        '{light}',
      ) + filled('M84 212 H156 L168 232 Q120 244 72 232 Z', '{tint}'),
  },
  'bottom.skirt': {
    sways: true,
    color: '#ff5fa2',
    front:
      filled('M84 214 H156 L174 258 Q120 270 66 258 Z', '{tint}') +
      stroke('M70 250 Q120 262 170 250', '{light}', 4),
  },
};

// A pair of shoes, from the drawing of the left one. Each goes on the end of its own leg.
const pair = (left: string): Pieces => ({
  'legL.lower': whole(left),
  'legR.lower': whole(mirrored(left)),
});

export const feet: Record<string, Art> = {
  'feet.sneakers': {
    color: '#f2f4fb',
    front: '',
    parts: pair(
      filled('M84 299 Q82 280 100 280 H114 Q120 282 120 299 Z', '{tint}') +
        stroke('M88 293 H116', '{shade}', 4),
    ),
  },
  'feet.sandals': {
    color: '#7b4a24',
    front: '',
    parts: pair(
      stroke('M86 297 H119', '{tint}', 6) + stroke('M92 288 Q102 280 112 288', '{tint}', 5),
    ),
  },
  'feet.boots': {
    color: '#7b4a24',
    front: '',
    parts: pair(
      filled('M84 299 Q84 286 92 284 V264 H120 V299 Z', '{tint}') +
        stroke('M94 270 H118', '{light}', 4),
    ),
  },
  // Rain boots and tall boots go on over the trousers, so they are drawn after them.
  'feet.rain-boots': {
    color: '#fcbf49',
    front: '',
    overTrousers: true,
    parts: pair(
      filled('M82 299 Q82 286 90 284 V262 H120 V299 Z', '{tint}') +
        stroke('M92 268 H118', '{shade}', 5),
    ),
  },
  'feet.tall-boots': {
    color: '#7b4a24',
    front: '',
    overTrousers: true,
    parts: pair(
      filled('M82 299 Q82 286 89 284 V256 H120 V299 Z', '{tint}') +
        '<rect x="91" y="258" width="27" height="8" fill="{light}"/>' +
        line('M84 292 H118', '{shade}', 4),
    ),
  },
  // A catcher's shin guards, on over the trousers, with a cap for the knee, and sneakers
  // under them.
  'feet.shin-guards': {
    color: '#f2f4fb',
    front: '',
    overTrousers: true,
    parts: pair(
      filled('M84 299 Q82 280 100 280 H114 Q120 282 120 299 Z', '{tint}') +
        stroke('M88 293 H116', '{shade}', 4) +
        filled('M94 258 H118 L116 284 Q106 289 96 284 Z', GEAR) +
        line('M97 268 H115 M98 277 H114', PADDING, 3) +
        filled('M92 258 Q106 244 120 258 Q106 266 92 258 Z', GEAR),
    ),
  },
  // Canvas shoes that come up over the ankle, with a white toe and laces.
  'feet.high-tops': {
    color: '#d62828',
    front: '',
    parts: pair(
      filled('M84 299 Q82 284 91 281 V264 H120 V299 Z', '{tint}') +
        filled('M84 299 Q82 286 92 283 H103 V299 Z', '#f2f4fb', 3) +
        line('M103 270 H116 M103 277 H116', '#f2f4fb', 3) +
        line('M86 297 H118', '#f2f4fb', 3),
    ),
  },
};

export const waist: Record<string, Art> = {
  'waist.belt': {
    rear: '<rect x="80" y="212" width="80" height="13" rx="4" fill="{tint}" stroke="{line}" stroke-width="4"/>',
    color: '#7b4a24',
    front:
      '<rect x="80" y="212" width="80" height="13" rx="4" fill="{tint}" stroke="{line}" stroke-width="4"/>' +
      '<rect x="110" y="208" width="20" height="21" rx="3" fill="#fcbf49" stroke="{line}" stroke-width="3"/>' +
      '<rect x="116" y="214" width="8" height="9" fill="{tint}"/>',
  },
  'waist.rope-belt': {
    rear: limb('M83 217 Q120 226 157 217', 6, '{tint}'),
    color: '#d9b26f',
    front:
      limb('M100 222 L94 246', 5, '{tint}') +
      limb('M104 222 L110 248', 5, '{tint}') +
      limb('M83 217 Q120 226 157 217', 6, '{tint}') +
      '<circle cx="102" cy="221" r="7" fill="{tint}" stroke="{line}" stroke-width="3"/>',
  },
  'waist.hero-belt': {
    rear: '<rect x="80" y="210" width="80" height="16" rx="4" fill="{tint}" stroke="{line}" stroke-width="4"/>',
    color: '#fcbf49',
    front:
      '<rect x="80" y="210" width="80" height="16" rx="4" fill="{tint}" stroke="{line}" stroke-width="4"/>' +
      '<circle cx="120" cy="218" r="14" fill="#d62828" stroke="{line}" stroke-width="4"/>' +
      filled(star(120, 218, 9), '{tint}', 2),
  },
};
