import type { Art } from '../item';
import { circle, filled, limb } from '../shapes';

const BROWN = '#4a2f1b';

// The hair that sits on top of the head, with a fringe swept to one side.
const swept =
  'M58 104 C50 56 86 32 120 32 C154 32 190 56 182 104 C176 88 168 78 152 70 C132 82 96 84 74 72 C66 80 60 92 58 104 Z';
const parted =
  'M58 104 C50 56 86 32 120 32 C154 32 190 56 182 104 C178 84 160 64 120 58 C80 64 62 84 58 104 Z';

export const hair: Record<string, Art> = {
  'hair.short': { color: BROWN, front: filled(swept, '{tint}') },
  'hair.spiky': {
    color: BROWN,
    front: filled(
      'M58 104 C54 84 56 68 62 58 L54 34 L80 44 L88 16 L108 36 L124 8 L138 36 L160 18 L164 44 L190 36 L178 60 C184 70 186 86 182 104 C176 90 170 82 158 76 L146 88 L134 74 L120 88 L106 74 L94 88 L82 76 C70 82 62 92 58 104 Z',
      '{tint}',
    ),
  },
  'hair.curly': {
    color: BROWN,
    front:
      circle(64, 80, 21, '{tint}') +
      circle(176, 80, 21, '{tint}') +
      circle(74, 54, 22, '{tint}') +
      circle(166, 54, 22, '{tint}') +
      circle(96, 38, 22, '{tint}') +
      circle(144, 38, 22, '{tint}') +
      circle(120, 32, 22, '{tint}') +
      '<ellipse cx="120" cy="60" rx="54" ry="26" fill="{tint}"/>',
  },
  'hair.long': {
    color: BROWN,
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
    back: filled(
      'M48 96 C40 38 90 24 120 24 C150 24 200 38 192 96 C204 120 184 138 198 160 C206 180 186 196 194 218 Q160 232 150 214 H90 Q80 232 46 218 C54 196 34 180 42 160 C56 138 36 120 48 96 Z',
      '{tint}',
    ),
    front: filled(swept, '{tint}'),
  },
  'hair.ponytail': {
    color: BROWN,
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
  'hair.mohawk': {
    color: '#37b877',
    front: filled(
      'M100 70 L96 36 L108 44 L112 12 L122 34 L132 10 L136 42 L148 34 L142 70 Q120 60 100 70 Z',
      '{tint}',
    ),
  },
};
