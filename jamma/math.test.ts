import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { inForce } from './settings';

let math: typeof import('./math');
let playing: typeof import('./playing');
let conduit: (path: string) => Response | Promise<Response>;

const ada = { id: 'plr_ada', nickname: 'Ada', avatar: {}, timeZone: 'UTC' };

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  conduit = () => Response.json({ settings: {} });
  vi.stubGlobal('location', { pathname: '/play/test-game/' });
  vi.stubGlobal('fetch', async (address: string, init: RequestInit = {}) => {
    const path = address.replace('/api/v1', '');
    if (init.method === 'PUT' && path.startsWith('/devices/'))
      return new Response(null, { status: 204 });
    if (path === '/players') return Response.json({ players: [ada] });
    if (path === '/profile') return Response.json(ada);
    if (init.method === 'PUT') return new Response(null, { status: 204 });
    return conduit(path);
  });
  vi.resetModules();
  playing = await import('./playing');
  math = await import('./math');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const usual = () => math.mathFor(inForce(math.FACTS));
const withFacts = (changed: Record<string, string>) => math.mathFor(inForce(math.FACTS, changed));
const numbers = (question: string) =>
  question
    .split(' ')
    .filter((_, at) => at !== 1)
    .map(Number);
const many = <Thing>(make: () => Thing): Thing[] => Array.from({ length: 300 }, make);

test('four skills ship on, in the order a game offers them, and counting waits to be asked for', () => {
  expect(math.SKILLS[0]).toEqual({ skill: 'math.count', name: 'Counting', sign: '●' });
  expect(usual().skills).toEqual([
    { skill: 'math.add', name: 'Adding', sign: '+' },
    { skill: 'math.subtract', name: 'Subtracting', sign: '−' },
    { skill: 'math.multiply', name: 'Multiplying', sign: '×' },
    { skill: 'math.divide', name: 'Dividing', sign: '÷' },
  ]);
});

test('a question is in the shape run.ask takes, and the right answer is right', () => {
  for (const { skill, sign } of usual().skills) {
    for (const asked of many(() => usual().ask(skill))) {
      if (!asked) throw new Error('nothing was asked');
      const [a, b] = numbers(asked.question) as [number, number];
      const right = { '+': a + b, '−': a - b, '×': a * b, '÷': a / b }[sign as '+'];
      expect(asked.skill).toBe(skill);
      expect(asked.question).toBe(`${a} ${sign} ${b}`);
      expect(asked.correct).toBe(String(right));
    }
  }
});

test('there are four choices, all different whole numbers, and one is the right one', () => {
  for (const { skill } of usual().skills) {
    for (const asked of many(() => usual().ask(skill))) {
      expect(asked?.choices).toHaveLength(4);
      expect(new Set(asked?.choices).size).toBe(4);
      expect(asked?.choices).toContain(asked?.correct);
      for (const choice of asked?.choices ?? []) expect(choice).toMatch(/^\d+$/);
    }
  }
});

test('a game can ask for two, three or four choices, and gets four for anything else', () => {
  const counts = [2, 3, 4, 1, 9, 2.7].map(
    (choices) => usual().ask('math.add', { choices })?.choices.length,
  );

  expect(counts).toEqual([2, 3, 4, 2, 4, 2]);
});

test('until a grown-up says otherwise, sums go to 20 and tables from 1 to 10', () => {
  for (const asked of many(() => usual().ask('math.add'))) {
    expect(Number(asked?.correct)).toBeLessThanOrEqual(20);
  }
  for (const asked of many(() => usual().ask('math.subtract'))) {
    expect(Math.max(...numbers(asked?.question ?? ''))).toBeLessThanOrEqual(20);
  }
  for (const asked of many(() => usual().ask('math.multiply'))) {
    expect(Math.max(...numbers(asked?.question ?? ''))).toBeLessThanOrEqual(10);
  }
});

test('adding and subtracting keep to the numbers a grown-up set', () => {
  const small = withFacts({ 'math.add.up-to': '10', 'math.subtract.up-to': '10' });
  const big = withFacts({ 'math.add.up-to': '100', 'math.subtract.up-to': '100' });

  for (const asked of many(() => small.ask('math.add'))) {
    expect(Number(asked?.correct)).toBeLessThanOrEqual(10);
  }
  for (const asked of many(() => small.ask('math.subtract'))) {
    expect(Math.max(...numbers(asked?.question ?? ''))).toBeLessThanOrEqual(10);
    expect(Number(asked?.correct)).toBeGreaterThanOrEqual(1);
  }
  expect(Math.max(...many(() => Number(big.ask('math.add')?.correct)))).toBeGreaterThan(50);
});

