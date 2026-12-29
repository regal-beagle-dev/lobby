// A player that moves: the figure a game puts on its page and asks to walk, jump and swing.
//
// The contract: `jamma.figure(player)` is the same character `jamma.avatar` draws, with a
// body that moves. A game asks for a move by name and never touches a limb, and never reads
// `avatar`. This file is the part that is on the page. What a pose is, and what each move
// is, are in `avatar/pose.ts` and `avatar/moves.ts`.

import { dressed, type Eyes, type Facing, type Group, moodFace } from './avatar/draw';
import { type How, Motion } from './avatar/motion';
import { MOODS, MOVES, type Mood, STANCES, WINDUPS } from './avatar/moves';
import {
  about,
  after,
  type BodyPoint,
  type Matrix,
  POINTS,
  type Pose,
  pointOf,
  type Stance,
  stance,
  written,
} from './avatar/pose';
import { HEIGHT, JOINTS, LINE, type Part, WIDTH } from './avatar/rig';

export type Figure = {
  /** The element to put on the page. The game places it and sizes it. */
  element: Element;
  play(move: string, how?: How): Promise<void>;
  pose(pose?: unknown, how?: How): Pose;
  at(point: string): { x: number; y: number; turn: number };
  hold(thing: Element | string | null): void;
  wear(outfit: unknown): void;
  facing(way: string): void;
  mood(mood: string | null): void;
  stop(): void;
};

/** The names of the moves every figure knows, and of the ways it can bat, wind up and feel. */
export const moves: readonly string[] = Object.freeze(Object.keys(MOVES));
export const stances: readonly string[] = Object.freeze([...STANCES]);
export const windups: readonly string[] = Object.freeze([...WINDUPS]);
export const moods: readonly string[] = Object.freeze([...MOODS]);

const SVG = 'http://www.w3.org/2000/svg';

const STYLE = `
.jamma-figure { overflow: visible; }
.jamma-figure .jamma-eye { transform-box: fill-box; transform-origin: 50% 60%;
  animation: jamma-blink 4.6s infinite; }
@keyframes jamma-blink { 0%, 93%, 100% { transform: scaleY(1); } 96.5% { transform: scaleY(0.08); } }
.jamma-figure .jamma-face { transition: opacity 0.14s ease; }
@media (prefers-reduced-motion: reduce) {
  .jamma-figure .jamma-eye { animation: none; }
  .jamma-figure .jamma-face { transition: none; }
}
`;

// From the back of the picture to the front. An arm moves in front of the trunk, or of the
// head too, and a held thing behind the head, when the pose says so. Seen from behind, the
// arms stay behind the trunk, which hides what the hands do in front of the chest.
const order = (group: Group | 'fist', pose: Pose, away: boolean): number => {
  const over = (arm: number, behind: number) =>
    away || arm <= 0.5 ? behind : arm > 1.5 ? behind + 7.5 : behind + 3;
  switch (group) {
    case 'back':
      return 0;
    case 'legL':
      return 1;
    case 'legR':
      return 2;
    case 'armL':
      return over(pose.armLOver, 3);
    case 'armR':
      return over(pose.armROver, 4);
    case 'trunk':
      return 5;
    case 'held':
      return !away && pose.heldBack > 0.5 ? 8 : 12;
    case 'fist':
      return !away && pose.heldBack > 0.5 ? 9 : 13;
    case 'head':
      return 10;
  }
};

type Node = {
  /** What is on the page, in its place from back to front. */
  element: Element;
  /** What is moved: the same, unless the element is a window that the art moves behind. */
  mover: Element;
  group: Group | 'fist';
  /** Where it gets its place from: a part of the body, or the hand that holds things. */
  on: Part | 'held' | 'thing' | 'hand' | 'other-hand';
  set: string;
};

// A head that turns takes a moment to follow the body, and long hair a moment longer.
class Follow {
  private at = 0;
  private speed = 0;
  private last: number | undefined;

  /** How far behind the body it is now, in degrees. */
  behind(lean: number, now: number): number {
    const passed = this.last === undefined ? 0 : Math.min(34, Math.max(0, now - this.last)) / 1000;
    if (this.last === undefined) this.at = lean;
    this.last = now;
    // Two short steps are steadier than one long one.
    for (let step = 0; step < 2; step += 1) {
      this.speed += (190 * (lean - this.at) - 9 * this.speed) * (passed / 2);
      this.at += this.speed * (passed / 2);
    }
    return this.at - lean;
  }

  get moving(): boolean {
    return Math.abs(this.speed) > 0.4;
  }

  reset(): void {
    this.last = undefined;
    this.speed = 0;
  }
}

const reducesMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// One loop draws every figure that is moving, and stops when none is.
const moving = new Set<(now: number) => boolean>();
let looping = false;
function loop(now: number): void {
  for (const draw of moving) if (!draw(now)) moving.delete(draw);
  if (moving.size > 0) requestAnimationFrame(loop);
  else looping = false;
}
function keepDrawing(draw: (now: number) => boolean): void {
  moving.add(draw);
  if (looping) return;
  looping = true;
  requestAnimationFrame(loop);
}

const within = (value: number, most: number) => Math.max(-most, Math.min(most, value));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Everywhere but the trunk, on the canvas of the character at rest: where something held in
// front of the chest still shows from behind.
const ROUND_THE_TRUNK = 'M-2000 -2000 H2000 V2000 H-2000 Z M80 152 H160 V252 H80 Z';
let figures = 0;

/** Makes a figure of a player. */
export function figure(who: { avatar?: unknown } | null | undefined): Figure {
  if (!document.getElementById('jamma-figure-style')) {
    const style = document.createElement('style');
    style.id = 'jamma-figure-style';
    style.textContent = STYLE;
    document.head.append(style);
  }

  const element = document.createElementNS(SVG, 'svg');
  element.setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
  element.setAttribute('aria-hidden', 'true');
  element.classList.add('jamma-figure');

  const motion = new Motion(reducesMotion);
  const lean = new Follow();
  const slide = new Follow();
  const blinks = -Math.random() * 4.6;
  figures += 1;
  const hidden = `jamma-behind-${figures}`;
  let outfit: Record<string, unknown> = {};
  let facing: Facing = 'front';
  let build = 1;
  let skin = LINE;
  let eyes: Eyes = { left: '', right: '' };
  let asked: Mood | undefined;
  let felt: Mood | undefined;
  let thing: Element | undefined;
  let nodes: Node[] = [];
  let trunk: Element | undefined;
  let ordered = '';
  let stood: Stance = stance(motion.pose);
  let stopped = false;

  const group = (name: Group | 'fist', on: Node['on'], art: string): Node => {
    const g = document.createElementNS(SVG, 'g');
    // The art is this script's own. Nothing a player wrote is in it but a checked color.
    g.innerHTML = art;
    // Seen from behind, what the hands hold is hidden where the body is in the way.
    if (facing !== 'away' || (name !== 'held' && name !== 'fist')) {
      return { element: g, mover: g, group: name, on, set: '' };
    }
    const behind = document.createElementNS(SVG, 'g');
    behind.setAttribute('clip-path', `url(#${hidden})`);
    behind.append(g);
    return { element: behind, mover: g, group: name, on, set: '' };
  };

  function dress(): void {
    const mine = isRecord(who?.avatar) ? who.avatar : {};
    const fresh = dressed({ ...mine, ...outfit }, facing);
    const { defs, layers } = fresh;
    skin = fresh.skin;
    eyes = fresh.eyes;
    build = fresh.build;
    felt = undefined;
    // Art that is drawn together and moves together shares a group.
    const runs: { name: Group; on: Node['on']; art: string }[] = [];
    for (const layer of layers) {
      if (layer.group === 'held' && thing) continue;
      const on = layer.group === 'held' ? 'held' : layer.part;
      // The player's own face is a group of its own, with room beside it for a feeling.
      const art =
        layer.slot === 'face'
          ? `<g class="jamma-face jamma-own" opacity="1">${layer.art}</g><g class="jamma-face jamma-felt" opacity="0"></g>`
          : layer.art;
      const last = runs.at(-1);
      if (last && last.name === layer.group && last.on === on) last.art += art;
      else runs.push({ name: layer.group, on, art });
    }
    nodes = runs.map((run) => group(run.name, run.on, run.art));
    if (thing) {
      const fist = `<circle r="13" fill="${skin}" stroke="${LINE}" stroke-width="4"/>`;
      const held = group('held', 'thing', '');
      held.mover.append(thing);
      nodes.push(held, group('fist', 'other-hand', fist), group('fist', 'hand', fist));
    }
    const holder = document.createElementNS(SVG, 'defs');
    holder.innerHTML =
      defs +
      `<clipPath id="${hidden}"><path clip-rule="evenodd" d="${ROUND_THE_TRUNK}"/></clipPath>`;
    trunk = holder.querySelector(`#${hidden} path`) ?? undefined;
    element.replaceChildren(holder, ...nodes.map((node) => node.element));
    for (const eye of element.querySelectorAll<SVGElement>('.jamma-eye')) {
      eye.style.animationDelay = `${blinks}s`;
    }
    ordered = '';
  }

  // Puts everything where the pose says. Answers whether there is more to come.
  function draw(now: number): boolean {
    if (stopped) return false;
    const pose = motion.at(now);
    const still = reducesMotion();
    const leant = still ? 0 : lean.behind(pose.turn + pose.pelvis + pose.torso, now);
    const slid = still ? 0 : slide.behind(pose.x, now);
    const nod = within(leant * 0.4 + slid * 0.5, 6);
    const drawn = nod === 0 ? pose : { ...pose, head: pose.head + nod };
    stood = stance(drawn, motion.hand, thing !== undefined, build);
    feel(motion.mood ?? asked);

    const ranks = nodes.map((node) => order(node.group, drawn, facing === 'away'));
    const key = ranks.join();
    if (key !== ordered) {
      ordered = key;
      const sorted = nodes.map((node, index) => ({ node, rank: ranks[index] ?? 0, index }));
      sorted.sort((a, b) => a.rank - b.rank || a.index - b.index);
      for (const { node } of sorted) element.append(node.element);
    }

    const left = motion.hand === 'left';
    const hand = left ? JOINTS.handL : JOINTS.handR;
    const other = left ? JOINTS.handR : JOINTS.handL;
    const holding: Part = left ? 'armL.lower' : 'armR.lower';
    const helping: Part = left ? 'armR.lower' : 'armL.lower';
    // Hair hangs, so it swings the other way from a head that is carried along.
    const sway = within(leant * 0.7 - slid * 0.9, 9);
    for (const node of nodes) {
      let place: Matrix;
      if (node.on === 'held') place = stood.held;
      else if (node.on === 'thing') place = stood.thing;
      else if (node.on === 'hand')
        place = after(stood.parts[holding], [1, 0, 0, 1, hand.x, hand.y]);
      else if (node.on === 'other-hand') {
        place = after(stood.parts[helping], [1, 0, 0, 1, other.x, other.y]);
        const shown = drawn.grip > 0.5 ? '' : 'none';
        if (node.element.getAttribute('display') !== shown) {
          if (shown) node.element.setAttribute('display', shown);
          else node.element.removeAttribute('display');
        }
      } else if (node.group === 'back' && node.on === 'head') {
        place = after(stood.parts.head, about({ x: 120, y: 64 }, sway));
      } else place = stood.parts[node.on];
      const set = written(place);
      if (set !== node.set) {
        node.set = set;
        node.mover.setAttribute('transform', set);
      }
    }
    if (facing === 'away') trunk?.setAttribute('transform', written(stood.parts.torso));
    return motion.busy || lean.moving || slide.moving;
  }

  // Shows a feeling on the face, or the player's own face again.
  function feel(mood: Mood | undefined): void {
    if (mood === felt) return;
    felt = mood;
    const own = element.querySelector('.jamma-own');
    const other = element.querySelector('.jamma-felt');
    if (!own || !other) return;
    if (mood) {
      other.innerHTML = moodFace(mood, skin, eyes);
      for (const eye of other.querySelectorAll<SVGElement>('.jamma-eye')) {
        eye.style.animationDelay = `${blinks}s`;
      }
    }
    own.setAttribute('opacity', mood ? '0' : '1');
    other.setAttribute('opacity', mood ? '1' : '0');
  }

  const redraw = () => {
    if (stopped) return;
    draw(performance.now());
    keepDrawing(draw);
  };

  dress();
  draw(performance.now());

  return {
    element,
    play(move, how) {
      if (stopped) return Promise.resolve();
      const done = motion.play(move, how, performance.now());
      keepDrawing(draw);
      return done;
    },
    pose(pose, how) {
      if (pose !== undefined && !stopped) {
        void motion.hold(pose, how, performance.now());
        keepDrawing(draw);
      }
      return motion.pose;
    },
    at(point) {
      return pointOf(stood, (Object.hasOwn(POINTS, point) ? point : 'chest') as BodyPoint);
    },
    hold(held) {
      if (typeof held === 'string') {
        thing = document.createElementNS(SVG, 'g');
        thing.innerHTML = held;
      } else thing = held instanceof Element ? held : undefined;
      dress();
      redraw();
    },
    wear(worn) {
      outfit = isRecord(worn) ? worn : {};
      dress();
      redraw();
    },
    facing(way) {
      const next: Facing = way === 'away' ? 'away' : 'front';
      if (next === facing) return;
      facing = next;
      dress();
      redraw();
    },
    mood(mood) {
      asked = MOODS.includes(mood as Mood) ? (mood as Mood) : undefined;
      redraw();
    },
    stop() {
      motion.stop();
      stopped = true;
      moving.delete(draw);
    },
  };
}
