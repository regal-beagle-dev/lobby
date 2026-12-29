import type { Art } from '../item';
import { filled, stroke } from '../shapes';

// A thin mustache is a line with an outline of its own, finer than a limb's.
const fine = (d: string, width: number) =>
  stroke(d, '{line}', width + 5) + stroke(d, '{tint}', width);
const chevron = filled(
  'M120 118 Q108 113 99 121 Q96 128 104 128 Q113 128 120 124 Q127 128 136 128 Q144 128 141 121 Q132 113 120 118 Z',
  '{tint}',
  3,
);

// Mustaches and beards. Each sits round the mouth and leaves it showing, whatever the face.
// Drawn in the hair's color unless the player picks another.
export const beard: Record<string, Art> = {
  'beard.mustache': { color: '#4a2f1b', front: chevron },
  'beard.pencil': { color: '#4a2f1b', front: fine('M104 123 Q120 116 136 123', 4) },
  'beard.handlebar': {
    color: '#4a2f1b',
    front:
      fine('M120 122 Q108 115 100 123 Q95 130 89 121', 5) +
      fine('M120 122 Q132 115 140 123 Q145 130 151 121', 5),
  },
  'beard.walrus': {
    color: '#4a2f1b',
    front: filled(
      'M120 116 Q104 111 97 123 Q94 136 103 141 Q110 131 120 128 Q130 131 137 141 Q146 136 143 123 Q136 111 120 116 Z',
      '{tint}',
      3,
    ),
  },
  'beard.goatee': {
    color: '#4a2f1b',
    front:
      chevron +
      filled('M109 143 Q120 139 131 143 Q132 156 120 159 Q108 156 109 143 Z', '{tint}', 3),
  },
  'beard.full': {
    color: '#4a2f1b',
    front:
      // The whole jaw, with a window for the mouth.
      '<path fill-rule="evenodd" d="M62 110 Q60 150 96 160 Q120 166 144 160 Q180 150 178 110 Q168 128 150 130 Q138 118 120 120 Q102 118 90 130 Q72 128 62 110 Z ' +
      'M101 135 a19 12 0 1 0 38 0 a19 12 0 1 0 -38 0 Z" fill="{tint}" stroke="{line}" stroke-width="3" stroke-linejoin="round"/>',
  },
};
