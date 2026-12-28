// Points: what playing pays.
//
// The contract: jamma pays points itself, for what every game already reports, so no game
// pays more than another for the same work. Each payment is a `points` event in the run.
// What each thing pays is one of the arcade's own settings, so a grown-up can change it,
// and the numbers here are what it pays until one does.
//
// A game adds a bonus for something of its own with `run.points(points, for)`.

import { fetchChanged, inForce, type Setting, type Values } from './settings';
import { knownSettings } from './store';

/** What playing pays, as the settings the page for grown-ups shows. */
export const PAY = [
  {
    key: 'points.first-try',
    name: 'A right answer on the first try',
    min: 0,
    max: 100,
    default: 2,
  },
  { key: 'points.later-try', name: 'A right answer on a later try', min: 0, max: 100, default: 1 },
  { key: 'points.win', name: 'A win', min: 0, max: 100, default: 5 },
  {
    key: 'points.wins-a-day',
    name: 'Wins paid for in a day, in each game',
    min: 0,
    max: 20,
    default: 3,
  },
  {
    key: 'points.seconds-a-bonus',
    name: 'Seconds left that earn one more point. 0 pays no bonus',
    min: 0,
    max: 60,
    default: 10,
  },
] as const satisfies readonly Setting[];

type Paid = 'points.first-try' | 'points.later-try' | 'points.win';

// What a player reads beside each payment.
const FOR: Record<Paid, string> = {
  'points.first-try': 'Right first time',
  'points.later-try': 'Right in the end',
  'points.win': 'Won',
};

let pays = inForce(PAY, {});

/** Takes what a grown-up has changed. Anything that doesn't fit stays as it shipped. */
export function hear(changed: Values): void {
  pays = inForce(PAY, changed);
}

/** The `points` event for a right answer or a win, or nothing when it pays nothing. */
export function payFor(what: Paid): { points: number; for: string } | undefined {
  const points = pays[what] as number;
  return points > 0 ? { points, for: FOR[what] } : undefined;
}

/** How many wins a day are paid for, for each player in each game. */
export const winsPaidADay = (): number => pays['points.wins-a-day'] as number;

/**
 * The `points` event for answering fast, or nothing when it earns none. The contract: the
 * seconds that were left, divided by the arcade's setting and rounded, and no more than a
 * game's own bonus can be.
 */
export function payForSpeed(secondsLeft: number): { points: number; for: string } | undefined {
  const aPoint = pays['points.seconds-a-bonus'] as number;
  if (aPoint <= 0 || !(secondsLeft > 0)) return undefined;
  const points = Math.min(MOST, Math.round(secondsLeft / aPoint));
  return points > 0 ? { points, for: 'Fast answer' } : undefined;
}

/**
 * Learns what playing pays now: from this device's copy at once, then from conduit. A page
 * calls it when it opens, so a game pays the newest it has heard without ever waiting.
 */
export async function learnPay(): Promise<void> {
  const copy = await knownSettings(undefined).catch(() => undefined);
  if (copy) hear(copy);
  const fresh = await fetchChanged();
  if (fresh) hear(fresh);
}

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
