import { expect, test } from 'vitest';
import { dressed, fitted, GROUPS, picture, SKIRT, TAIL, tailSide } from './draw';
import { PARTS, VIEWS } from './rig';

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

// What is drawn on one leg, in the order it is drawn.
const onLeftLeg = (avatar: unknown) =>
  dressed(avatar)
    .layers.filter((layer) => layer.group === 'legL')
    .map((layer) => layer.art)
    .join('');

test('socks go on over the legs, under the shoes and under long trousers', () => {
  const leg = onLeftLeg({
    body: { item: 'body.round', color: '#aa0000' },
    socks: { item: 'socks.high', color: '#aa0001' },
    feet: { item: 'feet.sneakers', color: '#aa0002' },
    bottom: { item: 'bottom.trousers', color: '#aa0003' },
  });

  expect(leg.indexOf('#aa0000')).toBeGreaterThan(-1);
  expect(leg.lastIndexOf('#aa0000')).toBeLessThan(leg.indexOf('#aa0001'));
  expect(leg.lastIndexOf('#aa0001')).toBeLessThan(leg.indexOf('#aa0002'));
  expect(leg.lastIndexOf('#aa0002')).toBeLessThan(leg.indexOf('#aa0003'));
});

test('a tall boot goes on over the trousers, and under a top that hangs down', () => {
  const avatar = {
    feet: { item: 'feet.tall-boots', color: '#bb0001' },
    bottom: { item: 'bottom.leggings', color: '#bb0002' },
    top: { item: 'top.dress', color: '#bb0003' },
  };
  const leg = onLeftLeg(avatar);
  const drawn = picture(avatar);

  expect(leg.indexOf('#bb0002')).toBeGreaterThan(-1);
  expect(leg.lastIndexOf('#bb0002')).toBeLessThan(leg.indexOf('#bb0001'));
  expect(drawn.lastIndexOf('#bb0001')).toBeLessThan(drawn.indexOf('#bb0003'));
});

