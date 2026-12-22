// Runs and events: what a game reports while it is played.
//
// The contract: a run is one game played once, within a session. Its events are numbered
// from 1 in the order they happened, and three types mean the same thing in every game:
// `level`, `answer` and `finish`. jamma makes the ids, numbers the events, stamps the time
// on each and times each answer, so every game measures the same way.
//
// Every call here returns at once. What it records is written to the device first, in the
// order the game called, and the outbox sends it when it can.

import { newId } from './ids';
import { send } from './outbox';
import { nowPlaying } from './playing';
import { queue, queueBehindRun } from './store';
import { inView } from './view';

/** What a game says about a question it is showing. */
export type Asked = {
  /** What it practices, such as `math.multiply`. */
  skill?: string;
  /** What was asked, as the player saw it. */
  question?: string;
  /** Every choice offered, in the order shown. */
  choices?: unknown[];
  /** The right choice. */
  correct?: unknown;
};

export type Question = {
  /** The player picked a choice. The first call is the first try, the next the second. */
  pick(choice: unknown): void;
  /** Time ran out before the player picked. */
  timeUp(): void;
};

export type Finish = {
  outcome?: 'won' | 'lost' | 'tied' | 'completed';
  /** A whole number where higher is better. Leave it out if the game has none. */
  score?: number;
  /** Anything else worth counting, as names and whole numbers. */
  stats?: Record<string, number>;
};

export type Run = {
  /** The player reached or left a level, chapter or stage. */
  level(level: string, outcome: 'started' | 'passed' | 'failed'): void;
  /** The game is showing a question. Its time starts now. */
  ask(asked: Asked): Question;
  /** The run is over. Nothing called on it afterwards is recorded. */
  finish(result?: Finish): void;
};

/** A run that records nothing, for a page that isn't a game or a jamma that can't work. */
export const noRun: Run = {
  level() {},
  ask: () => ({ pick() {}, timeUp() {} }),
  finish() {},
};

/** A game's name is its folder in the address: `/play/<game>/`. */
export function gameHere(): string | undefined {
  const address = globalThis.location?.pathname ?? '';
  return /^\/play\/([a-z0-9-]{1,63})(\/|$)/.exec(address)?.[1];
}

export function startRun(about?: { version?: unknown }): Run {
  const game = gameHere();
  if (!game) return noRun;

  const run = newId('run');
  const path = `/runs/${run}`;
  const startedAt = new Date().toISOString();
  // conduit takes any version that isn't blank. A game that forgot its own still counts.
  const version = String(about?.version ?? '').trim() || 'unknown';

  let nobodyPlaying = false;
  let seq = 0;
  let over = false;

  // One thing at a time, in the order the game called: the run first, then each event.
  // A step that fails is given up on, and the next still gets its turn.
  let writing: Promise<void> = Promise.resolve();
  const write = (step: () => Promise<unknown>) => {
    writing = writing.then(step).then(send, () => {});
  };

  write(async () => {
    const playing = await nowPlaying();
    // With nobody picked there is no session to record it under. It waits on the device,
    // with its events, until the lobby has asked whose game it was.
    nobodyPlaying = !playing;
    const body = { session: playing?.session ?? null, room: null, game, version, startedAt };
    await queue({ method: 'PUT', path, body }, nobodyPlaying);
  });

  function record(type: string, fields: Record<string, unknown>): void {
    if (over) return;
    // The number is taken even if the event then can't be written down. The gap it leaves
    // marks the run incomplete, which is the truth.
    seq += 1;
    const event = { id: newId('evt'), seq, at: new Date().toISOString(), type, ...fields };
    // Through JSON and back, here and now. What is stored is then exactly what will be sent,
    // a value the store can't hold, such as a function, never costs the whole event, and a
    // game that goes on to change the list or object it passed doesn't change the record.
    const body = { events: [JSON.parse(JSON.stringify(event))] };
    write(async () => {
      const events = { method: 'POST' as const, path: `${path}/events`, body };
      await (nobodyPlaying ? queueBehindRun(run, events) : queue(events));
    });
  }

  return {
    level(level, outcome) {
      quietly(() => record('level', { level, outcome }));
    },

    ask(asked) {
      const shown = inView();
      let tries = 0;
      let answered = false;

      const answer = (picked: unknown) => {
        // Once they have it right, or time is up, the question is over. A second click on
        // the right answer isn't another try.
        if (answered) return;
        answered = picked === null || picked === asked?.correct;
        tries += 1;
        record('answer', {
          skill: asked?.skill,
          question: asked?.question,
          choices: asked?.choices,
          correct: asked?.correct,
          picked,
          attempt: tries,
          ms: Math.max(0, Math.round(inView() - shown)),
        });
      };

      return {
        pick: (choice) => quietly(() => answer(choice ?? null)),
        timeUp: () => quietly(() => answer(null)),
      };
    },

    finish(result) {
      quietly(() => {
        try {
          record('finish', {
            outcome: result?.outcome,
            score: result?.score,
            stats: result?.stats,
          });
        } finally {
          over = true;
        }
      });
    },
  };
}

function quietly(work: () => void): void {
  try {
    work();
  } catch {
    // The game plays on without jamma.
  }
}
