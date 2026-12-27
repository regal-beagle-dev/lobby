// Settings: what a grown-up has adjusted, for the arcade and for each game.
//
// The contract: conduit keeps only what was changed, by key, at `GET /settings` for the
// arcade's own and `GET /games/<game>/settings` for one game's. Whoever reads a setting
// knows its default. A game says what can be adjusted in its `arcade.json`, and reads the
// values with `jamma.settings()`.

import { callAsDevice } from './device';
import { gameHere } from './game';
import { knownSettings, rememberSettings } from './store';

/** Settings by key: what conduit lists, and what a game is handed. */
export type Values = Record<string, number | string>;

/** One thing a grown-up can adjust: a choice of words, or a whole number in a range. */
export type Setting = {
  key: string;
  /** What a grown-up reads. */
  name: string;
  /** What it is until someone changes it. */
  default: number | string;
} & ({ choices: readonly string[] } | { min: number; max: number });

// The contract: lowercase letters and digits, in parts joined by dots or hyphens, up to 60.
const KEY = /^[a-z0-9]+([.-][a-z0-9]+)*$/;
const KEY_MAX = 60;

// A game asks at the start of a round. This is as long as it waits for conduit before
// going with the device's copy, or with the defaults.
const WAIT_FOR_SETTINGS_MS = 2_000;

/** Whether a setting can take a value. */
export function fits(setting: Setting, value: unknown): value is number | string {
  if ('choices' in setting) return typeof value === 'string' && setting.choices.includes(value);
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= setting.min &&
    value <= setting.max
  );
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
  const { key, name, choices, min, max, default: usual } = said as Record<string, unknown>;
  if (typeof key !== 'string' || key.length > KEY_MAX || !KEY.test(key)) return undefined;
  if (typeof name !== 'string' || name.trim() === '') return undefined;
  const about = { key, name: name.trim() };

  let setting: Setting | undefined;
  if (Array.isArray(choices) && choices.length > 0 && choices.every(isWord)) {
    setting = { ...about, choices: [...new Set(choices)], default: usual as string };
  } else if (Number.isInteger(min) && Number.isInteger(max) && (min as number) <= (max as number)) {
    setting = { ...about, min: min as number, max: max as number, default: usual as number };
  }
  return setting && fits(setting, usual) ? setting : undefined;
}

// The contract: text of 1 to 40 characters is what conduit keeps.
const isWord = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 1 && value.length <= 40;

/** Every setting, by key, at what a grown-up chose where that still fits, or at its default. */
export function inForce(settings: readonly Setting[], changed: Values): Values {
  return Object.fromEntries(
    settings.map((setting) => {
      const chosen = changed[setting.key];
      return [setting.key, fits(setting, chosen) ? chosen : setting.default];
    }),
  );
}

/**
 * What a grown-up has changed: the arcade's own settings, or one game's. From conduit when
 * it answers promptly, otherwise from the device's copy, and nothing when there is neither.
 */
export async function changed(game?: string): Promise<Values> {
  const copy = await knownSettings(game).catch(() => undefined);
  // Left to finish even when it loses the race below, so the copy is newer next time.
  const fresh = fetchChanged(game);
  return (await Promise.race([fresh, after(WAIT_FOR_SETTINGS_MS)])) ?? copy ?? {};
}

/** Asks conduit, and keeps its answer as the device's copy. Nothing if it can't be asked. */
export async function fetchChanged(game?: string): Promise<Values | undefined> {
  try {
    const answer = await callAsDevice('GET', game ? `/games/${game}/settings` : '/settings');
    const values = (answer.body as { settings?: unknown } | null)?.settings;
    if (answer.status !== 200 || typeof values !== 'object' || values === null) return undefined;
    await rememberSettings(game, values as Values);
    return values as Values;
  } catch {
    return undefined;
  }
}

/** For a game: every setting it declares, as a grown-up set them. */
export async function settingsHere(): Promise<Values> {
  const game = gameHere();
  if (!game) return {};
  const [mine, adjusted] = await Promise.all([declaredBy(game), changed(game)]);
  return inForce(mine, adjusted);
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
