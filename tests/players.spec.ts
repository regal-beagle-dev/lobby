import { expect, type Page, test } from '@playwright/test';
import { HAIR, SKIN } from '../jamma/avatar/colors';
import { itemCalled } from '../jamma/avatar/items';
import { newId } from '../jamma/ids';
import { addPlayer, conduit, game, openAsNewDevice, toConduit } from './helpers';

// The players' page and the dressing room, in real browsers, against the real conduit.
// Every test shares one group, so each makes players of its own.

type Listed = { id: string; nickname: string; avatar: Record<string, unknown>; timeZone: string };

const aNickname = () => `T${newId('evt').slice(4, 16)}`;
const saved = (page: Page, player: string) =>
  page.waitForResponse(toConduit('PATCH', `/players/${player}`));
const tile = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const rack = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });

async function asConduitHasThem(page: Page, player: string): Promise<Listed> {
  const everyone: Listed[] = (await conduit(page, 'GET', '/players')).body.players;
  const found = everyone.find((each) => each.id === player);
  if (!found) throw new Error(`conduit has no player ${player}`);
  return found;
}

/** A new device, a new player with nothing on, and their dressing room open. */
async function openDressingRoom(page: Page) {
  await openAsNewDevice(page, '/players');
  const kid = await addPlayer(page);
  await page.goto(`/players/${kid.id}`);
  await expect(page.getByRole('heading', { name: kid.nickname })).toBeVisible();
  return kid;
}

/** Makes one change and waits for conduit to have it. */
async function change(page: Page, player: string, make: () => Promise<void>) {
  const kept = saved(page, player);
  await make();
  expect((await kept).status()).toBe(200);
}

test('a kid adds themselves and arrives in their dressing room, already dressed', async ({
  page,
}) => {
  await openAsNewDevice(page, '/players');
  const nickname = aNickname();

  await page.getByLabel("What's your name?").fill(`  ${nickname} `);
  await page.getByRole('button', { name: 'Begin' }).click();

  await expect(page).toHaveURL(/\/players\/plr_[0-9A-Za-z]{24}$/);
  await expect(page.getByRole('heading', { name: nickname })).toBeVisible();

  const id = new URL(page.url()).pathname.split('/').pop() ?? '';
  const added = await asConduitHasThem(page, id);
  expect(added.nickname).toBe(nickname);
  expect(added.timeZone).toBe(
    await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
  );
  expect(Object.keys(added.avatar).sort()).toEqual([
    'body',
    'bottom',
    'face',
    'feet',
    'hair',
    'top',
  ]);
});

test('a nickname someone already has is refused, in conduit’s own words', async ({ page }) => {
  await openAsNewDevice(page, '/players');
  const taken = await addPlayer(page);

  await page.getByLabel("What's your name?").fill(taken.nickname.toLowerCase());
  await page.getByRole('button', { name: 'Begin' }).click();

  await expect(page.getByRole('alert')).toHaveText('Another player already has that nickname');
  await expect(page).toHaveURL(/\/players$/);
});

test('everyone is on the players’ page, and each leads to their own dressing room', async ({
  page,
}) => {
  await openAsNewDevice(page, '/players');
  const kid = await addPlayer(page);
  const sibling = await addPlayer(page);
  await page.reload();

  await expect(page.getByRole('link', { name: kid.nickname })).toBeVisible();
  await page.getByRole('link', { name: sibling.nickname }).click();

  await expect(page).toHaveURL(new RegExp(`/players/${sibling.id}$`));
  await expect(page.getByRole('heading', { name: sibling.nickname })).toBeVisible();
});

test('what a kid tries on is saved as they go: an item, its color, and taking it off', async ({
  page,
}) => {
  const kid = await openDressingRoom(page);
  await rack(page, 'Hair').click();
  await expect(tile(page, 'Nothing')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('status')).toHaveText('Changes save by themselves.');

  await change(page, kid.id, () => tile(page, 'Curly').click());
  await expect(tile(page, 'Curly')).toHaveAttribute('aria-pressed', 'true');
  // No Save button, so the page says that it has.
  await expect(page.getByRole('status')).toHaveText('Saved! Your avatar is safe.');
  expect((await asConduitHasThem(page, kid.id)).avatar).toEqual({ hair: { item: 'hair.curly' } });

  await change(page, kid.id, () => page.getByRole('button', { name: 'Color 3' }).click());
  expect((await asConduitHasThem(page, kid.id)).avatar.hair).toEqual({
    item: 'hair.curly',
    color: HAIR[2],
  });

  // Another style keeps the color they chose.
  await change(page, kid.id, () => tile(page, 'Spiky').click());
  expect((await asConduitHasThem(page, kid.id)).avatar.hair).toEqual({
    item: 'hair.spiky',
    color: HAIR[2],
  });

  await change(page, kid.id, () => tile(page, 'Nothing').click());
  expect((await asConduitHasThem(page, kid.id)).avatar).toEqual({});
});

test('a dressing room opens on what the player already wears', async ({ page }) => {
  const kid = await openDressingRoom(page);
  await rack(page, 'Shoes').click();
  await change(page, kid.id, () => tile(page, 'Boots').click());

  await page.reload();
  await rack(page, 'Shoes').click();

  await expect(tile(page, 'Boots')).toHaveAttribute('aria-pressed', 'true');
  await expect(tile(page, 'Sneakers')).toHaveAttribute('aria-pressed', 'false');
});

