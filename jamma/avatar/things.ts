// The things of its own a figure can be handed, for a ball game: a bat, a ball, and a glove.
//
// The contract: a game can put something of its own in a figure's hand, drawn upright with
// the grip at 0,0. These are drawn the same way, so every game's bat is the same bat.

import { LINE } from './rig';

const outlined = (d: string, fill: string, width = 4) =>
  `<path d="${d}" fill="${fill}" stroke="${LINE}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;

export type Thing = {
  art: string;
  /** Long enough for the other hand to take hold of too. */
  long: boolean;
};

/** How far it is from where a bat is held to its end. */
export const BAT_LONG = 140;

export const THINGS: Record<string, Thing> = {
  bat: {
    long: true,
    art:
      outlined(
        'M-4.5 26 L-4.5 -24 Q-11 -78 -11 -122 Q-11 -140 0 -140 Q11 -140 11 -122 Q11 -78 4.5 -24 L4.5 26 Z',
        '#d9a05b',
        4.5,
      ) +
      `<path d="M-6.5 -86 Q0 -80 6.5 -86" fill="none" stroke="#b5722f" stroke-width="3" stroke-linecap="round"/>` +
      `<ellipse cx="0" cy="27" rx="8.5" ry="4" fill="#b5722f" stroke="${LINE}" stroke-width="3.5"/>`,
  },
  // A little above the fist that holds it, so it shows.
  ball: {
    long: false,
    art:
      `<circle cx="1" cy="-13" r="8.5" fill="#ffffff" stroke="${LINE}" stroke-width="3"/>` +
      `<path d="M-4 -18 Q0 -13 -4 -8 M6 -18 Q2 -13 6 -8" fill="none" stroke="#d62828" stroke-width="1.6" stroke-linecap="round"/>`,
  },
};

export const thingCalled = (name: unknown): Thing | undefined =>
  typeof name === 'string' && Object.hasOwn(THINGS, name) ? THINGS[name] : undefined;

/** What a glove is made of, unless a game gives it a team's color. */
export const LEATHER = '#a9652c';

/** The webs a glove can have, between its thumb and its first finger. */
export const WEBS = ['web', 'h-web', 'cross'] as const;
export type Web = (typeof WEBS)[number];

// A strap of the glove's own leather, for a web that is made of them.
const strap = (d: string, width: number) =>
  `<path d="${d}" fill="none" stroke="${LINE}" stroke-width="${width + 2.4}" stroke-linecap="round"/>` +
  `<path d="${d}" fill="none" stroke="{tint}" stroke-width="${width}" stroke-linecap="round"/>`;
const seam = (d: string, color: string, width = 2) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;

// The space between the thumb and the first finger, which the web fills.
const GAP = 'M9 15 L18 32 L28 22 L21 7 Z';
const gap = (fill: string) =>
  `<path d="${GAP}" fill="${fill}" stroke="${LINE}" stroke-width="3" stroke-linejoin="round"/>`;

const WEB: Record<Web, string> = {
  // Closed leather, woven: the plain one.
  web:
    gap('{shade}') +
    seam('M13 14 L21 30 M17.5 10.5 L25 25', '{tint}') +
    seam('M11.5 21 L23 12.5 M15 28 L26.5 18.5', '{tint}'),
  // Two posts and a bar across them, with daylight between.
  'h-web':
    gap(LINE) +
    strap('M12.5 15 L20 30', 3.2) +
    strap('M19 9.5 L26 24', 3.2) +
    strap('M13 23.5 L24.5 15', 3.2),
  // One post down the middle and one bar across it.
  cross: gap(LINE) + strap('M15.5 12 L23 27.5', 4.4) + strap('M12.5 23.5 L24.5 14.5', 4.4),
};

/**
 * A fielder's glove, drawn for the hand on the left of the picture with the hand at 0,0 and
 * the arm coming down into it: the heel at the wrist, the fingers on past the hand, and the
 * thumb on the side nearer the body, with the web between it and the first finger. `{tint}`,
 * `{shade}` and `{light}` are its color and darker and lighter turns of it.
 */
export const glove = (web: Web): string =>
  // A forearm at rest comes down and out at this angle, and the glove goes on along it.
  '<g transform="rotate(24.6)">' +
  outlined(
    'M-17 -8 Q-27 10 -23 28 Q-21 41 -9 41 Q0 47 9 41 Q16 39 17 31 L27 23 Q32 8 22 -5 Q4 -16 -17 -8 Z',
    '{tint}',
  ) +
  `<ellipse cx="-4" cy="12" rx="11" ry="10" fill="{shade}"/>` +
  seam('M-14 38 L-12 21 M-4 43 L-3 24 M6 42 L6 25', '{shade}', 2.5) +
  seam('M-10 -8 Q0 -3 10 -9', '{shade}', 2.5) +
  `<circle cx="0" cy="-3" r="2.6" fill="{light}"/>` +
  WEB[web] +
  '</g>';
