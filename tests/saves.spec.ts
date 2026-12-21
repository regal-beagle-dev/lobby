import { type Browser, expect, type Page, test } from '@playwright/test';
import {
  conduit,
  game,
  held,
  heldPaths,
  loadHooks,
  nameInMenu,
  openAsNewDevice,
  openGame,
  pick,
  playingAs,
} from './helpers';

// Saves, in real browsers, against the real conduit. The stand-in game at /play/test-game/
// saves how many times its player has won, and offers "Start new" and "Continue".

const startNew = (page: Page) => page.getByRole('button', { name: 'Start new' });
const carryOn = (page: Page) => page.getByRole('button', { name: 'Continue' });
const stop = (page: Page) => page.getByRole('button', { name: 'Stop' }).click();
const nothingHeld = (page: Page) =>
  expect.poll(() => heldPaths(page), { timeout: 20_000 }).toEqual([]);
const currentSave = (page: Page, player: string) =>
  conduit(page, 'GET', `/players/${player}/games/test-game/saves/current`);
/** Waits until conduit's current save for the player has this many wins. A save takes a moment to arrive. */
const savedAtConduit = (page: Page, player: string, wins: number) =>
  expect
    .poll(async () => (await currentSave(page, player)).body?.data?.wins, { timeout: 20_000 })
    .toBe(wins);

/** A browser of its own, with nothing of the first one's in it, opened like the first. */
async function anotherComputer(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  return context.newPage();
}

/** Wins a round: the right answer to the one question. */
async function win(page: Page, wonSoFar: number) {
  await page.getByRole('button', { name: '56', exact: true }).click();
  await expect(page.getByText(`You won. Won so far: ${wonSoFar}`)).toBeVisible();
}

test('a save made in one browser continues in another', async ({ page, browser, baseURL }) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);
  await expect(page.getByText('No save yet')).toBeVisible();
  await expect(carryOn(page)).toBeHidden();

  await startNew(page).click();
  await win(page, 1);
  await savedAtConduit(page, kid.id, 1);

  // Another computer: its own browser, with nothing of the first one's in it.
  const elsewhere = await anotherComputer(browser, baseURL);
  await openAsNewDevice(elsewhere, game);
  await nameInMenu(elsewhere, kid.nickname).click();
  await expect(playingAs(elsewhere, kid.nickname)).toBeVisible();
  await expect(elsewhere.getByText('Saved: 1 won')).toBeVisible();

  await carryOn(elsewhere).click();
  await win(elsewhere, 2);
  await savedAtConduit(elsewhere, kid.id, 2);

  // And back on the first, the save from the second is the one to continue.
  await stop(page);
  await pick(page, kid.nickname);
  await expect(page.getByText('Saved: 2 won')).toBeVisible();
  await elsewhere.context().close();
});

test('with no connection a game is saved and continued on the device, and conduit has it later', async ({
  page,
  context,
}) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);
  await nothingHeld(page);

  await context.setOffline(true);
  await startNew(page).click();
  await win(page, 1);
  await expect(carryOn(page)).toBeVisible();
  await carryOn(page).click();
  await win(page, 2);

  // Stop, and pick again: still with no connection, the game offers the newest save.
  await stop(page);
  await pick(page, kid.nickname);
  await expect(page.getByText('Saved: 2 won')).toBeVisible();

  await context.setOffline(false);
  await savedAtConduit(page, kid.id, 2);
  await nothingHeld(page);
  expect((await currentSave(page, kid.id)).body.id).toMatch(/^sav_[0-9A-Za-z]{24}$/);
});

test('an old save sent late does not replace a newer one from another computer', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);
  await nothingHeld(page);

  // Here, with no connection: one win, saved and waiting.
  await context.setOffline(true);
  await startNew(page).click();
  await win(page, 1);
  await expect
    .poll(async () => (await held(page)).some((w) => w.path.includes('/saves/')))
    .toBe(true);

  // Meanwhile, on another computer: a longer game, saved after the one above.
  const elsewhere = await anotherComputer(browser, baseURL);
  await openAsNewDevice(elsewhere, game);
  await nameInMenu(elsewhere, kid.nickname).click();
  await startNew(elsewhere).click();
  await win(elsewhere, 1);
  await carryOn(elsewhere).click();
  await win(elsewhere, 2);
  await carryOn(elsewhere).click();
  await win(elsewhere, 3);
  await savedAtConduit(elsewhere, kid.id, 3);

  // The first computer's save now arrives, late. conduit keeps it, and the newer stays current.
  await context.setOffline(false);
  await nothingHeld(page);
  expect((await currentSave(page, kid.id)).body).toMatchObject({ data: { wins: 3 } });

  await stop(page);
  await pick(page, kid.nickname);
  await expect(page.getByText('Saved: 3 won')).toBeVisible();
  await elsewhere.context().close();
});

test('starting new begins fresh, and its save becomes the one to continue', async ({ page }) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);
  await startNew(page).click();
  await win(page, 1);
  await carryOn(page).click();
  await win(page, 2);
  await expect(page.getByText('Saved: 2 won')).toBeVisible();

  await startNew(page).click();
  await win(page, 1);

  await expect(page.getByText('Saved: 1 won')).toBeVisible();
  await savedAtConduit(page, kid.id, 1);
});

test('each player has their own save', async ({ page }) => {
  const { kid, sibling } = await openGame(page);
  await pick(page, kid.nickname);
  await startNew(page).click();
  await win(page, 1);
  await savedAtConduit(page, kid.id, 1);

  await stop(page);
  await pick(page, sibling.nickname);
  await expect(page.getByText('No save yet')).toBeVisible();
  expect((await currentSave(page, sibling.id)).status).toBe(404);
});

test('a game played with nobody picked keeps its save on that device only', async ({ page }) => {
  await openAsNewDevice(page, game);
  const toSaves: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.includes('/saves/')) toSaves.push(request.url());
  });

  await page.evaluate(() => window.jamma.save({ wins: 7 }));
  expect(await page.evaluate(() => window.jamma.load())).toEqual({ wins: 7 });

  // Still there when the game is opened again, and never sent anywhere.
  await page.reload();
  await loadHooks(page);
  expect(await page.evaluate(() => window.jamma.load())).toEqual({ wins: 7 });
  expect(await held(page)).toEqual([]);
  expect(toSaves).toEqual([]);
});

test("a save too big for conduit is kept on the device, with conduit's reason", async ({
  page,
}) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);
  await nothingHeld(page);

  await page.evaluate(() => window.jamma.save({ wins: 1, big: 'x'.repeat(70_000) }));

  await expect
    .poll(async () => (await held(page)).map((write) => write.refused?.status), { timeout: 20_000 })
    .toEqual([413]);
  expect((await held(page))[0]?.refused?.reason).toContain('64 KB');
  expect((await currentSave(page, kid.id)).status).toBe(404);
  expect(await page.evaluate(() => window.jamma.load())).toMatchObject({ wins: 1 });
});
