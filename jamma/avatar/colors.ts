// Colors. The contract: a color is `#` and six hex digits, and any color is taken.

const HEX = /^#[0-9a-fA-F]{6}$/;

export const isColor = (value: unknown): value is string =>
  typeof value === 'string' && HEX.test(value);

/** A color moved towards white, from 0 to 1, or towards black, from 0 to -1. */
export function turned(color: string, amount: number): string {
  const towards = amount < 0 ? 0 : 255;
  const by = Math.min(Math.abs(amount), 1);
  const channel = (at: number) => {
    const value = Number.parseInt(color.slice(at, at + 2), 16);
    return Math.round(value + (towards - value) * by)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

/** The colors the dressing room offers. Any other color is still drawn. */
export const SKIN = [
  '#f9dcc0',
  '#f0c29b',
  '#dea77c',
  '#c98a5e',
  '#a86e45',
  '#8a5533',
  '#6b4027',
  '#4a2c1a',
];

export const HAIR = [
  '#1f1a17',
  '#4a2f1b',
  '#7b4a24',
  '#b5722f',
  '#e0b04d',
  '#f3dd8e',
  '#c0392b',
  '#9a9aa3',
  '#f2f2f2',
  '#3a86ff',
  '#ff5fa2',
  '#37b877',
];

/** Eye colors: the darkest is how every eye used to be drawn. */
export const EYES = [
  '#1d2136',
  '#4a2f1b',
  '#8a5a2b',
  '#2f6fb5',
  '#5aa9e6',
  '#2f8f5b',
  '#7a8794',
  '#7a5cff',
];

export const BRIGHT = [
  '#d62828',
  '#f77f00',
  '#fcbf49',
  '#8ac926',
  '#2a9d8f',
  '#3a86ff',
  '#6a3fa0',
  '#ff5fa2',
  '#f2f4fb',
  '#7b4a24',
  '#3c4257',
  '#20222e',
];
