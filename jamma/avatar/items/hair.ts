import type { Art } from '../item';
import { circle, filled, limb, stroke } from '../shapes';

const BROWN = '#4a2f1b';

// The hair that sits on top of the head, with a fringe swept to one side.
const swept =
  'M58 104 C50 56 86 32 120 32 C154 32 190 56 182 104 C176 88 168 78 152 70 C132 82 96 84 74 72 C66 80 60 92 58 104 Z';
const parted =
  'M58 104 C50 56 86 32 120 32 C154 32 190 56 182 104 C178 84 160 64 120 58 C80 64 62 84 58 104 Z';

// Long hair from behind: down over the shoulders, and no wider than the head.
const hanging = (ends: string) =>
  filled(
    `M57 104 C51 58 86 34 120 34 C154 34 189 58 183 104 L186 176 ${ends} L54 176 Z`,
    '{tint}',
  ) + stroke('M96 60 Q90 120 96 178 M144 60 Q150 120 144 178', '{shade}', 3);

const MOHAWK =
  'M100 70 L96 36 L108 44 L112 12 L122 34 L132 10 L136 42 L148 34 L142 70 Q120 60 100 70 Z';

// Curls, as a row of round ones. Each is `x`, `y` and how big.
const curls = (spots: readonly (readonly [number, number, number])[]) =>
  spots.map(([x, y, r]) => circle(x, y, r, '{tint}')).join('');
// The hair in among the curls, with no line round it.
const UNDER_THE_CURLS = '<ellipse cx="120" cy="60" rx="54" ry="26" fill="{tint}"/>';
const CURLY_TOP =
  curls([
    [64, 80, 21],
    [176, 80, 21],
    [74, 54, 22],
    [166, 54, 22],
    [96, 38, 22],
    [144, 38, 22],
    [120, 32, 22],
  ]) + UNDER_THE_CURLS;
// Curls pulled back: the same on top, and close to the head at the sides.
const CURLS_PULLED_BACK =
  curls([
    [62, 80, 15],
    [178, 80, 15],
    [74, 56, 20],
    [166, 56, 20],
    [96, 40, 21],
    [144, 40, 21],
    [120, 34, 21],
  ]) + UNDER_THE_CURLS;
// Ringlets down each side of the face to the shoulders, and the hair between them.
const RINGLETS = [
  [55, 108, 17],
  [51, 133, 17],
  [54, 158, 16],
  [61, 180, 14],
] as const;
// The curls at the ends of hair that is straight the rest of the way, on one side.
const CURLED_ENDS = [
  [52, 156, 14],
  [66, 166, 13],
  [84, 170, 12],
] as const;
const LONG_CURLS =
  filled('M68 70 H172 V184 Q120 194 68 184 Z', '{tint}') +
  curls(RINGLETS) +
  curls(RINGLETS.map(([x, y, r]) => [240 - x, y, r] as const));

