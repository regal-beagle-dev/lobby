// The faces a figure pulls: what it looks like glad, sad, hurt, set on something, or amazed.
//
// A player picks the face they usually wear. These go over it for a moment, when a move has
// a feeling to it or a game says how the figure feels, and then the player's own comes back.

import { face, onFace, underNose } from './items/face';
import type { Mood } from './moves';
import { dot, stroke } from './shapes';

const cheeks =
  onFace(82, dot(82, 123, 9, '#ff6b6b', 0.35), 123) +
  onFace(158, dot(158, 123, 9, '#ff6b6b', 0.35), 123);
const mouth = (art: string) => onFace(120, underNose(art), 136);
const line = (at: number, d: string, width: number) => onFace(at, stroke(d, '{line}', width));

export const FACES: Record<Mood, string> = {
  glad: face['face.laugh']?.front ?? '',
  set: face['face.determined']?.front ?? '',
  wow: face['face.wow']?.front ?? '',
  // Eyes screwed shut and a wobbly mouth.
  ouch:
    line(98, 'M90 97 L105 104 L90 111', 4.5) +
    line(142, 'M150 97 L135 104 L150 111', 4.5) +
    cheeks +
    mouth(stroke('M105 134 L112 128 L120 134 L128 128 L135 134', '{line}', 4)),
  // The player's own eyes under brows that go up in the middle, and the mouth turned over.
  sad:
    '{eyeL}{eyeR}' +
    line(98, 'M86 96 L107 89', 5) +
    line(142, 'M154 96 L133 89', 5) +
    mouth(stroke('M107 138 Q120 128 133 138', '{line}', 4)),
};
