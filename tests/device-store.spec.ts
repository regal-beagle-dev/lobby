import { expect, test } from '@playwright/test';
import { newId } from '../jamma/ids';
import {
  addPlayer,
  conduit,
  held,
  heldPaths,
  loadHooks,
  nudge,
  openAsNewDevice,
  queue,
  toConduit,
} from './helpers';

// The device store, in real browsers, against the real conduit.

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
    const { id: player } = await addPlayer(page);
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
    const { id: someoneElse } = await addPlayer(page);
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
  await loadHooks(page);
  expect(await page.evaluate(() => window.hooks.device())).toEqual({ id: device, joined: true });
});

test('a write conduit refuses is kept with its reason, and the one behind it still arrives', async ({
  page,
}) => {
  const device = await openAsNewDevice(page, '/');
  const { id: player } = await addPlayer(page);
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
  const { id: player } = await addPlayer(page);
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
