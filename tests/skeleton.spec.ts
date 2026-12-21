import { expect, test } from '@playwright/test';

test('the lobby opens with nothing wrong on the page', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });

  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'The Arcade' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('a page can import jamma the way a game does', async ({ page }) => {
  await page.goto('/');

  const imported = await page.evaluate(async () => {
    // The contract's own line for games. The address is in a variable only so TypeScript
    // doesn't go looking for a file by that name.
    const address = '/jamma.js';
    const { jamma } = await import(address).catch(() => ({}));
    return typeof jamma;
  });

  expect(imported).toBe('object');
});
