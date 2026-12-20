/**
 * jamma: the one script every game loads, from `/jamma.js`.
 *
 * A game imports it the way the contract shows, and plays on if the import fails:
 *
 *     const { jamma } = await import('/jamma.js').catch(() => ({}));
 *
 * Loading it is enough to join this device to the arcade and to send whatever the device is
 * still holding. It has no calls yet. They arrive stage by stage, each one after
 * `docs/api.md` in the arcade repository describes it.
 */

import { start } from './start';

export const jamma = {};

// Only in a browser, and never at the cost of the game that loaded it.
if (typeof window !== 'undefined') {
  try {
    start();
  } catch {
    // The game plays on without jamma.
  }
}
