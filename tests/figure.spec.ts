import { expect, type Page, test } from '@playwright/test';
import { openGame } from './helpers';

// A player that moves, in real browsers: the figure a game puts on its page.

type Jamma = Window['jamma'];
type Figure = NonNullable<ReturnType<Jamma['figure']>>;

declare global {
  interface Window {
    /** The figure the test put on the page. */
    figure: Figure;
  }
}

/** Puts a figure of the first player on the game's page, as a game would. */
async function stand(page: Page): Promise<void> {
  await openGame(page);
  await page.evaluate(async () => {
    const [player] = await window.jamma.players();
    const figure = window.jamma.figure(player);
    if (!figure) throw new Error('no figure');
    (figure.element as SVGElement).style.cssText = 'display:block;width:120px';
    document.body.append(figure.element);
    window.figure = figure;
  });
}

const nextFrame = (page: Page) =>
  page.evaluate(() => new Promise((drawn) => requestAnimationFrame(() => drawn(null))));

test('a game puts a moving player on its page, and sizes it', async ({ page }) => {
  await stand(page);

  const drawn = page.locator('svg.jamma-figure');
  await expect(drawn).toBeVisible();
  await expect(drawn).toHaveAttribute('viewBox', '0 0 240 320');
  await expect(drawn).toHaveAttribute('aria-hidden', 'true');
  const box = await drawn.boundingBox();
  expect(Math.round(box?.width ?? 0)).toBe(120);
  expect(Math.round(box?.height ?? 0)).toBe(160);
  // Each part of the body is a group of its own, so it can move.
  expect(await drawn.locator('> g').count()).toBeGreaterThan(10);
});

test('the moves a figure knows are listed, with the ones the contract names', async ({ page }) => {
  await stand(page);

  const moves = await page.evaluate(() => [...window.jamma.moves]);
  for (const move of ['idle', 'walk', 'run', 'jump', 'cheer', 'swing', 'pitch', 'catch']) {
    expect(moves).toContain(move);
  }
});

test('a jump takes the player off the ground and back, and the game is told when it ends', async ({
  page,
}) => {
  await stand(page);

  const jump = await page.evaluate(async () => {
    const heights: number[] = [];
    let over = false;
    const jumped = window.figure.play('jump').then(() => {
      over = true;
    });
    while (!over) {
      await new Promise((drawn) => requestAnimationFrame(drawn));
      heights.push(window.figure.at('head').y);
    }
    await jumped;
    return { highest: Math.min(...heights), last: heights.at(-1), frames: heights.length };
  });

  // The head is at 98 on the figure's own canvas when it stands.
  expect(jump.highest).toBeLessThan(98 - 30);
  expect(jump.last).toBeCloseTo(98, 0);
  expect(jump.frames).toBeGreaterThan(10);
  // The page was redrawn, not just the numbers.
  await expect(page.locator('svg.jamma-figure > g').first()).toHaveAttribute(
    'transform',
    'matrix(1 0 0 1 0 0)',
  );
});

test('a walk keeps going until the game asks for something else', async ({ page }) => {
  await stand(page);

  const walk = await page.evaluate(async () => {
    let over = false;
    void window.figure.play('walk').then(() => {
      over = true;
    });
    await new Promise((later) => setTimeout(later, 1200));
    const stillWalking = !over;
    const feet = new Set<number>();
    for (let frame = 0; frame < 30; frame += 1) {
      await new Promise((drawn) => requestAnimationFrame(drawn));
      feet.add(Math.round(window.figure.at('foot-left').y));
    }
    await window.figure.play('idle', { loop: false, speed: 20 });
    return { stillWalking, over, footHeights: feet.size };
  });

  expect(walk.stillWalking).toBe(true);
  expect(walk.over).toBe(true);
  expect(walk.footHeights).toBeGreaterThan(3);
});

test('a move this script doesn’t know leaves the figure as it is, and is not an error', async ({
  page,
}) => {
  await stand(page);

  const unknown = await page.evaluate(async () => {
    const before = window.figure.pose();
    await window.figure.play('moonwalk');
    await window.figure.play('');
    return { before, after: window.figure.pose(), where: window.figure.at('elbow') };
  });

  expect(unknown.after).toEqual(unknown.before);
  // A point it doesn't know is answered with the chest, so a game still has somewhere to aim.
  expect(unknown.where).toEqual({ x: 120, y: 190, turn: 0 });
});

