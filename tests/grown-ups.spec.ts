import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { addPlayer, conduit, game, openAdmin, openAsNewDevice, pick } from './helpers';

// The page for grown-ups, in real browsers against the real conduit: the PIN that opens it,
// and what a change there does in the dressing room and in a game.
//
// Every test shares one conduit, and a setting for everyone is for every test too. So
// nothing here changes what playing pays, which other tests count on, and each browser
// changes things of its own: the two run at the same time. A setting for one player is
// safe anywhere, because each test adds a player of its own.

const PIN = '4071';

const OWN = {
  chromium: { item: 'Oak staff', id: 'hand.oak-staff', cost: 80, name: 'Chromium' },
  webkit: { item: 'Magic wand', id: 'hand.magic-wand', cost: 60, name: 'WebKit' },
} as const;
const own = (project: string) => OWN[project as keyof typeof OWN];

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const tile = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const number = (page: Page, name: string) => page.getByRole('spinbutton', { name, exact: true });
const choice = (page: Page, setting: string, name: string) =>
  page
    .getByRole('radiogroup', { name: setting, exact: true })
    .getByRole('radio', { name, exact: true });
const oneOf = (page: Page, setting: string, name: string) =>
  page
    .getByRole('group', { name: setting, exact: true })
    .getByRole('button', { name, exact: true });
const forWho = (page: Page, name: string) =>
  page.getByRole('radiogroup', { name: 'Who it is for' }).getByRole('radio', { name });
const changedAt = async (page: Page, path: string): Promise<Record<string, unknown>> =>
  (await conduit(page, 'GET', path)).body.settings;
const settings = (page: Page) => page.evaluate(() => window.jamma.settings());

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

test('a grown-up’s PIN opens it on learning, and Lock shuts it again', async ({ page }) => {
  await openAsNewDevice(page, '/grown-ups');
  await unlock(page);

  await expect(tab(page, 'Learning')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('What everyone practices')).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Adding', exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Multiplying: which times tables' })).toBeVisible();

  await tab(page, 'Points and prizes').click();
  await expect(page.getByRole('heading', { name: 'What playing pays' })).toBeVisible();
  await expect(number(page, 'A right answer on the first try')).toHaveValue('2');
  await expect(number(page, 'A win')).toHaveValue('5');
  await expect(page.getByRole('heading', { name: 'What things cost' })).toBeVisible();
  await expect(tab(page, 'Games')).toBeVisible();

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
  await openAsNewDevice(page, '/grown-ups#points');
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
  await openAsNewDevice(page, '/grown-ups#points');
  const kid = await addPlayer(page);
  await unlock(page);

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
  await page.goto('/grown-ups#points');
  await unlock(page);
  await expect(number(page, mine.item)).toHaveValue('33');
  await saved(page, () => page.getByRole('button', { name: `Put ${mine.item} back` }).click());
  await expect(number(page, mine.item)).toHaveValue(String(mine.cost));
  expect(await changedAt(page, '/settings')).not.toHaveProperty(`cost.${mine.id}`);

  await page.goto(`/players/${kid.id}`);
  await tab(page, 'Hold').click();
  await expect(tile(page, `${mine.item}, locked. ${mine.cost} points`)).toBeDisabled();
});

test('a game is handed what a grown-up set for everyone, the next time it asks', async ({ page }, {
  project,
}) => {
  const mine = own(project.name);
  const speed = `speed.${project.name}`;
  const questions = `questions.${project.name}`;

  // The game's own link: it opens on the game's settings, and leads back to the game.
  await openAsNewDevice(page, '/grown-ups#test-game');
  await unlock(page);
  await expect(tab(page, 'Games')).toHaveAttribute('aria-selected', 'true');
  await expect(tab(page, 'Test Game')).toHaveAttribute('aria-selected', 'true');

  await saved(page, () => choice(page, `Speed, for ${mine.name}`, 'fast').click());
  await expect(choice(page, `Speed, for ${mine.name}`, 'fast')).toBeChecked();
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
  expect(await settings(page)).toMatchObject({ [speed]: 'fast', [questions]: 12 });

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
  expect(await settings(page)).toMatchObject({ [speed]: 'normal', [questions]: 10 });
});

