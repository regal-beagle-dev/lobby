import { expect, test } from 'vitest';
import { isColor } from './colors';
import { art, itemCalled, items, itemsIn, slotOf } from './items';
import list from './items.json' with { type: 'json' };
import { SLOTS } from './rig';

// docs/api.md, "Items": a slot in lowercase letters, a dot, and a name of lowercase letters,
// digits and hyphens, at most 40 characters in all.
const ID = /^[a-z]+\.[a-z0-9-]+$/;

test('every id is shaped as the contract says, and no two are the same', () => {
  for (const item of items) {
    expect(item.id).toMatch(ID);
    expect(item.id.length).toBeLessThanOrEqual(40);
  }
  expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
});

test('every item goes in one of the contract’s slots, and every slot has something', () => {
  for (const item of items) expect(SLOTS).toContain(slotOf(item));
  for (const slot of SLOTS) expect(itemsIn(slot).length).toBeGreaterThan(0);
});

test('a cost is 0, a whole number of points up to 10000, or null', () => {
  for (const { cost } of items) {
    if (cost === null) continue;
    expect(Number.isInteger(cost)).toBe(true);
    expect(cost).toBeGreaterThanOrEqual(0);
    expect(cost).toBeLessThanOrEqual(10_000);
  }
});

test('a new player can be dressed for free, from head to foot', () => {
  for (const slot of ['body', 'hair', 'face', 'top', 'bottom', 'feet'] as const) {
    expect(itemsIn(slot).some((item) => item.cost === 0)).toBe(true);
  }
});

test('ordinary glasses and a hat or two are free, and belts and held things are all earned', () => {
  expect(itemCalled('eyes.square-glasses')?.cost).toBe(0);
  expect(itemCalled('eyes.round-glasses')?.cost).toBe(0);
  expect(itemsIn('head').some((item) => item.cost === 0)).toBe(true);
  for (const slot of ['waist', 'hand'] as const) {
    expect(itemsIn(slot).every((item) => item.cost !== 0)).toBe(true);
  }
});

test('in each slot the free things come first, ahead of what has to be earned', () => {
  for (const slot of SLOTS) {
    const free = itemsIn(slot).map((item) => item.cost === 0);
    expect(free).toEqual([...free].sort((a, b) => Number(b) - Number(a)));
  }
});

test('an item’s art names only the colors a picture fills in, and the number', () => {
  const known = [
    '{number}',
    '{tint}',
    '{shade}',
    '{light}',
    '{skin}',
    '{skindark}',
    '{line}',
    '{eyeL}',
    '{eyeR}',
  ];
  for (const item of items) {
    const pieces = Object.values(item.parts ?? {}).map((piece) => piece.outline + piece.fill);
    const art = (item.back ?? '') + item.front + pieces.join('');
    for (const word of art.match(/\{[^}]*\}/g) ?? []) expect(known).toContain(word);
    if (item.color === undefined) expect(art).not.toMatch(/\{(tint|shade|light)\}/);
    else expect(isColor(item.color)).toBe(true);
  }
});

test('an item is found by its id, and nothing else is', () => {
  expect(itemCalled('head.wizard-hat')?.name).toBe('Wizard hat');
  for (const id of ['head.no-such-hat', '', null, 7, { id: 'head.cap' }]) {
    expect(itemCalled(id)).toBeUndefined();
  }
});

test('the list says each item’s id, name and cost, whether it ships hidden, and nothing else', () => {
  for (const listed of list.items) {
    const said = Object.keys(listed);
    expect(said.slice(0, 3)).toEqual(['id', 'name', 'cost']);
    expect(said.slice(3)).toEqual('hidden' in listed ? ['hidden'] : []);
  }
  expect(list.items).toContainEqual({ id: 'top.tee', name: 'T-shirt', cost: 0 });
  expect(list.items).toContainEqual({ id: 'head.party-hat', name: 'Party hat', cost: null });
  expect(list.items).toContainEqual({ id: 'top.polo', name: 'Polo shirt', cost: 40, hidden: true });
});

