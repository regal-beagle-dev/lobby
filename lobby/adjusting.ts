// What the page for grown-ups tells conduit: whose PIN this is, and what to change.
//
// The contract: `POST /pin` says whose PIN it is. `PATCH /settings` changes some of the
// arcade's own settings, and `PATCH /games/<game>/settings` some of a game's, each with the
// PIN again, and `null` puts one back. The same two under `/players/<player>/` change them
// for that player alone. A PIN that is nobody's is a 403, and after five of those every PIN
// is a 429 for a while.

import { type Answer, sentence } from '../jamma/api';
import { callAsDevice } from '../jamma/device';
import { hear } from '../jamma/points';
import { placeOf, type Values } from '../jamma/settings';
import { rememberSettings } from '../jamma/store';

/** Where a setting is kept: the arcade's own or a game's, for everyone or for one player. */
export type Place = { game?: string | undefined; player?: string | undefined };

const UNREACHABLE = "The arcade can't be reached right now.";

/** Whose PIN it is: the name they sign in with. It rejects with a sentence to show. */
export async function whose(pin: string): Promise<string> {
  const answer = await told('POST', '/pin', { pin });
  return String((answer.body as { name?: unknown } | null)?.name ?? '');
}

/**
 * Changes some settings in one place, and answers with all that is now changed there. It
 * rejects the way `whose` does.
 */
export async function adjust(
  pin: string,
  { game, player }: Place,
  changes: Record<string, number | string | null>,
): Promise<Values> {
  const answer = await told('PATCH', placeOf(game, player), { pin, settings: changes });
  const now = (answer.body as { settings?: Values } | null)?.settings ?? {};
  // This device goes by the change at once: its games, and what it pays.
  await rememberSettings(game, now, player).catch(() => {});
  if (!game && !player) hear(now);
  return now;
}

async function told(method: 'POST' | 'PATCH', path: string, body: unknown): Promise<Answer> {
  const answer = await callAsDevice(method, path, body).catch(() => {
    throw new Error(UNREACHABLE);
  });
  if (answer.status !== 200) throw new Error(refusal(answer));
  return answer;
}

/** What to tell a grown-up conduit said no to. */
export function refusal(answer: Answer): string {
  if (answer.status === 403) return "That isn't a grown-up's PIN.";
  if (answer.status === 429) {
    const minutes = Math.max(1, Math.ceil((answer.retryAfter ?? 60) / 60));
    return `Too many wrong PINs. Try again in ${minutes === 1 ? 'a minute' : `${minutes} minutes`}.`;
  }
  return sentence(answer);
}
