import { expect, test } from '@playwright/test';
import { items } from '../jamma/avatar/items';
import { nameInMenu, openGame } from './helpers';

// Avatars, in real browsers: the list the lobby serves, and the two ways jamma draws a
// player for a game.

test('the lobby serves the list of items, each with its id, name and cost', async ({ request }) => {
  const answer = await request.get('/avatar/items.json');

  expect(answer.status()).toBe(200);
  expect(answer.headers()['content-type']).toContain('application/json');
  const list = await answer.json();
  expect(list.items).toHaveLength(items.length);
  expect(list.items).toContainEqual({ id: 'top.tee', name: 'T-shirt', cost: 0 });
  expect(list.items).toContainEqual({ id: 'head.party-hat', name: 'Party hat', cost: null });
});

test('a game draws each player on its menu, at the size the game gives it', async ({ page }) => {
  const { kid, sibling } = await openGame(page);

  for (const player of [kid, sibling]) {
    const drawn = nameInMenu(page, player.nickname).locator('svg.jamma-avatar');
    await expect(drawn).toBeVisible();
    // The game's own style sheet says 72 wide, and the picture keeps the rig's shape.
    const box = await drawn.boundingBox();
    expect(Math.round(box?.width ?? 0)).toBe(72);
    expect(Math.round(box?.height ?? 0)).toBe(96);
  }
});

test('a game on a canvas gets the same picture as an image it can draw and read back', async ({
  page,
}) => {
  await openGame(page);

  const drawn = await page.evaluate(async () => {
    const dressed = {
      avatar: {
        body: { item: 'body.round', color: '#4a2c1a' },
        top: { item: 'top.tee', color: '#00ff00' },
      },
    };
    const image = new Image();
    image.src = await window.jamma.avatarUrl(dressed);
    await image.decode();

    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 320;
    const pen = canvas.getContext('2d');
    if (!pen) throw new Error('no canvas');
    pen.drawImage(image, 0, 0, 240, 320);
    const at = (x: number, y: number) => [...pen.getImageData(x, y, 1, 1).data];
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
      forehead: at(120, 70),
      chest: at(120, 200),
      corner: at(4, 4),
    };
  });

  expect(drawn).toEqual({
    width: 480,
    height: 640,
    forehead: [0x4a, 0x2c, 0x1a, 255],
    chest: [0, 255, 0, 255],
    corner: [0, 0, 0, 0],
  });
});
