import { afterEach, expect, test, vi } from 'vitest';
import { gameHere } from './game';

afterEach(() => {
  vi.unstubAllGlobals();
});

test.each([
  ['/play/tic-tac-toe/', 'tic-tac-toe'],
  ['/play/tic-tac-toe/index.html', 'tic-tac-toe'],
  ['/play/moria2', 'moria2'],
  ['/', undefined],
  ['/play/', undefined],
  ['/play/Not_A_Game/', undefined],
  ['/elsewhere/play/tic-tac-toe/', undefined],
  [`/play/${'a'.repeat(63)}/`, 'a'.repeat(63)],
  [`/play/${'a'.repeat(64)}/`, undefined],
])('at %s the game is %s', (address, game) => {
  vi.stubGlobal('location', { pathname: address });
  expect(gameHere()).toBe(game);
});

test('where there is no address at all, there is no game', () => {
  vi.stubGlobal('location', undefined);
  expect(gameHere()).toBeUndefined();
});
