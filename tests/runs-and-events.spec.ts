import { expect, type Page, test } from '@playwright/test';
import { newId } from '../jamma/ids';
import {
  addPlayer,
  conduit,
  held,
  heldPaths,
  nudge,
  openAdmin,
  openAsNewDevice,
  openGame,
  pick,
  queue,
  toConduit,
} from './helpers';

// Runs and events, in real browsers, against the real conduit. The stand-in game at
// /play/test-game/ is one level with one question: 7 × 8, with 56 the right choice.

const choice = (page: Page, text: string) => page.getByRole('button', { name: text, exact: true });
const play = (page: Page) => page.getByRole('button', { name: 'Start new' }).click();
const report = async (page: Page, player: string) =>
  (await conduit(page, 'GET', `/players/${player}/report`)).body;
const nothingHeld = (page: Page) =>
  expect.poll(() => heldPaths(page), { timeout: 20_000 }).toEqual([]);
/** Waits until conduit's report for the player says this. What a game records takes a moment to arrive. */
const reported = (page: Page, player: string, expected: Record<string, unknown>) =>
  expect.poll(() => report(page, player), { timeout: 20_000 }).toMatchObject(expected);

test('a played run shows as complete on the admin page, with every answer', async ({
  page,
  context,
}) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);

  await play(page);
  await choice(page, '54').click();
  await choice(page, '56').click();
  await expect(page.getByText('You won')).toBeVisible();
  await reported(page, kid.id, { games: [{ won: 1 }] });

  // As a grown-up would: sign in, look the player up among the runs, and open the run.
  const admin = await openAdmin(context);
  await admin.getByRole('link', { name: 'Runs' }).first().click();
  await admin.getByRole('textbox', { name: 'Search' }).fill(kid.nickname);
  await admin.getByRole('button', { name: 'Search' }).click();
  const row = admin.getByRole('row').filter({ hasText: kid.nickname });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Complete');
  await expect(row).toContainText('won');
  await expect(row).toContainText('80');

  await row.getByRole('link', { name: 'test-game' }).click();
  const happened = admin.getByRole('group', { name: 'What happened, in order' });
  // Five things the game reported, and the points jamma paid for two of them.
  await expect(happened.locator('pre')).toHaveCount(7);
  const events = (await happened.locator('pre').allTextContents()).map((sent) => JSON.parse(sent));

  const asked = {
    skill: 'math.multiply',
    question: '7 × 8',
    choices: ['54', '56', '63', '48'],
    correct: '56',
  };
  expect(events).toMatchObject([
    { seq: 1, type: 'level', level: 'quiz', outcome: 'started' },
    { seq: 2, type: 'answer', ...asked, picked: '54', attempt: 1 },
    { seq: 3, type: 'answer', ...asked, picked: '56', attempt: 2 },
    { seq: 4, type: 'points', points: 1, for: 'Right in the end' },
    { seq: 5, type: 'level', level: 'quiz', outcome: 'passed' },
    { seq: 6, type: 'points', points: 5, for: 'Won' },
    { seq: 7, type: 'finish', outcome: 'won', score: 80, stats: { tries: 2 } },
  ]);
  for (const event of events) {
    expect(event.id).toMatch(/^evt_[0-9A-Za-z]{24}$/);
    expect(Date.parse(event.at)).not.toBeNaN();
  }
  expect(events[1].ms).toBeGreaterThanOrEqual(0);
  expect(events[2].ms).toBeGreaterThanOrEqual(events[1].ms);
  expect(Number.isInteger(events[2].ms)).toBe(true);
});

test('what a run recorded is what conduit reports for the player', async ({ page }) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);

  await play(page);
  await choice(page, '54').click();
  await choice(page, '56').click();

  await reported(page, kid.id, {
    runs: 1,
    games: [{ game: 'test-game', runs: 1, won: 1, incomplete: 0, abandoned: 0, bestScore: 80 }],
    skills: [
      {
        skill: 'math.multiply',
        answers: 1,
        percentCorrect: 0,
        missed: [{ question: '7 × 8', times: 1, mostPicked: '54' }],
      },
    ],
  });
});

test('running out of time is a miss with nothing picked, and the run is lost', async ({ page }) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);

  await play(page);
  await page.getByRole('button', { name: 'Time is up' }).click();
  await expect(page.getByText('Out of time')).toBeVisible();

  await reported(page, kid.id, {
    games: [{ game: 'test-game', runs: 1, won: 0, lost: 1, bestScore: null }],
    skills: [{ answers: 1, percentCorrect: 0, missed: [{ times: 1, mostPicked: null }] }],
  });
});

