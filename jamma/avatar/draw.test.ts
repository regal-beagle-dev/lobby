import { expect, test } from 'vitest';
import { picture } from './draw';

const plain = picture({});

test('a picture is one svg element, with every color filled in', () => {
  expect(plain).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 240 320"/);
  expect(plain).toMatch(/<\/svg>$/);
  expect(plain).not.toContain('{');
});

test('a player who hasn’t dressed is the plain character, in a body, a face and clothes', () => {
  expect(plain).toBe(
    picture({
      body: { item: 'body.round' },
      face: { item: 'face.smile' },
      top: { item: 'top.tee' },
      bottom: { item: 'bottom.shorts' },
    }),
  );
});

test.each([null, undefined, 7, 'head.cap', [], [{ item: 'head.cap' }]])(
  'an avatar that isn’t one (%j) is drawn as the plain character',
  (avatar) => {
    expect(picture(avatar)).toBe(plain);
  },
);

test.each([
  ['an item nobody has drawn', { head: { item: 'head.no-such-hat' } }],
  ['an item in another item’s slot', { head: { item: 'hand.oak-staff' } }],
  ['a slot the rig doesn’t have', { tail: { item: 'tail.fox' } }],
  ['a slot with no item', { head: { color: '#6a3fa0' } }],
  ['a slot that isn’t an object', { head: 'head.cap' }],
])('%s is left off, and the rest is drawn', (_what, avatar) => {
  expect(picture(avatar)).toBe(plain);
});

test('an item is drawn in the color the player chose', () => {
  const drawn = picture({ top: { item: 'top.tee', color: '#123456' } });
  expect(drawn).toContain('#123456');
  expect(drawn).not.toBe(plain);
});

test('the body’s color is the skin, and a hand holding something is that color too', () => {
  const drawn = picture({
    body: { item: 'body.round', color: '#4a2c1a' },
    hand: { item: 'hand.oak-staff' },
  });
  expect(drawn.split('#4a2c1a').length).toBeGreaterThan(10);
  expect(drawn).not.toContain('#dea77c');
});

test.each(['red', '#12345', '"><script>alert(1)</script>', 7, null])(
  'a color that isn’t one (%j) is ignored, and never reaches the picture',
  (color) => {
    expect(picture({ top: { item: 'top.tee', color } })).toBe(plain);
  },
);

test('a hat that covers the hair hides the hair above its brim, and a crown doesn’t', () => {
  const hair = { hair: { item: 'hair.spiky' } };
  const capped = picture({ ...hair, head: { item: 'head.cap' } });
  expect(capped).toMatch(/<clipPath id="(jamma-under-hat-\d+)"><rect x="0" y="74"/);
  expect(capped.match(/clip-path="url\(#jamma-under-hat-\d+\)"/g)).toHaveLength(1);

  expect(picture({ ...hair, head: { item: 'head.crown' } })).not.toContain('clip');
});

test('each picture’s clip has a name of its own', () => {
  const capped = { hair: { item: 'hair.long' }, head: { item: 'head.cap' } };
  const name = (drawn: string) => /clipPath id="([^"]+)"/.exec(drawn)?.[1];
  expect(name(picture(capped))).not.toBe(name(picture(capped)));
});

test('long hair is drawn behind the body, and its fringe in front of the face', () => {
  const drawn = picture({ hair: { item: 'hair.long', color: '#abcdef' } });
  const body = drawn.indexOf('<ellipse cx="120" cy="98"');
  expect(drawn.indexOf('#abcdef')).toBeLessThan(body);
  expect(drawn.lastIndexOf('#abcdef')).toBeGreaterThan(body);
});

test('with a label the picture is an image with that name, and without one it is decoration', () => {
  expect(picture({}, { label: 'Comet' })).toContain(' role="img" aria-label="Comet"');
  expect(picture({}, { label: 'A "<b>" & co' })).toContain(
    'aria-label="A &quot;&lt;b>&quot; &amp; co"',
  );
  expect(plain).toContain(' aria-hidden="true"');
});