test('only something to unlock ships hidden, so nobody starts without a thing they could wear', () => {
  for (const listed of list.items) {
    if ('hidden' in listed) {
      expect(listed.hidden).toBe(true);
      expect(listed.cost).not.toBe(0);
    }
  }
});

test('socks are a slot, with a few pairs in it', () => {
  expect(itemsIn('socks').map((item) => item.id)).toEqual([
    'socks.ankle',
    'socks.mid',
    'socks.high',
    'socks.striped',
  ]);
});

test('everything on the list has been drawn, and everything drawn is on the list', () => {
  expect(list.items.map((listed) => listed.id).sort()).toEqual(Object.keys(art).sort());
  expect(items).toHaveLength(list.items.length);
});

test('a mustache or a beard is a slot, with a few of each in it', () => {
  expect(itemsIn('beard').map((item) => item.name)).toEqual([
    'Mustache',
    'Pencil mustache',
    'Handlebar mustache',
    'Walrus mustache',
    'Goatee',
    'Full beard',
  ]);
});

test('whatever goes on a limb is drawn for both sides of the body', () => {
  for (const item of items) {
    const on = Object.keys(item.parts ?? {});
    for (const part of on.filter((name) => name.includes('L.'))) {
      expect(on).toContain(part.replace('L.', 'R.'));
    }
  }
});

test('noses and eyes are free, a few of each, and nobody is without them', () => {
  expect(itemsIn('nose').map((item) => item.name)).toEqual([
    'Button nose',
    'Round nose',
    'Wide nose',
    'Pointy nose',
    'Tiny nose',
  ]);
  expect(itemsIn('iris')).toHaveLength(6);
  for (const item of [...itemsIn('nose'), ...itemsIn('iris')]) expect(item.cost).toBe(0);
  for (const item of itemsIn('iris')) expect(item.color).toBe('#1d2136');
});

test('there are three bodies, and the one everybody had is the tallest', () => {
  expect(itemsIn('body').map((item) => [item.id, item.build ?? 1])).toEqual([
    ['body.round', 1],
    ['body.medium', 0.9],
    ['body.small', 0.8],
  ]);
});

test('curly hair comes short, long, in a ponytail and only at the ends, all free', () => {
  for (const id of ['hair.curly', 'hair.curly-long', 'hair.curly-ponytail']) {
    expect(itemCalled(id)?.cost).toBe(0);
    // Each has curls on top: the same round ones, more than a few.
    expect(art[id]?.front?.match(/<circle/g)?.length).toBeGreaterThan(5);
  }
  expect(art['hair.curly']?.back).toBeUndefined();
  // Long curls hang behind, down to the shoulders, and from behind are curls all over.
  const long = art['hair.curly-long'];
  expect(long?.back?.match(/<circle/g)?.length).toBe(8);
  expect(long?.rear?.match(/<circle/g)?.length).toBeGreaterThan(15);
  // The ponytail is a bunch of curls to one side, tied, and a hat doesn't hide it.
  const tied = art['hair.curly-ponytail'];
  expect(tied?.back?.match(/<circle/g)?.length).toBeGreaterThan(5);
  expect(tied?.back).toContain('#ff5fa2');
  expect(tied?.rear).toBeUndefined();
  expect(tied?.tied).toBe(true);
  expect(art['hair.ponytail']?.tied).toBe(true);
  // Curly ends are straight on top, with the curls where the hair meets the shoulders.
  const ends = art['hair.curly-ends'];
  expect(itemCalled('hair.curly-ends')?.cost).toBe(0);
  expect(ends?.front).not.toContain('<circle');
  expect(ends?.back?.match(/<circle/g)?.length).toBe(6);
  const low = [...(ends?.back ?? '').matchAll(/<circle cx="[\d.]+" cy="([\d.]+)"/g)].map((found) =>
    Number(found[1]),
  );
  expect(Math.min(...low)).toBeGreaterThan(150);
  expect(Math.max(...low)).toBeLessThan(175);
});
