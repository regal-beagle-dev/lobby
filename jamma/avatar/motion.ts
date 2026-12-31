// What a figure is doing: the move it is playing, and the pose that makes at any moment.
//
// The contract: `play` eases into a move from whatever the figure was doing, and answers when
// the move ends or another takes its place. A move this script doesn't know leaves the figure
// as it is, and is not an error.
//
// Nothing here touches the page or the clock. It is told the time, so it can be tested.

import {
  type Doing,
  lastsOf,
  type Mood,
  type Move,
  moveCalled,
  SLOTS,
  STANCES,
  type Style,
  USUAL,
  WINDUPS,
} from './moves';
import { CHANNELS, flipped, type Hand, mix, type Pose, posed, REST } from './pose';

/** What a game can say about how a move is played. Anything it leaves out is the move's own. */
export type How = {
  loop?: boolean;
  speed?: number;
  over?: number;
  next?: string;
  hand?: Hand;
  slot?: string;
  stance?: string;
  windup?: string;
  /** What to do at a moment of the move, by the moment's name. */
  when?: Record<string, unknown>;
  /** The side of the picture a ball is to, for a move that goes after one. */
  to?: Hand;
};

type Playing = {
  move: Move;
  style: Doing;
  lasts: number;
  started: number;
  over: number;
  speed: number;
  loops: boolean;
  next: string | undefined;
  from: Pose;
  done: () => void;
  when: Record<string, unknown>;
  /** How far through it was, the last time anyone asked, counting every time round. */
  reached: number;
};

const EASES = 160;
// How long a figure takes to turn to the side, in milliseconds.
const TURNS = 220;
const STANDING: Move = { lasts: 0, loops: false, shows: 1, at: () => REST };

