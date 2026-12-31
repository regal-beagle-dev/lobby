import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { addPlayer, conduit, openAdmin, openAsNewDevice, openGame } from './helpers';

// How tall and how wide a player is, in real browsers against the real conduit: the two
// sliders in the dressing room, and the PIN that opens a grown-up's heights.

const PIN = '4071';

const tall = (page: Page) => page.getByLabel('How tall');
const wide = (page: Page) => page.getByLabel('How wide');
const mirror = (page: Page) => page.locator('img.mirror');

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

/** The body the page sends conduit once a change has settled, and that conduit took it. */
async function sent(page: Page, player: string, change: () => Promise<unknown>) {
  const saving = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' && response.url().endsWith(`/players/${player}`),
  );
  await change();
  const answer = await saving;
  expect(answer.status()).toBe(200);
  await expect(page.getByText('Saved! Your avatar is safe.')).toBeVisible();
  return answer.request().postDataJSON().avatar.body;
}

/** Whether this conduit keeps a body's size. One from before the contract said so drops it. */
async function keepsSizes(page: Page, player: string) {
  const body = { item: 'body.round', tall: 90 };
  const answer = await conduit(page, 'PATCH', `/players/${player}`, { avatar: { body } });
  await conduit(page, 'PATCH', `/players/${player}`, { avatar: {} });
  return answer.body.avatar.body?.tall === 90;
}

test('anybody makes themselves smaller or wider, and the picture changes with the slider', async ({
  page,
}) => {
  await openAsNewDevice(page, '/players');
  const kid = await addPlayer(page);
  await page.goto(`/players/${kid.id}`);

  // Children's heights are all the slider has, with Tall at the top of it.
  await expect(tall(page)).toHaveValue('100');
  await expect(tall(page)).toHaveAttribute('min', '80');
  await expect(tall(page)).toHaveAttribute('max', '100');
  await expect(page.locator('.marks')).toHaveText('SmallMiddleTall');
  const before = await mirror(page).getAttribute('src');

  const smaller = await sent(page, kid.id, () => tall(page).fill('80'));
  expect(smaller).toMatchObject({ item: 'body.round', tall: 80 });
  expect(smaller.wide).toBeUndefined();
  const small = await mirror(page).getAttribute('src');
  expect(small).not.toBe(before);

  const chunkier = await sent(page, kid.id, () => wide(page).fill('130'));
  expect(chunkier).toMatchObject({ item: 'body.round', tall: 80, wide: 130 });
  expect(await mirror(page).getAttribute('src')).not.toBe(small);

  // A new skin leaves them the size they are.
  const tinted = await sent(page, kid.id, () =>
    page.getByRole('button', { name: 'Color 1', exact: true }).click(),
  );
  expect(tinted).toMatchObject({ tall: 80, wide: 130 });
  expect(tinted.color).toMatch(/^#[0-9a-f]{6}$/i);
});

test('past Tall is behind a grown-up’s PIN, and a wrong one opens nothing', async ({
  page,
  context,
}) => {
  await setPin(context);
  await openAsNewDevice(page, '/players');
  const dad = await addPlayer(page);
  await page.goto(`/players/${dad.id}`);

  await page.getByRole('button', { name: 'Taller, for grown-ups' }).click();
  const box = page.getByRole('dialog', { name: 'Grown-ups only' });
  await box.getByLabel('Your PIN').fill('9999');
  await box.getByRole('button', { name: 'Open' }).click();
  await expect(box.getByRole('alert')).toBeVisible();
  await box.getByRole('button', { name: 'Not now' }).click();
  await expect(tall(page)).toHaveAttribute('max', '100');

  await page.getByRole('button', { name: 'Taller, for grown-ups' }).click();
  await box.getByLabel('Your PIN').fill(PIN);
  await box.getByRole('button', { name: 'Open' }).click();
  await expect(box).toBeHidden();
  await expect(
    page.getByText('Grown-up heights are open until you leave this page.'),
  ).toBeVisible();
  await expect(tall(page)).toHaveAttribute('max', '140');
  await expect(page.locator('.marks')).toHaveText('SmallMiddleTallGrown-up');

  const grown = await sent(page, dad.id, () => tall(page).fill('135'));
  expect(grown).toMatchObject({ item: 'body.round', tall: 135 });
});

test('a grown-up stays the height they were made, until a PIN again', async ({ page, context }) => {
  await setPin(context);
  await openAsNewDevice(page, '/players');
  const dad = await addPlayer(page);
  test.skip(!(await keepsSizes(page, dad.id)), 'this conduit is from before a body had a size');
  const body = { item: 'body.round', color: '#c98a5e', tall: 130, wide: 110 };
  await conduit(page, 'PATCH', `/players/${dad.id}`, { avatar: { body } });
  await page.goto(`/players/${dad.id}`);

  // The slider shows how tall they are, and won't move. How wide is anybody's to change.
  await expect(tall(page)).toHaveValue('130');
  await expect(tall(page)).toBeDisabled();
  await expect(wide(page)).toHaveValue('110');
  await expect(wide(page)).toBeEnabled();
  const wider = await sent(page, dad.id, () => wide(page).fill('120'));
  expect(wider).toEqual({ ...body, wide: 120 });

  await page.getByRole('button', { name: `Change how tall ${dad.nickname} is` }).click();
  const box = page.getByRole('dialog', { name: 'Grown-ups only' });
  await box.getByLabel('Your PIN').fill(PIN);
  await box.getByRole('button', { name: 'Open' }).click();
  await expect(tall(page)).toBeEnabled();
  const shorter = await sent(page, dad.id, () => tall(page).fill('125'));
  expect(shorter).toEqual({ ...body, tall: 125, wide: 120 });

  // It is kept: the page opened again shows the same, locked again.
  await page.reload();
  await expect(tall(page)).toHaveValue('125');
  await expect(tall(page)).toBeDisabled();
  await expect(wide(page)).toHaveValue('120');
});

test('a game draws a taller player taller than the others, on the same canvas', async ({
  page,
}) => {
  await openGame(page);
  const stands = await page.evaluate(() => {
    const top = (avatar: unknown) => {
      const drawn = window.jamma.figure({ avatar });
      if (!drawn) throw new Error('no figure');
      (drawn.element as SVGElement).style.cssText =
        'position:absolute;left:0;top:200px;width:120px;height:160px';
      document.body.append(drawn.element);
      const { y } = drawn.at('head');
      const head = drawn.element.querySelector('.jamma-ear')?.getBoundingClientRect().top ?? 0;
      drawn.stop();
      drawn.element.remove();
      return { y, head };
    };
    return {
      kid: top({ body: { item: 'body.round' } }),
      small: top({ body: { item: 'body.small' } }),
      dad: top({ body: { item: 'body.round', tall: 140 } }),
    };
  });

  expect(stands.small.y).toBeGreaterThan(stands.kid.y);
  expect(stands.dad.y).toBeLessThan(stands.kid.y);
  // 148 from the ground to the neck, and two fifths as much again, on a canvas 320 tall
  // drawn 160 tall: the head is that much higher on the page.
  expect(stands.kid.head - stands.dad.head).toBeCloseTo((148 * 0.4) / 2, 0);
});
