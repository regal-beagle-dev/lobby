import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { look, switchLook, wearLook } from './look';

// A page and a device, as far as the look needs them: a root element to put it on, a place
// to keep the choice, and the device's own setting.
let root: { dataset: Record<string, string> };
let kept: Map<string, string>;
let deviceIsDark: boolean;

beforeEach(() => {
  root = { dataset: {} };
  kept = new Map();
  deviceIsDark = false;
  vi.stubGlobal('document', { documentElement: root });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });
  vi.stubGlobal('matchMedia', () => ({ matches: deviceIsDark }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('with no choice made, the page is light, however the device is set', () => {
  deviceIsDark = true;
  wearLook();

  expect(root.dataset.look).toBe('light');
  expect(look()).toBe('light');
});

test('switching changes the look at once, and keeps the choice for the next page', () => {
  wearLook();

  expect(switchLook()).toBe('dark');
  expect(root.dataset.look).toBe('dark');
  expect(look()).toBe('dark');

  // The next page, in a game or the lobby, starts with nothing on its root.
  root.dataset = {};
  wearLook();
  expect(root.dataset.look).toBe('dark');
});

test('switching twice comes back to where it was', () => {
  expect(switchLook()).toBe('dark');
  expect(switchLook()).toBe('light');
  expect(kept.get('arcade-look')).toBe('light');
});

test('something else kept under that name is not taken for a look', () => {
  kept.set('arcade-look', 'sepia');
  wearLook();

  expect(root.dataset.look).toBe('light');
});

test('a browser that keeps nothing still changes its look, and nothing throws', () => {
  vi.stubGlobal('localStorage', {
    getItem: () => {
      throw new Error('storage is off');
    },
    setItem: () => {
      throw new Error('storage is off');
    },
  });

  expect(() => wearLook()).not.toThrow();
  expect(switchLook()).toBe('dark');
  expect(root.dataset.look).toBe('dark');
});
