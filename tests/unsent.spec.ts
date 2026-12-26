import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { newId } from '../jamma/ids';
import {
  addPlayer,
  conduit,
  game,
  held,
  heldPaths,
  loadHooks,
  nudge,
  openAsNewDevice,
  queue,
} from './helpers';

// What a device is still holding, at /unsent in the lobby, in real browsers against the
// real conduit.

const report = async (page: Page, player: string) =>
  (await conduit(page, 'GET', `/players/${player}/report`)).body;
const whose = (page: Page) => page.getByRole('heading', { name: 'Whose game was it?' });
const nothingWaiting = (page: Page) => page.getByText('Nothing is waiting.');

/** Plays the stand-in game on a new device without anyone picking themselves. */
async function playAsNobody(page: Page, finish = true) {
  const device = await openAsNewDevice(page, game);
  await page.evaluate((finish) => {
    const run = window.jamma.start({ version: 'v0.0.1' });
    run.level('quiz', 'started');
    run.ask({ skill: 'math.multiply', question: '7 × 8', correct: '56' }).pick('56');
    if (finish) run.finish({ outcome: 'won', score: 70 });
    Object.assign(window, { run });
  }, finish);
  // The run, the level, the answer and its points, and with a finish, the win's points and
  // the finish itself.
  await expect
    .poll(async () => (await held(page)).filter((write) => write.nobodyPlaying).length)
    .toBe(finish ? 6 : 4);
  return device;
}

test('a run played with nobody picked lands on the player chosen in the lobby', async ({
  page,
}) => {
  await playAsNobody(page);
  const kid = await addPlayer(page);
  const sibling = await addPlayer(page);

  // The shelf says someone played without saying who.
  await page.goto('/');
  await page.getByRole('link', { name: 'Whose game was it?' }).click();
  await expect(page).toHaveURL(/\/unsent$/);
  await expect(whose(page)).toBeVisible();
  const played = page.getByRole('listitem').filter({ hasText: 'Test Game' });
  await expect(played).toContainText('won');

  await played.getByRole('button', { name: kid.nickname, exact: true }).click();
  await played.getByRole('button', { name: `Yes, it was ${kid.nickname}` }).click();

  // conduit has the whole run, as the kid's, and the sibling has nothing.
  await expect
    .poll(() => report(page, kid.id), { timeout: 20_000 })
    .toMatchObject({
      runs: 1,
      games: [{ game: 'test-game', runs: 1, won: 1, incomplete: 0, bestScore: 70 }],
      skills: [{ skill: 'math.multiply', answers: 1, percentCorrect: 100 }],
    });
  expect(await report(page, sibling.id)).toMatchObject({ runs: 0 });

  await expect(nothingWaiting(page)).toBeVisible();
  await expect(whose(page)).toBeHidden();
  await loadHooks(page);
  expect(await held(page)).toEqual([]);
});

test('a name is confirmed before a game is given away, and "Someone else" goes back', async ({
  page,
}) => {
  await playAsNobody(page);
  const kid = await addPlayer(page);
  const sibling = await addPlayer(page);
  await page.goto('/unsent');

  await page.getByRole('button', { name: sibling.nickname, exact: true }).click();
  await expect(page.getByRole('button', { name: `Yes, it was ${sibling.nickname}` })).toBeVisible();
  await page.getByRole('button', { name: 'Someone else' }).click();

  // Nothing was given: both names are offered again, and the run still waits.
  await expect(page.getByRole('button', { name: kid.nickname, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: sibling.nickname, exact: true })).toBeVisible();
  await loadHooks(page);
  expect((await held(page)).every((write) => write.nobodyPlaying)).toBe(true);
  expect(await report(page, sibling.id)).toMatchObject({ runs: 0 });
});

test('a game given away while it is still being played is whole once it ends', async ({
  page,
  context,
}) => {
  await playAsNobody(page, false);
  const kid = await addPlayer(page);

  // In another tab, the lobby is told whose game it is.
  const lobby = await context.newPage();
  await lobby.goto('/unsent');
  await lobby.getByRole('button', { name: kid.nickname, exact: true }).click();
  await lobby.getByRole('button', { name: `Yes, it was ${kid.nickname}` }).click();
  await expect
    .poll(() => report(page, kid.id), { timeout: 20_000 })
    .toMatchObject({ games: [{ game: 'test-game', runs: 1, won: 0 }] });

  // Back in the game, it ends. The finish follows the run to the kid.
  await page.evaluate(() => {
    (window as unknown as { run: { finish(result: object): void } }).run.finish({
      outcome: 'won',
      score: 70,
    });
  });
  await expect
    .poll(() => report(page, kid.id), { timeout: 20_000 })
    .toMatchObject({
      games: [{ game: 'test-game', runs: 1, won: 1, incomplete: 0, bestScore: 70 }],
    });
  await expect.poll(() => heldPaths(page), { timeout: 20_000 }).toEqual([]);
});