export const hair: Record<string, Art> = {
  'hair.short': { color: BROWN, front: filled(swept, '{tint}') },
  'hair.spiky': {
    color: BROWN,
    front: filled(
      'M58 104 C54 84 56 68 62 58 L54 34 L80 44 L88 16 L108 36 L124 8 L138 36 L160 18 L164 44 L190 36 L178 60 C184 70 186 86 182 104 C176 90 170 82 158 76 L146 88 L134 74 L120 88 L106 74 L94 88 L82 76 C70 82 62 92 58 104 Z',
      '{tint}',
    ),
  },
  'hair.thick': {
    color: BROWN,
    front:
      filled(
        'M52 112 C36 50 82 14 122 14 C164 14 204 50 188 112 C184 96 176 84 162 76 C150 92 126 96 100 86 C88 82 78 76 70 78 C62 88 56 100 52 112 Z',
        '{tint}',
      ) +
      stroke('M92 34 Q108 52 100 80', '{shade}', 4) +
      stroke('M124 24 Q138 48 128 86', '{shade}', 4) +
      stroke('M154 32 Q166 52 160 74', '{shade}', 4),
  },
  'hair.shaggy': {
    color: BROWN,
    back: filled(
      'M48 100 C40 40 90 22 120 22 C150 22 200 40 192 100 L200 150 L187 166 L177 152 L166 170 L156 154 H84 L74 170 L63 152 L53 166 L40 150 Z',
      '{tint}',
    ),
    front: filled(
      'M54 110 C46 56 86 28 120 28 C154 28 194 56 186 110 L177 92 L167 102 L156 78 L142 94 L128 74 L112 94 L98 76 L86 96 L76 82 L64 100 Z',
      '{tint}',
    ),
  },
  'hair.curly': { color: BROWN, front: CURLY_TOP },
  // Neat curls on top, and ringlets down to the shoulders. From behind it is all curls.
  'hair.curly-long': {
    color: BROWN,
    back: LONG_CURLS,
    front: CURLS_PULLED_BACK,
    rear:
      filled(
        'M57 104 C51 58 86 34 120 34 C154 34 189 58 183 104 L184 170 Q120 190 56 170 Z',
        '{tint}',
      ) +
      curls(RINGLETS) +
      curls(RINGLETS.map(([x, y, r]) => [240 - x, y, r] as const)) +
      curls([
        [88, 186, 15],
        [120, 190, 15],
        [152, 186, 15],
      ]) +
      CURLS_PULLED_BACK +
      stroke(
        'M96 96 q10 8 0 18 M140 84 q-10 8 0 18 M120 128 q10 8 0 18 M84 150 q10 8 0 16 M156 146 q-10 8 0 16',
        '{shade}',
        3,
      ),
  },
  // Straight from a parting down to the shoulders, where it turns up into curls.
  'hair.curly-ends': {
    color: BROWN,
    back:
      filled('M48 98 C42 40 92 26 120 26 C148 26 198 40 192 98 V152 H48 Z', '{tint}') +
      curls(CURLED_ENDS) +
      curls(CURLED_ENDS.map(([x, y, r]) => [240 - x, y, r] as const)),
    front: filled(parted, '{tint}'),
    rear:
      filled('M57 104 C51 58 86 34 120 34 C154 34 189 58 183 104 L188 150 H52 Z', '{tint}') +
      stroke('M96 62 Q91 106 95 148 M144 62 Q149 106 145 148', '{shade}', 3) +
      curls([
        [58, 158, 14],
        [83, 164, 14],
        [108, 167, 14],
        [132, 167, 14],
        [157, 164, 14],
        [182, 158, 14],
      ]),
  },
  // Curls pulled back and tied, with the rest of them in a bunch behind.
  'hair.curly-ponytail': {
    color: BROWN,
    tied: true,
    back:
      curls([
        [194, 58, 16],
        [209, 78, 17],
        [215, 102, 16],
        [211, 124, 14],
        [204, 141, 11],
      ]) + circle(180, 50, 9, '#ff5fa2'),
    front: CURLS_PULLED_BACK,
  },
  'hair.long': {
    color: BROWN,
    rear: hanging('Q186 190 170 190 H70 Q54 190 54 176'),
    back: filled(
      'M50 96 C42 38 90 24 120 24 C150 24 198 38 190 96 L196 196 Q196 214 178 214 H62 Q44 214 44 196 Z',
      '{tint}',
    ),
    front: filled(parted, '{tint}'),
  },
  'hair.bob': {
    color: BROWN,
    back: filled(
      'M46 100 C40 40 92 26 120 26 C148 26 200 40 194 100 V146 Q194 166 176 166 H64 Q46 166 46 146 Z',
      '{tint}',
    ),
    front: filled('M56 100 C50 54 86 32 120 32 C154 32 190 54 184 100 L178 80 H62 Z', '{tint}'),
  },
  'hair.pigtails': {
    color: BROWN,
    back:
      circle(38, 122, 25, '{tint}') +
      circle(202, 122, 25, '{tint}') +
      circle(52, 98, 9, '#ff5fa2') +
      circle(188, 98, 9, '#ff5fa2'),
    front: filled(parted, '{tint}'),
  },
  'hair.buzz': {
    color: BROWN,
    front: filled(
      'M59 96 C54 54 90 36 120 36 C150 36 186 54 181 96 C172 72 150 60 120 60 C90 60 68 72 59 96 Z',
      '{tint}',
    ),
  },
  'hair.wavy': {
    color: BROWN,
    rear: hanging(
      'Q176 196 162 186 Q148 198 134 186 Q120 198 106 186 Q92 198 78 186 Q64 196 54 176',
    ),
    back: filled(
      'M48 96 C40 38 90 24 120 24 C150 24 200 38 192 96 C204 120 184 138 198 160 C206 180 186 196 194 218 Q160 232 150 214 H90 Q80 232 46 218 C54 196 34 180 42 160 C56 138 36 120 48 96 Z',
      '{tint}',
    ),
    front: filled(swept, '{tint}'),
  },
  'hair.ponytail': {
    color: BROWN,
    tied: true,
    back:
      filled(
        'M168 44 C206 36 232 70 222 112 C216 138 226 160 212 178 C204 150 190 128 184 96 Z',
        '{tint}',
      ) + circle(178, 52, 9, '#ff5fa2'),
    front: filled(swept, '{tint}'),
  },
  'hair.bun': {
    color: BROWN,
    front: circle(120, 24, 23, '{tint}') + filled(parted, '{tint}'),
  },
  'hair.afro': {
    color: BROWN,
    back: circle(120, 82, 88, '{tint}'),
    front: filled(
      'M58 104 C52 62 86 40 120 40 C154 40 188 62 182 104 C174 84 152 70 120 70 C88 70 66 84 58 104 Z',
      '{tint}',
    ),
  },
  'hair.braids': {
    color: BROWN,
    front:
      filled(parted, '{tint}') +
      [128, 150, 172, 194]
        .map((y) => circle(56, y, 12, '{tint}') + circle(184, y, 12, '{tint}'))
        .join('') +
      limb('M56 116 V124', 9, '{tint}') +
      limb('M184 116 V124', 9, '{tint}') +
      circle(56, 212, 7, '#ff5fa2', 3) +
      circle(184, 212, 7, '#ff5fa2', 3),
  },
  // From behind the crest runs on down the back of the head.
  'hair.mohawk': {
    color: '#37b877',
    bare: true,
    front: filled(MOHAWK, '{tint}'),
    rear:
      filled(MOHAWK, '{tint}') +
      filled('M104 64 Q120 56 136 64 L130 138 Q120 144 110 138 Z', '{tint}'),
  },
};
