import { expect, test } from 'vitest';
import { glove, THINGS, thingCalled, WEBS } from './things';

test('a figure has a bat and a ball of its own, and only the bat is long enough for two hands', () => {
  expect(Object.keys(THINGS)).toEqual(['bat', 'ball']);
  expect(thingCalled('bat')?.long).toBe(true);
  expect(thingCalled('ball')?.long).toBe(false);
  for (const name of ['sword', 'toString', '', null, 7]) expect(thingCalled(name)).toBeUndefined();
});

test('a glove has one of three webs, and the first is the plain one', () => {
  expect(WEBS).toEqual(['web', 'h-web', 'cross']);
  const drawn = WEBS.map(glove);
  expect(new Set(drawn).size).toBe(3);
  for (const art of drawn) {
    // Only the colors a glove is painted in, and drawn along the forearm it goes on.
    for (const word of art.match(/\{[^}]*\}/g) ?? []) {
      expect(['{tint}', '{shade}', '{light}']).toContain(word);
    }
    expect(art.startsWith('<g transform="rotate(24.6)">')).toBe(true);
  }
});

test('a glove’s fingers are on past the hand, not back up the arm', () => {
  // The outline is drawn with the arm coming down into it, so further down is further on.
  const outline = /<path d="(M-17 -8[^"]+)"/.exec(glove('web'))?.[1] ?? '';
  const downs = [...outline.matchAll(/-?\d+ (-?\d+)/g)].map((found) => Number(found[1]));

  expect(Math.max(...downs)).toBeGreaterThan(40);
  expect(Math.min(...downs)).toBeGreaterThan(-20);
});
