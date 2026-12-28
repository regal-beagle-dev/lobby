// Math facts: the questions every math game asks, and which of them each player practices.
//
// The contract: jamma makes the questions, so every game asks the same facts the same way,
// and a grown-up sets in one place which facts a player practices. Those are the arcade's
// own settings, for everyone or for one player: each skill on or off, how big the numbers
// get in a sum or a take-away, and which times tables are asked. A game's level never
// changes which facts are asked.
//
// The youngest player can't read yet. So counting is a skill of its own, a question comes
// with the words to say and can be read aloud, the clock can be turned off, and there can
// be as few as two answers to choose from, each set for one player.
//
// A wrong answer here is a mistake a kid really makes: one more or one less, the next
// number in the times table, or the sum where the product was asked for. So the answer a
// player picks by mistake says what they are mixing up.

import { nowPlaying } from './playing';
import { changed, inForce, type Setting, type Value } from './settings';

/** The skills there are, in the order a game offers them. */
export const SKILLS = [
  { skill: 'math.count', name: 'Counting', sign: '●' },
  { skill: 'math.add', name: 'Adding', sign: '+' },
  { skill: 'math.subtract', name: 'Subtracting', sign: '−' },
  { skill: 'math.multiply', name: 'Multiplying', sign: '×' },
  { skill: 'math.divide', name: 'Dividing', sign: '÷' },
] as const;

export type Skill = (typeof SKILLS)[number];

const ASKED = ['on', 'off'] as const;
const COUNT_TO = ['5', '10', '20'] as const;
const UP_TO = ['5', '10', '20', '50', '100'] as const;
const TABLES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const;
const FIRST_TEN = TABLES.slice(0, 10);

/**
 * What a grown-up sets under Learning, in the groups the page shows: how questions are
 * asked, then each skill with its own limits.
 */
export const LEARNING: readonly { name: string; settings: readonly Setting[] }[] = [
  {
    name: 'How questions are asked',
    settings: [
      { key: 'math.aloud', name: 'Read questions aloud', choices: ASKED, default: 'off' },
      { key: 'math.clock', name: 'Time the answers', choices: ASKED, default: 'on' },
      {
        key: 'math.choices',
        name: 'Answers to choose from',
        choices: ['2', '3', '4'],
        default: '4',
      },
    ],
  },
  {
    name: 'Counting',
    settings: [
      // For the youngest, so it is off until a grown-up turns it on.
      { key: 'math.count', name: 'Counting', choices: ASKED, default: 'off' },
      { key: 'math.count.up-to', name: 'Counting: up to', choices: COUNT_TO, default: '10' },
    ],
  },
  {
    name: 'Adding',
    settings: [
      { key: 'math.add', name: 'Adding', choices: ASKED, default: 'on' },
      { key: 'math.add.up-to', name: 'Adding: sums up to', choices: UP_TO, default: '20' },
    ],
  },
  {
    name: 'Subtracting',
    settings: [
      { key: 'math.subtract', name: 'Subtracting', choices: ASKED, default: 'on' },
      {
        key: 'math.subtract.up-to',
        name: 'Subtracting: numbers up to',
        choices: UP_TO,
        default: '20',
      },
    ],
  },
  {
    name: 'Multiplying',
    settings: [
      { key: 'math.multiply', name: 'Multiplying', choices: ASKED, default: 'on' },
      {
        key: 'math.multiply.tables',
        name: 'Multiplying: which times tables',
        choices: TABLES,
        several: true,
        default: FIRST_TEN,
      },
    ],
  },
  {
    name: 'Dividing',
    settings: [
      { key: 'math.divide', name: 'Dividing', choices: ASKED, default: 'on' },
      {
        key: 'math.divide.tables',
        name: 'Dividing: which times tables',
        choices: TABLES,
        several: true,
        default: FIRST_TEN,
      },
    ],
  },
];

/** Every setting under Learning, in the page's order. */
export const FACTS: readonly Setting[] = LEARNING.flatMap((group) => group.settings);

/** One question, in the shape `run.ask` takes. */
export type Fact = {
  skill: string;
  /** The question as the player sees it, such as `7 × 8`, or dots to count. */
  question: string;
  /** Every choice, as text, in a mixed order. */
  choices: string[];
  correct: string;
  /** The words to say for it, such as `7 times 8`. */
  say: string;
  /** For a counting question: how many things to show. */
  count?: number;
};

/** How a game narrows a question. It never widens what a grown-up set for the player. */
export type Narrowed = {
  /** Fewer answers to choose from than the player's own setting. */
  choices?: number;
  /** A smaller sum, take-away or count. */
  upTo?: number;
  /** Only these times tables, of the ones the player practices. */
  tables?: readonly number[];
};

