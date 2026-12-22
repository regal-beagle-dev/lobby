// How long this page has been in view.
//
// The contract: an answer's `ms` runs from the question being readable to the pick, not
// counting time the page was hidden. A kid who switches to another tab in the middle of a
// question hasn't spent that time thinking about it.

let hiddenSince: number | undefined;
let hiddenFor = 0;

/** Starts keeping track. Until it is called, the page counts as always in view. */
export function watchView(page: Document = document): void {
  const look = () => {
    const now = performance.now();
    if (page.visibilityState === 'hidden') {
      hiddenSince ??= now;
    } else if (hiddenSince !== undefined) {
      hiddenFor += now - hiddenSince;
      hiddenSince = undefined;
    }
  };
  page.addEventListener('visibilitychange', look);
  look();
}

/** Milliseconds this page has spent in view since it loaded. Only differences mean anything. */
export function inView(): number {
  const now = performance.now();
  return now - hiddenFor - (hiddenSince === undefined ? 0 : now - hiddenSince);
}