test('a game puts a bat in the player’s hands, and gives the player’s own things back', async ({
  page,
}) => {
  await stand(page);

  const held = await page.evaluate(async () => {
    const bat = '<rect id="the-bat" x="-4" y="-90" width="8" height="114" fill="#d9a05b"/>';
    window.figure.hold(bat);
    window.figure.pose('bat', { over: 0 });
    await new Promise((drawn) => requestAnimationFrame(drawn));
    await new Promise((drawn) => requestAnimationFrame(drawn));
    const left = window.figure.at('hand-left');
    const right = window.figure.at('hand-right');
    const shown = document.querySelectorAll('svg.jamma-figure #the-bat').length;
    window.figure.hold(null);
    return {
      shown,
      apart: Math.hypot(left.x - right.x, left.y - right.y),
      gone: document.querySelectorAll('svg.jamma-figure #the-bat').length,
    };
  });

  expect(held.shown).toBe(1);
  // Both hands are on it, one just below the other.
  expect(held.apart).toBeGreaterThan(5);
  expect(held.apart).toBeLessThan(20);
  expect(held.gone).toBe(0);
});

test('a game dresses a figure for itself, and the player’s own clothes come back', async ({
  page,
}) => {
  await stand(page);
  const drawn = page.locator('svg.jamma-figure');
  const plain = await drawn.innerHTML();
  expect(plain).not.toContain('#12ab34');

  await page.evaluate(() => {
    window.figure.wear({
      top: { item: 'top.jersey', color: '#12ab34' },
      head: { item: 'head.cap' },
    });
  });
  expect(await drawn.innerHTML()).toContain('#12ab34');
  // It is still the same element the game put on its page.
  expect(await page.evaluate(() => window.figure.element.isConnected)).toBe(true);

  await page.evaluate(() => window.figure.wear(null));
  expect(await drawn.innerHTML()).not.toContain('#12ab34');
});

test('on a device set to reduce motion, a move is one pose for as long as the move lasts', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await stand(page);

  const still = await page.evaluate(async () => {
    const began = performance.now();
    const heights = new Set<number>();
    let over = false;
    const jumped = window.figure.play('jump').then(() => {
      over = true;
    });
    while (!over && performance.now() - began < 600) {
      await new Promise((drawn) => requestAnimationFrame(drawn));
      if (!over) heights.add(Math.round(window.figure.at('head').y));
    }
    await jumped;
    await new Promise((drawn) => requestAnimationFrame(drawn));
    return {
      heights: [...heights],
      took: performance.now() - began,
      after: window.figure.at('head').y,
    };
  });

  // One pose, up in the air, and no glide to it or from it.
  expect(still.heights).toHaveLength(1);
  expect(still.heights[0]).toBeLessThan(98 - 30);
  expect(still.took).toBeGreaterThan(700);
  expect(still.after).toBeCloseTo(98, 0);
});

test('a figure turns its back, and has no face to show until it turns round again', async ({
  page,
}) => {
  await stand(page);
  const face = page.locator('svg.jamma-figure .jamma-own');
  await expect(face).toHaveCount(1);

  await page.evaluate(() => window.figure.facing('away'));
  await expect(face).toHaveCount(0);
  await page.evaluate(() => window.figure.facing('front'));
  await expect(face).toHaveCount(1);
});