/** The facts one player practices: which skills, and a question for any of them. */
export type Maths = {
  /** The skills that are on for this player. If none is, the ones that ship on. */
  skills: Skill[];
  /** False when a grown-up has turned the clock off for this player. */
  clock: boolean;
  /** Whether questions are read aloud for this player. */
  aloud: boolean;
  /**
   * One question, made at once. Nothing for a skill that isn't on for the player, or one
   * narrowed to tables they don't practice.
   */
  ask(skill: string, how?: Narrowed): Fact | null;
  /** Reads a question aloud, if that is on for this player. */
  say(asked: Pick<Fact, 'say'> | null | undefined): void;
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

// What is asked, how it is said, the right answer, and the slips a kid makes on the way.
type Sum = { question: string; say: string; answer: number; slips: number[]; count?: number };

// The skills that ship on, for a grown-up who turned every one of them off.
const SHIPPED_ON = SKILLS.filter((each) => each.skill !== 'math.count');

/**
 * The questions for one set of facts, as `inForce(FACTS, …)` gives them. `speak` says a
 * question's words aloud.
 */
export function mathFor(
  facts: Record<string, Value>,
  random: Random = Math.random,
  speak: (words: string) => void = aloud,
): Maths {
  const most = Number(facts['math.choices']);
  // A game narrows what a grown-up set and never widens it: the smaller of the two.
  const upTo = (key: string, how?: Narrowed) =>
    Math.min(Number(facts[key]), how?.upTo ?? Number.POSITIVE_INFINITY);
  const tables = (key: string, how?: Narrowed) =>
    (facts[key] as readonly string[])
      .map(Number)
      .filter((table) => !how?.tables || how.tables.includes(table));
  // A table past ten is asked up to twelve times, as it is on a classroom wall.
  const times = (chosen: number[]) => (Math.max(...chosen) > 10 ? 12 : 10);

  const sums: Record<string, (how?: Narrowed) => Sum | null> = {
    'math.count': (how) => {
      const count = whole(1, Math.max(1, upTo('math.count.up-to', how)), random);
      return {
        question: Array(count).fill('●').join(' '),
        say: 'How many?',
        answer: count,
        count,
        slips: [count + 1, count - 1, count + 2],
      };
    },
    'math.add': (how) => {
      const total = whole(2, Math.max(2, upTo('math.add.up-to', how)), random);
      const a = whole(1, total - 1, random);
      const b = total - a;
      return {
        question: `${a} + ${b}`,
        say: `${a} plus ${b}`,
        answer: total,
        slips: [total + 1, total - 1, total + 2, total + 10, a - b],
      };
    },
    'math.subtract': (how) => {
      const a = whole(2, Math.max(2, upTo('math.subtract.up-to', how)), random);
      const b = whole(1, a - 1, random);
      const left = a - b;
      return {
        question: `${a} − ${b}`,
        say: `${a} take away ${b}`,
        answer: left,
        slips: [left + 1, left - 1, left + 2, left + 10, a + b],
      };
    },
    'math.multiply': (how) => {
      const chosen = tables('math.multiply.tables', how);
      if (chosen.length === 0) return null;
      const pair = [oneOf(chosen, random), whole(1, times(chosen), random)];
      const [a, b] = shuffled(pair, random) as [number, number];
      return {
        question: `${a} × ${b}`,
        say: `${a} times ${b}`,
        answer: a * b,
        slips: [a * (b + 1), a * (b - 1), (a + 1) * b, a + b, a * b + 1],
      };
    },
    'math.divide': (how) => {
      const chosen = tables('math.divide.tables', how);
      if (chosen.length === 0) return null;
      const b = oneOf(chosen, random);
      const answer = whole(1, times(chosen), random);
      const a = b * answer;
      return {
        question: `${a} ÷ ${b}`,
        say: `${a} divided by ${b}`,
        answer,
        slips: [answer + 1, answer - 1, answer + 2, b, a - b],
      };
    },
  };

  const on = SKILLS.filter(({ skill }) => facts[skill] === 'on');
  // A grown-up who turned everything off has still left the games needing something to ask.
  const skills = on.length > 0 ? on : [...SHIPPED_ON];
  const reads = facts['math.aloud'] === 'on';
  return {
    skills,
    clock: facts['math.clock'] !== 'off',
    aloud: reads,
    ask(skill, how) {
      if (!skills.some((each) => each.skill === skill)) return null;
      const sum = sums[skill]?.(how);
      if (!sum) return null;
      const { answer, slips } = sum;
      const asked = Math.floor(how?.choices ?? most);
      const wanted = Math.min(most, Math.max(2, Number.isFinite(asked) ? asked : most));
      // Nobody counts none of something, so a counting question never offers 0.
      const least = skill === 'math.count' ? 1 : 0;
      const wrong: number[] = [];
      for (const slip of [...slips, answer + 3, answer + 4, answer + 5, answer + 6]) {
        if (wrong.length === wanted - 1) break;
        if (slip >= least && slip !== answer && !wrong.includes(slip)) wrong.push(slip);
      }
      return {
        skill,
        question: sum.question,
        choices: shuffled([answer, ...wrong], random).map(String),
        correct: String(answer),
        say: sum.say,
        ...(sum.count === undefined ? {} : { count: sum.count }),
      };
    },
    say(asked) {
      if (reads && asked?.say) speak(asked.say);
    },
  };
}

// Says the words in the browser's own voice, a little slower than it would by itself. A
// browser with no voice says nothing, and the game plays on.
function aloud(words: string): void {
  try {
    const voice = globalThis.speechSynthesis;
    if (!voice || typeof SpeechSynthesisUtterance === 'undefined') return;
    voice.cancel();
    const said = new SpeechSynthesisUtterance(words);
    said.rate = 0.9;
    voice.speak(said);
  } catch {
    // No voice here.
  }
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
