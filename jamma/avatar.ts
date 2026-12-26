// Drawing a player: the two calls a game shows an avatar with.
//
// The contract: a game never reads `avatar` itself. It asks jamma for the picture, so every
// game and the lobby show the same character, and the art can be redrawn without changing a
// game. `avatar(player)` gives an element for a page built from elements, and
// `avatarUrl(player)` the same picture as an image's address, for a canvas or an engine.

import { picture } from './avatar/draw';
import { HEIGHT, WIDTH } from './avatar/rig';

type Drawn = { avatar?: unknown } | null | undefined;

// An image has to say how big it is before a canvas can draw it. Twice the rig's own size,
// so a game can show it large without it going soft.
const IMAGE_SCALE = 2;

/**
 * An element that draws the player. The game puts it on the page and sizes it. It is
 * decoration beside the player's name: a game that shows it alone gives it a label.
 */
export function avatar(who: Drawn): Element {
  const holder = document.createElement('div');
  // The text is this script's own art. Nothing a player wrote is in it but a checked color.
  holder.innerHTML = picture(who?.avatar);
  const drawn = holder.firstElementChild as Element;
  drawn.classList.add('jamma-avatar');
  return drawn;
}

/** The same picture as an image's address. It is a still picture. */
export async function avatarUrl(who: Drawn): Promise<string> {
  const drawn = picture(who?.avatar, {
    size: { width: WIDTH * IMAGE_SCALE, height: HEIGHT * IMAGE_SCALE },
  });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawn)}`;
}