test('multiplying asks only the tables a grown-up chose', () => {
  const sevensAndEights = withFacts({ 'math.multiply.tables': '7,8' });

  for (const asked of many(() => sevensAndEights.ask('math.multiply'))) {
    const [a, b] = numbers(asked?.question ?? '') as [number, number];
    expect([7, 8].includes(a) || [7, 8].includes(b)).toBe(true);
    expect(Math.max(a, b)).toBeLessThanOrEqual(10);
  }
});

test('a table past ten is asked up to twelve times', () => {
  const twelves = withFacts({ 'math.multiply.tables': '12' });

  const largest = Math.max(
    ...many(() => numbers(twelves.ask('math.multiply')?.question ?? '')).flat(),
  );
  expect(largest).toBe(12);
  expect(Math.max(...many(() => Number(twelves.ask('math.multiply')?.correct)))).toBe(144);
});

test('dividing asks only the tables a grown-up chose, and never leaves a remainder', () => {
  const fives = withFacts({ 'math.divide.tables': '5' });

  for (const asked of many(() => fives.ask('math.divide'))) {
    const [a, b] = numbers(asked?.question ?? '') as [number, number];
    expect(b).toBe(5);
    expect(a % 5).toBe(0);
    expect(Number(asked?.correct)).toBe(a / 5);
  }
});

test('a skill turned off is not offered, and the rest keep their order', () => {
  const young = withFacts({ 'math.multiply': 'off', 'math.divide': 'off' });

  expect(young.skills.map((each) => each.skill)).toEqual(['math.add', 'math.subtract']);
});

test('with every skill turned off, the four that ship on are offered: a game needs something to ask', () => {
  const none = withFacts({
    'math.add': 'off',
    'math.subtract': 'off',
    'math.multiply': 'off',
    'math.divide': 'off',
  });

  expect(none.skills.map((each) => each.skill)).toEqual(usual().skills.map((each) => each.skill));
  expect(none.ask('math.add')).not.toBeNull();
});

test('counting, once a grown-up turns it on, shows dots to count and says how many', () => {
  const little = withFacts({ 'math.count': 'on', 'math.count.up-to': '5' });

  expect(little.skills[0]?.skill).toBe('math.count');
  for (const asked of many(() => little.ask('math.count'))) {
    if (!asked) throw new Error('nothing was asked');
    const count = Number(asked.correct);
    expect(count).toBeGreaterThanOrEqual(1);
    expect(count).toBeLessThanOrEqual(5);
    expect(asked.count).toBe(count);
    expect(asked.question).toBe(Array(count).fill('●').join(' '));
    expect(asked.say).toBe('How many?');
    // Nobody counts none of something.
    expect(asked.choices).not.toContain('0');
    expect(new Set(asked.choices).size).toBe(asked.choices.length);
  }
});

test('counting is not asked until it is turned on', () => {
  expect(usual().ask('math.count')).toBeNull();
});

test('sums and take-aways can stop at 5', () => {
  const little = withFacts({ 'math.add.up-to': '5', 'math.subtract.up-to': '5' });

  for (const asked of many(() => little.ask('math.add'))) {
    expect(Number(asked?.correct)).toBeLessThanOrEqual(5);
  }
  for (const asked of many(() => little.ask('math.subtract'))) {
    expect(Math.max(...numbers(asked?.question ?? ''))).toBeLessThanOrEqual(5);
  }
});

test('every question comes with the words to say', () => {
  const all = withFacts({ 'math.count': 'on' });
  const said = (skill: string) => all.ask(skill)?.say ?? '';

  expect(said('math.add')).toMatch(/^\d+ plus \d+$/);
  expect(said('math.subtract')).toMatch(/^\d+ take away \d+$/);
  expect(said('math.multiply')).toMatch(/^\d+ times \d+$/);
  expect(said('math.divide')).toMatch(/^\d+ divided by \d+$/);
  expect(said('math.count')).toBe('How many?');
});

test('a question is read aloud only for a player a grown-up turned that on for', () => {
  const spoken: string[] = [];
  const speak = (words: string) => spoken.push(words);
  const quiet = math.mathFor(inForce(math.FACTS), Math.random, speak);
  const reads = math.mathFor(inForce(math.FACTS, { 'math.aloud': 'on' }), Math.random, speak);

  quiet.say({ say: '3 plus 4' });
  expect(spoken).toEqual([]);
  expect(quiet.aloud).toBe(false);

  reads.say({ say: '3 plus 4' });
  reads.say(null);
  expect(spoken).toEqual(['3 plus 4']);
  expect(reads.aloud).toBe(true);
});

test('with no voice in the browser, reading aloud does nothing and nothing throws', () => {
  const reads = math.mathFor(inForce(math.FACTS, { 'math.aloud': 'on' }));

  expect(() => reads.say({ say: '3 plus 4' })).not.toThrow();
});

test('the clock is on until a grown-up turns it off for a player', () => {
  expect(usual().clock).toBe(true);
  expect(withFacts({ 'math.clock': 'off' }).clock).toBe(false);
});

