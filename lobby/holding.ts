// What this device is still holding, sorted out for a person to read.
//
// The contract's promises behind it: what a game records is written to the device before it
// is sent, and leaves only when conduit has it. What was recorded with nobody picked waits
// until the lobby has asked whose game it was. And whatever a device hasn't sent can be
// downloaded as a file, for a computer that can't reconnect.

import type { Write } from '../jamma/store';

/** A run played with nobody picked, for "whose game was it?". */
export type NobodysRun = {
  run: string;
  game: string;
  startedAt: string;
  /** How it ended, if it did. */
  outcome?: string;
};

/** A write conduit refused for good. It stays on the device. */
export type Refused = {
  n: number;
  /** What it was, in a few words. */
  what: string;
  /** conduit's own sentence. */
  reason: string;
};

export type Unsent = {
  nobodys: NobodysRun[];
  /** How many writes are only waiting for the arcade to be reachable. */
  waiting: number;
  refused: Refused[];
};

const RUN = /^\/runs\/(run_\w+)$/;
const EVENTS = /^\/runs\/(run_\w+)\/events$/;
const SAVE = /^\/players\/\w+\/games\/([a-z0-9-]+)\/saves\/\w+$/;

export function sortOut(writes: Write[]): Unsent {
  const nobodys = new Map<string, NobodysRun>();
  const refused: Refused[] = [];
  let waiting = 0;

  for (const write of writes) {
    if (write.refused) {
      refused.push({ n: write.n, what: describe(write), reason: write.refused.reason });
    } else if (!write.nobodyPlaying) {
      waiting += 1;
    } else if (RUN.test(write.path)) {
      const about = write.body as { game?: unknown; startedAt?: unknown } | null;
      nobodys.set(write.path, {
        run: write.path.replace('/runs/', ''),
        game: String(about?.game ?? ''),
        startedAt: String(about?.startedAt ?? write.queuedAt),
      });
    } else {
      // An event of such a run. The one that matters to a person is how the game ended.
      const run = nobodys.get(write.path.replace(/\/events$/, ''));
      const finish = eventsIn(write).find((event) => event.type === 'finish');
      if (run && typeof finish?.outcome === 'string') run.outcome = finish.outcome;
    }
  }
  return { nobodys: [...nobodys.values()], waiting, refused };
}

function eventsIn(write: Write): { type?: unknown; outcome?: unknown }[] {
  const events = (write.body as { events?: unknown } | null)?.events;
  return Array.isArray(events) ? events : [];
}

function describe(write: Write): string {
  if (write.path.startsWith('/sessions/')) return 'A turn at playing';
  if (RUN.test(write.path)) {
    return `A game of ${String((write.body as { game?: unknown } | null)?.game ?? 'something')}`;
  }
  if (EVENTS.test(write.path)) return 'Part of a game';
  const save = SAVE.exec(write.path);
  if (save) return `A save in ${save[1]}`;
  return `${write.method} ${write.path}`;
}

/**
 * Everything the device is holding, as a file a person can keep or hand to whoever runs
 * the arcade. Each write is as it would have been sent: where to, and what.
 */
export function asFile(device: string, writes: Write[], now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  return {
    name: `arcade-unsent-${day}-${device.slice(4, 10)}.json`,
    text: JSON.stringify(
      {
        device,
        downloadedAt: now.toISOString(),
        writes: writes.map(({ n: _order, ...write }) => write),
      },
      null,
      2,
    ),
  };
}
