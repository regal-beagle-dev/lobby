import { expect, type Page, test } from '@playwright/test';
import { addPlayer, conduit, openAsNewDevice } from './helpers';

// The number a player likes on a shirt, in real browsers against the real conduit: the box
// in the dressing room, and the shirt beside it that shows the number.

const number = (page: Page) => page.getByLabel('The number on your shirt in a game');
const shirt = (page: Page) => page.locator('img.numbered-shirt');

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

/** Whether this conduit keeps a body's number. One from before the contract said so drops it. */
async function keepsNumbers(page: Page, player: string) {
  const body = { item: 'body.round', number: 12 };
  const answer = await conduit(page, 'PATCH', `/players/${player}`, { avatar: { body } });
  await conduit(page, 'PATCH', `/players/${player}`, { avatar: {} });
  return answer.body.avatar.body?.number === 12;
}

test('a player picks the number they like, and the shirt beside it shows it', async ({ page }) => {
  await openAsNewDevice(page, '/players');
  const kid = await addPlayer(page);
  await page.goto(`/players/${kid.id}`);

  // Nobody has a number until they pick one.
  await expect(number(page)).toHaveValue('');
  await expect(page.getByRole('button', { name: 'No number' })).toHaveCount(0);
  const plain = await shirt(page).getAttribute('src');

  const picked = await sent(page, kid.id, () => number(page).fill('12'));
  expect(picked).toMatchObject({ item: 'body.round', number: 12 });
  const twelve = await shirt(page).getAttribute('src');
  expect(twelve).not.toBe(plain);

  // A number past the highest a shirt takes is the highest.
  const most = await sent(page, kid.id, () => number(page).fill('250'));
  expect(most.number).toBe(99);
  await expect(number(page)).toHaveValue('99');

  // Making them a different size leaves them their number.
  const smaller = await sent(page, kid.id, () => page.getByLabel('How tall').fill('80'));
  expect(smaller).toMatchObject({ tall: 80, number: 99 });

  const none = await sent(page, kid.id, () =>
    page.getByRole('button', { name: 'No number' }).click(),
  );
  expect(none.number).toBeUndefined();
  expect(none.tall).toBe(80);
  await expect(number(page)).toHaveValue('');
  expect(await shirt(page).getAttribute('src')).not.toBe(twelve);
});

test('a number is still theirs the next time they come', async ({ page }) => {
  await openAsNewDevice(page, '/players');
  const kid = await addPlayer(page);
  test.skip(!(await keepsNumbers(page, kid.id)), 'this conduit is from before a body had a number');
  await page.goto(`/players/${kid.id}`);

  await sent(page, kid.id, () => number(page).fill('7'));
  await page.reload();
  await expect(number(page)).toHaveValue('7');
});