test('a shoe that isn’t tall stays under the trousers', () => {
  const leg = onLeftLeg({
    feet: { item: 'feet.high-tops', color: '#cc0001' },
    bottom: { item: 'bottom.jeans', color: '#cc0002' },
  });

  expect(leg.indexOf('#cc0001')).toBeGreaterThan(-1);
  expect(leg.lastIndexOf('#cc0001')).toBeLessThan(leg.indexOf('#cc0002'));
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

const everything = {
  hair: { item: 'hair.long' },
  beard: { item: 'beard.full' },
  top: { item: 'top.hoodie' },
  bottom: { item: 'bottom.jeans' },
  socks: { item: 'socks.striped' },
  feet: { item: 'feet.tall-boots' },
  waist: { item: 'waist.belt' },
  eyes: { item: 'eyes.shades' },
  head: { item: 'head.cap' },
  hand: { item: 'hand.oak-staff' },
};

test('a picture is its layers, one after another, with nothing in between', () => {
  const { defs, layers } = dressed(everything);
  const drawn = picture(everything);
  // The clip is numbered, so the two are compared without it.
  const unnumbered = (text: string) => text.replaceAll(/jamma-under-hat-\d+/g, 'clip');

  expect(unnumbered(drawn)).toContain(unnumbered(defs + layers.map((layer) => layer.art).join('')));
});

test('the layers go from the back of the picture to the front, a group at a time', () => {
  const groups = dressed(everything).layers.map((layer) => GROUPS.indexOf(layer.group));

  expect(groups).toEqual([...groups].sort((a, b) => a - b));
  expect(new Set(groups).size).toBe(GROUPS.length);
});

test('every layer is on a part of the body, and a limb’s are on that limb', () => {
  for (const { group, part } of dressed(everything).layers) {
    expect(PARTS).toContain(part);
    if (group.startsWith('leg') || group.startsWith('arm'))
      expect(part.startsWith(group)).toBe(true);
    if (group === 'head') expect(part).toBe('head');
    if (group === 'trunk') expect(['torso', 'pelvis']).toContain(part);
  }
});

test('an arm has no line across its elbow: both lengths are outlined before either is filled', () => {
  const arm = dressed({ top: { item: 'top.tank' } }).layers.filter(
    (layer) => layer.group === 'armL',
  );

  expect(arm.map((layer) => layer.part)).toEqual([
    'armL.upper',
    'armL.lower',
    'armL.upper',
    'armL.lower',
  ]);
  expect(arm.map((layer) => layer.art.includes('stroke="#1d2136"'))).toEqual([
    true,
    true,
    false,
    false,
  ]);
});

test('what the hand holds is a layer of its own, on the arm that holds it', () => {
  const held = dressed(everything).layers.filter((layer) => layer.group === 'held');

  expect(held).toHaveLength(1);
  expect(held[0]?.part).toBe('armR.lower');
  expect(dressed({}).layers.some((layer) => layer.group === 'held')).toBe(false);
});

test('the skin is the body’s color, for a hand drawn over something it holds', () => {
  expect(dressed({ body: { item: 'body.round', color: '#4a2c1a' } }).skin).toBe('#4a2c1a');
});

const SMILE = 'M106 127 Q120 140 134 127';

test('seen from behind there is no face, and a head of hair covers the back of the head', () => {
  const avatar = {
    hair: { item: 'hair.short', color: '#ab0001' },
    beard: { item: 'beard.full' },
    eyes: { item: 'eyes.shades' },
  };
  const front = picture(avatar);
  const behind = picture(avatar, { facing: 'away' });

  expect(front).toContain(SMILE);
  expect(behind).not.toContain(SMILE);
  expect(dressed(avatar, 'away').layers.map((layer) => layer.slot)).not.toContain('beard');
  expect(dressed(avatar, 'away').layers.map((layer) => layer.slot)).not.toContain('eyes');
  const hairs = (drawn: string) => drawn.split('#ab0001').length;
  const justHair = { hair: avatar.hair };
  expect(hairs(picture(justHair, { facing: 'away' }))).toBeGreaterThan(hairs(picture(justHair)));
  // Somebody with no hair shows the back of a bare head.
  expect(picture({}, { facing: 'away' })).not.toContain(SMILE);
});

test('seen from behind a cap shows its strap, and one worn backwards shows its peak', () => {
  const peak = 'M62 72 Q120 52 178 72';
  const cap = (item: string, facing: 'front' | 'away') => picture({ head: { item } }, { facing });

  expect(cap('head.cap', 'front')).toContain(peak);
  expect(cap('head.cap', 'away')).not.toContain(peak);
  expect(cap('head.backwards-cap', 'front')).not.toContain(peak);
  expect(cap('head.backwards-cap', 'away')).toContain(peak);
});

test('seen from behind, hair that hung behind the body hangs over the back', () => {
  const avatar = {
    hair: { item: 'hair.ponytail', color: '#ab0002' },
    top: { item: 'top.tee', color: '#ab0003' },
  };
  const { layers } = dressed(avatar, 'away');

  expect(layers.some((layer) => layer.group === 'back')).toBe(false);
  const drawn = picture(avatar, { facing: 'away' });
  expect(drawn.indexOf('#ab0003')).toBeLessThan(drawn.indexOf('#ab0002'));
});

test('a catcher’s gear is a cage in front of the face, pads on the chest and shins, and straps behind', () => {
  const catcher = {
    body: { item: 'body.round', number: 14 },
    head: { item: 'head.catchers-mask', color: '#2a6f97' },
    top: { item: 'top.chest-protector', color: '#2a6f97' },
    feet: { item: 'feet.shin-guards' },
  };
  const front = picture(catcher);
  const behind = picture(catcher, { facing: 'away' });
  const GEAR = '#3a4152';
  // Every piece has the same dark gray in it, and the shirt and the shell are the team's.
  expect(front.split(GEAR).length).toBeGreaterThan(6);
  expect(front).toContain('#2a6f97');
  // The cage turns with the face, as a cap's peak does. From behind there is no cage: only
  // the straps that hold it on, over a cap that is on backwards, so its peak is there.
  const cage = 'M80 92 Q78 152 120 156 Q162 152 160 92';
  const peak = 'M62 72 Q120 52 178 72';
  expect(front).toContain(cage);
  expect(front).toMatch(/jamma-on-face[^>]*>[^<]*<path d="M80 92/);
  expect(front).not.toContain(peak);
  expect(behind).not.toContain(cage);
  expect(behind).toContain(peak);
  expect(behind).toContain('M60 92 Q120 106 180 92');
  // The number is on the back only, under the straps, where the pad is on the front.
  const pad = 'M94 160 Q120 172 146 160';
  expect(front).toContain(pad);
  expect(behind).not.toContain(pad);
  expect(behind).toContain('M96 154 L120 174 L144 154');
  // The guards are on each shin, over the trousers, whichever way the catcher faces.
  const guards = dressed(catcher).layers.filter((layer) => layer.slot === 'feet');
  expect(guards.map((layer) => layer.part).sort()).toEqual(['legL.lower', 'legR.lower']);
  const leg = onLeftLeg({
    feet: { item: 'feet.shin-guards', color: '#cc0001' },
    bottom: { item: 'bottom.trousers', color: '#cc0002' },
  });
  expect(leg.indexOf('#cc0002')).toBeGreaterThan(-1);
  expect(leg.lastIndexOf('#cc0002')).toBeLessThan(leg.indexOf('#cc0001'));
  expect(behind).toContain('M94 258 H118');
});

test('a shirt with something on its front has a plain back', () => {
  const star = (facing: 'front' | 'away') =>
    picture({ top: { item: 'top.star-tee' } }, { facing }).split('#f2f4fb').length;

  expect(star('front')).toBeGreaterThan(star('away'));
});

test('a smaller body is the same drawing under a head the size it always is', () => {
  expect(dressed({}).build).toEqual({ tall: 1, wide: 1 });
  expect(dressed({ body: { item: 'body.medium' } }).build).toEqual({ tall: 0.9, wide: 1 });
  expect(dressed({ body: { item: 'body.small' } }).build).toEqual({ tall: 0.8, wide: 1 });

  const small = picture({ body: { item: 'body.small' } });
  // The body is drawn at four fifths, about the spot it stands on. The head is only moved.
  expect(small).toContain('<g transform="matrix(0.8 0 0 0.8 24 60)">');
  expect(small).toContain('<g transform="matrix(1 0 0 1 0 29.6)">');
  expect(plain).not.toContain('<g transform="matrix(1 0 0 1');
});

test('a body says how tall and how wide it is, in whole numbers of percent', () => {
  const build = (body: unknown) => dressed({ body }).build;

  expect(build({ item: 'body.round', tall: 120, wide: 110 })).toEqual({ tall: 1.2, wide: 1.1 });
  expect(build({ item: 'body.round', wide: 85 })).toEqual({ tall: 1, wide: 0.85 });
  // One of the smaller bodies is its own height until it is given another.
  expect(build({ item: 'body.small', wide: 120 })).toEqual({ tall: 0.8, wide: 1.2 });
  expect(build({ item: 'body.small', tall: 95 })).toEqual({ tall: 0.95, wide: 1 });
  // A size that doesn't fit is left as it was.
  for (const wrong of [49, 201, 90.5, '120', null, true, Number.NaN]) {
    expect(build({ item: 'body.round', tall: wrong, wide: wrong })).toEqual({ tall: 1, wide: 1 });
  }
  // Only the body has one.
  expect(dressed({ top: { item: 'top.tee', tall: 150 } }).build).toEqual({ tall: 1, wide: 1 });
});

test('a wider body is a wider trunk and limbs under the same head', () => {
  const wide = picture({ body: { item: 'body.round', wide: 130 } });

  expect(wide).toContain('<g transform="matrix(1.3 0 0 1 -36 0)">');
  // The head is where it always is, so it isn't moved at all.
  expect(wide).toContain('<g transform="matrix(1 0 0 1 0 0)">');
  expect(wide).not.toBe(plain);
});

test('a body too tall for the picture is drawn smaller, all of it, to fit', () => {
  expect(fitted(0.8)).toBe(1);
  expect(fitted(1)).toBe(1);
  expect(fitted(1.4)).toBeCloseTo(300 / (300 + 148 * 0.4), 9);

  const child = picture({ body: { item: 'body.round', tall: 100 } });
  expect(child).toBe(plain);
  const grown = picture({ body: { item: 'body.round', tall: 140 } });
  const fits = fitted(1.4);
  expect(grown).toContain(
    `<g transform="matrix(${fits} 0 0 ${fits} ${120 * (1 - fits)} ${300 * (1 - fits)})">`,
  );
  // Where the top of the picture was is still inside it: a hat that fitted still does.
  const head = 148 * 0.4;
  expect(300 - fits * (300 + head)).toBeCloseTo(0, 9);
});

test('a close-up shows the body every item is drawn on, whatever size the player is', () => {
  const big = { body: { item: 'body.round', tall: 140, wide: 130 }, top: { item: 'top.tee' } };
  const usual = { body: { item: 'body.round' }, top: { item: 'top.tee' } };

  expect(picture(big, { view: VIEWS.top })).toBe(picture(usual, { view: VIEWS.top }));
  expect(picture({ body: { item: 'body.small' } }, { view: VIEWS.hair })).toBe(
    picture({}, { view: VIEWS.hair }),
  );
  // The body's own rack shows all of them, so it shows their size.
  expect(picture(big, { view: VIEWS.body })).toBe(picture(big));
  expect(picture(big)).not.toBe(picture(usual));
});

test('everybody has a nose and eyes, and a mouth that sits under the nose', () => {
  expect(plain).toContain('data-out="1"');
  expect(plain.match(/class="jamma-eye"/g)).toHaveLength(2);
  expect(plain).toContain(`<g transform="translate(0 4)"><path d="${SMILE}"`);
  expect(plain).toBe(picture({ iris: { item: 'iris.round' }, nose: { item: 'nose.button' } }));
});

test('eyes are a shape and a color, and the usual ones are all dark as they always were', () => {
  const eyes = (avatar: unknown) => dressed(avatar).eyes.left;

  expect(eyes({})).toContain('fill="#1d2136" stroke="#1d2136"');
  expect(eyes({ iris: { item: 'iris.round', color: '#2f6fb5' } })).toContain('fill="#2f6fb5"');
  expect(eyes({ iris: { item: 'iris.almond' } })).not.toBe(eyes({}));
  // The eyes are in the face, not a layer of their own, and a face with shut eyes hides them.
  expect(dressed({}).layers.map((layer) => layer.slot)).not.toContain('iris');
  expect(picture({ face: { item: 'face.laugh' } })).not.toContain('jamma-eye');
  expect(picture({ face: { item: 'face.wink' } }).match(/class="jamma-eye"/g)).toHaveLength(1);
});

test('the other eye is the mirror image of the first, so lashes point outward on both', () => {
  const { left, right } = dressed({ iris: { item: 'iris.lashes' } }).eyes;

  expect(left).toContain('data-at="98"');
  expect(right).toContain('data-at="142"');
  expect(right).toContain('matrix(-1 0 0 1 240 0)');
});

test('a nose is the player’s own skin, whatever color that is', () => {
  const drawn = picture({
    body: { item: 'body.round', color: '#4a2c1a' },
    nose: { item: 'nose.round' },
  });

  expect(drawn).toContain('<ellipse cx="120" cy="116" rx="6.5" ry="5.2" fill="#4a2c1a"/>');
});

test('everything on the face says where it is, so a head that turns can carry it round', () => {
  const drawn = picture({ beard: { item: 'beard.full' }, eyes: { item: 'eyes.shades' } });
  const places = [...drawn.matchAll(/class="jamma-on-face" data-at="(\d+)"/g)].map(
    (found) => found[1],
  );

  expect(places).toEqual(expect.arrayContaining(['98', '142', '82', '158', '120']));
  expect(places.filter((place) => place === '120').length).toBeGreaterThanOrEqual(4);
});

test('a cap’s peak is on the face, so it comes round with a head that turns and sticks out in front', () => {
  const capped = picture({ head: { item: 'head.cap' } });

  expect(capped).toContain(
    '<g class="jamma-on-face" data-at="120" data-down="86" data-out="1"><path d="M62 72',
  );
  // Seen from behind there is no peak to turn.
  expect(picture({ head: { item: 'head.cap' } }, { facing: 'away' })).not.toContain(
    'data-down="86"',
  );
});

test('a hat hides the hair above its brim, but a ponytail sticks out past it', () => {
  const clipped = (avatar: Record<string, unknown>, facing: 'front' | 'away' = 'front') =>
    dressed(avatar, facing)
      .layers.filter((layer) => layer.slot === 'hair')
      .map((layer) => layer.art.includes('clip-path'));

  const cap = { head: { item: 'head.cap' } };
  // Long hair is hidden above the brim, behind the head as well as on top of it.
  expect(clipped({ ...cap, hair: { item: 'hair.long' } })).toEqual([true, true]);
  // A ponytail is behind the head and the hat, and whatever of it shows past them is there.
  for (const item of ['hair.ponytail', 'hair.curly-ponytail']) {
    expect(clipped({ ...cap, hair: { item } })).toEqual([false, true]);
    expect(clipped({ ...cap, hair: { item } }, 'away')).toEqual([true, false]);
    expect(clipped({ hair: { item } })).toEqual([false, false]);
  }
});

test('hair tied behind the head stays behind it as the head turns', () => {
  // Facing out of the picture, and turned to the left, it is on the right, where it is drawn.
  expect(tailSide(0, false)).toBe(1);
  expect(tailSide(-0.8, false)).toBe(1);
  // Turned to the right it has gone round to the left, by way of the back of the head.
  expect(tailSide(0.8, false)).toBeCloseTo(-1, 6);
  expect(tailSide(0.35, false)).toBeCloseTo(0, 6);
  expect(tailSide(0.1, false)).toBeGreaterThan(0.8);
  // Seen from behind it is on the other side from where the front shows it.
  expect(tailSide(0, true)).toBe(-1);

  const marked = (item: string) =>
    dressed({ hair: { item } }).layers.some((layer) => layer.art.includes(TAIL));
  expect(marked('hair.ponytail')).toBe(true);
  expect(marked('hair.curly-ponytail')).toBe(true);
  expect(marked('hair.long')).toBe(false);
});

test('a skirt, and the skirt of a dress or a robe, hangs from the hips and is marked to swing', () => {
  const marked = `<g class="${SKIRT}">`;
  const layersOf = (avatar: unknown, facing?: 'front' | 'away') =>
    dressed(avatar, facing).layers.filter(
      (layer) => layer.slot === 'top' || layer.slot === 'bottom',
    );

  // A skirt is all skirt, on the pelvis.
  for (const id of ['bottom.skirt', 'bottom.long-skirt', 'bottom.tutu']) {
    const [skirt] = layersOf({ bottom: { item: id } }).filter((layer) => layer.slot === 'bottom');
    expect(skirt?.part).toBe('pelvis');
    expect(skirt?.art.startsWith(marked)).toBe(true);
  }
  // Shorts have legs of their own to go with, and aren't.
  expect(picture({ bottom: { item: 'bottom.shorts' } })).not.toContain(SKIRT);

  // A dress is two: its skirt on the pelvis, drawn first, and the rest on the torso.
  for (const id of ['top.dress', 'top.wizard-robe']) {
    const trunk = layersOf({ top: { item: id } }).filter(
      (layer) => layer.slot === 'top' && (layer.part === 'pelvis' || layer.part === 'torso'),
    );
    expect(trunk.map((layer) => layer.part)).toEqual(['pelvis', 'torso']);
    expect(trunk[0]?.art.startsWith(marked)).toBe(true);
    expect(trunk[1]?.art).not.toContain(SKIRT);
  }
  // From behind a robe's skirt has no line down the front.
  const front = layersOf({ top: { item: 'top.wizard-robe' } }).find(
    (layer) => layer.part === 'pelvis' && layer.slot === 'top',
  );
  const back = layersOf({ top: { item: 'top.wizard-robe' } }, 'away').find(
    (layer) => layer.part === 'pelvis' && layer.slot === 'top',
  );
  expect(front?.art).toContain('M120 214 V250');
  expect(back?.art).not.toContain('M120 214 V250');
  expect(picture({ top: { item: 'top.dress' } })).not.toContain('{');
});

test('a jersey has its wearer’s number on the chest and bigger on the back, and is plain without one', () => {
  const lines = (art: string) => art.match(/stroke="#f2f4fb" stroke-width="7"/g)?.length ?? 0;
  const numbered = { body: { item: 'body.round', number: 42 }, top: { item: 'top.jersey' } };
  expect(lines(picture(numbered))).toBe(2);
  expect(picture(numbered)).toContain('translate(121 193)');
  expect(lines(picture(numbered, { facing: 'away' }))).toBe(2);
  expect(picture(numbered, { facing: 'away' })).toContain('translate(120 189) scale(1.3)');
  // Nobody is given a number they didn't pick.
  const plain = { body: { item: 'body.round' }, top: { item: 'top.jersey' } };
  expect(lines(picture(plain))).toBe(0);
  expect(picture(plain)).not.toContain('{number}');
  // A top that came with a number shows that one.
  const lent = { ...numbered, top: { item: 'top.jersey', number: 7 } };
  expect(lines(picture(lent))).toBe(1);
  // A number is only ever on a top that has a place for it.
  expect(lines(picture({ ...numbered, top: { item: 'top.tee' } }))).toBe(0);
});
