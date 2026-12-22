import { afterEach, expect, test, vi } from 'vitest';
import { newId } from './ids';

afterEach(() => {
  vi.restoreAllMocks();
});

test('an id is its prefix, an underscore and 24 letters and digits', () => {
  // The pattern is the contract's own, from docs/api.md.
  expect(newId('dev')).toMatch(/^dev_[0-9A-Za-z]{24}$/);
  expect(newId('ses')).toMatch(/^[a-z]{3}_[0-9A-Za-z]{24}$/);
});

test('no two ids are the same', () => {
  const ids = new Set(Array.from({ length: 5000 }, () => newId('evt')));
  expect(ids.size).toBe(5000);
});

test('the randomness comes from the secure source', () => {
  const secure = vi.spyOn(crypto, 'getRandomValues');
  newId('run');
  expect(secure).toHaveBeenCalled();
});

test('every letter and digit turns up', () => {
  const seen = new Set(
    Array.from({ length: 500 }, () => newId('sav').slice(4)).flatMap((random) => [...random]),
  );
  expect(seen.size).toBe(62);
});

test('a byte that would favour some characters is thrown away', () => {
  // 248 to 255 would land on the first eight characters a second time. Feed only those
  // first, then zeros: the id must be made of the zeros alone.
  let calls = 0;
  vi.spyOn(crypto, 'getRandomValues').mockImplementation((bytes) => {
    (bytes as Uint8Array).fill(calls === 0 ? 250 : 0);
    calls += 1;
    return bytes;
  });

  expect(newId('dev')).toBe(`dev_${'0'.repeat(24)}`);
  expect(calls).toBe(2);
});
