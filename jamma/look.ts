// Light or dark: the arcade's look on this device.
//
// The contract: the arcade is light, and a switch on the shelf makes it dark for that
// device, or light again. jamma puts the look on every page that loads it, as `data-look` on
// the root element. So a game looks the way the lobby does, and the arcade doesn't change
// from one page to the next, or with how the device itself is set.

export type Look = 'light' | 'dark';

/** Where the choice is kept. The lobby's index.html reads the same key before it draws. */
const KEPT_AS = 'arcade-look';

const isLook = (value: unknown): value is Look => value === 'light' || value === 'dark';

/** Puts the look on this page: the one somebody chose on this device, or light until they do. */
export function wearLook(): void {
  let chosen: unknown;
  try {
    chosen = localStorage.getItem(KEPT_AS);
  } catch {
    // A browser that keeps nothing has no choice to put back.
  }
  document.documentElement.dataset.look = isLook(chosen) ? chosen : 'light';
}

/** The look the page has now. */
export function look(): Look {
  const chosen = document.documentElement.dataset.look;
  return isLook(chosen) ? chosen : 'light';
}

/** Changes to the other look, and keeps the choice for next time. */
export function switchLook(): Look {
  const next: Look = look() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.look = next;
  try {
    localStorage.setItem(KEPT_AS, next);
  } catch {
    // The look still changes, until the page is closed.
  }
  return next;
}
