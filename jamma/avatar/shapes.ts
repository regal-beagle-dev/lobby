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

/** A thick rounded line with an outline: an arm, a leg, a sleeve, a staff. */
export const limb = (d: string, width: number, color: string) =>
  stroke(d, '{line}', width + 8) + stroke(d, color, width);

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