test('a batter seen from behind has the bat up by the shoulder, whole and in front of the head', async ({
  page,
}) => {
  await stand(page);
  const drawn = () =>
    page.evaluate(async () => {
      await new Promise((frame) => requestAnimationFrame(() => requestAnimationFrame(frame)));
      const groups = [...document.querySelectorAll('svg.jamma-figure > g')];
      const bat = groups.findIndex((group) => group.querySelector('path[fill="#d9a05b"]'));
      const head = groups.findIndex((group) => group.querySelector('.jamma-ear'));
      const tilt = window.figure.pose().held;
      return { clipped: groups[bat]?.hasAttribute('clip-path'), over: bat > head, tilt };
    });

  await page.evaluate(() => {
    window.figure.hold('bat');
    window.figure.facing('away');
    void window.figure.play('bat', { over: 0 });
  });
  const behind = await drawn();
  expect(behind.clipped).toBe(false);
  expect(behind.over).toBe(true);
  // Up, or laid back over the shoulder: not out over the plate.
  expect(behind.tilt).toBeLessThan(30);
  expect(behind.tilt).toBeGreaterThan(-90);

  // Standing with their back square to whoever is looking, the body hides what it holds.
  await page.evaluate(() => void window.figure.play('idle', { over: 0 }));
  expect((await drawn()).clipped).toBe(true);

  // From the front the bat is held out clear of the head, where it can be seen.
  await page.evaluate(() => {
    window.figure.facing('front');
    void window.figure.play('bat', { over: 0 });
  });
  expect((await drawn()).tilt).toBeGreaterThan(45);
});

test('a ponytail stays behind the head, whichever way the head has turned', async ({ page }) => {
  await stand(page);
  // How far across the figure the middle of the tail is, from 0 at the left to 1 at the right.
  const tail = () =>
    page.evaluate(async () => {
      await new Promise((frame) => requestAnimationFrame(() => requestAnimationFrame(frame)));
      const hair = document.querySelector('svg.jamma-figure .jamma-tail')?.getBoundingClientRect();
      const all = document.querySelector('svg.jamma-figure')?.getBoundingClientRect();
      return hair && all ? ((hair.left + hair.right) / 2 - all.left) / all.width : undefined;
    });

  await page.evaluate(() => window.figure.wear({ hair: { item: 'hair.ponytail' } }));
  expect(await tail()).toBeGreaterThan(0.6);
  await page.evaluate(() => window.figure.facing('left'));
  await page.waitForTimeout(500);
  expect(await tail()).toBeGreaterThan(0.6);
  // Facing right, the back of the head is on the left, and so is the tail.
  await page.evaluate(() => window.figure.facing('right'));
  await page.waitForTimeout(500);
  expect(await tail()).toBeLessThan(0.4);
});

test('a figure shows how it feels: a game says so, and a cheer is glad by itself', async ({
  page,
}) => {
  await stand(page);
  const own = page.locator('svg.jamma-figure .jamma-own');
  const felt = page.locator('svg.jamma-figure .jamma-felt');
  await expect(own).toHaveAttribute('opacity', '1');

  await page.evaluate(() => window.figure.mood('sad'));
  await expect(felt).toHaveAttribute('opacity', '1');
  await expect(own).toHaveAttribute('opacity', '0');
  const sad = await felt.innerHTML();

  // A move's own feeling shows while the move lasts, and then the game's is back.
  const during = await page.evaluate(async () => {
    const cheered = window.figure.play('cheer');
    await new Promise((later) => setTimeout(later, 600));
    const face = document.querySelector('svg.jamma-figure .jamma-felt')?.innerHTML;
    await cheered;
    await new Promise((drawn) => requestAnimationFrame(drawn));
    return { face, after: document.querySelector('svg.jamma-figure .jamma-felt')?.innerHTML };
  });
  expect(during.face).not.toBe(sad);
  expect(during.after).toBe(sad);

  await page.evaluate(() => window.figure.mood(null));
  await expect(own).toHaveAttribute('opacity', '1');
  await page.evaluate(() => window.figure.mood('furious'));
  await expect(own).toHaveAttribute('opacity', '1');
});

test('a batter takes a stance by name, and the names are listed for a game to offer', async ({
  page,
}) => {
  await stand(page);

  const stood = await page.evaluate(async () => {
    const low = async (stance: string) => {
      window.figure.pose('bat', { stance, over: 0 });
      await new Promise((drawn) => requestAnimationFrame(drawn));
      await new Promise((drawn) => requestAnimationFrame(drawn));
      return window.figure.at('chest').y;
    };
    return {
      classic: await low('classic'),
      squat: await low('squat'),
      stances: [...window.jamma.stances],
      windups: [...window.jamma.windups],
      moods: [...window.jamma.moods],
    };
  });

  expect(stood.squat).toBeGreaterThan(stood.classic + 5);
  expect(stood.stances).toHaveLength(8);
  expect(stood.windups).toHaveLength(5);
  expect(stood.moods).toEqual(['glad', 'sad', 'ouch', 'set', 'wow']);
});

