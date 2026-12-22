import { expect, test } from 'vitest';
import type { Write } from '../jamma/store';
import { asFile, sortOut } from './holding';

let order = 0;
const write = (
  method: 'PUT' | 'POST',
  path: string,
  body: unknown,
  more: Partial<Write> = {},
): Write => {
  order += 1;
  return { n: order, method, path, body, queuedAt: '2026-12-20T18:00:00.000Z', ...more };
};
const refusedWith = (status: number, reason: string) => ({
  refused: { status, reason, at: '2026-12-20T18:00:05.000Z' },
});
const nobodys = { nobodyPlaying: true } as const;

const run = (name: string, game: string, more: Partial<Write> = {}) =>
  write(
    'PUT',
    `/runs/run_${name}`,
    { session: null, game, startedAt: '2026-12-20T17:59:00Z' },
    more,
  );
const events = (name: string, list: unknown[], more: Partial<Write> = {}) =>
  write('POST', `/runs/run_${name}/events`, { events: list }, more);

test('a device holding nothing has nothing to show', () => {
  expect(sortOut([])).toEqual({ nobodys: [], waiting: 0, refused: [] });
});

test('a run played with nobody picked is listed once, with its game and how it ended', () => {
  const sorted = sortOut([
    run('a', 'tic-tac-toe', nobodys),
    events('a', [{ seq: 1, type: 'level', outcome: 'started' }], nobodys),
    events('a', [{ seq: 2, type: 'finish', outcome: 'won' }], nobodys),
  ]);

  expect(sorted).toEqual({
    nobodys: [
      { run: 'run_a', game: 'tic-tac-toe', startedAt: '2026-12-20T17:59:00Z', outcome: 'won' },
    ],
    waiting: 0,
    refused: [],
  });
});

test('a run that never finished has no ending to show', () => {
  const [unfinished] = sortOut([
    run('a', 'moria', nobodys),
    events('a', [{ seq: 1, type: 'level', outcome: 'passed' }], nobodys),
  ]).nobodys;

  expect(unfinished).toEqual({ run: 'run_a', game: 'moria', startedAt: '2026-12-20T17:59:00Z' });
});

test("two nobody's runs are listed apart, each with its own ending", () => {
  const sorted = sortOut([
    run('a', 'moria', nobodys),
    run('b', 'tic-tac-toe', nobodys),
    events('b', [{ seq: 1, type: 'finish', outcome: 'tied' }], nobodys),
    events('a', [{ seq: 1, type: 'finish', outcome: 'lost' }], nobodys),
  ]);

  expect(sorted.nobodys.map(({ run, outcome }) => [run, outcome])).toEqual([
    ['run_a', 'lost'],
    ['run_b', 'tied'],
  ]);
});

test('what is only waiting for the arcade is counted, whatever it is', () => {
  const sorted = sortOut([
    write('PUT', '/sessions/ses_a', {}),
    run('a', 'moria'),
    events('a', [{ seq: 1 }]),
    write('PUT', '/players/plr_a/games/moria/saves/sav_a', {}),
    run('b', 'moria', nobodys),
  ]);

  expect(sorted.waiting).toBe(4);
  expect(sorted.nobodys).toHaveLength(1);
});

test.each([
  [write('PUT', '/sessions/ses_a', {}), 'A turn at playing'],
  [run('a', 'tic-tac-toe'), 'A game of tic-tac-toe'],
  [events('a', [{ seq: 1 }]), 'Part of a game'],
  [write('PUT', '/players/plr_a/games/escape-moria/saves/sav_a', {}), 'A save in escape-moria'],
  [write('PUT', '/something/new', {}), 'PUT /something/new'],
])('what the arcade refused is said in a few words, with its reason', (held, what) => {
  const { refused, waiting } = sortOut([
    { ...held, ...refusedWith(422, 'startedAt must be a time') },
  ]);

  expect(refused).toEqual([{ n: held.n, what, reason: 'startedAt must be a time' }]);
  expect(waiting).toBe(0);
});

test('the file holds every write as it would have been sent, and says whose device it is', () => {
  const writes = [
    write('PUT', '/sessions/ses_a', { player: 'plr_a' }),
    run('a', 'moria', nobodys),
    events('a', [{ seq: 1, type: 'finish' }], refusedWith(404, 'No such run')),
  ];

  const file = asFile('dev_543a2xEDC0lLkBu47wi09qTJ', writes, new Date('2026-12-21T09:30:00Z'));

  expect(file.name).toBe('arcade-unsent-2026-12-21-543a2x.json');
  expect(JSON.parse(file.text)).toEqual({
    device: 'dev_543a2xEDC0lLkBu47wi09qTJ',
    downloadedAt: '2026-12-21T09:30:00.000Z',
    writes: [
      {
        method: 'PUT',
        path: '/sessions/ses_a',
        body: { player: 'plr_a' },
        queuedAt: '2026-12-20T18:00:00.000Z',
      },
      {
        method: 'PUT',
        path: '/runs/run_a',
        body: { session: null, game: 'moria', startedAt: '2026-12-20T17:59:00Z' },
        queuedAt: '2026-12-20T18:00:00.000Z',
        nobodyPlaying: true,
      },
      {
        method: 'POST',
        path: '/runs/run_a/events',
        body: { events: [{ seq: 1, type: 'finish' }] },
        queuedAt: '2026-12-20T18:00:00.000Z',
        refused: { status: 404, reason: 'No such run', at: '2026-12-20T18:00:05.000Z' },
      },
    ],
  });
});