test('what is waiting for the arcade is counted, and goes when the arcade is back', async ({
  page,
}) => {
  const device = await openAsNewDevice(page, '/');
  const { id: player } = await addPlayer(page);
  const path = `/sessions/${newId('ses')}`;

  // The arcade can't be reached for this one.
  let reachable = false;
  await page.route(`**/api/v1${path}`, (route) => (reachable ? route.fallback() : route.abort()));
  await queue(page, {
    method: 'PUT',
    path,
    body: { device, player, startedAt: new Date().toISOString() },
  });
  const failed = page.waitForEvent('requestfailed', (request) => request.url().endsWith(path));
  await nudge(page);
  await failed;

  await page.goto('/');
  await page.getByRole('link', { name: '1 thing is still on this device' }).click();
  await expect(page.getByRole('heading', { name: 'Waiting to be sent' })).toBeVisible();
  await expect(page.getByText('1 thing is waiting for the arcade.')).toBeVisible();

  reachable = true;
  await page.getByRole('button', { name: 'Try now' }).click();
  await expect(nothingWaiting(page)).toBeVisible();
});

test('what the arcade would not take is listed with its reason, and stays', async ({ page }) => {
  const device = await openAsNewDevice(page, '/');
  const { id: player } = await addPlayer(page);
  const path = `/sessions/${newId('ses')}`;
  await queue(page, { method: 'PUT', path, body: { device, player, startedAt: 'yesterday' } });
  await nudge(page);
  await expect.poll(async () => (await held(page))[0]?.refused?.status).toBe(422);

  await page.goto('/unsent');

  const refused = page.getByRole('listitem').filter({ hasText: 'A turn at playing' });
  await expect(refused).toContainText('startedAt');
  await expect(page.getByRole('heading', { name: 'Waiting to be sent' })).toBeHidden();
  await loadHooks(page);
  expect(await heldPaths(page)).toEqual([path]);
});

test('everything a device is holding can be downloaded as a file', async ({ page }) => {
  const device = await playAsNobody(page);
  await page.goto('/unsent');

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).click();
  const download = await downloading;

  expect(download.suggestedFilename()).toMatch(/^arcade-unsent-\d{4}-\d{2}-\d{2}-\w{6}\.json$/);
  const file = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(file.device).toBe(device);
  expect(Date.parse(file.downloadedAt)).not.toBeNaN();
  expect(file.writes.map((write: { method: string }) => write.method)).toEqual([
    'PUT',
    'POST',
    'POST',
    'POST',
    'POST',
    'POST',
  ]);
  expect(file.writes[0]).toMatchObject({
    path: expect.stringMatching(/^\/runs\/run_/),
    body: { session: null, game: 'test-game', version: 'v0.0.1' },
    nobodyPlaying: true,
  });
  expect(file.writes[5].body.events[0]).toMatchObject({ type: 'finish', outcome: 'won' });
});

test('a device holding nothing says so, and the shelf says nothing about it', async ({ page }) => {
  await openAsNewDevice(page, '/');
  await expect(page.getByRole('link', { name: 'Test Game' })).toBeVisible();
  await expect(page.getByRole('link', { name: /device|Whose/ })).toHaveCount(0);

  await page.goto('/unsent');
  await expect(nothingWaiting(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download' })).toBeHidden();

  await page.getByRole('link', { name: 'Back to the arcade' }).click();
  await expect(page.getByRole('link', { name: 'Test Game' })).toBeVisible();
});

test('with no players yet, the lobby says where to add one', async ({ page }) => {
  await playAsNobody(page);
  // As a device that has never heard of any player.
  await page.route('**/api/v1/players', (route) => route.fulfill({ json: { players: [] } }));
  await page.goto('/unsent');

  await expect(whose(page)).toBeVisible();
  await expect(page.getByText('There are no players yet.')).toBeVisible();
  await page.getByRole('link', { name: 'Add the first one' }).click();
  await expect(page).toHaveURL(/\/players$/);
});
