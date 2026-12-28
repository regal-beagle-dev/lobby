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

test('there are four skills, in the order a game offers them', () => {
  expect(usual().skills).toEqual([
    { skill: 'math.add', name: 'Adding', sign: '+' },
    { skill: 'math.subtract', name: 'Subtracting', sign: '−' },
    { skill: 'math.multiply', name: 'Multiplying', sign: '×' },
    { skill: 'math.divide', name: 'Dividing', sign: '÷' },
  ]);
});

test('a question is in the shape run.ask takes, and the right answer is right', () => {
  for (const { skill, sign } of math.SKILLS) {
    for (const asked of many(() => usual().ask(skill))) {
      if (!asked) throw new Error('nothing was asked');
      const [a, b] = numbers(asked.question) as [number, number];
      const right = { '+': a + b, '−': a - b, '×': a * b, '÷': a / b }[sign];
      expect(asked.skill).toBe(skill);
      expect(asked.question).toBe(`${a} ${sign} ${b}`);
      expect(asked.correct).toBe(String(right));
    }
  }
});

test('there are four choices, all different whole numbers, and one is the right one', () => {
  for (const { skill } of math.SKILLS) {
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

test('with every skill turned off, all of them are offered: a game needs something to ask', () => {
  const none = withFacts({
    'math.add': 'off',
    'math.subtract': 'off',
    'math.multiply': 'off',
    'math.divide': 'off',
  });

  expect(none.skills).toHaveLength(4);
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
