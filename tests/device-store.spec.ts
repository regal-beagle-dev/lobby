import { expect, type Page, test } from '@playwright/test';
import { newId } from '../jamma/ids';
import type * as Hooks from './hooks';

// The device store, in real browsers, against the real conduit.
// Each test is a browser that has never opened the arcade, so each is a new device.

declare global {
  interface Window {
    hooks: typeof Hooks;
  }
}

type Sent = { method: 'PUT' | 'POST'; path: string; body: unknown };

const isCallTo =
  (address: string, method: string, path: string) =>
  (response: { url(): string; request(): { method(): string } }) =>
    response.request().method() === method && new URL(response.url()).pathname === address + path;

const toConduit = (method: string, path: string) => isCallTo('/api/v1', method, path);

/** Opens a page for the first time, waits for the device to join, and loads the test hooks. */
async function openAsNewDevice(page: Page, address: string): Promise<string> {
  const joined = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      new URL(response.url()).pathname.startsWith('/api/v1/devices/'),
  );
  await page.goto(address);
  expect((await joined).status()).toBe(204);
  await skipWhereTheCookieIsDropped(page);

  await page.evaluate(async () => {
    const address = '/test-hooks.js';
    window.hooks = await import(address);
  });
  return (await page.evaluate(() => window.hooks.device())).id;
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
function conduit(page: Page, method: string, path: string, body?: unknown) {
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
async function addPlayer(page: Page): Promise<string> {
  const nickname = `T${newId('evt').slice(4, 16)}`;
  const answer = await conduit(page, 'POST', '/players', { nickname });
  expect(answer.status).toBe(201);
  return answer.body.id;
}

const queue = (page: Page, write: Sent) =>
  page.evaluate((write) => window.hooks.queue(write), write);
const held = (page: Page) => page.evaluate(() => window.hooks.held());
const heldPaths = async (page: Page) => (await held(page)).map((write) => write.path);

/** What a game queuing a write will do: tell the page's jamma there is something to send. */
const nudge = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('online')));

const session = (device: string, player: string, startedAt = new Date().toISOString()) => {
  const id = newId('ses');
  return { id, path: `/sessions/${id}`, body: { device, player, startedAt } };
};

for (const { name, address } of [
  { name: 'the lobby', address: '/' },
  { name: 'a game', address: '/play/test-game/' },
]) {
  test(`in ${name}, a write made with no connection arrives once it is back, and leaves the device only then`, async ({
    page,
    context,
  }) => {
    const device = await openAsNewDevice(page, address);
    const player = await addPlayer(page);
    const { id, path, body } = session(device, player);

    await context.setOffline(true);
    await queue(page, { method: 'PUT', path, body });

    // jamma tries, gets nowhere, and keeps the write.
    const failed = page.waitForEvent('requestfailed', (request) => request.url().endsWith(path));
    await nudge(page);
    await failed;
    expect(await heldPaths(page)).toEqual([path]);

    // Back online. Look at the outbox once more just as the write goes out.
    let heldWhileSending: string[] = [];
    await page.route(`**/api/v1${path}`, async (route) => {
      heldWhileSending = await heldPaths(page);
      await route.continue();
    });
    const arrived = page.waitForResponse(toConduit('PUT', path));
    await context.setOffline(false);

    expect((await arrived).status()).toBe(204);
    expect(heldWhileSending).toEqual([path]);
    await expect.poll(() => heldPaths(page), { timeout: 20_000 }).toEqual([]);

    // conduit really has it: the same session can't now be given to someone else.
    const someoneElse = await addPlayer(page);
    const clash = await conduit(page, 'PUT', `/sessions/${id}`, { ...body, player: someoneElse });
    expect(clash.status).toBe(422);
  });
}

test('a first visit joins the device, and the next visit is the same device', async ({ page }) => {
  const device = await openAsNewDevice(page, '/');
  expect(device).toMatch(/^dev_[0-9A-Za-z]{24}$/);

  const { body } = await conduit(page, 'GET', '/devices');
  expect(body.devices.map((known: { id: string }) => known.id)).toContain(device);

  await page.reload();
  await page.evaluate(async () => {
    const address = '/test-hooks.js';
    window.hooks = await import(address);
  });
  expect(await page.evaluate(() => window.hooks.device())).toEqual({ id: device, joined: true });
});

test('a write conduit refuses is kept with its reason, and the one behind it still arrives', async ({
  page,
}) => {
  const device = await openAsNewDevice(page, '/');
  const player = await addPlayer(page);
  const bad = session(device, player, 'yesterday');
  const good = session(device, player);

  await queue(page, { method: 'PUT', path: bad.path, body: bad.body });
  await queue(page, { method: 'PUT', path: good.path, body: good.body });
  const arrived = page.waitForResponse(toConduit('PUT', good.path));
  await nudge(page);

  expect((await arrived).status()).toBe(204);
  await expect.poll(() => heldPaths(page), { timeout: 20_000 }).toEqual([bad.path]);
  const [kept] = await held(page);
  expect(kept?.refused?.status).toBe(422);
  expect(kept?.refused?.reason).toContain('startedAt');
});

test('a device whose cookie has gone joins again by itself, as the same device', async ({
  page,
  context,
}) => {
  const device = await openAsNewDevice(page, '/');
  const player = await addPlayer(page);
  const { path, body } = session(device, player);

  await context.clearCookies();
  await queue(page, { method: 'PUT', path, body });
  const rejoined = page.waitForResponse(toConduit('PUT', `/devices/${device}`));
  const arrived = page.waitForResponse(
    (response) => toConduit('PUT', path)(response) && response.status() === 204,
  );
  await nudge(page);

  expect((await rejoined).status()).toBe(204);
  await arrived;
  await expect.poll(() => heldPaths(page), { timeout: 20_000 }).toEqual([]);
});