test('a figure turns to the side: a profile, with one eye, an ear, and a walk that goes sideways', async ({
  page,
}) => {
  await stand(page);
  const eye = (at: number) =>
    page.locator(`svg.jamma-figure .jamma-own .jamma-on-face[data-at="${at}"]`);
  await expect(eye(98)).not.toHaveAttribute('display', 'none');
  await expect(eye(142)).not.toHaveAttribute('display', 'none');

  await page.evaluate(() => window.figure.facing('right'));
  // The eye on the far side has gone round out of sight. The near one is over by the nose.
  await expect(eye(142)).toHaveAttribute('display', 'none');
  await expect(eye(98)).not.toHaveAttribute('display', 'none');
  const across = await eye(98).evaluate((bit) => bit.getBoundingClientRect().x);
  const middle = await page
    .locator('svg.jamma-figure')
    .evaluate((drawn) => drawn.getBoundingClientRect().x + drawn.getBoundingClientRect().width / 2);
  expect(across).toBeGreaterThan(middle + 10);

  // Walking that way, the feet go back and forth across the picture, not up and down.
  const feet = await page.evaluate(async () => {
    void window.figure.play('walk');
    const seen: number[] = [];
    for (let frame = 0; frame < 50; frame += 1) {
      await new Promise((drawn) => requestAnimationFrame(drawn));
      seen.push(window.figure.at('foot-left').x);
    }
    return Math.max(...seen) - Math.min(...seen);
  });
  expect(feet).toBeGreaterThan(12);

  await page.evaluate(() => {
    window.figure.facing('left');
    window.figure.pose('idle', { over: 0 });
  });
  await expect(eye(98)).toHaveAttribute('display', 'none');
  await page.evaluate(() => window.figure.facing('front'));
  await expect(eye(98)).not.toHaveAttribute('display', 'none');
  await expect(eye(142)).not.toHaveAttribute('display', 'none');
});

