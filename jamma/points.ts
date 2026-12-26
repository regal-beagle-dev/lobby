// Points: what playing pays.
//
// The contract: jamma pays points itself, for what every game already reports, so no game
// pays more than another for the same work. Each payment is a `points` event in the run.
//
//   A right answer on the first try     2
//   A right answer on a later try       1
//   A run finished `won`                5, for the first three wins of the player's day
//                                          in each game
//
// A game adds a bonus for something of its own with `run.points(points, for)`.

export const FIRST_TRY = { points: 2, for: 'Right first time' };
export const LATER_TRY = { points: 1, for: 'Right in the end' };
export const WIN = { points: 5, for: 'Won' };

/** How many wins a day are paid for, for each player in each game. */
export const WINS_PAID_A_DAY = 3;

/** The most a game's own bonus can be. */
const MOST = 100;

export const isBonus = (points: unknown): points is number =>
  typeof points === 'number' && Number.isInteger(points) && points >= 1 && points <= MOST;

/** The day it is now where a player lives, as `2026-12-27`. UTC if their zone isn't known. */
export function dayIn(timeZone: string | undefined, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
