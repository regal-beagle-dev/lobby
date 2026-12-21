import { expect, type Page, test } from '@playwright/test';
import { addPlayer, conduit, heldPaths, loadHooks, openAsNewDevice, toConduit } from './helpers';

// Who is playing, in real browsers, against the real conduit. The stand-in game at
// /play/test-game/ has the menu the contract gives every game, and nothing else.

const game = '/play/test-game/';

/** Opens the game on a new device, with two players in the group for its menu to list. */
async function openGame(page: Page) {
  const device = await openAsNewDevice(page, game);
  const kid = await addPlayer(page);
  const sibling = await addPlayer(page);

  // The menu was drawn before they were added. Opening the game again lists them.
  await page.reload();
  await loadHooks(page);
  await expect(page.getByRole('heading', { name: 'Who is playing?' })).toBeVisible();
  return { device, kid, sibling };
}

const menu = (page: Page) => page.getByRole('heading', { name: 'Who is playing?' });
const nameInMenu = (page: Page, nickname: string) =>
  page.getByRole('button', { name: nickname, exact: true });
const playingAs = (page: Page, nickname: string) => page.getByText(`Playing as ${nickname}`);
const whoJammaSays = (page: Page) => page.evaluate(() => window.jamma.player());
const whoConduitSays = (page: Page) => conduit(page, 'GET', '/profile');

async function pick(page: Page, nickname: string) {
  await nameInMenu(page, nickname).click();
  await expect(playingAs(page, nickname)).toBeVisible();
}

test('a game lists the players, and one picks themselves', async ({ page }) => {
  const { device, kid, sibling } = await openGame(page);
  await expect(nameInMenu(page, kid.nickname)).toBeVisible();
  await expect(nameInMenu(page, sibling.nickname)).toBeVisible();

  await pick(page, kid.nickname);

  expect(await whoJammaSays(page)).toMatchObject(kid);
  await expect.poll(async () => (await whoConduitSays(page)).body?.id).toBe(kid.id);

  // The session reached conduit: nothing is left waiting, and conduit won't now give the
  // same session to the sibling.
  await expect.poll(() => heldPaths(page), { timeout: 20_000 }).toEqual([]);
  const playing = await page.evaluate(() => window.hooks.playing());
  const clash = await conduit(page, 'PUT', `/sessions/${playing?.session}`, {
    device,
    player: sibling.id,
    startedAt: new Date().toISOString(),
  });
  expect(clash.status).toBe(422);
});

test('after 30 minutes with no input the game is back at its menu, and nobody is playing', async ({
  page,
}) => {
  await page.clock.install();
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);

  await page.clock.fastForward('29:00');
  await expect(playingAs(page, kid.nickname)).toBeVisible();
  expect(await whoJammaSays(page)).toMatchObject(kid);

  await page.clock.fastForward('01:05');
  await expect(menu(page)).toBeVisible();
  await expect(playingAs(page, kid.nickname)).toBeHidden();
  expect(await whoJammaSays(page)).toBeNull();
  await expect.poll(async () => (await whoConduitSays(page)).status).toBe(401);
});

test('a key press or a click keeps the session going', async ({ page }) => {
  await page.clock.install();
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);

  await page.clock.fastForward('20:00');
  await page.keyboard.press('ArrowLeft');
  await page.clock.fastForward('20:00');
  await expect(playingAs(page, kid.nickname)).toBeVisible();

  await page.getByRole('heading', { name: 'Test game' }).click();
  await page.clock.fastForward('20:00');
  await expect(playingAs(page, kid.nickname)).toBeVisible();

  // An hour after the pick, and still playing. Thirty quiet minutes from here end it.
  await page.clock.fastForward('10:05');
  await expect(menu(page)).toBeVisible();
});

test('the Stop button ends the session and goes back to the menu', async ({ page }) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);
  await expect.poll(async () => (await whoConduitSays(page)).body?.id).toBe(kid.id);

  await page.getByRole('button', { name: 'Stop' }).click();

  await expect(menu(page)).toBeVisible();
  expect(await whoJammaSays(page)).toBeNull();
  await expect.poll(async () => (await whoConduitSays(page)).status).toBe(401);
});

test('with no connection a kid can still pick themselves, and the session reaches conduit later', async ({
  page,
  context,
}) => {
  const { kid } = await openGame(page);

  await context.setOffline(true);
  const names = await page.evaluate(async () =>
    (await window.jamma.players()).map((player) => player.nickname),
  );
  expect(names).toContain(kid.nickname);

  await pick(page, kid.nickname);
  expect(await whoJammaSays(page)).toMatchObject(kid);
  const playing = await page.evaluate(() => window.hooks.playing());
  const path = `/sessions/${playing?.session}`;
  expect(await heldPaths(page)).toEqual([path]);

  const arrived = page.waitForResponse(toConduit('PUT', path));
  await context.setOffline(false);

  expect((await arrived).status()).toBe(204);
  await expect.poll(() => heldPaths(page), { timeout: 20_000 }).toEqual([]);
});
