import type { Art } from '../item';
import { ellipse } from '../shapes';

// One sock: up the leg as far as `top`, with a band round its cuff, and over the foot.
const sock = (x: number, foot: number, top: number, more: string) =>
  `<rect x="${x - 15}" y="${top}" width="30" height="${288 - top}" fill="{tint}" stroke="{line}" stroke-width="4"/>` +
  `<rect x="${x - 13}" y="${top + 2}" width="26" height="6" fill="{shade}"/>` +
  more +
  ellipse(foot, 293, 17, 9, '{tint}');

// A band of white round one sock.
const band = (x: number, y: number) =>
  `<rect x="${x - 13}" y="${y}" width="26" height="5" fill="#f2f4fb"/>`;

const pair = (top: number, bands: readonly number[] = []) =>
  sock(106, 102, top, bands.map((y) => band(106, y)).join('')) +
  sock(134, 138, top, bands.map((y) => band(134, y)).join(''));

// Socks go on under the shoes and under long trousers, so how much of them shows depends
// on the rest of the outfit.
export const socks: Record<string, Art> = {
  'socks.ankle': { color: '#f2f4fb', front: pair(274) },
  'socks.mid': { color: '#f2f4fb', front: pair(260) },
  'socks.high': { color: '#f2f4fb', front: pair(244) },
  'socks.striped': { color: '#d62828', front: pair(244, [254, 264]) },
};
