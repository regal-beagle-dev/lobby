import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { addPlayer, conduit, game, openAdmin, openAsNewDevice } from './helpers';

// The page for grown-ups, in real browsers against the real conduit: the PIN that opens it,
// and what a change there does in the dressing room and in a game.
//
// Every test shares one conduit, and a setting is for everyone. So nothing here changes
// what playing pays, which other tests count on, and each browser changes things of its own:
// the two run at the same time.

const PIN = '4071';

const OWN = {
  chromium: { item: 'Oak staff', id: 'hand.oak-staff', cost: 80, name: 'Chromium' },
  webkit: { item: 'Magic wand', id: 'hand.magic-wand', cost: 60, name: 'WebKit' },
} as const;
const own = (project: string) => OWN[project as keyof typeof OWN];

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const tile = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const number = (page: Page, name: string) => page.getByRole('spinbutton', { name, exact: true });
const changedAt = async (page: Page, path: string): Promise<Record<string, unknown>> =>
  (await conduit(page, 'GET', path)).body.settings;

/** Gives the tests' grown-up a PIN, on the admin page, the way an admin sets their own. */
async function setPin(context: BrowserContext) {
  const admin = await openAdmin(context);
  await admin.goto('/admin/users/user/');
  await admin.getByRole('link', { name: 'grown-up', exact: true }).click();
  await admin.getByLabel('New PIN').fill(PIN);
  await admin.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(admin.getByText(/was changed successfully/)).toBeVisible();
  await admin.close();
}

async function unlock(page: Page) {
  await page.getByLabel('Your PIN').fill(PIN);
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByText('Hello, grown-up.')).toBeVisible();
}

/** A change is saved once conduit has answered and the page says so. */
async function saved(page: Page, change: () => Promise<unknown>) {
  const answered = page.waitForResponse(
    (response) => response.request().method() === 'PATCH' && response.url().endsWith('/settings'),
  );
  await change();
  expect((await answered).status()).toBe(200);
  await expect(page.getByText('Saved!')).toBeVisible();
}

test.beforeEach(async ({ context }) => {
  await setPin(context);
});

test('the shelf has a door for grown-ups, and it stays shut without a PIN', async ({ page }) => {
  await openAsNewDevice(page, '/');

  await page.getByRole('link', { name: 'For grown-ups' }).click();

  await expect(page).toHaveURL('/grown-ups');
  await expect(page.getByRole('heading', { name: 'For grown-ups' })).toBeVisible();
  await expect(page.getByLabel('Your PIN')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open' })).toBeDisabled();
  await expect(page.getByRole('tablist')).toHaveCount(0);
});

test('a grown-up’s PIN opens it, and Lock shuts it again', async ({ page }) => {
  await openAsNewDevice(page, '/grown-ups');
  await unlock(page);

  await expect(tab(page, 'Points')).toHaveAttribute('aria-selected', 'true');
  await expect(number(page, 'A right answer on the first try')).toHaveValue('2');
  await expect(number(page, 'A win')).toHaveValue('5');
  await expect(tab(page, 'Costs')).toBeVisible();
  await expect(tab(page, 'Test Game')).toBeVisible();

  await page.getByRole('button', { name: 'Lock' }).click();

  await expect(page.getByRole('tablist')).toHaveCount(0);
  await expect(page.getByLabel('Your PIN')).toHaveValue('');
});

// conduit counts wrong PINs for everyone, and locks them all after five. These two never
// send one: they answer in conduit's place, the way conduit's own tests show it answers.
test('a PIN that is nobody’s is refused, and the page stays shut', async ({ page }) => {
  await openAsNewDevice(page, '/grown-ups');
  await page.route('**/api/v1/pin', (route) =>
    route.fulfill({ status: 403, json: { error: "That isn't an admin's PIN" } }),
  );

  await page.getByLabel('Your PIN').fill('0000');
  await page.getByRole('button', { name: 'Open' }).click();

  await expect(page.getByRole('alert')).toHaveText("That isn't a grown-up's PIN.");
  await expect(page.getByLabel('Your PIN')).toHaveValue('');
  await expect(page.getByRole('tablist')).toHaveCount(0);
});

test('after too many wrong PINs it says how long to wait', async ({ page }) => {
  await openAsNewDevice(page, '/grown-ups');
  await page.route('**/api/v1/pin', (route) =>
    route.fulfill({
      status: 429,
      headers: { 'Retry-After': '540' },
      json: { error: 'Too many wrong PINs. Wait a few minutes and try again' },
    }),
  );

  await page.getByLabel('Your PIN').fill(PIN);
  await page.getByRole('button', { name: 'Open' }).click();

  await expect(page.getByRole('alert')).toHaveText('Too many wrong PINs. Try again in 9 minutes.');
});

test('a number that doesn’t fit goes back to what it was, and nothing is sent', async ({
  page,
}) => {
  await openAsNewDevice(page, '/grown-ups');
  await unlock(page);
  const changes: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PATCH') changes.push(request.url());
  });

  await number(page, 'A win').fill('500');
  await page.keyboard.press('Enter');
  await expect(number(page, 'A win')).toHaveValue('5');
  await number(page, 'A win').fill('');
  await page.getByRole('heading', { name: 'For grown-ups' }).click();
  await expect(number(page, 'A win')).toHaveValue('5');

  expect(changes).toEqual([]);
});

