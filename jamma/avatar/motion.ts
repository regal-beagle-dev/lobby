// What a figure is doing: the move it is playing, and the pose that makes at any moment.
//
// The contract: `play` eases into a move from whatever the figure was doing, and answers when
// the move ends or another takes its place. A move this script doesn't know leaves the figure
// as it is, and is not an error.
//
// Nothing here touches the page or the clock. It is told the time, so it can be tested.

import { type ArmSlot, type Move, moveCalled } from './moves';
import { CHANNELS, flipped, type Hand, mix, type Pose, posed, REST } from './pose';

/** What a game can say about how a move is played. Anything it leaves out is the move's own. */
export type How = {
  loop?: boolean;
  speed?: number;
  over?: number;
  next?: string;
  hand?: Hand;
  slot?: ArmSlot;
};

type Playing = {
  move: Move;
  slot: ArmSlot;
  started: number;
  over: number;
  speed: number;
  loops: boolean;
  next: string | undefined;
  from: Pose;
  done: () => void;
};

const EASES = 160;
const SLOTS: readonly unknown[] = ['over', 'three-quarter', 'sidearm'];

const smooth = (t: number) => t * t * (3 - 2 * t);
const within = (value: unknown, low: number, high: number, otherwise: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(high, Math.max(low, value))
    : otherwise;

/** A pose from whatever a game sent: only this script's own numbers, and only real ones. */
export function poseFrom(sent: unknown): Pose {
  const pose = { ...REST };
  if (typeof sent !== 'object' || sent === null) return pose;
  for (const channel of CHANNELS) {
    const value = (sent as Record<string, unknown>)[channel];
    if (typeof value === 'number' && Number.isFinite(value)) pose[channel] = value;
  }
  return pose;
}

export class Motion {
  /** The hand that bats, throws and holds things. It stays as it was last said. */
  hand: Hand = 'right';
  private shown: Pose = REST;
  private playing: Playing | undefined;
  private readonly still: () => boolean;

  /** `still` says whether this device reduces motion, asked each time it matters. */
  constructor(still: () => boolean = () => false) {
    this.still = still;
  }

  /** Starts a move. The promise is kept when it ends, or when something takes its place. */
  play(name: unknown, how: How | undefined, now: number): Promise<void> {
    const move = moveCalled(name);
    if (!move) return Promise.resolve();
    return this.start(move, how, now);
  }

  /** Eases to a pose and holds it: a move's name, for where it comes to rest, or a pose. */
  hold(target: unknown, how: How | undefined, now: number): Promise<void> {
    if (how?.hand === 'left' || how?.hand === 'right') this.hand = how.hand;
    const move = moveCalled(target);
    const slot = this.slotIn(how);
    let pose = move ? move.at(move.loops ? move.shows : 1, slot) : poseFrom(target);
    if (move?.handed && this.hand === 'left') pose = flipped(pose);
    const lasts = within(how?.over, 0, 60_000, 200);
    return this.start(
      { lasts, loops: false, shows: 1, eases: lasts, at: () => pose },
      undefined,
      now,
    );
  }

  private slotIn(how: How | undefined): ArmSlot {
    return SLOTS.includes(how?.slot) ? (how?.slot as ArmSlot) : 'three-quarter';
  }

  private start(move: Move, how: How | undefined, now: number): Promise<void> {
    if (how?.hand === 'left' || how?.hand === 'right') this.hand = how.hand;
    this.playing?.done();
    return new Promise((done) => {
      this.playing = {
        move,
        slot: this.slotIn(how),
        started: now,
        over: within(how?.over, 0, 60_000, move.eases ?? EASES),
        speed: within(how?.speed, 0.05, 20, 1),
        loops: typeof how?.loop === 'boolean' ? how.loop : move.loops,
        next: typeof how?.next === 'string' ? how.next : undefined,
        from: this.shown,
        done,
      };
    });
  }

  /** The pose at this moment. Asking moves the figure on, and ends a move that is over. */
  at(now: number): Pose {
    const playing = this.playing;
    if (!playing) return this.shown;
    const { move } = playing;
    const since = Math.max(0, now - playing.started);
    const through = move.lasts > 0 ? (since * playing.speed) / move.lasts : 1;
    const ended = !playing.loops && through >= 1;
    const still = this.still();
    const share = still
      ? ended
        ? 1
        : move.shows
      : playing.loops
        ? through % 1
        : Math.min(1, through);

    let pose = move.at(share, playing.slot);
    if (move.handed && this.hand === 'left') pose = flipped(pose);
    const eased = still || playing.over <= 0 ? 1 : smooth(Math.min(1, since / playing.over));
    if (eased < 1) pose = mix(nearer(playing.from, pose), pose, eased);
    this.shown = pose;

    if (ended) {
      this.playing = undefined;
      playing.done();
      if (playing.next) void this.play(playing.next, { slot: playing.slot }, now);
    }
    return pose;
  }

  /** Whether the pose is still changing, so the page needs drawing again. */
  get busy(): boolean {
    const playing = this.playing;
    return playing !== undefined && !(this.still() && playing.loops);
  }

  /** Stops where it is. Whoever was waiting on the move is answered. */
  stop(): void {
    this.playing?.done();
    this.playing = undefined;
  }

  /** The pose it last made. */
  get pose(): Pose {
    return posed(this.shown);
  }
}

// A held thing turns the short way round to its new angle, not back the way it came.
function nearer(from: Pose, to: Pose): Pose {
  const turns = Math.round((to.held - from.held) / 360);
  return turns === 0 ? from : { ...from, held: from.held + turns * 360 };
}
