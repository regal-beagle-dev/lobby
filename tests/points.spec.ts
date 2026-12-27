import { expect, type Page, test } from '@playwright/test';
import { conduit, heldPaths, openGame, pick } from './helpers';

// Points, in real browsers against the real conduit: what playing pays, and what a kid
// does with them in the dressing room.

type Listed = { id: string; points: number; avatar: Record<string, unknown> };

const tile = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const rack = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const asking = (page: Page, item: string) => page.getByRole('dialog', { name: `Buy the ${item}?` });

async function asConduitHasThem(page: Page, player: string): Promise<Listed> {
  const everyone: Listed[] = (await conduit(page, 'GET', '/players')).body.players;
  const found = everyone.find((each) => each.id === player);
  if (!found) throw new Error(`conduit has no player ${player}`);
  return found;
}

/** One round of the stand-in game, answered right first time: 2 points, and 5 for the win. */
async function winARound(page: Page) {
  await page.getByRole('button', { name: 'Start new' }).click();
  await page.getByRole('button', { name: '56', exact: true }).click();
  await expect(page.getByText(/^You won/)).toBeVisible();
}

/** A kid who has played, with everything they earned at conduit. */
async function afterWinning(page: Page, rounds: number) {
  const { kid } = await openGame(page);
  await pick(page, kid.nickname);
  for (let round = 0; round < rounds; round += 1) await winARound(page);
  await expect.poll(() => heldPaths(page), { timeout: 20_000 }).toEqual([]);
  return kid;
}

test('a right answer and a win pay points, and the player comes back with them', async ({
  page,
}) => {
  const kid = await afterWinning(page, 1);

  expect((await asConduitHasThem(page, kid.id)).points).toBe(7);
});

test('a win pays for the first three of the day, and right answers go on paying', async ({
  page,
}) => {
  const kid = await afterWinning(page, 4);

  // Four right answers at 2, and three paid wins at 5.
  expect((await asConduitHasThem(page, kid.id)).points).toBe(23);
});

test('a kid with enough points buys an item, after being asked once, and it goes straight on', async ({
  page,
}) => {
  const kid = await afterWinning(page, 3);
  await page.goto(`/players/${kid.id}`);
  await expect(page.getByText('21 points', { exact: true })).toBeVisible();

  await rack(page, 'Belt').click();
  await tile(page, 'Belt, 20 points').click();
  await expect(asking(page, 'Belt')).toContainText('It costs 20 points. You will have 1 left.');

  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' && response.url().endsWith(`/players/${kid.id}`),
  );
  await asking(page, 'Belt').getByRole('button', { name: 'Buy it' }).click();
  await expect(page.getByRole('dialog', { name: 'You unlocked the Belt' })).toBeVisible();
  await page.getByRole('button', { name: 'Hooray!' }).click();
  expect((await saved).status()).toBe(200);

  await expect(page.getByText('1 point', { exact: true })).toBeVisible();
  await expect(tile(page, 'Belt')).toHaveAttribute('aria-pressed', 'true');
  const now = await asConduitHasThem(page, kid.id);
  expect(now.points).toBe(1);
  expect(now.avatar.waist).toEqual({ item: 'waist.belt' });
  expect((await conduit(page, 'GET', `/players/${kid.id}/items`)).body.items).toMatchObject([
    { item: 'waist.belt', how: 'bought', cost: 20 },
  ]);

  // Next time it is simply theirs: no card, no price.
  await page.reload();
  await rack(page, 'Belt').click();
  await expect(tile(page, 'Belt')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('saying "Not now" spends nothing', async ({ page }) => {
  const kid = await afterWinning(page, 3);
  await page.goto(`/players/${kid.id}`);
  await rack(page, 'Belt').click();

  await tile(page, 'Belt, 20 points').click();
  await asking(page, 'Belt').getByRole('button', { name: 'Not now' }).click();

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('21 points', { exact: true })).toBeVisible();
  expect((await asConduitHasThem(page, kid.id)).points).toBe(21);
  expect((await conduit(page, 'GET', `/players/${kid.id}/items`)).body.items).toEqual([]);
});

test('what costs more than they have stays locked, and says what it costs', async ({ page }) => {
  const kid = await afterWinning(page, 1);
  await page.goto(`/players/${kid.id}`);
  await expect(page.getByText('7 points', { exact: true })).toBeVisible();

  await rack(page, 'Belt').click();

  await expect(tile(page, 'Belt, locked. 20 points')).toBeDisabled();
  await expect(tile(page, 'Hero belt, locked. 70 points')).toBeDisabled();
});
