import { expect, test } from 'vitest';
import { BRIGHT, HAIR, isColor, SKIN, turned } from './colors';

test.each(['#000000', '#FFFFFF', '#6a3Fa0'])('%s is a color', (color) => {
  expect(isColor(color)).toBe(true);
});

test.each(['6a3fa0', '#6a3fa', '#6a3fa0ff', '#gggggg', 'purple', '', null, 7, undefined])(
  '%s is not a color',
  (color) => {
    expect(isColor(color)).toBe(false);
  },
);

test('a color turns towards white, towards black, or not at all', () => {
  expect(turned('#808080', 0.5)).toBe('#c0c0c0');
  expect(turned('#808080', -0.5)).toBe('#404040');
  expect(turned('#6a3fa0', 0)).toBe('#6a3fa0');
  expect(turned('#6a3fa0', 1)).toBe('#ffffff');
  expect(turned('#6a3fa0', -1)).toBe('#000000');
});

test('every color the dressing room offers is one the contract takes', () => {
  for (const color of [...SKIN, ...HAIR, ...BRIGHT]) expect(isColor(color)).toBe(true);
});
