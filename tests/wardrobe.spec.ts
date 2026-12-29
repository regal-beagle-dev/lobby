import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { addPlayer, conduit, openAdmin, openAsNewDevice } from './helpers';

// The wardrobe, in real browsers against the real conduit: things that stay out of sight
// until a grown-up shows them, and socks as a rack of their own.
//
// Every test shares one conduit, and what is hidden is hidden for everyone. So each browser
// shows and hides things of its own: the two run at the same time.

const PIN = '4071';

const OWN = {
  chromium: {
    top: 'Polo shirt',
    topId: 'top.polo',
    cost: 40,
    socks: 'Ankle socks',
    socksId: 'socks.ankle',
  },
  webkit: {
    top: 'Flannel shirt',
    topId: 'top.flannel',
    cost: 60,
    socks: 'Mid socks',
    socksId: 'socks.mid',
  },
} as const;
const own = (project: string) => OWN[project as keyof typeof OWN];

const rack = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const tile = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const hiding = (page: Page, item: string, says: 'yes' | 'no') =>
  page
    .getByRole('radiogroup', { name: item, exact: true })
    .getByRole('radio', { name: says, exact: true });
const changedForEveryone = async (page: Page): Promise<Record<string, unknown>> =>
  (await conduit(page, 'GET', '/settings')).body.settings;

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

test('a new thing to unlock is out of sight until a grown-up shows it, and can be hidden again', async ({
  page,
}, { project }) => {
  const mine = own(project.name);
  await openAsNewDevice(page, '/grown-ups#points');
  const kid = await addPlayer(page);

  await page.goto(`/players/${kid.id}`);
  await rack(page, 'Top').click();
  await expect(tile(page, 'T-shirt')).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(`^${mine.top}`) })).toHaveCount(0);

  await page.goto('/grown-ups#points');
  await unlock(page);
  await expect(page.getByRole('heading', { name: 'What is hidden' })).toBeVisible();
  await expect(hiding(page, mine.top, 'yes')).toBeChecked();
  await saved(page, () => hiding(page, mine.top, 'no').click());
  expect(await changedForEveryone(page)).toMatchObject({ [`hidden.${mine.topId}`]: 'no' });

  await page.goto(`/players/${kid.id}`);
  await rack(page, 'Top').click();
  await expect(tile(page, `${mine.top}, locked. ${mine.cost} points`)).toBeDisabled();

  // Hidden again is how it shipped, so conduit no longer lists it.
  await page.goto('/grown-ups#points');
  await unlock(page);
  await expect(hiding(page, mine.top, 'no')).toBeChecked();
  await saved(page, () => hiding(page, mine.top, 'yes').click());
  expect(await changedForEveryone(page)).not.toHaveProperty(`hidden.${mine.topId}`);

  await page.goto(`/players/${kid.id}`);
  await rack(page, 'Top').click();
  await expect(tile(page, 'T-shirt')).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(`^${mine.top}`) })).toHaveCount(0);
});

test('socks have a rack of their own once a pair is shown, and a kid puts a pair on', async ({
  page,
}, { project }) => {
  const mine = own(project.name);
  await openAsNewDevice(page, '/players');
  const kid = await addPlayer(page);

  // A grown-up shows one pair and makes it free.
  const shown = await conduit(page, 'PATCH', '/settings', {
    pin: PIN,
    settings: { [`hidden.${mine.socksId}`]: 'no', [`cost.${mine.socksId}`]: 0 },
  });
  expect(shown.status).toBe(200);

  await page.goto(`/players/${kid.id}`);
  await rack(page, 'Socks').click();
  await expect(tile(page, 'Nothing')).toHaveAttribute('aria-pressed', 'true');
  const dressed = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' && response.url().endsWith(`/players/${kid.id}`),
  );
  await tile(page, mine.socks).click();
  expect((await dressed).status()).toBe(200);
  await expect(tile(page, mine.socks)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Saved! Your avatar is safe.')).toBeVisible();

  const kept = (await conduit(page, 'GET', '/players')).body.players.find(
    (each: { id: string }) => each.id === kid.id,
  );
  expect(kept.avatar.socks).toMatchObject({ item: mine.socksId });

  // Hidden again, the pair they have on is still there for them to see.
  const hidden = await conduit(page, 'PATCH', '/settings', {
    pin: PIN,
    settings: { [`hidden.${mine.socksId}`]: null },
  });
  expect(hidden.status).toBe(200);
  await page.reload();
  await rack(page, 'Socks').click();
  await expect(tile(page, mine.socks)).toHaveAttribute('aria-pressed', 'true');

  // And its cost goes back to what it shipped with, for whoever tests next.
  const priced = await conduit(page, 'PATCH', '/settings', {
    pin: PIN,
    settings: { [`cost.${mine.socksId}`]: null },
  });
  expect(priced.status).toBe(200);
});
