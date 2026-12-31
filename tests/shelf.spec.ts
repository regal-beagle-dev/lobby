import { expect, type Page, test } from '@playwright/test';
import { addPlayer, openAsNewDevice } from './helpers';

// The shelf: the lobby's front page, in real browsers. tests/public/ stands in for the
// arcade: its games.json lists one game, the stand-in at /play/test-game/.

const card = (page: Page, title: string) => page.getByRole('link', { name: title });

/** Makes the arcade's list of games say this, for one test. */
const listGames = (page: Page, games: unknown) =>
  page.route('**/games.json', (route) => route.fulfill({ json: games }));

test('a game on the list shows on the shelf with its picture, and opens', async ({ page }) => {
  await page.goto('/');

  await expect(card(page, 'Test Game')).toBeVisible();
  const picture = card(page, 'Test Game').getByRole('presentation');
  await expect(picture).toBeVisible();
  await expect
    .poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  await expect(picture).toHaveAttribute('src', /\/play\/test-game\/picture\.svg$/);

  await card(page, 'Test Game').click();
  await expect(page).toHaveURL(/\/play\/test-game\/$/);
  await expect(page.getByRole('heading', { name: 'Test game' })).toBeVisible();
});

test('the shelf keeps the order of the list', async ({ page }) => {
  await listGames(page, { games: ['zebra', 'test-game', 'apple'] });
  await page.goto('/');

  await expect(page.locator('.shelf .title')).toHaveText(['zebra', 'Test Game', 'apple']);
});

test('a game that says nothing about itself is on the shelf under its folder name', async ({
  page,
}) => {
  await listGames(page, { games: ['mystery-game'] });
  await page.goto('/');

  await expect(card(page, 'mystery-game')).toBeVisible();
  await expect(card(page, 'mystery-game')).toHaveAttribute('href', '/play/mystery-game/');
  // In place of a picture, its first letter.
  await expect(card(page, 'mystery-game').getByText('M', { exact: true })).toBeVisible();
});

test('with no list of games, the shelf says it is empty', async ({ page }) => {
  await page.route('**/games.json', (route) => route.fulfill({ status: 404, body: 'Not found' }));
  await page.goto('/');

  await expect(page.getByText('No games on the shelf yet.')).toBeVisible();
  await expect(page.locator('.card')).toHaveCount(0);
});

test('the shelf has a door to the players, with their faces on it', async ({ page }) => {
  await openAsNewDevice(page, '/');
  await addPlayer(page);
  await page.reload();

  const door = page.getByRole('link', { name: 'Players' });
  await expect(door.getByRole('presentation').first()).toBeVisible();

  await door.click();
  await expect(page).toHaveURL(/\/players$/);
  await expect(page.getByRole('heading', { name: 'Players' })).toBeVisible();
});

test('when the arcade cannot be reached, the shelf says so and offers to try again', async ({
  page,
}) => {
  let reachable = false;
  await page.route('**/games.json', (route) => (reachable ? route.fallback() : route.abort()));
  await page.goto('/');
  await expect(page.getByText("The arcade can't be reached right now.")).toBeVisible();

  reachable = true;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(card(page, 'Test Game')).toBeVisible();
});

// How bright the page's own background is, from 0 for black to 255 for white.
const brightness = (page: Page) =>
  page.evaluate(() => {
    const [red = 0, green = 0, blue = 0] = (
      getComputedStyle(document.body).backgroundColor.match(/\d+/g) ?? []
    ).map(Number);
    return (red + green + blue) / 3;
  });

for (const setting of ['light', 'dark'] as const) {
  test(`the arcade is light on a device set to ${setting}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: setting });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'The Arcade' })).toBeVisible();

    expect(await brightness(page)).toBeGreaterThan(128);
    await expect(page.getByRole('button', { name: 'Make it dark' })).toBeVisible();
  });
}

test('the switch on the shelf changes the look, and the device remembers', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  expect(await brightness(page)).toBeGreaterThan(128);

  await page.getByRole('button', { name: 'Make it dark' }).click();
  expect(await brightness(page)).toBeLessThan(128);
  await expect(page.getByRole('button', { name: 'Make it light' })).toBeVisible();

  // The choice outlasts the page, and holds on the lobby's other pages too.
  await page.goto('/players');
  await expect(page.getByRole('heading', { name: 'Players' })).toBeVisible();
  expect(await brightness(page)).toBeLessThan(128);

  await page.goto('/');
  await page.getByRole('button', { name: 'Make it light' }).click();
  expect(await brightness(page)).toBeGreaterThan(128);
});

test('a game is given the look of the shelf: light, until somebody has made it dark', async ({
  page,
}) => {
  const lookGiven = () => page.evaluate(() => document.documentElement.dataset.look ?? null);
  await page.emulateMedia({ colorScheme: 'dark' });

  await page.goto('/play/test-game/');
  await expect(page.locator('body')).toHaveAttribute('data-jamma', 'loaded');
  await expect.poll(lookGiven).toBe('light');

  await page.goto('/');
  await page.getByRole('button', { name: 'Make it dark' }).click();
  await page.goto('/play/test-game/');
  await expect(page.locator('body')).toHaveAttribute('data-jamma', 'loaded');
  await expect.poll(lookGiven).toBe('dark');
});

test('a game’s picture sits straight on its card, with nothing dark behind its corners', async ({
  page,
}) => {
  await page.goto('/');
  const picture = card(page, 'Test Game').locator('img');
  await expect(picture).toBeVisible();
  expect(await picture.evaluate((img) => getComputedStyle(img).backgroundColor)).toBe(
    'rgba(0, 0, 0, 0)',
  );
});

test('the shelf fits a phone held upright, with nothing off the side', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await listGames(page, { games: ['test-game', 'a-game-with-quite-a-long-name-indeed', 'third'] });
  await page.goto('/');
  await expect(card(page, 'Test Game')).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  // A long title makes its card taller, and the cards beside it with it. Their pictures
  // keep their shape and stay inside their cards.
  const pictures = await page.locator('.card').evaluateAll((cards) =>
    cards.map((card) => {
      const around = card.getBoundingClientRect();
      const picture = (card.firstElementChild as Element).getBoundingClientRect();
      return {
        square: Math.abs(picture.width - picture.height) < 1,
        inside: picture.left >= around.left && picture.right <= around.right,
      };
    }),
  );
  expect(pictures).toEqual(Array(3).fill({ square: true, inside: true }));
});
