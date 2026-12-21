import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { newId } from '../jamma/ids';
import type * as Hooks from './hooks';

// What the browser tests share. Each test is a browser that has never opened the arcade, so
// each is a new device. They all talk to one conduit, and so share one group of players.

type Jamma = typeof import('../jamma/index').jamma;

declare global {
  interface Window {
    /** tests/hooks.ts, loaded by `loadHooks`. */
    hooks: typeof Hooks;
    /** What the stand-in game got from /jamma.js. */
    jamma: Jamma;
  }
}

export type Sent = { method: 'PUT' | 'POST'; path: string; body: unknown };

/** Matches conduit's answer to one call, for `page.waitForResponse`. */
export const toConduit =
  (method: string, path: string) =>
  (response: { url(): string; request(): { method(): string } }) =>
    response.request().method() === method && new URL(response.url()).pathname === `/api/v1${path}`;

/** Opens a page for the first time, waits for the device to join, and loads the test hooks. */
export async function openAsNewDevice(page: Page, address: string): Promise<string> {
  const joined = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      new URL(response.url()).pathname.startsWith('/api/v1/devices/'),
  );
  await page.goto(address);
  expect((await joined).status()).toBe(204);
  await skipWhereTheCookieIsDropped(page);

  await loadHooks(page);
  return (await page.evaluate(() => window.hooks.device())).id;
}

/** Puts tests/hooks.ts on the page as `window.hooks`. Needed again after every reload. */
export async function loadHooks(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const address = '/test-hooks.js';
    window.hooks = await import(address);
  });
}

/**
 * conduit marks its cookie Secure, and these tests run over plain http://localhost.
 * Chromium keeps the cookie there, and so does WebKit on a Mac. WebKit on Linux, which CI
 * runs, drops it, so nothing after the join can work and the test is skipped.
 *
 * It goes by what the browser did, not only by its name: where WebKit keeps the cookie the
 * test runs in full. In Chromium a dropped cookie is never skipped, and fails the test.
 * In the arcade the pages are served over https, where every browser keeps the cookie.
 */
async function skipWhereTheCookieIsDropped(page: Page): Promise<void> {
  const { status } = await conduit(page, 'GET', '/devices');
  test.skip(
    test.info().project.name === 'webkit' && status === 401,
    'This WebKit drops a Secure cookie over plain http://localhost',
  );
  expect(status).toBe(200);
}

/** A call to conduit made by the page itself, so it carries the device's cookie. */
export function conduit(page: Page, method: string, path: string, body?: unknown) {
  return page.evaluate(
    async ({ method, path, body }) => {
      const response = await fetch(`/api/v1${path}`, {
        method,
        ...(body === undefined
          ? {}
          : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      });
      const text = await response.text();
      return { status: response.status, body: text === '' ? null : JSON.parse(text) };
    },
    { method, path, body },
  );
}

/** Adds a player through conduit. Every test shares one group, so each nickname is new. */
export async function addPlayer(page: Page): Promise<{ id: string; nickname: string }> {
  const nickname = `T${newId('evt').slice(4, 16)}`;
  const answer = await conduit(page, 'POST', '/players', { nickname });
  expect(answer.status).toBe(201);
  return { id: answer.body.id, nickname };
}

export const queue = (page: Page, write: Sent) =>
  page.evaluate((write) => window.hooks.queue(write), write);
export const held = (page: Page) => page.evaluate(() => window.hooks.held());
export const heldPaths = async (page: Page) => (await held(page)).map((write) => write.path);

/** What a game queuing a write does: tell the page's jamma there is something to send. */
export const nudge = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('online')));

// The stand-in game at /play/test-game/, and its "who is playing" menu.

export const game = '/play/test-game/';
export const menu = (page: Page) => page.getByRole('heading', { name: 'Who is playing?' });
export const nameInMenu = (page: Page, nickname: string) =>
  page.getByRole('button', { name: nickname, exact: true });
export const playingAs = (page: Page, nickname: string) => page.getByText(`Playing as ${nickname}`);

/** Opens the game on a new device, with two players in the group for its menu to list. */
export async function openGame(page: Page) {
  const device = await openAsNewDevice(page, game);
  const kid = await addPlayer(page);
  const sibling = await addPlayer(page);

  // The menu was drawn before they were added. Opening the game again lists them.
  await page.reload();
  await loadHooks(page);
  await expect(menu(page)).toBeVisible();
  return { device, kid, sibling };
}

export async function pick(page: Page, nickname: string) {
  await nameInMenu(page, nickname).click();
  await expect(playingAs(page, nickname)).toBeVisible();
}

/**
 * conduit's admin page, in a tab of its own, signed in as the grown-up tests/compose.yaml
 * makes. It is where the arcade's grown-ups read what was recorded.
 */
export async function openAdmin(context: BrowserContext): Promise<Page> {
  const admin = await context.newPage();
  await admin.goto('/admin/');
  await admin.getByLabel('Username').fill('grown-up');
  await admin.getByLabel('Password').fill('a-passphrase-only-for-tests');
  await admin.getByRole('button', { name: 'Log in' }).click();
  await expect(admin.getByRole('link', { name: 'Runs' }).first()).toBeVisible();
  return admin;
}