test('a setting for one player is theirs alone, in conduit and in the game', async ({ page }, {
  project,
}) => {
  const mine = own(project.name);
  const speed = `speed.${project.name}`;
  const tables = `tables.${project.name}`;
  await openAsNewDevice(page, game);
  const kid = await addPlayer(page);
  const sibling = await addPlayer(page);

  await page.goto('/grown-ups#test-game');
  await unlock(page);
  await forWho(page, kid.nickname).click();
  await expect(page.getByText(`Only for ${kid.nickname}, in Test Game.`)).toBeVisible();

  await saved(page, () => choice(page, `Speed, for ${mine.name}`, 'slow').click());
  await expect(page.getByText(`Only for ${kid.nickname}. Everyone has`)).toBeVisible();
  // Two quick presses are one change: 10 goes on and 2 comes off.
  await saved(page, async () => {
    await oneOf(page, `Tables, for ${mine.name}`, '10').click();
    await oneOf(page, `Tables, for ${mine.name}`, '2').click();
  });

  expect(await changedAt(page, `/players/${kid.id}/games/test-game/settings`)).toEqual({
    [speed]: 'slow',
    [tables]: '5,10',
  });
  expect(await changedAt(page, `/players/${sibling.id}/games/test-game/settings`)).toEqual({});
  expect(await changedAt(page, '/games/test-game/settings')).not.toHaveProperty(tables);

  // Their sibling's page shows none of it. What everyone has may be changing under another
  // test, so this only says what it is not.
  await forWho(page, sibling.nickname).click();
  await expect(page.getByText(`Only for ${sibling.nickname}.`)).toHaveCount(0);
  await expect(choice(page, `Speed, for ${mine.name}`, 'slow')).not.toBeChecked();
  await expect(oneOf(page, `Tables, for ${mine.name}`, '2')).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // In the game, whoever is playing gets their own.
  await page.goto(game);
  await pick(page, kid.nickname);
  expect(await settings(page)).toMatchObject({ [speed]: 'slow', [tables]: ['5', '10'] });
  await page.getByRole('button', { name: 'Stop' }).click();
  await pick(page, sibling.nickname);
  expect(await settings(page)).toMatchObject({ [tables]: ['2', '5'] });
  expect(((await settings(page)) as Record<string, unknown>)[speed]).not.toBe('slow');

  // And one button puts everything of theirs back.
  await page.goto('/grown-ups#test-game');
  await unlock(page);
  await forWho(page, kid.nickname).click();
  const answered = page.waitForResponse(
    (response) => response.request().method() === 'PATCH' && response.url().endsWith('/settings'),
  );
  await page.getByRole('button', { name: `Put everything back for ${kid.nickname}` }).click();
  expect((await answered).status()).toBe(200);
  await expect(page.getByRole('button', { name: /Put everything back/ })).toHaveCount(0);
  expect(await changedAt(page, `/players/${kid.id}/games/test-game/settings`)).toEqual({});
});

test('what a kid practices is theirs, and every math game is handed it', async ({ page }) => {
  await openAsNewDevice(page, game);
  const kid = await addPlayer(page);
  const sibling = await addPlayer(page);
  /** What the game is handed: the skills on offer, and a good many questions of two kinds. */
  const handed = () =>
    page.evaluate(async () => {
      const math = await window.jamma.math();
      const some = (skill: string) =>
        Array.from({ length: 60 }, () => math.ask(skill)?.question ?? '');
      return {
        skills: math.skills.map((each) => each.skill),
        sums: some('math.add'),
        products: some('math.multiply'),
      };
    });
  const largest = (questions: string[]) =>
    Math.max(...questions.flatMap((each) => each.split(/ [+×] /).map(Number)));

  await page.goto('/grown-ups#learning');
  await unlock(page);
  await forWho(page, kid.nickname).click();
  await expect(page.getByText(`What ${kid.nickname} practices.`)).toBeVisible();

  await saved(page, () => choice(page, 'Dividing', 'off').click());
  await saved(page, () => choice(page, 'Adding: sums up to', '10').click());
  // Several presses in a row are one change: only the fives and tens are left on.
  await saved(page, async () => {
    for (const table of ['1', '2', '3', '4', '6', '7', '8', '9']) {
      await oneOf(page, 'Multiplying: which times tables', table).click();
    }
  });

  expect(await changedAt(page, `/players/${kid.id}/settings`)).toEqual({
    'math.divide': 'off',
    'math.add.up-to': '10',
    'math.multiply.tables': '5,10',
  });
  expect(await changedAt(page, `/players/${sibling.id}/settings`)).toEqual({});

  await page.goto(game);
  await pick(page, kid.nickname);
  const theirs = await handed();
  expect(theirs.skills).toEqual(['math.add', 'math.subtract', 'math.multiply']);
  expect(largest(theirs.sums)).toBeLessThan(10);
  for (const product of theirs.products) {
    expect(product.split(' × ').some((factor) => factor === '5' || factor === '10')).toBe(true);
  }

  // Their sibling practices what everyone does.
  await page.getByRole('button', { name: 'Stop' }).click();
  await pick(page, sibling.nickname);
  const siblings = await handed();
  expect(siblings.skills).toHaveLength(4);
  expect(largest(siblings.sums)).toBeGreaterThan(10);
});

