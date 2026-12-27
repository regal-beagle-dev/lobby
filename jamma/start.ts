// What happens when a page loads jamma, in a game or in the lobby.
// Nothing here is awaited by the page, and nothing here throws: a game never waits on jamma.

import { join } from './device';
import { wearLook } from './look';
import { sendNow } from './outbox';
import { checkQuiet, listenForInput } from './playing';
import { learnPay } from './points';
import { device } from './store';
import { watchView } from './view';

let started = false;

export function start(): void {
  if (started) return;
  started = true;

  // The arcade's look, light or dark, on whatever page this is.
  wearLook();

  // Some browsers clear a site's data after about a week without a visit. This asks them
  // not to. They may still say no, which is why the device is only a waiting room.
  navigator.storage?.persist?.().catch(() => {});

  // The contract: send again when the connection returns, and whenever any game or the
  // lobby is next opened. Coming back to a tab that was left open counts as opening it.
  addEventListener('online', wake);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    wake();
    // A laptop that was shut, or a tab left in the background, may have been quiet for
    // longer than its timers know.
    checkQuiet();
  });
  wake();

  // A key press, click or tap keeps a session going. Thirty minutes without one ends it.
  listenForInput(window);

  // An answer's time leaves out the time the page was hidden.
  watchView();
}

function wake(): void {
  joinIfNew()
    .catch(() => {
      // No connection yet. The next wake tries again, and so does the first write.
    })
    .then(sendNow)
    .catch(() => {});
  // What playing pays, as a grown-up last set it.
  learnPay().catch(() => {});
}

// A device joins on its first visit, even with nothing to send, so it shows up in the group.
async function joinIfNew(): Promise<void> {
  if (!(await device()).joined) await join();
}
