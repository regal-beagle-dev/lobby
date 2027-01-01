import { expect, test } from 'vitest';
import { isColor } from '../jamma/avatar/colors';
import { itemCalled, items } from '../jamma/avatar/items';
import {
  type Avatar,
  canWear,
  colorsFor,
  comesOff,
  HEIGHTS,
  numbered,
  numberOn,
  RACKS,
  sized,
  sizeOf,
  starter,
  surprise,
  takeOff,
  tint,
  WIDTHS,
  wear,
  worn,
} from './outfit';

const item = (id: string) => {
  const found = itemCalled(id);
  if (!found) throw new Error(`no such item: ${id}`);
  return found;
};

// The contract's shape for an avatar: an item that starts with its slot, and a hex color.
function expectShaped(avatar: Avatar) {
  for (const [slot, { item: id, color }] of Object.entries(avatar)) {
    expect(id.startsWith(`${slot}.`)).toBe(true);
    if (color !== undefined) expect(isColor(color)).toBe(true);
  }
}

const first = <Thing>(from: readonly Thing[]) => from[0];
const last = <Thing>(from: readonly Thing[]) => from[from.length - 1];

test('there is a rack for every slot that has items, and no other', () => {
  const slots = new Set(items.map(({ id }) => id.slice(0, id.indexOf('.'))));
  expect(new Set(RACKS.map((rack) => rack.slot))).toEqual(slots);
});

test('a body, a face with eyes and a nose, and clothes stay on, and anything else comes off', () => {
  expect(RACKS.filter((rack) => !comesOff(rack.slot)).map((rack) => rack.slot)).toEqual([
    'body',
    'face',
    'iris',
    'nose',
    'top',
    'bottom',
  ]);
});

test('a slot nobody has filled holds what the plain character has there, or nothing', () => {
  expect(worn({}, 'top')?.id).toBe('top.tee');
  expect(worn({}, 'head')).toBeUndefined();
  expect(worn({ head: { item: 'head.crown' } }, 'head')?.id).toBe('head.crown');
  // An item the list doesn't have, or one in the wrong slot, isn't worn.
  expect(worn({ head: { item: 'head.no-such-hat' } }, 'head')).toBeUndefined();
  expect(worn({ top: { item: 'head.crown' } }, 'top')?.id).toBe('top.tee');
});

test('wearing an item puts it in its own slot and leaves the rest', () => {
  const before: Avatar = { hand: { item: 'hand.oak-staff' } };

  expect(wear(before, item('head.crown'))).toEqual({
    hand: { item: 'hand.oak-staff' },
    head: { item: 'head.crown' },
  });
  expect(before).toEqual({ hand: { item: 'hand.oak-staff' } });
});

test('changing to another item keeps the color chosen for that slot', () => {
  const brown = { hair: { item: 'hair.short', color: '#7b4a24' } };

  expect(wear(brown, item('hair.curly'))).toEqual({
    hair: { item: 'hair.curly', color: '#7b4a24' },
  });
});

test('an item that takes no color is worn without one', () => {
  const blue = { eyes: { item: 'eyes.shades', color: '#3a86ff' } };

  expect(wear(blue, item('eyes.eye-patch'))).toEqual({ eyes: { item: 'eyes.eye-patch' } });
});

test('taking an item off leaves its slot out', () => {
  const both = { head: { item: 'head.crown' }, hand: { item: 'hand.oak-staff' } };

  expect(takeOff(both, 'head')).toEqual({ hand: { item: 'hand.oak-staff' } });
  expect(takeOff({}, 'head')).toEqual({});
});

test('a color goes on what is worn, even the plain character’s own clothes', () => {
  expect(tint({ head: { item: 'head.cap' } }, 'head', '#00ff00')).toEqual({
    head: { item: 'head.cap', color: '#00ff00' },
  });
  expect(tint({}, 'top', '#00ff00')).toEqual({ top: { item: 'top.tee', color: '#00ff00' } });
});

test('a color changes nothing where nothing is worn, or what is worn takes none', () => {
  expect(tint({}, 'head', '#00ff00')).toEqual({});
  const patch = { eyes: { item: 'eyes.eye-patch' } };
  expect(tint(patch, 'eyes', '#00ff00')).toEqual(patch);
});

test('each rack offers its own colors: skin, hair, or bright ones', () => {
  expect(colorsFor('body')).not.toEqual(colorsFor('hair'));
  expect(colorsFor('top')).toEqual(colorsFor('head'));
  for (const rack of RACKS) expect(colorsFor(rack.slot).every(isColor)).toBe(true);
});

test('a player can wear what is free and what they have, and nothing else', () => {
  const theirs = new Set(['head.crown']);

  expect(canWear(item('top.tee'), theirs)).toBe(true);
  expect(canWear(item('head.crown'), theirs)).toBe(true);
  expect(canWear(item('head.wizard-hat'), theirs)).toBe(false);
  expect(canWear(item('head.party-hat'), new Set())).toBe(false);
});

test.each([
  ['the first of everything', first],
  ['the last of everything', last],
])('a new player starts dressed from head to foot in free things: %s', (_which, pick) => {
  const look = starter(pick);

  expect(Object.keys(look).sort()).toEqual(['body', 'bottom', 'face', 'feet', 'hair', 'top']);
  expectShaped(look);
  for (const { item: id } of Object.values(look)) expect(itemCalled(id)?.cost).toBe(0);
});

test('a starting look is in the contract’s shape however the dice fall', () => {
  for (let roll = 0; roll < 50; roll += 1) expectShaped(starter());
});