test('a figure has a bat and a ball of its own, by name, and a glove for its other hand', async ({
  page,
}) => {
  await stand(page);
  const drawn = page.locator('svg.jamma-figure');
  const plain = await drawn.innerHTML();

  expect(await page.evaluate(() => [...window.jamma.things])).toEqual(['bat', 'ball']);
  await page.evaluate(() => window.figure.hold('bat'));
  expect(await drawn.innerHTML()).toContain('#d9a05b');
  await page.evaluate(() => window.figure.hold('ball'));
  expect(await drawn.innerHTML()).not.toContain('#d9a05b');
  await page.evaluate(() => window.figure.hold(null));
  expect(await drawn.innerHTML()).toBe(plain);

  // The glove is leather unless a game gives it a team's color, and it is on the hand that
  // doesn't throw. Facing you, a right-hander's left hand is on the right of the picture.
  const glove = async () => {
    await nextFrame(page);
    return page.evaluate(() => {
      const mitt = [...document.querySelectorAll('svg.jamma-figure > g')].find((g) =>
        g.innerHTML.includes('M-17 -8 Q-27 10'),
      );
      const box = mitt?.getBoundingClientRect();
      const all = document.querySelector('svg.jamma-figure')?.getBoundingClientRect();
      return box && all
        ? { left: box.x + box.width / 2 < all.x + all.width / 2, html: mitt?.innerHTML }
        : null;
    });
  };
  await page.evaluate(() => window.figure.glove(true));
  expect((await glove())?.html).toContain('#a9652c');
  expect((await glove())?.left).toBe(false);
  await page.evaluate(() => {
    window.figure.glove('#12ab34');
    window.figure.pose('idle', { hand: 'left', over: 0 });
  });
  expect((await glove())?.html).toContain('#12ab34');
  expect((await glove())?.left).toBe(true);
  // Seen from behind, the sides are the other way round.
  await page.evaluate(() => window.figure.facing('away'));
  expect((await glove())?.left).toBe(false);
  await page.evaluate(() => window.figure.facing('front'));
  // A glove has one of three webs, and keeps the one it has when only its color is said.
  expect(await page.evaluate(() => [...window.jamma.gloves])).toEqual(['web', 'h-web', 'cross']);
  const plainWeb = (await glove())?.html;
  await page.evaluate(() => window.figure.glove({ web: 'h-web', color: '#12ab34' }));
  const hWeb = (await glove())?.html;
  expect(hWeb).not.toBe(plainWeb);
  await page.evaluate(() => window.figure.glove('#aa0011'));
  const recolored = (await glove())?.html;
  const uncolored = (html?: string) => html?.replaceAll(/#[0-9a-f]{6}/g, '#');
  expect(recolored).toContain('#aa0011');
  expect(uncolored(recolored)).toBe(uncolored(hWeb));
  await page.evaluate(() => window.figure.glove(false));
  expect(await glove()).toBeNull();
});

test('a ball in the hand is inside the glove when the hands come together', async ({ page }) => {
  await stand(page);
  await page.evaluate(() => {
    window.figure.glove(true);
    window.figure.hold('ball');
  });
  // Where the glove, the ball and the hand round it come among what is drawn, which is
  // from the back of the picture to the front.
  const drawn = async () => {
    await nextFrame(page);
    return page.evaluate(() => {
      const all = [...document.querySelectorAll('svg.jamma-figure > g')];
      const at = (has: string) => all.map((g) => g.innerHTML.includes(has)).lastIndexOf(true);
      return {
        glove: at('M-17 -8 Q-27 10'),
        ball: at('r="8.5"'),
        bat: at('#d9a05b'),
        hand: at('<circle r="13"'),
      };
    });
  };
  // Standing, with the hands apart, the ball and the hand are in front of everything.
  let order = await drawn();
  expect(order.ball).toBeGreaterThan(order.glove);
  expect(order.hand).toBeGreaterThan(order.ball);

  // Wound up, the hands are together at the chest: the glove is in front of the hand, and
  // the hand of the ball, as a pitcher hides it.
  await page.evaluate(() => window.figure.pose('wind-up', { over: 0 }));
  order = await drawn();
  expect(order.glove).toBeGreaterThan(order.hand);
  expect(order.hand).toBeGreaterThan(order.ball);

  // Out of the glove again, it shows.
  await page.evaluate(() => window.figure.pose('idle', { over: 0 }));
  order = await drawn();
  expect(order.ball).toBeGreaterThan(order.glove);

  // A bat is too long to go in a glove, wherever the hands are.
  await page.evaluate(() => {
    window.figure.hold('bat');
    window.figure.pose('wind-up', { over: 0 });
  });
  order = await drawn();
  expect(order.bat).toBeGreaterThan(order.glove);
  expect(order.hand).toBeGreaterThan(order.glove);
});

test('a game is told when the ball leaves the hand, and where the hand is then', async ({
  page,
}) => {
  await stand(page);

  const thrown = await page.evaluate(async () => {
    const seen: { x: number; y: number; after: number }[] = [];
    const began = performance.now();
    await window.figure.play('throw', {
      when: {
        release: () =>
          seen.push({ ...window.figure.at('hand-throwing'), after: performance.now() - began }),
      },
    });
    return { seen, took: performance.now() - began };
  });

  expect(thrown.seen).toHaveLength(1);
  // A little under half way through, with the hand up and out to the throwing side.
  expect(thrown.seen[0]?.after).toBeGreaterThan(200);
  expect(thrown.seen[0]?.after).toBeLessThan(thrown.took);
  // A right-hander's throwing hand is on the left of the picture.
  expect(thrown.seen[0]?.x).toBeLessThan(90);
  expect(thrown.seen[0]?.y).toBeLessThan(170);
});

test('a figure that is stopped stays where it is', async ({ page }) => {
  await stand(page);

  const stopped = await page.evaluate(async () => {
    void window.figure.play('walk');
    await new Promise((later) => setTimeout(later, 300));
    window.figure.stop();
    const at = window.figure.at('foot-left');
    await new Promise((later) => setTimeout(later, 300));
    await window.figure.play('jump');
    return { at, later: window.figure.at('foot-left') };
  });

  expect(stopped.later).toEqual(stopped.at);
  await nextFrame(page);
});