const smooth = (t: number) => t * t * (3 - 2 * t);
const within = (value: unknown, low: number, high: number, otherwise: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(high, Math.max(low, value))
    : otherwise;
const among = <Name extends string>(
  names: readonly Name[],
  said: unknown,
  otherwise: Name,
): Name => (names.includes(said as Name) ? (said as Name) : otherwise);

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
  /** The hand that bats and throws: the player's own left or right. It stays as last said. */
  hand: Hand = 'right';
  /** Whether the figure has its back to whoever is looking, which swaps its sides over. */
  away = false;
  /** Whether a game has put something in its hand. */
  carrying = false;
  /** How this figure stands at the plate, winds up and throws. It stays as last said, too. */
  style: Style = USUAL;
  /** The side of the picture the figure is turned to face, if it isn't facing out of it. */
  toward: Hand | undefined;
  private shown: Pose = REST;
  private playing: Playing | undefined;
  // What it came to rest in, which it goes on doing while it turns: standing, to begin with.
  private resting: { move: Move; style: Doing } | undefined = { move: STANDING, style: USUAL };
  // How far it has turned to the side, from -1 for the left to 1 for the right, and when.
  private faced = 0;
  private turnedAt = 0;
  private feels: Mood | undefined;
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
    this.take(how);
    const move = moveCalled(target);
    const pose = move
      ? this.based(move, move.loops ? move.shows : 1, this.style)
      : poseFrom(target);
    const lasts = within(how?.over, 0, 60_000, 200);
    return this.start(
      { lasts, loops: false, shows: 1, eases: lasts, at: () => pose },
      undefined,
      now,
    );
  }

  // What a game says about a figure's hand and style is kept for the moves that follow.
  private take(how: How | undefined): void {
    if (how?.hand === 'left' || how?.hand === 'right') this.hand = how.hand;
    this.style = {
      slot: among(SLOTS, how?.slot, this.style.slot),
      stance: among(STANCES, how?.stance, this.style.stance),
      windup: among(WINDUPS, how?.windup, this.style.windup),
    };
  }

  private start(move: Move, how: How | undefined, now: number): Promise<void> {
    this.take(how);
    this.playing?.done();
    this.feels = undefined;
    return new Promise((done) => {
      this.playing = {
        move,
        style: {
          ...this.style,
          ...(how?.to === 'left' || how?.to === 'right' ? { to: how.to } : {}),
        },
        lasts: lastsOf(move, this.style),
        started: now,
        over: within(how?.over, 0, 60_000, move.eases ?? EASES),
        speed: within(how?.speed, 0.05, 20, 1),
        loops: typeof how?.loop === 'boolean' ? how.loop : move.loops,
        next: typeof how?.next === 'string' ? how.next : undefined,
        from: this.shown,
        done,
        when: typeof how?.when === 'object' && how.when !== null ? how.when : {},
        reached: -1,
      };
    });
  }

  /** The pose at this moment. Asking moves the figure on, and ends a move that is over. */
  at(now: number): Pose {
    this.turn(now);
    const playing = this.playing;
    if (!playing) {
      const { resting } = this;
      if (resting) this.shown = this.turned(resting.move, 1, resting.style);
      return this.shown;
    }
    const { move } = playing;
    const since = Math.max(0, now - playing.started);
    const through = playing.lasts > 0 ? (since * playing.speed) / playing.lasts : 1;
    const ended = !playing.loops && through >= 1;
    told(playing, Math.min(through, playing.loops ? through : 1));
    const still = this.still();
    const share = still
      ? ended
        ? 1
        : move.shows
      : playing.loops
        ? through % 1
        : Math.min(1, through);

    let pose = this.turned(move, share, playing.style);
    const eased = still || playing.over <= 0 ? 1 : smooth(Math.min(1, since / playing.over));
    if (eased < 1) pose = mix(nearer(playing.from, pose), pose, eased);
    this.shown = pose;
    // A feeling that runs past the end of a move lasts until the next one.
    this.feels = move.moods?.find(([from, to]) => share >= from && share < to)?.[2];

    if (ended) {
      this.playing = undefined;
      this.resting = { move, style: playing.style };
      playing.done();
      if (playing.next) void this.play(playing.next, undefined, now);
    }
    return pose;
  }

  /**
   * The side of the picture the throwing hand is on. A figure that faces you has its right
   * hand on the left of the picture, as a person does. Seen from behind it is on the right.
   */
  get lead(): Hand {
    return (this.hand === 'right') === this.away ? 'right' : 'left';
  }

  // A move as this figure does it. One drawn one-sided is drawn with the throwing hand on the
  // right of the picture, and turned round for a figure whose throwing hand is on the left.
  // One done with the free hand is drawn with the hand on the left of the picture, which is
  // free unless a game has put something in it.
  private based(move: Move, share: number, style: Doing): Pose {
    const mirrored = this.lead === 'left';
    const drawn = this.away && move.behind ? move.behind : move.at;
    const pose = drawn(share, { ...style, hand: this.hand, mirrored });
    if (move.handed) return mirrored ? flipped(pose) : pose;
    if (move.free) return this.carrying && mirrored ? flipped(pose) : pose;
    return pose;
  }

  // The same, turned as far to the side as the figure has got. A walk has a way of its own
  // of going sideways. Anything else is done as it is, turned round.
  private turned(move: Move, share: number, style: Doing): Pose {
    const facing = this.based(move, share, style);
    const far = Math.abs(this.faced);
    if (far === 0) return facing;
    const way = this.faced < 0 ? -1 : 1;
    // Facing the right of the picture, the nearer hand is the one on the left of it.
    const near = way > 0 === (this.lead === 'left');
    const sideways = move.side?.(share, { ...style, hand: this.hand, near });
    const side = sideways ? (way < 0 ? flipped(sideways) : sideways) : sideOn(facing, way);
    return far >= 1 ? side : mix(facing, side, smooth(far));
  }

  // Turning to the side, or back, takes a moment.
  private turn(now: number): void {
    const wanted = this.toward === 'left' ? -1 : this.toward === 'right' ? 1 : 0;
    const passed = Math.max(0, now - this.turnedAt);
    this.turnedAt = now;
    const step = this.still() ? 2 : passed / TURNS;
    this.faced += Math.max(-step, Math.min(step, wanted - this.faced));
  }

  /**
   * Has it facing the way it is to face at once, with no moment taken over the turn. A
   * figure's back is a different picture from its front, so going from one to the other
   * there is nothing to turn through.
   */
  turnAtOnce(): void {
    this.faced = this.toward === 'left' ? -1 : this.toward === 'right' ? 1 : 0;
  }

  /** How the figure feels just now, if the move it is in has a feeling. */
  get mood(): Mood | undefined {
    return this.feels;
  }

  /** Whether the pose is still changing, so the page needs drawing again. */
  get busy(): boolean {
    const playing = this.playing;
    const wanted = this.toward === 'left' ? -1 : this.toward === 'right' ? 1 : 0;
    if (this.faced !== wanted) return true;
    return playing !== undefined && !(this.still() && playing.loops);
  }

  /** Stops where it is. Whoever was waiting on the move is answered. */
  stop(): void {
    this.playing?.done();
    this.playing = undefined;
    this.resting = undefined;
  }

  /** The pose it last made. */
  get pose(): Pose {
    return posed(this.shown);
  }
}