test('how many answers there are is the player’s own setting, and a game can only ask for fewer', () => {
  const two = withFacts({ 'math.choices': '2' });
  const three = withFacts({ 'math.choices': '3' });

  expect(two.ask('math.add')?.choices).toHaveLength(2);
  expect(two.ask('math.add', { choices: 4 })?.choices).toHaveLength(2);
  expect(three.ask('math.add')?.choices).toHaveLength(3);
  expect(three.ask('math.add', { choices: 2 })?.choices).toHaveLength(2);
});

test('a game can narrow a sum, and never widen it past the player’s own', () => {
  const upTo20 = usual();
  const upTo5 = withFacts({ 'math.add.up-to': '5' });

  for (const asked of many(() => upTo20.ask('math.add', { upTo: 10 }))) {
    expect(Number(asked?.correct)).toBeLessThanOrEqual(10);
  }
  for (const asked of many(() => upTo5.ask('math.add', { upTo: 10 }))) {
    expect(Number(asked?.correct)).toBeLessThanOrEqual(5);
  }
  for (const asked of many(() => upTo20.ask('math.add', { upTo: 500 }))) {
    expect(Number(asked?.correct)).toBeLessThanOrEqual(20);
  }
});

test('a game can ask only some tables, of the ones the player practices', () => {
  const some = withFacts({ 'math.multiply.tables': '2,5,7', 'math.divide.tables': '2,5,7' });

  for (const asked of many(() => some.ask('math.multiply', { tables: [5, 10] }))) {
    expect(numbers(asked?.question ?? '')).toContain(5);
  }
  for (const asked of many(() => some.ask('math.divide', { tables: [5, 10] }))) {
    expect(numbers(asked?.question ?? '')[1]).toBe(5);
  }
});

test('a player who practices none of the tables a game asks for is asked nothing', () => {
  const some = withFacts({ 'math.multiply.tables': '2,3', 'math.divide.tables': '2,3' });

  expect(some.ask('math.multiply', { tables: [5, 10] })).toBeNull();
  expect(some.ask('math.divide', { tables: [5, 10] })).toBeNull();
});

test('a skill that is off for the player is asked nothing, so a game can tell', () => {
  const young = withFacts({ 'math.multiply': 'off' });

  expect(young.ask('math.multiply')).toBeNull();
  expect(young.ask('math.add')).not.toBeNull();
});

test('Learning shows how questions are asked first, then each skill with its limits', () => {
  expect(math.LEARNING.map((group) => group.name)).toEqual([
    'How questions are asked',
    'Counting',
    'Adding',
    'Subtracting',
    'Multiplying',
    'Dividing',
  ]);
  expect(math.FACTS.map((setting) => setting.key)).toEqual(
    math.LEARNING.flatMap((group) => group.settings.map((setting) => setting.key)),
  );
  // Every name is said once, so a screen reader can tell the tiles apart.
  expect(new Set(math.FACTS.map((setting) => setting.name)).size).toBe(math.FACTS.length);
});

test('a skill jamma doesn’t know is asked nothing', () => {
  expect(usual().ask('spelling.long-words')).toBeNull();
  expect(usual().ask('')).toBeNull();
});

test('the right answer isn’t always in the same place', () => {
  const places = new Set(
    many(() => usual().ask('math.add')).map((asked) => asked?.choices.indexOf(asked.correct)),
  );

  expect(places.size).toBe(4);
});

test('with nobody picked, the facts are everyone’s', async () => {
  conduit = (path) =>
    Response.json({ settings: path === '/settings' ? { 'math.divide': 'off' } : {} });

  const here = await math.mathHere();

  expect(here.skills.map((each) => each.skill)).not.toContain('math.divide');
});

test('whoever is playing gets their own facts over everyone’s', async () => {
  conduit = (path) => {
    if (path === '/settings')
      return Response.json({ settings: { 'math.divide': 'off', 'math.add.up-to': '50' } });
    if (path === '/players/plr_ada/settings')
      return Response.json({
        settings: { 'math.divide': 'on', 'math.multiply': 'off', 'math.multiply.tables': '2' },
      });
    return Response.json({ settings: {} });
  };
  await playing.pick(ada.id);

  const here = await math.mathHere();

  expect(here.skills.map((each) => each.skill)).toEqual([
    'math.add',
    'math.subtract',
    'math.divide',
  ]);
  expect(Math.max(...many(() => Number(here.ask('math.add')?.correct)))).toBeGreaterThan(20);
});

test('with no connection and no copy, the facts are the arcade’s own', async () => {
  conduit = () => Promise.reject(new TypeError('Failed to fetch'));

  expect((await math.mathHere()).skills).toHaveLength(4);
  expect(math.usualMath().skills).toHaveLength(4);
});
