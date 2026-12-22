// Sending what the store holds.
//
// The contract's promises, and where each is kept:
// - Nothing leaves the device's store until conduit says it has it: `pass` forgets a write
//   only after a 2xx.
// - Sent in order, a session before its runs and a run before its events: `pass` goes oldest
//   first, and stops at the first write it can't get an answer for.
// - Sent when it can be: `send` tries again by itself, after longer and longer waits.
// - Never thrown away: a write conduit refuses for good is marked and kept.
// - Held if nobody had picked themselves: a run recorded with nobody playing is left alone
//   here, with its events, until the lobby has asked whose game it was.
//
// A run's events are each written down by themselves, and sent together: up to a hundred in
// one call, which is what conduit takes.

import { sentence } from './api';
import { callAsDevice } from './device';
import { forget, held, refuse, type Write } from './store';

const FIRST_WAIT_MS = 5_000;
const LONGEST_WAIT_MS = 5 * 60_000;

// conduit's verdicts on the write itself. Sending it again would get the same answer.
// 404: something it names isn't there. 413: too big. 422: it doesn't match the contract.
// Every other failure is about the moment, not the write, and the write is tried again.
const REFUSALS = new Set([404, 413, 422]);

// conduit takes up to 100 events in a call, and a body of up to a megabyte.
const MOST_EVENTS = 100;
const MOST_BYTES = 900_000;

export type Outcome =
  /** Everything that can be sent has been. */
  | { finished: true }
  /** It stopped early. `waitMs` is how long conduit asked us to wait, if it said. */
  | { finished: false; waitMs?: number };

/** One go through the outbox, oldest first. */
export async function pass(): Promise<Outcome> {
  const toSend = (await held()).filter((write) => !write.refused && !write.nobodyPlaying);
  const dealtWith = new Set<number>();

  for (const write of toSend) {
    if (dealtWith.has(write.n)) continue;
    const together = eventsOf(write) ? sameRunsEvents(write, toSend, dealtWith) : [write];
    const body = together.length > 1 ? { events: together.flatMap(eventsOf) } : write.body;
    const ns = together.map((sent) => sent.n);

    let answer: Awaited<ReturnType<typeof callAsDevice>>;
    try {
      answer = await callAsDevice(write.method, write.path, body);
    } catch {
      // No connection, no answer in time, or the device couldn't join. Later writes may
      // depend on this one, so none of them go ahead of it.
      return { finished: false };
    }

    if (answer.status >= 200 && answer.status < 300) {
      // For events, conduit says how many it accepted and which it set aside. It has kept
      // every one of them either way, so the device can forget them all.
      await forget(...ns);
    } else if (REFUSALS.has(answer.status)) {
      await refuse(ns, answer.status, sentence(answer));
    } else {
      return {
        finished: false,
        ...(answer.retryAfter ? { waitMs: answer.retryAfter * 1000 } : {}),
      };
    }
    for (const n of ns) dealtWith.add(n);
  }
  return { finished: true };
}

/** The events a write holds, if it is one for `POST /runs/<run>/events`. */
function eventsOf(write: Write): unknown[] | undefined {
  if (write.method !== 'POST' || !write.path.endsWith('/events')) return undefined;
  const events = (write.body as { events?: unknown } | null)?.events;
  return Array.isArray(events) ? events : undefined;
}

// Every event still waiting for the same run as `first`, oldest first, for as many as one
// call can carry. The order between runs doesn't matter to conduit, only the run before its
// events, and the run's own write was queued ahead of all of them.
function sameRunsEvents(first: Write, toSend: Write[], dealtWith: Set<number>): Write[] {
  const together: Write[] = [];
  let events = 0;
  let bytes = 0;
  for (const write of toSend) {
    if (write.path !== first.path || dealtWith.has(write.n)) continue;
    const more = eventsOf(write);
    if (!more) continue;
    const size = new TextEncoder().encode(JSON.stringify(more)).length;
    // The first goes whatever its size: if it is too big by itself, conduit says so.
    if (together.length > 0 && (events + more.length > MOST_EVENTS || bytes + size > MOST_BYTES)) {
      break;
    }
    together.push(write);
    events += more.length;
    bytes += size;
  }
  return together;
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
