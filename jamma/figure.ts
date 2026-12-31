// A player that moves: the figure a game puts on its page and asks to walk, jump and swing.
//
// The contract: `jamma.figure(player)` is the same character `jamma.avatar` draws, with a
// body that moves. A game asks for a move by name and never touches a limb, and never reads
// `avatar`. This file is the part that is on the page. What a pose is, and what each move
// is, are in `avatar/pose.ts` and `avatar/moves.ts`.

import {
  dressed,
  type Eyes,
  type Facing,
  type Group,
  inColor,
  moodFace,
  SKIRT,
  TAIL,
  tailSide,
} from './avatar/draw';
import { type How, Motion } from './avatar/motion';
import { MOODS, MOVES, type Mood, STANCES, WINDUPS } from './avatar/moves';
import {
  about,
  after,
  type Bends,
  type BodyPoint,
  bentToward,
  type Matrix,
  moved,
  POINTS,
  type Pose,
  pointOf,
  type Size,
  type Stance,
  skirted,
  stance,
  USUAL,
  written,
} from './avatar/pose';
import { HEIGHT, JOINTS, LINE, type Part, WIDTH } from './avatar/rig';
import { glove, LEATHER, THINGS, thingCalled, WEBS, type Web } from './avatar/things';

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
  glove(on: unknown): void;
  stop(): void;
};

/** The names of the moves every figure knows, and of the ways it can bat, wind up and feel. */
export const moves: readonly string[] = Object.freeze(Object.keys(MOVES));
export const stances: readonly string[] = Object.freeze([...STANCES]);
export const windups: readonly string[] = Object.freeze([...WINDUPS]);
export const moods: readonly string[] = Object.freeze([...MOODS]);
/** The things of its own a figure can be handed, by name. */
export const things: readonly string[] = Object.freeze(Object.keys(THINGS));
/** The webs a glove can have. The first is the plain one. */
export const gloves: readonly string[] = Object.freeze([...WEBS]);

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
// head too, and a held thing behind the head, when the pose says so. A body turned to the
// side has a near arm and leg, in front, and a far arm and leg, behind. Seen from behind,
// the arms stay behind the trunk, which hides what the hands do in front of the chest.
const order = (group: Group | 'fist' | 'gloveL' | 'gloveR', pose: Pose, away: boolean): number => {
  // Which side is nearer whoever is looking: the left of the picture, the right, or neither.
  const facing = pose.yaw > 0.2 ? 1 : pose.yaw < -0.2 ? -1 : 0;
  const near = facing === 0 ? '' : facing > 0 !== away ? 'L' : 'R';
  const arm = (side: 'L' | 'R', said: number, behind: number) => {
    const turned = near === side ? 6.5 : behind;
    if (away) return turned;
    return Math.max(turned, said > 1.5 ? behind + 7.5 : said > 0.5 ? behind + 3 : behind);
  };
  // A leg in front of the body is hidden by it when the body is seen from behind.
  const leg = (side: 'L' | 'R', said: number, usual: number) =>
    said > 0.5 && !away ? 5.5 : near === '' ? usual : near === side ? 2 : 1;
  switch (group) {
    case 'back':
      return 0;
    case 'legL':
      return leg('L', pose.legLOver, 1);
    case 'legR':
      return leg('R', pose.legROver, 2);
    case 'armL':
      return arm('L', pose.armLOver, 3);
    case 'armR':
      return arm('R', pose.armROver, 4);
    // A glove is on its arm, just in front of it.
    case 'gloveL':
      return arm('L', pose.armLOver, 3) + 0.45;
    case 'gloveR':
      return arm('R', pose.armROver, 4) + 0.45;
    case 'trunk':
      return 5;
    case 'held':
      return pose.heldBack > 0.5 ? 8 : 12;
    case 'fist':
      return pose.heldBack > 0.5 ? 9 : 13;
    case 'head':
      return 10;
  }
};