test('a kid who is done dressing has a clear way back to the arcade, with the last change saved', async ({
  page,
}) => {
  const kid = await openDressingRoom(page);
  await rack(page, 'Shoes').click();
  const kept = saved(page, kid.id);
  await tile(page, 'Boots').click();

  // Straight away, before the page has had its moment to save.
  await page.getByRole('link', { name: 'Back to the arcade' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'The Arcade' })).toBeVisible();
  expect((await kept).status()).toBe(200);
  expect((await asConduitHasThem(page, kid.id)).avatar).toEqual({ feet: { item: 'feet.boots' } });
});

test('a body, a face and clothes can be changed but not taken off', async ({ page }) => {
  await openDressingRoom(page);

  for (const name of ['Face', 'Top', 'Bottom']) {
    await rack(page, name).click();
    await expect(page.getByRole('tabpanel', { name })).toBeVisible();
    await expect(tile(page, 'Nothing')).toHaveCount(0);
  }
  // The plain character's own tee counts as worn, so it can be colored.
  await rack(page, 'Top').click();
  await expect(tile(page, 'T-shirt')).toHaveAttribute('aria-pressed', 'true');
});

test('something that has to be won is shown locked, and can’t be put on', async ({ page }) => {
  await openDressingRoom(page);
  await rack(page, 'Hat').click();

  await expect(tile(page, 'Wizard hat, locked. 100 points')).toBeDisabled();
  await expect(tile(page, 'Crown, locked. 150 points')).toBeDisabled();
  await expect(tile(page, 'Nothing')).toHaveAttribute('aria-pressed', 'true');
  // A free hat is there to wear, and comes before the locked ones.
  await expect(tile(page, 'Beanie')).toBeEnabled();
  await expect(page.locator('.rack .tile').nth(1)).toHaveText('Beanie');
});

test('a surprise changes the clothes, keeps the skin, and wears nothing that isn’t theirs', async ({
  page,
}) => {
  const kid = await openDressingRoom(page);
  await change(page, kid.id, () => page.getByRole('button', { name: 'Color 8' }).click());

  await change(page, kid.id, () => page.getByRole('button', { name: 'Surprise me' }).click());

  const { avatar } = await asConduitHasThem(page, kid.id);
  expect(avatar.body).toEqual({ item: 'body.round', color: SKIN[7] });
  expect(Object.keys(avatar)).toEqual(
    expect.arrayContaining(['body', 'bottom', 'face', 'feet', 'hair', 'top']),
  );
  // They have won nothing, so everything they were dressed in is free.
  for (const worn of Object.values(avatar)) {
    expect(itemCalled((worn as { item: string }).item)?.cost).toBe(0);
  }
});

test('when a change can’t be saved the page says so, and trying again saves it', async ({
  page,
}) => {
  const kid = await openDressingRoom(page);
  await page.route(`**/api/v1/players/${kid.id}`, (route) => route.abort());
  await rack(page, 'Hair').click();
  await tile(page, 'Mohawk').click();

  await expect(page.getByRole('alert')).toContainText(
    "This isn't saved yet. The arcade can't be reached right now.",
  );
  // It never says saved while it isn't.
  await expect(page.getByRole('status')).toHaveCount(0);
  // It still shows on the player: only conduit doesn't have it.
  await expect(tile(page, 'Mohawk')).toHaveAttribute('aria-pressed', 'true');

  await page.unroute(`**/api/v1/players/${kid.id}`);
  await change(page, kid.id, () => page.getByRole('button', { name: 'Try again' }).click());

  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Saved! Your avatar is safe.');
  expect((await asConduitHasThem(page, kid.id)).avatar).toEqual({ hair: { item: 'hair.mohawk' } });
});

test('a game’s menu has the new look even when conduit can’t be reached', async ({ page }) => {
  const kid = await openDressingRoom(page);
  await rack(page, 'Hair').click();
  await change(page, kid.id, () => tile(page, 'Bob').click());

  await page.route('**/api/v1/players', (route) => route.abort());
  await page.goto(game);
  await expect(page.locator('body')).toHaveAttribute('data-jamma', 'loaded');

  const known = await page.evaluate(() => window.jamma.players());
  expect(known.find((each) => each.id === kid.id)?.avatar).toEqual({ hair: { item: 'hair.bob' } });
});

test('an address with no player behind it says so', async ({ page }) => {
  await openAsNewDevice(page, '/players');

  await page.goto('/players/plr_000000000000000000000000');

  await expect(page.getByRole('heading', { name: 'Nobody here' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to the players' }).click();
  await expect(page).toHaveURL(/\/players$/);
  await page.getByRole('link', { name: 'Back to the arcade' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('the dressing room fits a phone held upright, with nothing off the side', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openAsNewDevice(page, '/players');
  // The longest nickname the contract allows, in the widest letters there are.
  const nickname = `W${newId('evt').slice(4, 23)}`.toUpperCase();
  const added = await conduit(page, 'POST', '/players', { nickname });
  expect(added.status).toBe(201);
  await page.goto(`/players/${added.body.id}`);
  await expect(page.getByRole('heading', { name: nickname })).toBeVisible();

  for (const name of ['Skin', 'Hair', 'Hold']) {
    await rack(page, name).click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  }
});