test('a kid who can’t read yet gets counting, no clock, two answers and a voice', async ({
  page,
}) => {
  await openAsNewDevice(page, game);
  const kid = await addPlayer(page);
  const handed = () =>
    page.evaluate(async () => {
      const math = await window.jamma.math();
      return {
        skills: math.skills.map((each) => each.skill),
        clock: math.clock,
        aloud: math.aloud,
        counting: Array.from({ length: 30 }, () => math.ask('math.count')),
        fives: math.ask('math.multiply', { tables: [5] }),
      };
    });

  await page.goto('/grown-ups#learning');
  await unlock(page);
  await expect(page.getByRole('heading', { name: 'How questions are asked' })).toBeVisible();
  await forWho(page, kid.nickname).click();
  await saved(page, () => choice(page, 'Counting', 'on').click());
  await saved(page, () => choice(page, 'Counting: up to', '5').click());
  await saved(page, () => choice(page, 'Read questions aloud', 'on').click());
  await saved(page, () => choice(page, 'Time the answers', 'off').click());
  await saved(page, () => choice(page, 'Answers to choose from', '2').click());
  await saved(page, () => choice(page, 'Multiplying', 'off').click());

  await page.goto(game);
  await pick(page, kid.nickname);
  const theirs = await handed();
  expect(theirs.skills[0]).toBe('math.count');
  expect(theirs.skills).not.toContain('math.multiply');
  expect(theirs.clock).toBe(false);
  expect(theirs.aloud).toBe(true);
  for (const asked of theirs.counting) {
    expect(asked?.choices).toHaveLength(2);
    expect(asked?.count).toBeLessThanOrEqual(5);
    expect(asked?.question).toBe(Array(asked?.count).fill('●').join(' '));
    expect(asked?.say).toBe('How many?');
  }
  // A game asking for a table they don't practice is told so.
  expect(theirs.fives).toBeNull();

  // Nobody else was changed: counting ships off, with a clock and four answers.
  await page.getByRole('button', { name: 'Stop' }).click();
  const everyones = await handed();
  expect(everyones.skills).not.toContain('math.count');
  expect(everyones.clock).toBe(true);
  expect(everyones.aloud).toBe(false);
  expect(everyones.fives?.choices).toHaveLength(4);
});

test('plus and minus change a number, and a run of presses is saved once', async ({ page }, {
  project,
}) => {
  const mine = own(project.name);
  const questions = `questions.${project.name}`;
  await openAsNewDevice(page, '/grown-ups#test-game');
  const kid = await addPlayer(page);
  await page.reload();
  await unlock(page);
  await forWho(page, kid.nickname).click();
  const changes: unknown[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PATCH') changes.push(request.postDataJSON().settings);
  });

  // Where it starts is what everyone has, which another test may be changing.
  const start = Number(await number(page, `Questions, for ${mine.name}`).inputValue());

  await saved(page, async () => {
    const more = page.getByRole('button', { name: `More: Questions, for ${mine.name}` });
    await more.click();
    await more.click();
    await more.click();
  });

  await expect(number(page, `Questions, for ${mine.name}`)).toHaveValue(String(start + 3));
  expect(changes).toEqual([{ [questions]: start + 3 }]);
  await saved(page, () =>
    page.getByRole('button', { name: `Less: Questions, for ${mine.name}` }).click(),
  );
  await expect(number(page, `Questions, for ${mine.name}`)).toHaveValue(String(start + 2));
});

test('the page fits a phone, with the PIN and with everything open', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const spill = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  await openAsNewDevice(page, '/grown-ups');
  // The widest a nickname can be: twenty capital letters with nowhere to break.
  const wide = await addPlayer(page);
  const nickname = `W${wide.nickname}WWWWWWWWWWWWWWWWWWW`.slice(0, 20).toUpperCase();
  expect((await conduit(page, 'PATCH', `/players/${wide.id}`, { nickname })).status).toBe(200);
  await page.reload();
  expect(await spill()).toBe(0);

  await unlock(page);
  await expect(page.getByRole('group', { name: 'Dividing: which times tables' })).toBeVisible();
  expect(await spill()).toBe(0);
  await forWho(page, nickname).click();
  await saved(page, () => choice(page, 'Dividing', 'off').click());
  await expect(page.getByText(`Only for ${nickname}.`)).toBeVisible();
  expect(await spill()).toBe(0);
  await tab(page, 'Points and prizes').click();
  await expect(page.getByRole('heading', { name: 'What things cost' })).toBeVisible();
  expect(await spill()).toBe(0);
  await tab(page, 'Games').click();
  await forWho(page, nickname).click();
  await expect(page.getByText(`Only for ${nickname}, in Test Game.`)).toBeVisible();
  expect(await spill()).toBe(0);
});
