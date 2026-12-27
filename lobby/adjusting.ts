// What the page for grown-ups tells conduit: whose PIN this is, and what to change.
//
// The contract: `POST /pin` says whose PIN it is. `PATCH /settings` changes some of the
// arcade's own settings, and `PATCH /games/<game>/settings` some of a game's, each with the
// PIN again, and `null` puts one back. A PIN that is nobody's is a 403, and after five of
// those every PIN is a 429 for a while.

import { type Answer, sentence } from '../jamma/api';
import { callAsDevice } from '../jamma/device';
import { hear } from '../jamma/points';
import type { Values } from '../jamma/settings';
import { rememberSettings } from '../jamma/store';

const UNREACHABLE = "The arcade can't be reached right now.";

/** Whose PIN it is: the name they sign in with. It rejects with a sentence to show. */
export async function whose(pin: string): Promise<string> {
  const answer = await told('POST', '/pin', { pin });
  return String((answer.body as { name?: unknown } | null)?.name ?? '');
}

/**
 * Changes some of the arcade's own settings, or some of a game's, and answers with all that
 * is now changed there. It rejects the way `whose` does.
 */
export async function adjust(
  pin: string,
  game: string | undefined,
  changes: Record<string, number | string | null>,
): Promise<Values> {
  const path = game ? `/games/${game}/settings` : '/settings';
  const answer = await told('PATCH', path, { pin, settings: changes });
  const now = (answer.body as { settings?: Values } | null)?.settings ?? {};
  // This device goes by the change at once: its games, and what it pays.
  await rememberSettings(game, now).catch(() => {});
  if (!game) hear(now);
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