type Node = {
  /** What is on the page, in its place from back to front. */
  element: Element;
  /** What is moved: the same, unless the element is a window that the art moves behind. */
  mover: Element;
  group: Group | 'fist' | 'gloveL' | 'gloveR';
  /** Where it gets its place from: a part of the body, or the hand that holds things. */
  on: Part | 'held' | 'thing' | 'hand' | 'other-hand' | 'glove';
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

// How near to straight up something long is held before it counts as over the head: about
// where it would start to cross the face. In radians.
const OVER_THE_HEAD = (38 * Math.PI) / 180;

// How far in toward the head a ponytail comes when the head is side on.
const TAIL_TUCKS_IN = 16;

// How long an elbow takes to swing half way over to the other side, in milliseconds.
const BENDS_OVER = 70;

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
const chain3 = (a: Matrix, b: Matrix, c: Matrix): Matrix => after(a, after(b, c));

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
  let build: Size = USUAL;
  let skin = LINE;
  let eyes: Eyes = { left: '', right: '' };
  let asked: Mood | undefined;
  let felt: Mood | undefined;
  let thing: Element | undefined;
  // Whether what is held is long enough for both hands, and the glove's color if one is on.
  let long = false;
  let gloved: { color: unknown; web: Web } | undefined;
  // Which hand the glove was last put on the other one of.
  let dressedFor = motion.lead;
  let nodes: Node[] = [];
  let trunk: Element | undefined;
  // What a turning head carries round: the things on its face, its hair and hat, its ears,
  // and the hair and the ear that show on the side that comes into view.
  let onFace: { element: Element; at: number; reach: number; out: boolean }[] = [];
  let headBits: { hair: Element[]; hats: Element[]; ears: Element[] } = {
    hair: [],
    hats: [],
    ears: [],
  };
  let side: { all: Element; hair: Element; ear: Element } | undefined;
  let looking = Number.NaN;
  let ordered = '';
  let whole = false;
  let tail: Element | undefined;
  let tailAt = '';
  let skirts: Element[] = [];
  let skirtAt = '';
  let stood: Stance = stance(motion.pose);
  let bent: Bends = {};
  let bentAt = 0;
  let stopped = false;

  const group = (name: Node['group'], on: Node['on'], art: string): Node => {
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
    tail =
      nodes.map((node) => node.mover.querySelector(`.${TAIL}`)).find((found) => found) ?? undefined;
    tailAt = '';
    skirts = [...element.querySelectorAll(`.${SKIRT}`)];
    skirtAt = '';
    if (thing) {
      const fist = `<circle r="13" fill="${skin}" stroke="${LINE}" stroke-width="4"/>`;
      const held = group('held', 'thing', '');
      held.mover.append(thing);
      nodes.push(held, group('fist', 'other-hand', fist), group('fist', 'hand', fist));
    }
    dressedFor = motion.lead;
    if (gloved) {
      // The glove goes on the hand that doesn't throw, drawn the other way round for it.
      const left = motion.lead === 'right';
      const art = inColor(glove(gloved.web), gloved.color, LEATHER);
      nodes.push(
        group(
          left ? 'gloveL' : 'gloveR',
          'glove',
          left ? art : `<g transform="scale(-1 1)">${art}</g>`,
        ),
      );
    }
    const holder = document.createElementNS(SVG, 'defs');
    holder.innerHTML =
      defs +
      `<clipPath id="${hidden}"><path clip-rule="evenodd" d="${ROUND_THE_TRUNK}"/></clipPath>` +
      `<clipPath id="${hidden}-head"><ellipse cx="120" cy="98" rx="64" ry="60"/></clipPath>`;
    trunk = holder.querySelector(`#${hidden} path`) ?? undefined;
    element.replaceChildren(holder, ...nodes.map((node) => node.element));
    for (const eye of element.querySelectorAll<SVGElement>('.jamma-eye')) {
      eye.style.animationDelay = `${blinks}s`;
    }
    ordered = '';
    whole = false;

    // The side of the head, for when it turns: hair over what was the back, and an ear.
    const oval =
      facing === 'front'
        ? nodes
            .find((node) => node.group === 'head')
            ?.element.querySelector('ellipse[cx="120"][cy="98"]')
        : null;
    side = undefined;
    if (oval) {
      const all = document.createElementNS(SVG, 'g');
      all.setAttribute('display', 'none');
      all.innerHTML =
        `<g clip-path="url(#${hidden}-head)"><g>${fresh.sideHair}</g></g>` +
        `<circle cx="57" cy="102" r="11" fill="${skin}" stroke="${LINE}" stroke-width="4"/>`;
      oval.after(all);
      const [clipped, ear] = all.children;
      if (clipped?.firstElementChild && ear) side = { all, hair: clipped.firstElementChild, ear };
    }
    headBits = {
      hair: [...element.querySelectorAll('.jamma-hair')],
      hats: [...element.querySelectorAll('.jamma-hat')],
      ears: [...element.querySelectorAll('.jamma-ear')],
    };
    gather();
  }

  // Finds everything on the face again: it changes with the outfit, and with a feeling.
  function gather(): void {
    onFace = [...element.querySelectorAll('.jamma-on-face')].map((bit) => {
      const down = Number(bit.getAttribute('data-down') ?? 104);
      const out = bit.hasAttribute('data-out');
      // How far from the middle of the head its edge is, at that height.
      const edge = 64 * Math.sqrt(Math.max(0.05, 1 - ((down - 98) / 60) ** 2));
      return {
        element: bit,
        at: Number(bit.getAttribute('data-at') ?? 120),
        reach: out ? edge * 1.1 : edge * 0.95,
        out,
      };
    });
    looking = Number.NaN;
  }

  // Turns the head: each thing on the face goes round with it, narrowing as it nears the
  // edge and gone once it is past it, while hair and an ear come into view behind.
  function look(turn: number): void {
    if (facing !== 'front') return;
    const now = Math.round(Math.max(-1, Math.min(1, turn)) * 400) / 400;
    if (now === looking) return;
    looking = now;
    const angle = (now * Math.PI) / 2;
    const way = Math.sign(now);
    const far = Math.abs(Math.sin(angle));
    for (const { element: bit, at, reach, out } of onFace) {
      const from = Math.asin(Math.max(-1, Math.min(1, (at - 120) / reach)));
      const seen = Math.cos(from + angle);
      if (!out && seen < 0.12) {
        bit.setAttribute('display', 'none');
        continue;
      }
      bit.removeAttribute('display');
      const wide = Math.max(out ? 0.55 : 0, seen) / Math.cos(from);
      const across = 120 + reach * Math.sin(from + angle);
      bit.setAttribute('transform', written([wide, 0, 0, 1, across - wide * at, 0]));
    }
    for (const hair of headBits.hair)
      hair.setAttribute('transform', `translate(${way * far * 20} 0)`);
    for (const hat of headBits.hats)
      hat.setAttribute('transform', `translate(${way * far * 12} 0)`);
    const turned = far > 0.3;
    for (const ear of headBits.ears) {
      // The ear on the side the face has gone to is out of sight, and so is the other once
      // it has come round onto the side of the head.
      if (turned) ear.setAttribute('display', 'none');
      else ear.removeAttribute('display');
    }
    if (!side) return;
    if (!turned) {
      side.all.setAttribute('display', 'none');
      return;
    }
    side.all.removeAttribute('display');
    side.hair.setAttribute('transform', `translate(${-way * (126 - 66 * far)} 0)`);
    const round = (80 * Math.PI) / 180 - Math.abs(angle);
    const wide = Math.max(0.55, Math.cos(round));
    side.ear.setAttribute(
      'transform',
      written([wide, 0, 0, 1, 120 - way * 64 * Math.sin(round) - wide * 57, 0]),
    );
  }

  // Puts everything where the pose says. Answers whether there is more to come.
  function draw(now: number): boolean {
    if (stopped) return false;
    const pose = motion.at(now);
    // A figure that changes hands puts its glove on the other one.
    if (gloved && motion.lead !== dressedFor) dress();
    const still = reducesMotion();
    const leant = still ? 0 : lean.behind(pose.turn + pose.pelvis + pose.torso, now);
    const slid = still ? 0 : slide.behind(pose.x, now);
    const nod = within(leant * 0.4 + slid * 0.5, 6);
    const drawn = nod === 0 ? pose : { ...pose, head: pose.head + nod };
    // Something of the game's is in the throwing hand. The player's own is where their
    // picture has it, in the hand on the right.
    const holds = thing ? motion.lead : 'right';
    stood = stance(drawn, holds, long, build, bent);
    // An elbow that has to go over to the other side swings there, and doesn't jump.
    const passed = Math.max(0, Math.min(50, now - bentAt));
    bentAt = now;
    bent = bentToward(bent, stood.bends, still ? 2 : passed / BENDS_OVER);
    const bending = (['L', 'R'] as const).some((side) => bent[side] !== stood.bends[side]);
    feel(motion.mood ?? asked);
    look(drawn.look);

    // Something long that is held up and over, such as a bat on its way back to the shoulder,
    // goes round behind the head, not across the face.
    const grip = moved(stood.thing, { x: 0, y: 0 });
    const tip = moved(stood.thing, { x: 0, y: -60 });
    const upright = Math.abs(Math.atan2(tip.x - grip.x, grip.y - tip.y)) < OVER_THE_HEAD;
    // Seen from behind a body turned side on, the hand on the near side and what it holds
    // are this side of the body and of the head: a bat up by a batter's back shoulder.
    const nearHand =
      facing === 'away' &&
      (drawn.yaw > 0.2 ? holds === 'right' : drawn.yaw < -0.2 && holds === 'left');
    const layered = long && upright && !nearHand ? { ...drawn, heldBack: 1 } : drawn;
    if (nearHand !== whole) {
      whole = nearHand;
      for (const node of nodes) {
        if (node.element === node.mover) continue;
        if (whole) node.element.removeAttribute('clip-path');
        else node.element.setAttribute('clip-path', `url(#${hidden})`);
      }
    }
    const ranks = nodes.map((node) => order(node.group, layered, facing === 'away'));
    const key = ranks.join();
    if (key !== ordered) {
      ordered = key;
      const sorted = nodes.map((node, index) => ({ node, rank: ranks[index] ?? 0, index }));
      sorted.sort((a, b) => a.rank - b.rank || a.index - b.index);
      for (const { node } of sorted) element.append(node.element);
    }

    const left = holds === 'left';
    const hand = left ? JOINTS.handL : JOINTS.handR;
    const other = left ? JOINTS.handR : JOINTS.handL;
    const holding: Part = left ? 'armL.lower' : 'armR.lower';
    const helping: Part = left ? 'armR.lower' : 'armL.lower';
    // Hair hangs, so it swings the other way from a head that is carried along.
    const sway = within(leant * 0.7 - slid * 0.9, 9);
    const toes: Part | '' = drawn.yaw > 0.6 ? 'legL.lower' : drawn.yaw < -0.6 ? 'legR.lower' : '';
    for (const node of nodes) {
      let place: Matrix;
      if (node.on === 'held') place = stood.held;
      else if (node.on === 'thing') place = stood.thing;
      else if (node.on === 'hand')
        place = after(stood.parts[holding], [1, 0, 0, 1, hand.x, hand.y]);
      else if (node.on === 'glove') {
        // The glove is on the hand that doesn't throw, whatever else is being held.
        const onLeft = motion.lead === 'right';
        const wrist = onLeft ? JOINTS.handL : JOINTS.handR;
        place = after(stood.parts[onLeft ? 'armL.lower' : 'armR.lower'], [
          1,
          0,
          0,
          1,
          wrist.x,
          wrist.y,
        ]);
      } else if (node.on === 'other-hand') {
        place = after(stood.parts[helping], [1, 0, 0, 1, other.x, other.y]);
        const shown = drawn.grip > 0.5 ? '' : 'none';
        if (node.element.getAttribute('display') !== shown) {
          if (shown) node.element.setAttribute('display', shown);
          else node.element.removeAttribute('display');
        }
      } else if (node.group === 'back' && node.on === 'head') {
        // Hair that hangs behind goes to the back of a head that has turned to the side.
        const behind = facing === 'front' ? -Math.sin((drawn.look * Math.PI) / 2) * 18 : 0;
        place = chain3(stood.parts.head, [1, 0, 0, 1, behind, 0], about({ x: 120, y: 64 }, sway));
      } else if (node.on === toes) {
        // Side on, both feet point the way the body faces: the near one is turned over.
        const leg = toes === 'legL.lower' ? JOINTS.footL.x : JOINTS.footR.x;
        place = after(stood.parts[node.on], [-1, 0, 0, 1, 2 * leg, 0]);
      } else place = stood.parts[node.on];
      const set = written(place);
      if (set !== node.set) {
        node.set = set;
        node.mover.setAttribute('transform', set);
      }
    }
    if (facing === 'away') trunk?.setAttribute('transform', written(stood.parts.torso));
    if (skirts.length > 0) {
      // A skirt goes with the legs, wherever they have taken the knees.
      const at = written(skirted(stood));
      if (at !== skirtAt) {
        skirtAt = at;
        for (const skirt of skirts) skirt.setAttribute('transform', at);
      }
    }
    if (tail) {
      // Hair tied behind the head stays behind it: it goes round as the head turns.
      const side = tailSide(drawn.look, facing === 'away');
      // Hair is carried a little way round with a turning face, and what hangs behind slides
      // toward the back of the head. On the other side of the head both are the other way
      // round, so the tail is put back by as much.
      const turned = facing === 'front' ? Math.sin((drawn.look * Math.PI) / 2) : 0;
      const slid = -turned * 18;
      // Side on, the back of the head is narrower than the head is from the front, so the
      // tail is tucked in against it.
      const tucked = Math.abs(turned) * TAIL_TUCKS_IN;
      const across = (1 - side) * (120 - slid) - side * tucked;
      const at = `translate(${across.toFixed(2)} 0) scale(${side.toFixed(3)} 1)`;
      if (at !== tailAt) {
        tailAt = at;
        tail.setAttribute('transform', at);
      }
    }
    return motion.busy || lean.moving || slide.moving || bending;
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
      gather();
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
      // The throwing hand and the glove hand are whichever side of the picture they are on.
      const other = motion.lead === 'left' ? 'right' : 'left';
      const named =
        point === 'hand-throwing'
          ? `hand-${motion.lead}`
          : point === 'hand-glove'
            ? `hand-${other}`
            : point;
      return pointOf(stood, (Object.hasOwn(POINTS, named) ? named : 'chest') as BodyPoint);
    },
    hold(held) {
      // One of this script's own things by name, or something of the game's own.
      const own = thingCalled(held);
      if (own || typeof held === 'string') {
        thing = document.createElementNS(SVG, 'g');
        thing.innerHTML = own ? own.art : String(held);
      } else thing = held instanceof Element ? held : undefined;
      long = thing !== undefined && (own ? own.long : true);
      motion.carrying = thing !== undefined;
      dress();
      redraw();
    },
    glove(on) {
      // `true` for a plain leather one, a color, or what web it has and what color it is.
      const said = isRecord(on) ? on : { color: on };
      const web = WEBS.includes(said.web as Web) ? (said.web as Web) : (gloved?.web ?? 'web');
      gloved =
        on === false || on === null || on === undefined ? undefined : { color: said.color, web };
      dress();
      redraw();
    },
    wear(worn) {
      outfit = isRecord(worn) ? worn : {};
      dress();
      redraw();
    },
    facing(way) {
      // Left and right are the front of the figure, turned to the side.
      motion.toward = way === 'left' || way === 'right' ? way : undefined;
      const next: Facing = way === 'away' ? 'away' : 'front';
      motion.away = next === 'away';
      if (next !== facing) {
        facing = next;
        dress();
        // From its back to its side, or to its back from its side, it doesn't turn
        // through its front on the way.
        motion.turnAtOnce();
      }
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