test('an image says how big it is, and an element leaves that to its page', () => {
  expect(picture({}, { size: { width: 480, height: 640 } })).toContain(
    'viewBox="0 0 240 320" width="480" height="640"',
  );
  expect(plain).not.toContain('width="480"');
});

test('part of the canvas can be shown, for a close look at one slot', () => {
  expect(picture({}, { view: '20 0 200 200' })).toContain('viewBox="20 0 200 200"');
});

test('socks go on over the legs, under the shoes and under long trousers', () => {
  const drawn = picture({
    socks: { item: 'socks.high', color: '#aa0001' },
    feet: { item: 'feet.sneakers', color: '#aa0002' },
    bottom: { item: 'bottom.trousers', color: '#aa0003' },
  });
  const leg = drawn.indexOf('M106 232 V284');

  expect(drawn.indexOf('#aa0001')).toBeGreaterThan(leg);
  expect(drawn.indexOf('#aa0001')).toBeLessThan(drawn.indexOf('#aa0002'));
  expect(drawn.indexOf('#aa0002')).toBeLessThan(drawn.indexOf('#aa0003'));
});

test('a tall boot goes on over the trousers, and under a top that hangs down', () => {
  const drawn = picture({
    feet: { item: 'feet.tall-boots', color: '#bb0001' },
    bottom: { item: 'bottom.leggings', color: '#bb0002' },
    top: { item: 'top.dress', color: '#bb0003' },
  });

  expect(drawn.lastIndexOf('#bb0002')).toBeLessThan(drawn.indexOf('#bb0001'));
  expect(drawn.lastIndexOf('#bb0001')).toBeLessThan(drawn.indexOf('#bb0003'));
});

test('a shoe that isn’t tall stays under the trousers', () => {
  const drawn = picture({
    feet: { item: 'feet.high-tops', color: '#cc0001' },
    bottom: { item: 'bottom.jeans', color: '#cc0002' },
  });

  expect(drawn.lastIndexOf('#cc0001')).toBeLessThan(drawn.indexOf('#cc0002'));
});

test('a mustache is the color of the hair, until the player gives it a color of its own', () => {
  const likeHair = picture({
    hair: { item: 'hair.short', color: '#dd0001' },
    beard: { item: 'beard.mustache' },
  });
  const ownColor = picture({
    hair: { item: 'hair.short', color: '#dd0001' },
    beard: { item: 'beard.mustache', color: '#dd0002' },
  });
  const mustache = 'M120 118 Q108 113';

  expect(likeHair).toContain(`<path d="${mustache}`);
  expect(likeHair.slice(likeHair.indexOf(mustache)).split('/>')[0]).toContain('fill="#dd0001"');
  expect(ownColor.slice(ownColor.indexOf(mustache)).split('/>')[0]).toContain('fill="#dd0002"');
});

test('a mustache goes on over the face and under the hair and glasses', () => {
  const drawn = picture({
    beard: { item: 'beard.walrus', color: '#ee0001' },
    hair: { item: 'hair.long', color: '#ee0002' },
    eyes: { item: 'eyes.round-glasses' },
  });
  const smile = drawn.indexOf('M106 127 Q120 140 134 127');

  expect(smile).toBeGreaterThan(-1);
  expect(drawn.indexOf('#ee0001')).toBeGreaterThan(smile);
  expect(drawn.indexOf('#ee0001')).toBeLessThan(drawn.lastIndexOf('#ee0002'));
});

test('a hat that sits high hides only the hair above its own brim', () => {
  const clipAt = (hat: string) =>
    picture({ hair: { item: 'hair.long' }, head: { item: hat } }).match(
      /<clipPath[^>]*><rect x="0" y="(\d+)"/,
    )?.[1];

  expect(clipAt('head.cap')).toBe('74');
  expect(clipAt('head.wizard-hat')).toBe('58');
  expect(clipAt('head.crown')).toBeUndefined();
});
