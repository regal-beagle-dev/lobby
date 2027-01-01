import { expect, test } from 'vitest';
import { itemCalled, items } from '../jamma/avatar/items';
import { COSTS, costOf, HIDING, hidingOf, isHidden, priced } from './costs';

const crown = itemCalled('head.crown');
const tee = itemCalled('top.tee');
const partyHat = itemCalled('head.party-hat');
if (!crown || !tee || !partyHat) throw new Error('the list has lost an item these tests use');

test('an item with a cost has a setting for it, named after the item', () => {
  expect(costOf(crown)).toEqual({
    key: 'cost.head.crown',
    name: 'Crown',
    min: 0,
    max: 10_000,
    default: crown.cost,
  });
});

test('a free item, and one that can only be won or given, have no cost to change', () => {
  expect(tee.cost).toBe(0);
  expect(partyHat.cost).toBeNull();

  expect(costOf(tee)).toBeUndefined();
  expect(costOf(partyHat)).toBeUndefined();
});

test('the costs a grown-up can change are every item that has one, in the list’s order', () => {
  const withACost = items.filter((item) => typeof item.cost === 'number' && item.cost > 0);

  expect(COSTS.map(({ item }) => item.id)).toEqual(withACost.map((item) => item.id));
  expect(COSTS.length).toBeGreaterThan(10);
  // Every key is one conduit takes.
  for (const { setting } of COSTS) expect(setting.key).toMatch(/^[a-z0-9]+([.-][a-z0-9]+)*$/);
});

test('an item costs what a grown-up gave it', () => {
  expect(priced(crown, { 'cost.head.crown': 80 }).cost).toBe(80);
  expect(priced(crown, { 'cost.head.crown': 80 })).toMatchObject({
    id: 'head.crown',
    name: 'Crown',
  });
});

test('a cost of 0 makes it free for everyone', () => {
  expect(priced(crown, { 'cost.head.crown': 0 }).cost).toBe(0);
});

test('with nothing changed, or a cost that doesn’t fit, it costs what it shipped with', () => {
  expect(priced(crown, {})).toBe(crown);
  for (const not of [-1, 10_001, 12.5, '80']) {
    expect(priced(crown, { 'cost.head.crown': not })).toBe(crown);
  }
});

test('a cost set for an item that has none to change is ignored', () => {
  expect(priced(tee, { 'cost.top.tee': 50 })).toBe(tee);
  expect(priced(partyHat, { 'cost.head.party-hat': 50 })).toBe(partyHat);
});

const polo = itemCalled('top.polo');
if (!polo) throw new Error('the list has lost an item these tests use');

test('an item that isn’t free from the start can be hidden, and a free one can’t', () => {
  expect(hidingOf(polo)).toEqual({
    key: 'hidden.top.polo',
    name: 'Polo shirt',
    choices: ['yes', 'no'],
    default: 'yes',
  });
  expect(hidingOf(crown)?.default).toBe('no');
  expect(hidingOf(partyHat)?.default).toBe('no');
  expect(hidingOf(tee)).toBeUndefined();
  expect(HIDING.map(({ item }) => item)).toEqual(items.filter((item) => item.cost !== 0));
});

test('an item is hidden as it shipped, until a grown-up says otherwise', () => {
  expect(isHidden(polo, {})).toBe(true);
  expect(isHidden(crown, {})).toBe(false);
  expect(isHidden(tee, {})).toBe(false);

  expect(isHidden(polo, { 'hidden.top.polo': 'no' })).toBe(false);
  expect(isHidden(crown, { 'hidden.head.crown': 'yes' })).toBe(true);
});

test('a say on hiding that doesn’t fit is as if nothing was said', () => {
  expect(isHidden(polo, { 'hidden.top.polo': 'maybe' })).toBe(true);
  expect(isHidden(polo, { 'hidden.top.polo': 0 })).toBe(true);
  expect(isHidden(tee, { 'hidden.top.tee': 'yes' })).toBe(false);
});

test('everything new to unlock ships hidden, so a grown-up lets each one out', () => {
  const shipped = items.filter((item) => item.hidden).map((item) => item.id);

  expect(shipped).toHaveLength(32);
  for (const id of [
    'beard.mustache',
    'top.zip-jacket',
    'bottom.slacks',
    'socks.high',
    'feet.high-tops',
    'head.backwards-cap',
    // A catcher's gear, which a game puts on its catcher whether or not anybody has it.
    'head.catchers-helmet',
    'top.chest-protector',
    'feet.shin-guards',
  ]) {
    expect(shipped).toContain(id);
  }
  expect(shipped).not.toContain('head.cap');
});
