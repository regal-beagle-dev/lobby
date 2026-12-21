import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// A stand-in for the page's document: something to say whether it is in view, and to
// announce when that changes.
function fakePage() {
  let changed = () => {};
  const fake = {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener: (_kind: string, listener: () => void) => {
      changed = listener;
    },
  };
  const becomes = (state: DocumentVisibilityState, tell = true) => {
    fake.visibilityState = state;
    if (tell) changed();
  };
  return { page: fake as unknown as Document, becomes };
}

let view: typeof import('./view');

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['performance'] });
  vi.resetModules();
  view = await import('./view');
});

afterEach(() => {
  vi.useRealTimers();
});

test('time in view passes while the page is showing', () => {
  const { page } = fakePage();
  view.watchView(page);
  const start = view.inView();

  vi.advanceTimersByTime(4_210);

  expect(view.inView() - start).toBe(4_210);
});

test('time the page was hidden is left out', () => {
  const { page, becomes } = fakePage();
  view.watchView(page);
  const start = view.inView();

  vi.advanceTimersByTime(3_000);
  becomes('hidden');
  vi.advanceTimersByTime(60_000);
  expect(view.inView() - start).toBe(3_000);

  becomes('visible');
  vi.advanceTimersByTime(1_210);
  expect(view.inView() - start).toBe(4_210);
});

test('a page that opens hidden counts nothing until it shows', () => {
  const { page, becomes } = fakePage();
  becomes('hidden', false);
  view.watchView(page);
  const start = view.inView();

  vi.advanceTimersByTime(10_000);
  becomes('visible');
  vi.advanceTimersByTime(500);

  expect(view.inView() - start).toBe(500);
});

test('hearing twice that the page is hidden changes nothing', () => {
  const { page, becomes } = fakePage();
  view.watchView(page);
  const start = view.inView();

  becomes('hidden');
  vi.advanceTimersByTime(1_000);
  becomes('hidden');
  vi.advanceTimersByTime(1_000);
  becomes('visible');
  vi.advanceTimersByTime(250);

  expect(view.inView() - start).toBe(250);
});

test('before anything is watched, the page counts as always in view', () => {
  const start = view.inView();
  vi.advanceTimersByTime(700);
  expect(view.inView() - start).toBe(700);
});
