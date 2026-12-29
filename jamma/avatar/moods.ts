// The faces a figure pulls: what it looks like glad, sad, hurt, set on something, or amazed.
//
// A player picks the face they usually wear. These go over it for a moment, when a move has
// a feeling to it or a game says how the figure feels, and then the player's own comes back.

import { face } from './items/face';
import type { Mood } from './moves';
import { dot, stroke } from './shapes';

const cheeks = dot(82, 123, 9, '#ff6b6b', 0.35) + dot(158, 123, 9, '#ff6b6b', 0.35);
// An eye looking down.
const lowered = (cx: number) =>
  `<ellipse cx="${cx}" cy="106" rx="7" ry="8" fill="{line}"/>${dot(cx - 1.5, 109, 2.4, '#ffffff')}`;

export const FACES: Record<Mood, string> = {
  glad: face['face.laugh']?.front ?? '',
  set: face['face.determined']?.front ?? '',
  wow: face['face.wow']?.front ?? '',
  // Eyes screwed shut and a wobbly mouth.
  ouch:
    stroke('M90 97 L105 104 L90 111', '{line}', 4.5) +
    stroke('M150 97 L135 104 L150 111', '{line}', 4.5) +
    cheeks +
    stroke('M105 134 L112 128 L120 134 L128 128 L135 134', '{line}', 4),
  // Brows up in the middle, eyes down, and the mouth turned over.
  sad:
    lowered(98) +
    lowered(142) +
    stroke('M86 97 L107 90', '{line}', 5) +
    stroke('M154 97 L133 90', '{line}', 5) +
    stroke('M107 138 Q120 128 133 138', '{line}', 4),
};
