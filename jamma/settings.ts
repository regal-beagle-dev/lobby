// Settings: what a grown-up has adjusted, for the arcade and for each game.
//
// The contract: conduit keeps only what was changed, by key, in four places. `/settings` is
// the arcade's own for everyone and `/games/<game>/settings` one game's for everyone. The
// same two under `/players/<player>/` hold what was changed for that player alone. Nothing
// is merged there: whoever reads a setting takes the player's own, then everyone's, then
// its default. A game says what can be adjusted in its `arcade.json`, and reads the values
// with `jamma.settings()`.

import { callAsDevice } from './device';
import { gameHere } from './game';
import { nowPlaying } from './playing';
import { knownSettings, rememberSettings } from './store';

/** Settings by key, as conduit keeps them: each a whole number or a text. */
export type Values = Record<string, number | string>;

/** What a setting is worth to whoever reads it. Several of a set come as a list. */
export type Value = number | string | readonly string[];

/**
 * One thing a grown-up can adjust: a choice of words, several of a set of words, or a whole
 * number in a range.
 */
export type Setting = {
  key: string;
  /** What a grown-up reads. */
  name: string;
} & (
  | { choices: readonly string[]; several?: false; default: string }
  | { choices: readonly string[]; several: true; default: readonly string[] }
  | { min: number; max: number; default: number }
);

// The contract: lowercase letters and digits, in parts joined by dots or hyphens, up to 60.
const KEY = /^[a-z0-9]+([.-][a-z0-9]+)*$/;
const KEY_MAX = 60;

// A game asks at the start of a round. This is as long as it waits for conduit before
// going with the device's copy, or with the defaults.
const WAIT_FOR_SETTINGS_MS = 2_000;

/** Whether a setting can take a value. */
export function fits(setting: Setting, value: unknown): value is Value {
  if (!('choices' in setting)) {
    return (
      typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= setting.min &&
      value <= setting.max
    );
  }
  if (!setting.several) return typeof value === 'string' && setting.choices.includes(value);
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    new Set(value).size === value.length &&
    value.every((each) => setting.choices.includes(each))
  );
}

/**
 * What a setting is worth, from what conduit keeps for it, or nothing if that doesn't fit.
 * The contract: several of a set are kept as one text, the chosen words joined by commas.
 */
export function read(setting: Setting, kept: unknown): Value | undefined {
  const several = 'choices' in setting && setting.several;
  const value = several && typeof kept === 'string' ? kept.split(',') : kept;
  return fits(setting, value) ? value : undefined;
}

/** What conduit is sent for a value: a whole number or a text. */
export const keep = (value: Value): number | string =>
  typeof value === 'object' ? value.join(',') : value;

/** Whether two values of one setting are the same. Several of a set are, in any order. */
export function same(one: Value, other: Value): boolean {
  if (typeof one !== 'object' || typeof other !== 'object') return one === other;
  return one.length === other.length && one.every((each) => other.includes(each));
}

/** The settings an `arcade.json` declares. One that isn't shaped like a setting is left out. */
export function declared(said: unknown): Setting[] {
  if (!Array.isArray(said)) return [];
  const seen = new Set<string>();
  return said.flatMap((each): Setting[] => {
    const setting = shaped(each);
    if (!setting || seen.has(setting.key)) return [];
    seen.add(setting.key);
    return [setting];
  });
}

function shaped(said: unknown): Setting | undefined {
  if (typeof said !== 'object' || said === null) return undefined;
  const { key, name, choices, several, min, max, default: usual } = said as Record<string, unknown>;
  if (typeof key !== 'string' || key.length > KEY_MAX || !KEY.test(key)) return undefined;
  if (typeof name !== 'string' || name.trim() === '') return undefined;
  const about = { key, name: name.trim() };

  let setting: Setting | undefined;
  if (Array.isArray(choices) && choices.length > 0 && choices.every(isWord)) {
    const words = [...new Set(choices)];
    if (several !== true) setting = { ...about, choices: words, default: usual as string };
    // Kept as one text with commas between, so no choice may hold one.
    else if (words.every((word) => !word.includes(',')))
      setting = { ...about, choices: words, several: true, default: usual as string[] };
  } else if (Number.isInteger(min) && Number.isInteger(max) && (min as number) <= (max as number)) {
    setting = { ...about, min: min as number, max: max as number, default: usual as number };
  }
  return setting && fits(setting, usual) ? setting : undefined;
}

// A choice is a word or a few: short enough to read on a button.
const isWord = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 1 && value.length <= 40;

/**
 * Every setting, by key, at what a grown-up chose where that still fits, or at its default.
 * `layers` are what conduit keeps, least particular first: everyone's, then one player's.
 * The last that has a fitting value wins.
 */
export function inForce(
  settings: readonly Setting[],
  ...layers: readonly Values[]
): Record<string, Value> {
  return Object.fromEntries(
    settings.map((setting) => {
      const chosen = layers.reduce<Value | undefined>(
        (found, layer) => read(setting, layer[setting.key]) ?? found,
        undefined,
      );
      return [setting.key, chosen ?? setting.default];
    }),
  );
}

/**
 * What a grown-up has changed in one place: the arcade's own settings or one game's, for
 * everyone or for one player. From conduit when it answers promptly, otherwise from the
 * device's copy, and nothing when there is neither.
 */
export async function changed(game?: string, player?: string): Promise<Values> {
  const copy = await knownSettings(game, player).catch(() => undefined);
  // Left to finish even when it loses the race below, so the copy is newer next time.
  const fresh = fetchChanged(game, player);
  return (await Promise.race([fresh, after(WAIT_FOR_SETTINGS_MS)])) ?? copy ?? {};
}

/** Asks conduit, and keeps its answer as the device's copy. Nothing if it can't be asked. */
export async function fetchChanged(game?: string, player?: string): Promise<Values | undefined> {
  try {
    const answer = await callAsDevice('GET', placeOf(game, player));
    const values = (answer.body as { settings?: unknown } | null)?.settings;
    if (answer.status !== 200 || typeof values !== 'object' || values === null) return undefined;
    await rememberSettings(game, values as Values, player);
    return values as Values;
  } catch {
    return undefined;
  }
}

/** Where conduit keeps that place's settings. */
export const placeOf = (game?: string, player?: string): string =>
  `${player ? `/players/${player}` : ''}${game ? `/games/${game}` : ''}/settings`;

/**
 * For a game: every setting it declares, as a grown-up set them for whoever is playing.
 * With nobody picked they are everyone's.
 */
export async function settingsHere(): Promise<Record<string, Value>> {
  const game = gameHere();
  if (!game) return {};
  const player = (await nowPlaying().catch(() => undefined))?.player.id;
  const [mine, everyones, theirs] = await Promise.all([
    declaredBy(game),
    changed(game),
    player ? changed(game, player) : {},
  ]);
  return inForce(mine, everyones, theirs);
}

async function declaredBy(game: string): Promise<Setting[]> {
  try {
    const response = await fetch(`/play/${game}/arcade.json`, { cache: 'no-cache' });
    return declared(((await response.json()) as { settings?: unknown } | null)?.settings);
  } catch {
    return [];
  }
}

const after = (ms: number) => new Promise<undefined>((resolve) => setTimeout(resolve, ms));
