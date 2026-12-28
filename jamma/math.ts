// Math facts: the questions every math game asks, and which of them each player practices.
//
// The contract: jamma makes the questions, so every game asks the same facts the same way,
// and a grown-up sets in one place which facts a player practices. Those are the arcade's
// own settings, for everyone or for one player: each skill on or off, how big the numbers
// get in a sum or a take-away, and which times tables are asked. A game's level never
// changes which facts are asked.
//
// A wrong answer here is a mistake a kid really makes: one more or one less, the next
// number in the times table, or the sum where the product was asked for. So the answer a
// player picks by mistake says what they are mixing up.

import { nowPlaying } from './playing';
import { changed, inForce, type Setting, type Value } from './settings';

/** The skills there are, in the order a game offers them. */
export const SKILLS = [
  { skill: 'math.add', name: 'Adding', sign: '+' },
  { skill: 'math.subtract', name: 'Subtracting', sign: '−' },
  { skill: 'math.multiply', name: 'Multiplying', sign: '×' },
  { skill: 'math.divide', name: 'Dividing', sign: '÷' },
] as const;

export type Skill = (typeof SKILLS)[number];

const ASKED = ['on', 'off'] as const;
const UP_TO = ['10', '20', '50', '100'] as const;
const TABLES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const;
const FIRST_TEN = TABLES.slice(0, 10);

/** Which facts are asked, as the settings the page for grown-ups shows under Learning. */
export const FACTS = [
  { key: 'math.add', name: 'Adding', choices: ASKED, default: 'on' },
  { key: 'math.add.up-to', name: 'Adding: sums up to', choices: UP_TO, default: '20' },
  { key: 'math.subtract', name: 'Subtracting', choices: ASKED, default: 'on' },
  {
    key: 'math.subtract.up-to',
    name: 'Subtracting: numbers up to',
    choices: UP_TO,
    default: '20',
  },
  { key: 'math.multiply', name: 'Multiplying', choices: ASKED, default: 'on' },
  {
    key: 'math.multiply.tables',
    name: 'Multiplying: which times tables',
    choices: TABLES,
    several: true,
    default: FIRST_TEN,
  },
  { key: 'math.divide', name: 'Dividing', choices: ASKED, default: 'on' },
  {
    key: 'math.divide.tables',
    name: 'Dividing: which times tables',
    choices: TABLES,
    several: true,
    default: FIRST_TEN,
  },
] as const satisfies readonly Setting[];

/** One question, in the shape `run.ask` takes. */
export type Fact = {
  skill: string;
  /** The question as the player sees it, such as `7 × 8`. */
  question: string;
  /** Every choice, as text, in a mixed order. */
  choices: string[];
  correct: string;
};

/** The facts one player practices: which skills, and a question for any of them. */
export type Maths = {
  /** The skills that are on for this player. If none is, all of them. */
  skills: Skill[];
  /** One question, made at once. Nothing for a skill jamma doesn't know. */
  ask(skill: string, how?: { choices?: number }): Fact | null;
};

type Random = () => number;

const whole = (from: number, to: number, random: Random) =>
  from + Math.floor(random() * (to - from + 1));
const oneOf = <Thing>(list: readonly Thing[], random: Random) =>
  list[Math.floor(random() * list.length)] as Thing;

function shuffled<Thing>(list: readonly Thing[], random: Random): Thing[] {
  const mixed = [...list];
  for (let at = mixed.length - 1; at > 0; at -= 1) {
    const other = Math.floor(random() * (at + 1));
    [mixed[at], mixed[other]] = [mixed[other] as Thing, mixed[at] as Thing];
  }
  return mixed;
}

type Sum = { a: number; b: number; answer: number; slips: number[] };

/** The questions for one set of facts, as `inForce(FACTS, …)` gives them. */
export function mathFor(facts: Record<string, Value>, random: Random = Math.random): Maths {
  const upTo = (key: string) => Number(facts[key]);
  const tables = (key: string) => (facts[key] as readonly string[]).map(Number);
  // A table past ten is asked up to twelve times, as it is on a classroom wall.
  const times = (chosen: number[]) => (Math.max(...chosen) > 10 ? 12 : 10);

  // The two numbers, the right answer, and the slips a kid makes on the way to it.
  const sums: Record<string, () => Sum> = {
    'math.add': () => {
      const total = whole(2, upTo('math.add.up-to'), random);
      const a = whole(1, total - 1, random);
      const b = total - a;
      return { a, b, answer: total, slips: [total + 1, total - 1, total + 2, total + 10, a - b] };
    },
    'math.subtract': () => {
      const a = whole(2, upTo('math.subtract.up-to'), random);
      const b = whole(1, a - 1, random);
      const left = a - b;
      return { a, b, answer: left, slips: [left + 1, left - 1, left + 2, left + 10, a + b] };
    },
    'math.multiply': () => {
      const chosen = tables('math.multiply.tables');
      const pair = [oneOf(chosen, random), whole(1, times(chosen), random)];
      const [a, b] = shuffled(pair, random) as [number, number];
      return {
        a,
        b,
        answer: a * b,
        slips: [a * (b + 1), a * (b - 1), (a + 1) * b, a + b, a * b + 1],
      };
    },
    'math.divide': () => {
      const chosen = tables('math.divide.tables');
      const b = oneOf(chosen, random);
      const answer = whole(1, times(chosen), random);
      const a = b * answer;
      return { a, b, answer, slips: [answer + 1, answer - 1, answer + 2, b, a - b] };
    },
  };

  const on = SKILLS.filter(({ skill }) => facts[skill] !== 'off');
  return {
    // A grown-up who turned everything off has still left the games needing something to ask.
    skills: on.length > 0 ? on : [...SKILLS],
    ask(skill, how) {
      const known = SKILLS.find((each) => each.skill === skill);
      const make = sums[skill];
      if (!known || !make) return null;
      const { a, b, answer, slips } = make();
      const wanted = Math.min(4, Math.max(2, Math.floor(how?.choices ?? 4)));
      const wrong: number[] = [];
      for (const slip of [...slips, answer + 3, answer + 4, answer + 5, answer + 6]) {
        if (wrong.length === wanted - 1) break;
        if (slip >= 0 && slip !== answer && !wrong.includes(slip)) wrong.push(slip);
      }
      return {
        skill,
        question: `${a} ${known.sign} ${b}`,
        choices: shuffled([answer, ...wrong], random).map(String),
        correct: String(answer),
      };
    },
  };
}

/**
 * The facts for whoever is playing: their own where a grown-up set them, then everyone's,
 * then the arcade's defaults. With nobody picked they are everyone's.
 */
export async function mathHere(): Promise<Maths> {
  const player = (await nowPlaying().catch(() => undefined))?.player.id;
  const [everyones, theirs] = await Promise.all([
    changed(),
    player ? changed(undefined, player) : {},
  ]);
  return mathFor(inForce(FACTS, everyones, theirs));
}

/** The facts as they shipped, for when nothing can be asked. */
export const usualMath = (): Maths => mathFor(inForce(FACTS));
