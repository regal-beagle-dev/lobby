// The few strokes every item is drawn with, so they all share one line and one look.
//
// A color is written as a word in braces and filled in when a player is drawn: {tint} is the
// item's own color or the one the player chose, {shade} and {light} are darker and lighter
// turns of it, {skin} is the player's body, and {line} is the outline.

/** A closed shape, filled and outlined. */
export const filled = (d: string, fill: string, line = 4) =>
  `<path d="${d}" fill="${fill}" stroke="{line}" stroke-width="${line}" stroke-linejoin="round" stroke-linecap="round"/>`;

/** A line with no outline: a seam, a smile, a string. */
export const stroke = (d: string, color: string, width: number) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** A thick rounded line with an outline: a staff, a rope, a strap. */
export const limb = (d: string, width: number, color: string) =>
  stroke(d, '{line}', width + 8) + stroke(d, color, width);

/**
 * What an item puts on one part of the body, in two goes: its outline, then its color.
 * Everything on a limb has its outlines drawn before its colors, so the two lengths of an
 * arm meet at the elbow with no line across it.
 */
export type Piece = { outline: string; fill: string };

/** A piece that brings its own outlines, such as a shoe. */
export const whole = (art: string): Piece => ({ outline: '', fill: art });

type Spot = { x: number; y: number };

/**
 * One stiff length of a limb, or of a sleeve or a trouser leg over it, from one spot to
 * another. A `flat` one ends square, like a hem, with its outline along the end. `more` is
 * drawn on it: a cuff, a stripe, a crease.
 */
export function length(
  from: Spot,
  to: Spot,
  width: number,
  color: string,
  end: 'round' | 'flat' = 'round',
  more = '',
): Piece {
  const line = (a: Spot, b: Spot, stroked: string, wide: number, cap: string) =>
    `<path d="M${a.x} ${a.y} L${b.x} ${b.y}" fill="none" stroke="${stroked}" stroke-width="${wide}" stroke-linecap="${cap}"/>`;
  if (end === 'round') {
    return {
      outline: line(from, to, '{line}', width + 8, 'round'),
      fill: line(from, to, color, width, 'round') + more,
    };
  }
  // The outline runs a little past a flat end, so the hem has a line along it.
  const far = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const past = {
    x: Math.round((to.x + ((to.x - from.x) / far) * 4) * 10) / 10,
    y: Math.round((to.y + ((to.y - from.y) / far) * 4) * 10) / 10,
  };
  return {
    outline: line(from, past, '{line}', width + 8, 'butt'),
    fill: line(from, to, color, width, 'butt') + more,
  };
}

/** The same art on the other side of the body. */
export const mirrored = (art: string) => `<g transform="matrix(-1 0 0 1 240 0)">${art}</g>`;

export const circle = (cx: number, cy: number, r: number, fill: string, line = 4) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="{line}" stroke-width="${line}"/>`;

export const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string, line = 4) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="{line}" stroke-width="${line}"/>`;

/** A dot with no outline: an eye's shine, a cheek, a jewel's glint. */
export const dot = (cx: number, cy: number, r: number, fill: string, opacity = 1) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;

/** A five-pointed star's outline, as a path. */
export function star(cx: number, cy: number, outer: number, inner = outer / 2.4): string {
  const points: string[] = [];
  for (let point = 0; point < 10; point += 1) {
    const reach = point % 2 === 0 ? outer : inner;
    const turn = (Math.PI / 5) * point - Math.PI / 2;
    const x = Math.round((cx + reach * Math.cos(turn)) * 10) / 10;
    const y = Math.round((cy + reach * Math.sin(turn)) * 10) / 10;
    points.push(`${x} ${y}`);
  }
  return `M${points.join(' L')} Z`;
}