test('a new cost is what the dressing room charges, and putting it back is too', async ({ page }, {
  project,
}) => {
  const mine = own(project.name);
  await openAsNewDevice(page, '/grown-ups');
  const kid = await addPlayer(page);
  await unlock(page);

  await tab(page, 'Costs').click();
  await expect(number(page, mine.item)).toHaveValue(String(mine.cost));
  await saved(page, async () => {
    await number(page, mine.item).fill('33');
    await page.keyboard.press('Enter');
  });
  expect(await changedAt(page, '/settings')).toMatchObject({ [`cost.${mine.id}`]: 33 });

  await page.goto(`/players/${kid.id}`);
  await tab(page, 'Hold').click();
  await expect(tile(page, `${mine.item}, locked. 33 points`)).toBeDisabled();

  // Back at what it shipped with, conduit no longer lists it.
  await page.goto('/grown-ups');
  await unlock(page);
  await tab(page, 'Costs').click();
  await expect(number(page, mine.item)).toHaveValue('33');
  await saved(page, () => page.getByRole('button', { name: `Put ${mine.item} back` }).click());
  await expect(number(page, mine.item)).toHaveValue(String(mine.cost));
  expect(await changedAt(page, '/settings')).not.toHaveProperty(`cost.${mine.id}`);

  await page.goto(`/players/${kid.id}`);
  await tab(page, 'Hold').click();
  await expect(tile(page, `${mine.item}, locked. ${mine.cost} points`)).toBeDisabled();
});

test('a game is handed what a grown-up set for it, the next time it asks', async ({ page }, {
  project,
}) => {
  const mine = own(project.name);
  const speed = `speed.${project.name}`;
  const questions = `questions.${project.name}`;
  const settings = () => page.evaluate(() => window.jamma.settings());

  // The game's own link: it opens on the game's settings, and leads back to the game.
  await openAsNewDevice(page, '/grown-ups#test-game');
  await unlock(page);
  await expect(tab(page, 'Test Game')).toHaveAttribute('aria-selected', 'true');

  await saved(page, () =>
    page.getByRole('combobox', { name: `Speed, for ${mine.name}` }).selectOption('fast'),
  );
  await saved(page, async () => {
    await number(page, `Questions, for ${mine.name}`).fill('12');
    await page.keyboard.press('Enter');
  });
  expect(await changedAt(page, '/games/test-game/settings')).toMatchObject({
    [speed]: 'fast',
    [questions]: 12,
  });

  await page.getByRole('link', { name: 'Back to Test Game' }).click();
  await expect(page).toHaveURL(game);
  await expect(page.locator('body')).toHaveAttribute('data-jamma', 'loaded');
  expect(await settings()).toMatchObject({ [speed]: 'fast', [questions]: 12 });

  // Put back, the game is handed what it declared.
  await page.goto('/grown-ups#test-game');
  await unlock(page);
  await saved(page, () =>
    page.getByRole('button', { name: `Put Speed, for ${mine.name} back` }).click(),
  );
  await saved(page, () =>
    page.getByRole('button', { name: `Put Questions, for ${mine.name} back` }).click(),
  );
  await page.goto(game);
  await expect(page.locator('body')).toHaveAttribute('data-jamma', 'loaded');
  expect(await settings()).toMatchObject({ [speed]: 'normal', [questions]: 10 });
});

test('the page fits a phone, with the PIN and with everything open', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const spill = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  await openAsNewDevice(page, '/grown-ups');
  expect(await spill()).toBe(0);

  await unlock(page);
  expect(await spill()).toBe(0);
  await tab(page, 'Costs').click();
  expect(await spill()).toBe(0);
  await tab(page, 'Test Game').click();
  expect(await spill()).toBe(0);
});