test('a surprise keeps the body, and uses only what the player can wear', () => {
  const mine = { body: { item: 'body.round', color: '#4a2c1a' }, head: { item: 'head.crown' } };
  const theirs = new Set(['head.crown', 'hand.balloon']);

  for (let roll = 0; roll < 50; roll += 1) {
    const look = surprise(mine, theirs);
    expect(look.body).toEqual(mine.body);
    expectShaped(look);
    for (const { item: id } of Object.values(look)) expect(canWear(item(id), theirs)).toBe(true);
  }
});

test('a surprise never undresses anyone, and wears what was won only some of the time', () => {
  const theirs = new Set(['head.crown']);
  const always = <Thing>(from: readonly Thing[]) => from[0];
  const never = <Thing>(from: readonly Thing[]) => from[from.length - 1];

  // [true, false] is the coin: its first side puts a won thing on, and its last leaves it off.
  // The first hat they can wear is a free one, in the first of the bright colors.
  expect(surprise({}, theirs, always).head).toEqual({ item: 'head.beanie', color: '#d62828' });
  const plain = surprise({}, theirs, never);
  expect(plain.head).toBeUndefined();
  expect(Object.keys(plain).sort()).toEqual(['bottom', 'face', 'feet', 'hair', 'top']);
});

test('a body is as tall and as wide as it says, and a smaller body is its own height', () => {
  expect(sizeOf({})).toEqual({ tall: 100, wide: 100 });
  expect(sizeOf({ body: { item: 'body.round', tall: 120, wide: 110 } })).toEqual({
    tall: 120,
    wide: 110,
  });
  expect(sizeOf({ body: { item: 'body.medium' } })).toEqual({ tall: 90, wide: 100 });
  expect(sizeOf({ body: { item: 'body.small', wide: 125 } })).toEqual({ tall: 80, wide: 125 });
});

test('sizing a body keeps its skin, makes it the one body, and writes down only what isn’t usual', () => {
  const brown = { body: { item: 'body.small', color: '#8d5a3b' }, top: { item: 'top.tee' } };

  const wider = sized(brown, { wide: 120 });
  // It was the small body, which is 80 tall. That is now said outright.
  expect(wider.body).toEqual({ item: 'body.round', color: '#8d5a3b', tall: 80, wide: 120 });
  expect(wider.top).toEqual({ item: 'top.tee' });
  expect(sizeOf(wider)).toEqual({ tall: 80, wide: 120 });

  const usual = sized(wider, { tall: 100, wide: 100 });
  expect(usual.body).toEqual({ item: 'body.round', color: '#8d5a3b' });
  expect(sized({}, { tall: 90 }).body).toEqual({ item: 'body.round', tall: 90 });
  expectShaped(wider);
});

test('a new skin or a surprise leaves a body the size it was', () => {
  const big = sized({ body: { item: 'body.round', color: '#8d5a3b' } }, { tall: 130, wide: 115 });

  expect(tint(big, 'body', '#f2c9a0').body).toEqual({
    item: 'body.round',
    color: '#f2c9a0',
    tall: 130,
    wide: 115,
  });
  expect(wear(big, item('body.round')).body).toEqual(big.body);
  expect(surprise(big, new Set(), first).body).toEqual(big.body);
  // Nothing but a body has a size to keep.
  expect(tint({ top: { item: 'top.tee' } }, 'top', '#d62828').top).toEqual({
    item: 'top.tee',
    color: '#d62828',
  });
});

test('children’s heights end at Tall, and a grown-up’s goes on from there', () => {
  expect(HEIGHTS.named.map(({ at, name }) => [at, name])).toEqual([
    [80, 'Small'],
    [90, 'Middle'],
    [100, 'Tall'],
  ]);
  expect(HEIGHTS.smallest).toBe(80);
  expect(HEIGHTS.tallest).toBe(100);
  expect(HEIGHTS.grownUp).toBeGreaterThan(HEIGHTS.tallest);
  expect(WIDTHS.thinnest).toBeLessThan(100);
  expect(WIDTHS.widest).toBeGreaterThan(100);
});

test('a player picks the number they like on a shirt, from 0 to 99, or has none', () => {
  expect(numberOn({})).toBeUndefined();
  const twelve = numbered({ body: { item: 'body.round', color: '#c98a5e', tall: 90 } }, 12);
  expect(twelve.body).toEqual({ item: 'body.round', color: '#c98a5e', tall: 90, number: 12 });
  expect(numberOn(twelve)).toBe(12);
  expect(numberOn(numbered(twelve, 0))).toBe(0);
  // With none, the rest of the body is as it was.
  expect(numbered(twelve, undefined).body).toEqual({
    item: 'body.round',
    color: '#c98a5e',
    tall: 90,
  });
  // A number that can't be on a shirt is no number.
  expect(numberOn(numbered(twelve, 140))).toBeUndefined();
  expect(numberOn(numbered(twelve, -3))).toBeUndefined();
  // A player who hasn't dressed yet gets a body to put it on.
  expect(numbered({}, 7).body).toEqual({ item: 'body.round', number: 7 });
});

test('a number stays with a body whose size or skin changes', () => {
  const twelve: Avatar = { body: { item: 'body.round', color: '#c98a5e', number: 12 } };
  expect(numberOn(sized(twelve, { tall: 90 }))).toBe(12);
  expect(sized(twelve, { wide: 120 }).body).toEqual({
    item: 'body.round',
    color: '#c98a5e',
    wide: 120,
    number: 12,
  });
  expect(numberOn(tint(twelve, 'body', '#8d5a3b'))).toBe(12);
});
