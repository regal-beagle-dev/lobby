import { expect, type Page, test } from '@playwright/test';
import {
  addPlayer,
  conduit,
  game,
  heldPaths,
  loadHooks,
  openAdmin,
  openAsNewDevice,
  openGame,
  pick,
} from './helpers';

// Items a player wins in a game, or is given by a grown-up, in real browsers against the
// real conduit: the card that celebrates them, and what the dressing room then unlocks.

const card = (page: Page, item: string) =>
  page.getByRole('dialog', { name: `You unlocked the ${item}` });
const tile = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const rack = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const itemsOf = async (page: Page, player: string): Promise<{ item: string; how: string }[]> =>
  (await conduit(page, 'GET', `/players/${player}/items`)).body.items;

test('winning an item in a game shows the card once, and conduit has the item', async ({
  page,
}) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);

  await page.getByRole('button', { name: 'Win a hat' }).click();
  await expect(card(page, 'Party hat')).toBeVisible();
  await expect(card(page, 'Party hat').getByText('You unlocked')).toBeVisible();

  await card(page, 'Party hat').getByRole('button', { name: 'Hooray!' }).click();
  await expect(card(page, 'Party hat')).toHaveCount(0);
  await expect.poll(() => heldPaths(page), { timeout: 20_000 }).toEqual([]);
  expect(await itemsOf(page, kid.id)).toMatchObject([
    { item: 'head.party-hat', how: 'won', game: 'test-game' },
  ]);

  // Won again, it is recorded again and shown no card: they have it.
  await page.getByRole('button', { name: 'Win a hat' }).click();
  await expect.poll(() => heldPaths(page), { timeout: 20_000 }).toEqual([]);
  await expect(card(page, 'Party hat')).toHaveCount(0);
  expect(await itemsOf(page, kid.id)).toHaveLength(1);
});

test('the card can be closed from the keyboard, and gives the game its keys back', async ({
  page,
}) => {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);

  // By the keyboard all the way: Safari doesn't give a button the focus for a click.
  await page.getByRole('button', { name: 'Win a hat' }).focus();
  await page.keyboard.press('Enter');
  await expect(card(page, 'Party hat')).toBeVisible();
  await page.keyboard.press('Enter');

  await expect(card(page, 'Party hat')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Win a hat' })).toBeFocused();
});

test('with nobody picked, an award shows no card', async ({ page }) => {
  await openAsNewDevice(page, game);
  await page.evaluate(() => {
    const run = window.jamma.start({ version: 'v0.0.1' });
    run.award('head.party-hat');
    run.finish({ outcome: 'completed' });
  });

  // Long enough for a card to have come up if one were going to.
  await page.waitForTimeout(500);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('what a kid won is unlocked in their dressing room, and the rest says where to win it', async ({
  page,
}) => {
  const { kid, sibling } = await openGame(page);
  await pick(page, kid.nickname);
  await page.getByRole('button', { name: 'Win a hat' }).click();
  await card(page, 'Party hat').getByRole('button', { name: 'Hooray!' }).click();
  await expect.poll(() => heldPaths(page), { timeout: 20_000 }).toEqual([]);

  await page.goto(`/players/${kid.id}`);
  await rack(page, 'Hat').click();
  // It was celebrated when it was won, so the dressing room doesn't celebrate it again.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(tile(page, 'Party hat')).toBeEnabled();
  await expect(tile(page, 'Crown, locked. 150 points')).toBeDisabled();

  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' && response.url().endsWith(`/players/${kid.id}`),
  );
  await tile(page, 'Party hat').click();
  expect((await saved).status()).toBe(200);
  await expect(tile(page, 'Party hat')).toHaveAttribute('aria-pressed', 'true');

  // Their sibling hasn't won it. The tile says which game gives it, and what for.
  await page.goto(`/players/${sibling.id}`);
  await rack(page, 'Hat').click();
  const locked = tile(page, 'Party hat, locked. Win it in Test Game: Press the hat button');
  await expect(locked).toBeDisabled();
  await expect(locked).toContainText('Win it in Test Game: Press the hat button');
});

test('a gift from a grown-up is celebrated with its note, once, and is then theirs to wear', async ({
  page,
  context,
}) => {
  await openAsNewDevice(page, '/players');
  const kid = await addPlayer(page);
  // A first visit: the device hears what they have, which is nothing yet.
  await page.goto(`/players/${kid.id}`);
  await expect(page.getByRole('heading', { name: kid.nickname })).toBeVisible();
  await rack(page, 'Hold').click();
  await expect(tile(page, 'Laser sword, locked. 150 points')).toBeDisabled();

  const admin = await openAdmin(context);
  await admin.goto('/admin/items/gift/add/');
  await admin.getByLabel('Player').selectOption({ label: kid.nickname });
  await admin.getByLabel('Item').fill('hand.laser-sword');
  await admin.getByLabel('Note').fill('For a whole week of made beds');
  await admin.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(admin.getByText('was added successfully')).toBeVisible();
  await admin.close();

  await page.reload();
  await expect(card(page, 'Laser sword')).toBeVisible();
  await expect(card(page, 'Laser sword')).toContainText('For a whole week of made beds');
  await card(page, 'Laser sword').getByRole('button', { name: 'Hooray!' }).click();

  await rack(page, 'Hold').click();
  await expect(tile(page, 'Laser sword')).toBeEnabled();

  // The next visit is just a dressing room again.
  await page.reload();
  await loadHooks(page);
  await expect(page.getByRole('heading', { name: kid.nickname })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the gift page offers the arcade’s items by name, and leaves the free ones out', async ({
  context,
}) => {
  const admin = await openAdmin(context);
  await admin.goto('/admin/items/gift/add/');

  const offered = admin.locator('datalist#arcade-items option');
  await expect(offered.first()).toBeAttached();
  const values = await offered.evaluateAll((options) =>
    options.map((option) => (option as HTMLOptionElement).value),
  );
  expect(values).toContain('hand.laser-sword');
  expect(values).not.toContain('top.tee');
});
