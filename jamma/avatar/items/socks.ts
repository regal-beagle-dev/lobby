import type { Art } from '../item';
import { ellipse, mirrored, whole } from '../shapes';

// A band of white round a sock.
const band = (y: number) => `<rect x="93" y="${y}" width="26" height="5" fill="#f2f4fb"/>`;

// The left sock: up the shin as far as `top`, with a band round its cuff, and over the foot.
const sock = (top: number, bands: readonly number[]) =>
  `<rect x="91" y="${top}" width="30" height="${288 - top}" fill="{tint}" stroke="{line}" stroke-width="4"/>` +
  `<rect x="93" y="${top + 2}" width="26" height="6" fill="{shade}"/>` +
  bands.map(band).join('') +
  ellipse(102, 293, 17, 9, '{tint}');

// A pair is the left sock and its mirror, each on its own shin, so it moves with the leg.
const pair = (top: number, bands: readonly number[] = []): NonNullable<Art['parts']> => ({
  'legL.lower': whole(sock(top, bands)),
  'legR.lower': whole(mirrored(sock(top, bands))),
});

// Socks go on under the shoes and under long trousers, so how much of them shows depends
// on the rest of the outfit. The highest stop at the knee.
export const socks: Record<string, Art> = {
  'socks.ankle': { color: '#f2f4fb', front: '', parts: pair(274) },
  'socks.mid': { color: '#f2f4fb', front: '', parts: pair(266) },
  'socks.high': { color: '#f2f4fb', front: '', parts: pair(258) },
  'socks.striped': { color: '#d62828', front: '', parts: pair(258, [266, 275]) },
};
