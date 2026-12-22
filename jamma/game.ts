// Which game this page is.
//
// The contract: `<game>` is the game's folder name in the arcade, lowercase letters, digits
// and hyphens, up to 63 characters, and players find it at `/play/<game>/`. So a game never
// has to name itself: the address does.

/** The game this page belongs to, or nothing if the page isn't a game's. */
export function gameHere(): string | undefined {
  const address = globalThis.location?.pathname ?? '';
  return /^\/play\/([a-z0-9-]{1,63})(\/|$)/.exec(address)?.[1];
}
