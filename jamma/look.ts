// Light or dark: the arcade's look on this device.
//
// The contract: the arcade is light or dark as the device is set, and a switch on the shelf
// changes it for that device. jamma puts the choice on every page that loads it, as
// `data-look` on the root element, and leaves it off when nobody has chosen. So a game looks
// the way the lobby does, and the arcade doesn't change from one page to the next.

export type Look = 'light' | 'dark';

/** Where the choice is kept. The lobby's index.html reads the same key before it draws. */
const KEPT_AS = 'arcade-look';

const isLook = (value: unknown): value is Look => value === 'light' || value === 'dark';

/** Puts the look someone chose on this page. With no choice, the device's setting stands. */
export function wearLook(): void {
  try {
    const chosen = localStorage.getItem(KEPT_AS);
    if (isLook(chosen)) document.documentElement.dataset.look = chosen;
  } catch {
    // A browser that keeps nothing has no choice to put back.
  }
}

/** The look the page has now. */
export function look(): Look {
  const chosen = document.documentElement.dataset.look;
  if (isLook(chosen)) return chosen;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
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
