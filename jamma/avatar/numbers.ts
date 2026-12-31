// The number on a shirt: which one an avatar has, and the digits it is drawn with.

import { stroke } from './shapes';

export const HIGHEST_NUMBER = 99;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const whole = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= HIGHEST_NUMBER
    ? value
    : undefined;

/**
 * The number an avatar has on a shirt, if it has one: the one that came with the top, where
 * a game put one on, and otherwise the player's own, which is on their body.
 */
export function numberOf(avatar: unknown): number | undefined {
  if (!isRecord(avatar)) return undefined;
  for (const slot of ['top', 'body']) {
    const worn = avatar[slot];
    const number = whole(isRecord(worn) ? worn.number : undefined);
    if (number !== undefined) return number;
  }
  return undefined;
}

// Each digit as one line, in a box 20 across and 30 down.
const DIGITS = [
  'M10 0 Q0 0 0 10 V20 Q0 30 10 30 Q20 30 20 20 V10 Q20 0 10 0 Z',
  'M4 7 L12 0 V30',
  'M1 8 Q1 0 10 0 Q20 0 20 8 Q20 15 0 30 H20',
  'M1 3 Q8 -1 14 1 Q20 4 18 9 Q16 14 8 14 Q17 14 19 20 Q21 27 13 30 Q6 31 0 26',
  'M15 30 V0 L0 21 H20',
  'M18 0 H4 L2 13 Q11 9 17 14 Q22 20 17 27 Q10 32 1 27',
  'M17 1 Q3 4 1 19 Q0 30 10 30 Q20 30 20 21 Q20 13 10 13 Q3 13 1 19',
  'M0 0 H20 L8 30',
  'M10 14 Q1 13 2 7 Q3 0 10 0 Q17 0 18 7 Q19 13 10 14 Q0 15 1 22 Q2 30 10 30 Q18 30 19 22 Q20 15 10 14 Z',
  'M19 11 Q17 17 10 17 Q0 17 0 9 Q0 0 10 0 Q20 0 19 11 Q18 26 3 29',
] as const;
const LINE_WIDE = 7;
// Two digits are each this much of the size of one, and this far apart.
const OF_TWO = 0.78;
const APART = 5;

/**
 * A number as it is drawn on a shirt, in one color, with its middle at 0,0: one digit 20
 * across and 30 down, and two a little smaller, side by side. No number is nothing at all.
 */
export function drawnNumber(number: number | undefined, color: string): string {
  const said = whole(number);
  if (said === undefined) return '';
  const digits = [...String(said)].map(Number);
  if (digits.length === 1) {
    return `<g transform="translate(-10 -15)">${stroke(DIGITS[digits[0] ?? 0] ?? '', color, LINE_WIDE)}</g>`;
  }
  const across = 20 * OF_TWO;
  const from = -(across * 2 + APART) / 2;
  return digits
    .map(
      (digit, nth) =>
        `<g transform="translate(${from + nth * (across + APART)} ${-15 * OF_TWO}) scale(${OF_TWO})">${stroke(DIGITS[digit] ?? '', color, LINE_WIDE)}</g>`,
    )
    .join('');
}