// Tells the game about each moment of the move that has gone by since it was last asked. A
// moment is told by the clock, not by what is drawn, so it comes at the same time on a
// device that reduces motion.
function told(playing: Playing, through: number): void {
  const since = playing.reached;
  playing.reached = through;
  for (const [name, at] of Object.entries(playing.move.marks ?? {})) {
    const what = playing.when[name];
    if (typeof what !== 'function') continue;
    for (const share of typeof at === 'number' ? [at] : at) {
      // Every time round a move that keeps going, the moment comes again.
      // After a long time away, only the last time or two is told.
      const first = Math.max(0, Math.ceil(since - share + 1e-9), Math.floor(through - share) - 1);
      for (let round = first; round + share <= through; round += 1) {
        try {
          what();
        } catch {
          // What a game does at a moment is its own affair. The figure plays on.
        }
      }
    }
  }
}

// How far round a figure facing left or right is turned, and how far in front of its body
// its hands are when they are in front of it.
const SIDE_ON = 0.9;
const IN_FRONT_BY = 26;

/**
 * A pose drawn for a figure facing out of the picture, as it looks turned to one side. The
 * hands that were in front of the body are in front of it still, which is now to that side,
 * and closer together. An arm lifted out to the side the figure has turned its back on is
 * lifted forward, not behind it. A lean to one side all but disappears. A body the pose has
 * already turned that way can turn no further, so it is left much as it was.
 */
function sideOn(pose: Pose, way: 1 | -1): Pose {
  const one = (value: number) => Math.max(-1, Math.min(1, value));
  const yaw = one(pose.yaw + way * SIDE_ON);
  const angle = ((yaw - pose.yaw) * Math.PI) / 2;
  const share = Math.abs(yaw - pose.yaw) / SIDE_ON;
  // Hands in front of a body that is side on already are beside it in the picture, not nearer
  // whoever is looking.
  const ahead = IN_FRONT_BY * Math.cos((pose.yaw * Math.PI) / 2);
  const across = (x: number) => 120 + (x - 120) * Math.cos(angle) + ahead * Math.sin(angle);
  // A lean or a step to one side is toward or away from whoever is looking now, so there is
  // next to nothing of it to see.
  const edgeOn = Math.cos(angle);
  const turnedTo: Pose = {
    ...pose,
    yaw,
    look: one(pose.look + way * 0.8),
    handLX: across(pose.handLX),
    handRX: across(pose.handRX),
    torso: pose.torso * edgeOn,
    pelvis: pose.pelvis * edgeOn,
    head: pose.head * edgeOn,
    x: pose.x * edgeOn,
  };
  const forward = 1 - 2 * share;
  if (way > 0) {
    turnedTo.shoulderL = pose.shoulderL * forward;
    turnedTo.elbowL = pose.elbowL * forward;
  } else {
    turnedTo.shoulderR = pose.shoulderR * forward;
    turnedTo.elbowR = pose.elbowR * forward;
  }
  return turnedTo;
}

// A held thing turns the short way round to its new angle, not back the way it came.
function nearer(from: Pose, to: Pose): Pose {
  const turns = Math.round((to.held - from.held) / 360);
  return turns === 0 ? from : { ...from, held: from.held + turns * 360 };
}
