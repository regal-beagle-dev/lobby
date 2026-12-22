// Sending what the store holds.
//
// The contract's promises, and where each is kept:
// - Nothing leaves the device's store until conduit says it has it: `pass` forgets a write
//   only after a 2xx.
// - Sent in order, a session before its runs and a run before its events: `pass` goes oldest
//   first, and stops at the first write it can't get an answer for.
// - Sent when it can be: `send` tries again by itself, after longer and longer waits.
// - Never thrown away: a write conduit refuses for good is marked and kept.

import { sentence } from './api';
import { callAsDevice } from './device';
import { forget, held, refuse } from './store';

const FIRST_WAIT_MS = 5_000;
const LONGEST_WAIT_MS = 5 * 60_000;

// conduit's verdicts on the write itself. Sending it again would get the same answer.
// 404: something it names isn't there. 413: too big. 422: it doesn't match the contract.
// Every other failure is about the moment, not the write, and the write is tried again.
const REFUSALS = new Set([404, 413, 422]);

export type Outcome =
  /** Everything that can be sent has been. */
  | { finished: true }
  /** It stopped early. `waitMs` is how long conduit asked us to wait, if it said. */
  | { finished: false; waitMs?: number };

/** One go through the outbox, oldest first. */
export async function pass(): Promise<Outcome> {
  for (const write of await held()) {
    if (write.refused) continue;

    let answer: Awaited<ReturnType<typeof callAsDevice>>;
    try {
      answer = await callAsDevice(write.method, write.path, write.body);
    } catch {
      // No connection, no answer in time, or the device couldn't join. Later writes may
      // depend on this one, so none of them go ahead of it.
      return { finished: false };
    }

    if (answer.status >= 200 && answer.status < 300) {
      await forget(write.n);
    } else if (REFUSALS.has(answer.status)) {
      await refuse(write.n, answer.status, sentence(answer));
    } else {
      return {
        finished: false,
        ...(answer.retryAfter ? { waitMs: answer.retryAfter * 1000 } : {}),
      };
    }
  }
  return { finished: true };
}

let running = false;
let askedAgain = false;
let wait = FIRST_WAIT_MS;
let retry: ReturnType<typeof setTimeout> | undefined;

/**
 * Something was queued: send the outbox. It returns at once and never throws, so a game is
 * never held up by it, and it can be called after every single write.
 *
 * If the last try failed and another is already waiting its turn, this leaves it waiting.
 * A game that keeps recording with no connection doesn't then try conduit on every event.
 */
export function send(): void {
  if (retry === undefined) go();
}

/** The connection is back, or a page has just opened: try now, whatever was planned. */
export function sendNow(): void {
  clearTimeout(retry);
  retry = undefined;
  wait = FIRST_WAIT_MS;
  go();
}

function go(): void {
  if (running) {
    // Something may have been queued since the pass under way read the outbox.
    askedAgain = true;
    return;
  }
  running = true;

  onePageAtATime(pass)
    .then(
      (outcome) => outcome,
      (): Outcome => ({ finished: false }),
    )
    .then((outcome) => {
      running = false;
      const again = askedAgain;
      askedAgain = false;

      if (!outcome.finished) {
        // What was queued meanwhile sits behind the write that failed, so it waits too.
        retry = setTimeout(() => {
          retry = undefined;
          go();
        }, outcome.waitMs ?? wait);
        wait = Math.min(wait * 2, LONGEST_WAIT_MS);
      } else if (again) {
        go();
      } else {
        wait = FIRST_WAIT_MS;
      }
    });
}

// The lobby and a game can be open at once, each with its own jamma and one shared outbox.
// The browser's lock lets one of them send at a time. Sending twice would do no harm, since
// conduit takes the same write again without changing anything, but it would be wasted work.
function onePageAtATime(work: () => Promise<Outcome>): Promise<Outcome> {
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request('jamma-outbox', work) : work();
}