test("an answer's time leaves out the time the page was hidden", async ({ page }) => {
  await page.clock.install();
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);

  // From here the page's clock only moves when the test moves it.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000));
  const becomes = (state: 'hidden' | 'visible') =>
    page.evaluate((state) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);

  await play(page);
  await page.clock.fastForward(3_000);
  await becomes('hidden');
  await page.clock.fastForward(60_000);
  await becomes('visible');
  await page.clock.fastForward(1_210);
  await choice(page, '56').click();

  await reported(page, kid.id, {
    skills: [{ skill: 'math.multiply', answers: 1, percentCorrect: 100, medianMs: 4210 }],
  });
});

test('with no connection a whole run is kept, and arrives in one piece once it is back', async ({
  page,
  context,
}) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);
  await nothingHeld(page);

  await context.setOffline(true);
  await play(page);
  await choice(page, '63').click();
  await choice(page, '56').click();
  await expect(page.getByText('You won')).toBeVisible();
  // The run and its seven events: five from the game, and the points for the right answer
  // and the win. (The game's save is waiting there too.)
  await expect
    .poll(async () =>
      (await held(page)).filter((write) => write.path.includes('/runs/')).map((w) => w.method),
    )
    .toEqual(['PUT', 'POST', 'POST', 'POST', 'POST', 'POST', 'POST', 'POST']);

  const calls: { path: string; accepted?: number }[] = [];
  page.on('response', async (response) => {
    const path = new URL(response.url()).pathname;
    if (!path.includes('/runs/')) return;
    const answer = response.status() === 200 ? await response.json() : {};
    calls.push({ path: path.replace(/run_\w+/, 'run'), accepted: answer.accepted });
  });
  await context.setOffline(false);
  await nothingHeld(page);

  // The run first, then all seven events in a single call.
  expect(calls).toEqual([
    { path: '/api/v1/runs/run' },
    { path: '/api/v1/runs/run/events', accepted: 7 },
  ]);
  expect(await report(page, kid.id)).toMatchObject({
    games: [{ game: 'test-game', runs: 1, won: 1, incomplete: 0, bestScore: 80 }],
  });
});

test('a long run goes out a hundred events at a time, and conduit has it whole', async ({
  page,
  context,
}) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);
  await nothingHeld(page);

  await context.setOffline(true);
  await page.evaluate(() => {
    const run = window.jamma.start({ version: 'v0.0.1' });
    for (let level = 1; level <= 149; level++) run.level(`level ${level}`, 'passed');
    run.finish({ outcome: 'completed', score: 149 });
  });
  await expect.poll(async () => (await held(page)).length, { timeout: 20_000 }).toBe(151);

  const accepted: number[] = [];
  page.on('response', async (response) => {
    if (response.url().endsWith('/events')) accepted.push((await response.json()).accepted);
  });
  await context.setOffline(false);
  await nothingHeld(page);

  expect(accepted).toEqual([100, 50]);
  expect(await report(page, kid.id)).toMatchObject({
    games: [{ game: 'test-game', runs: 1, completed: 1, incomplete: 0, bestScore: 149 }],
  });
});

test('a run played with nobody picked waits on the device, and is not sent', async ({ page }) => {
  const device = await openAsNewDevice(page, '/play/test-game/');
  const { id: someone } = await addPlayer(page);
  const toRuns: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.includes('/runs/')) toRuns.push(request.url());
  });

  await page.evaluate(() => {
    const run = window.jamma.start({ version: 'v0.0.1' });
    run.level('quiz', 'started');
    run.finish({ outcome: 'completed' });
  });
  await expect
    .poll(async () => (await held(page)).map((write) => [write.method, write.nobodyPlaying]))
    .toEqual([
      ['PUT', true],
      ['POST', true],
      ['POST', true],
    ]);

  // Something else queued behind it goes out, so the outbox has been through and left the
  // run where it was.
  const session = `/sessions/${newId('ses')}`;
  const body = { device, player: someone, startedAt: new Date().toISOString() };
  await queue(page, { method: 'PUT', path: session, body });
  const arrived = page.waitForResponse(toConduit('PUT', session));
  await nudge(page);
  expect((await arrived).status()).toBe(204);

  await expect.poll(async () => (await held(page)).length).toBe(3);
  expect(toRuns).toEqual([]);
});
