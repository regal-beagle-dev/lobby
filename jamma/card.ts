// The "You unlocked" card: the one celebration every game and the lobby share.
//
// The contract: a game gives an item with `run.award(item)` and draws nothing itself. jamma
// shows the same card over every game, so winning an item looks the same everywhere. The
// lobby shows it too, for something a grown-up gave, with their note.

import { picture } from './avatar/draw';
import type { Item } from './avatar/item';
import { slotOf } from './avatar/items';
import { VIEWS } from './avatar/rig';

const STYLE = `
.jamma-card { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center;
  padding: 1rem; background: rgb(13 16 31 / 0.72); overflow: hidden;
  font: 600 1.125rem/1.4 ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif; }
.jamma-card__card { position: relative; width: min(100%, 21rem); display: grid; gap: 0.6rem;
  justify-items: center; padding: 1.5rem 1.25rem; border-radius: 1.6rem; background: #ffffff;
  color: #1d2136; text-align: center; box-shadow: 0 1.2rem 3rem rgb(0 0 0 / 0.45);
  animation: jamma-card-pop 0.5s cubic-bezier(0.2, 1.6, 0.4, 1) both; }
.jamma-card__kicker { margin: 0; color: #08755f; font-size: 1rem; letter-spacing: 0.06em;
  text-transform: uppercase; }
.jamma-card__stage { position: relative; width: 11rem; aspect-ratio: 1; display: grid;
  place-items: center; }
.jamma-card__rays { position: absolute; inset: -18%; border-radius: 50%;
  background: repeating-conic-gradient(#fcbf49 0 12deg, #ffe7a3 12deg 24deg);
  -webkit-mask: radial-gradient(circle, #000 30%, transparent 70%);
  mask: radial-gradient(circle, #000 30%, transparent 70%);
  animation: jamma-card-turn 14s linear infinite; }
.jamma-card__stage svg { position: relative; width: 100%; height: 100%; border-radius: 50%;
  background: radial-gradient(circle at 50% 38%, #ffffff, #d3dcf1); }
.jamma-card__name { margin: 0; font-size: 1.6rem; line-height: 1.15; }
.jamma-card__note { margin: 0; color: #58628a; font-size: 1rem; overflow-wrap: anywhere; }
.jamma-card__ok { font: inherit; padding: 0.8rem 1.75rem; border: 0; border-radius: 1rem;
  background: #1d2136; color: #ffffff; cursor: pointer; }
.jamma-card__ok:focus-visible { outline: 4px solid #08755f; outline-offset: 3px; }
.jamma-card__bit { position: absolute; top: -1rem; width: 0.6rem; height: 1rem; border-radius: 0.2rem;
  animation: jamma-card-fall 2.6s linear infinite; }
@keyframes jamma-card-pop { from { transform: scale(0.4); opacity: 0; } }
@keyframes jamma-card-turn { to { transform: rotate(1turn); } }
@keyframes jamma-card-fall { to { transform: translateY(110vh) rotate(2turn); } }
@media (prefers-reduced-motion: reduce) {
  .jamma-card__card, .jamma-card__rays { animation: none; }
  .jamma-card__bit { display: none; }
}
`;

const CONFETTI = ['#d62828', '#fcbf49', '#3a86ff', '#8ac926', '#ff5fa2', '#6a3fa0'];
const BITS = 28;

type Shown = {
  item: Item;
  /** The player who got it, so the card shows them wearing it. */
  avatar?: unknown;
  /** What a grown-up wrote with a gift. */
  note?: string | null;
};

// One card at a time. A second thing unlocked meanwhile waits its turn.
const waiting: Shown[] = [];
let showing = false;

/** Shows the card for an item, now or as soon as the one on screen is closed. */
export function unlocked(shown: Shown): void {
  waiting.push(shown);
  if (!showing) next();
}

function next(): void {
  const shown = waiting.shift();
  if (!shown) {
    showing = false;
    return;
  }
  showing = true;
  show(shown);
}

function show({ item, avatar, note }: Shown): void {
  if (!document.getElementById('jamma-card-style')) {
    const style = document.createElement('style');
    style.id = 'jamma-card-style';
    style.textContent = STYLE;
    document.head.append(style);
  }

  const slot = slotOf(item);
  const wearing = { ...(isRecord(avatar) ? avatar : {}), [slot]: { item: item.id } };
  const before = document.activeElement;

  const layer = document.createElement('div');
  layer.className = 'jamma-card';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.setAttribute('aria-label', `You unlocked the ${item.name}`);

  for (let bit = 0; bit < BITS; bit += 1) {
    const confetti = document.createElement('span');
    confetti.className = 'jamma-card__bit';
    confetti.style.left = `${(bit * 37) % 100}%`;
    confetti.style.background = CONFETTI[bit % CONFETTI.length] ?? '#fcbf49';
    confetti.style.animationDelay = `${-((bit * 0.37) % 2.6)}s`;
    layer.append(confetti);
  }

  const card = document.createElement('div');
  card.className = 'jamma-card__card';

  const kicker = document.createElement('p');
  kicker.className = 'jamma-card__kicker';
  kicker.textContent = 'You unlocked';

  const stage = document.createElement('div');
  stage.className = 'jamma-card__stage';
  const rays = document.createElement('div');
  rays.className = 'jamma-card__rays';
  const drawn = document.createElement('div');
  // The text is this script's own art. Nothing a player wrote is in it but a checked color.
  drawn.innerHTML = picture(wearing, { view: VIEWS[slot] });
  stage.append(rays, drawn.firstElementChild as Element);

  const name = document.createElement('p');
  name.className = 'jamma-card__name';
  name.textContent = item.name;

  const ok = document.createElement('button');
  ok.type = 'button';
  ok.className = 'jamma-card__ok';
  ok.textContent = 'Hooray!';

  card.append(kicker, stage, name);
  if (note) {
    const words = document.createElement('p');
    words.className = 'jamma-card__note';
    words.textContent = note;
    card.append(words);
  }
  card.append(ok);
  layer.append(card);

  const close = () => {
    layer.remove();
    removeEventListener('keydown', onKey, true);
    if (before instanceof HTMLElement) before.focus();
    next();
  };
  // The card has the keyboard while it is up, so a key meant for it doesn't also move the
  // game underneath.
  const onKey = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      close();
    }
  };
  ok.addEventListener('click', close);
  layer.addEventListener('click', (event) => {
    if (event.target === layer) close();
  });
  addEventListener('keydown', onKey, true);

  document.body.append(layer);
  ok.focus();
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
