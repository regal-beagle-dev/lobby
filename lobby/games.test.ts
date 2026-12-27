import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { shelf, whereToWin } from './games';

// A stand-in for the arcade: what is at each address, or nothing.
let arcade: Record<string, unknown>;
let asked: string[];

beforeEach(() => {
  arcade = {};
  asked = [];
  vi.stubGlobal('location', { href: 'https://arcade.example/' });
  vi.stubGlobal('fetch', async (address: string) => {
    asked.push(address);
    if (!(address in arcade)) return new Response('Not found', { status: 404 });
    const there = arcade[address];
    return typeof there === 'string' ? new Response(there) : Response.json(there);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('each game on the list is on the shelf, with what it says about itself', async () => {
  arcade['/games.json'] = { games: ['tic-tac-toe'] };
  arcade['/play/tic-tac-toe/arcade.json'] = { title: 'Tic-Tac-Toe', picture: 'picture.svg' };

  expect(await shelf()).toEqual([
    {
      name: 'tic-tac-toe',
      address: '/play/tic-tac-toe/',
      title: 'Tic-Tac-Toe',
      picture: 'https://arcade.example/play/tic-tac-toe/picture.svg',
    },
  ]);
});

test("the shelf keeps the list's order", async () => {
  arcade['/games.json'] = { games: ['moria', 'tic-tac-toe', 'asteroids'] };

  expect((await shelf()).map((game) => game.name)).toEqual(['moria', 'tic-tac-toe', 'asteroids']);
});

test("a picture's address is taken from the game's own folder", async () => {
  arcade['/games.json'] = { games: ['a', 'b', 'c'] };
  arcade['/play/a/arcade.json'] = { title: 'A', picture: 'art/cover.png' };
  arcade['/play/b/arcade.json'] = { title: 'B', picture: './cover.png' };
  arcade['/play/c/arcade.json'] = { title: 'C', picture: '/play/c/cover.png' };

  expect((await shelf()).map((game) => game.picture)).toEqual([
    'https://arcade.example/play/a/art/cover.png',
    'https://arcade.example/play/b/cover.png',
    'https://arcade.example/play/c/cover.png',
  ]);
});

test.each([
  ['no arcade.json', undefined],
  ['an arcade.json that is not JSON', '<html>'],
  ['an arcade.json that says nothing', {}],
  ['an arcade.json with a blank title', { title: '  ', picture: '' }],
  ['an arcade.json with the wrong kinds of thing', { title: 7, picture: ['x'] }],
  ['an arcade.json that is null', null],
])('a game with %s is still on the shelf, under its folder name', async (_what, there) => {
  arcade['/games.json'] = { games: ['mystery'] };
  if (there !== undefined) arcade['/play/mystery/arcade.json'] = there;

  expect(await shelf()).toEqual([{ name: 'mystery', address: '/play/mystery/', title: 'mystery' }]);
});

test.each([
  ['no list at all', undefined],
  ['a list that is not JSON', 'oops'],
  ['a list with no games in it', { games: [] }],
  ['something that is not a list', { games: 'tic-tac-toe' }],
  ['a bare list, without its name', ['tic-tac-toe']],
  ['null', null],
])('with %s the shelf is empty', async (_what, there) => {
  if (there !== undefined) arcade['/games.json'] = there;

  expect(await shelf()).toEqual([]);
});

test('names that could not be a game are left off, and a name listed twice is there once', async () => {
  arcade['/games.json'] = {
    games: ['tic-tac-toe', '../admin', 'Has Spaces', 7, 'tic-tac-toe', '', 'a'.repeat(64), 'ok-2'],
  };

  expect((await shelf()).map((game) => game.name)).toEqual(['tic-tac-toe', 'ok-2']);
  expect(asked).toEqual(['/games.json', '/play/tic-tac-toe/arcade.json', '/play/ok-2/arcade.json']);
});

test('with no connection it says so, rather than show an empty shelf', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));

  await expect(shelf()).rejects.toThrow('Failed to fetch');
});

test('one game that cannot be reached does not take the others off the shelf', async () => {
  arcade['/games.json'] = { games: ['up', 'down'] };
  arcade['/play/up/arcade.json'] = { title: 'Up' };
  const answer = globalThis.fetch;
  vi.stubGlobal('fetch', (address: string) =>
    address.startsWith('/play/down/')
      ? Promise.reject(new TypeError('Failed to fetch'))
      : answer(address),
  );

  expect((await shelf()).map((game) => game.title)).toEqual(['Up', 'down']);
});

test('a game says what it awards, and anything that isn’t an award is left out', async () => {
  arcade['/games.json'] = { games: ['keepy-uppy'] };
  arcade['/play/keepy-uppy/arcade.json'] = {
    title: 'Keepy Uppy',
    awards: [
      { item: 'hand.balloon', for: 'Reach 10 bumps' },
      { item: 'head.party-hat' },
      { item: 7, for: 'Nothing' },
      'head.crown',
      { item: 'head.crown', for: '  ' },
    ],
  };

  expect((await shelf())[0]?.awards).toEqual([{ item: 'hand.balloon', for: 'Reach 10 bumps' }]);
});

test('a game says what a grown-up can adjust, and anything that isn’t a setting is left out', async () => {
  const questions = {
    key: 'questions',
    name: 'Questions in a round',
    min: 5,
    max: 20,
    default: 10,
  };
  arcade['/games.json'] = { games: ['catch-the-answer'] };
  arcade['/play/catch-the-answer/arcade.json'] = {
    title: 'Catch the Answer',
    settings: [questions, { key: 'Speed', name: 'Speed', choices: ['slow'], default: 'slow' }],
  };

  expect((await shelf())[0]?.settings).toEqual([questions]);
});

test('a game with nothing to adjust says nothing about settings', async () => {
  arcade['/games.json'] = { games: ['tic-tac-toe'] };
  arcade['/play/tic-tac-toe/arcade.json'] = { title: 'Tic-Tac-Toe', settings: [] };

  expect((await shelf())[0]).not.toHaveProperty('settings');
});

test('a game that awards nothing says nothing about awards', async () => {
  arcade['/games.json'] = { games: ['tic-tac-toe'] };
  arcade['/play/tic-tac-toe/arcade.json'] = { title: 'Tic-Tac-Toe', awards: 'none' };

  expect((await shelf())[0]).not.toHaveProperty('awards');
});

test('an item is won in the first game on the shelf that awards it', () => {
  const places = whereToWin([
    {
      name: 'a',
      address: '/play/a/',
      title: 'First',
      awards: [{ item: 'head.crown', for: 'Win' }],
    },
    {
      name: 'b',
      address: '/play/b/',
      title: 'Second',
      awards: [
        { item: 'head.crown', for: 'Win twice' },
        { item: 'hand.balloon', for: 'Play' },
      ],
    },
    { name: 'c', address: '/play/c/', title: 'Third' },
  ]);

  expect(places.get('head.crown')).toEqual({ title: 'First', for: 'Win' });
  expect(places.get('hand.balloon')).toEqual({ title: 'Second', for: 'Play' });
  expect(places.get('head.cap')).toBeUndefined();
});
