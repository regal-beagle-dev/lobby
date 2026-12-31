import { getRouteApi, Link } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../jamma/avatar/item';
import { itemCalled, itemsIn } from '../jamma/avatar/items';
import { HIGHEST_NUMBER } from '../jamma/avatar/numbers';
import { VIEWS } from '../jamma/avatar/rig';
import { unlocked } from '../jamma/card';
import { type Held, justWon, news } from '../jamma/held';
import type { Values } from '../jamma/settings';
import type { Player } from '../jamma/store';
import { Avatar } from './Avatar';
import { isHidden, priced } from './costs';
import { Door } from './Door';
import { whereToWin } from './games';
import {
  canWear,
  colorsFor,
  comesOff,
  HEIGHTS,
  numbered,
  numberOn,
  type Avatar as Outfit,
  RACKS,
  type Rack,
  type Size,
  sized,
  sizeOf,
  surprise,
  takeOff,
  tint,
  WIDTHS,
  wear,
  worn,
} from './outfit';
import { buy, dress } from './roster';

const route = getRouteApi('/players/$player');

// A kid trying on hats changes their mind faster than conduit needs to hear about it.
const SAVE_AFTER_MS = 300;

// What the page says about saving, before anything has changed, while a change is on its way
// to conduit, and once conduit has it.
const SAYS = {
  unchanged: 'Changes save by themselves.',
  saving: 'Saving…',
  saved: 'Saved! Your avatar is safe.',
} as const;

/** A player's dressing room: everything they can wear, one rack for each slot. */
export function DressingRoom() {
  const { player, held, games, adjusted } = route.useLoaderData();
  const wins = useMemo(() => whereToWin(games), [games]);
  if (!player) return <NoSuchPlayer />;
  // A different player is a different room, with nothing carried over from the last one.
  return <Room key={player.id} player={player} held={held} wins={wins} adjusted={adjusted} />;
}

type RoomProps = {
  player: Player;
  /** What conduit says they have, or nothing if it couldn't be asked. */
  held: Held[] | undefined;
  wins: ReadonlyMap<string, { title: string; for: string }>;
  /** The arcade's settings a grown-up has changed, which is where a new cost would be. */
  adjusted: Values;
};

function Room({ player, held, wins, adjusted }: RoomProps) {
  const [outfit, setOutfit] = useState(player.avatar as Outfit);
  // What they have, and the points they have left, both of which buying changes.
  const [theirs, setTheirs] = useState(() => new Set((held ?? []).map((each) => each.item)));
  const [points, setPoints] = useState(player.points ?? 0);
  const [wanted, setWanted] = useState<Item>();
  useNews(player, held);
  const [rack, setRack] = useState<Rack>(RACKS[0]);
  const { slot } = rack;
  const { change, saved, trouble, retry } = useSaving(player.id, setOutfit);

  const on = worn(outfit, slot);
  // A hidden item is out of sight until a grown-up shows it, except to a player who has it
  // or has it on.
  const offered = (where: Rack['slot']) =>
    itemsIn(where).filter(
      (item) =>
        !isHidden(item, adjusted) || theirs.has(item.id) || worn(outfit, where)?.id === item.id,
    );
  const choices = offered(slot).map((item) => priced(item, adjusted));
  // A rack with nothing on it to offer isn't shown: socks, while every pair is hidden.
  const racks = RACKS.filter((each) => each.slot === 'body' || offered(each.slot).length > 0);

  return (
    <main className="dressing-room">
      <h1>{player.nickname}</h1>
      <div className="me">
        <Avatar className="mirror" avatar={outfit} label={`${player.nickname}, as they look now`} />
        {/* Nothing here has a Save button, so the page says, every time, that it has saved. */}
        {!trouble && (
          <p className={saved === 'saved' ? 'saved done' : 'saved'} role="status">
            {SAYS[saved]}
          </p>
        )}
        <p className="points">{points === 1 ? '1 point' : `${points} points`}</p>
        <button type="button" className="quiet" onClick={() => change(surprise(outfit, theirs))}>
          Surprise me
        </button>
      </div>

      <div className="racks" role="tablist" aria-label="What to change">
        {racks.map((each) => (
          <button
            key={each.slot}
            type="button"
            role="tab"
            aria-selected={each.slot === slot}
            onClick={() => setRack(each)}
          >
            {each.name}
          </button>
        ))}
      </div>

      <section role="tabpanel" aria-label={rack.name}>
        {/* There is one body, so its rack is how big it is and its colors. A rack whose
            things come off always has two choices: the thing, and nothing. */}
        {slot === 'body' && (
          <>
            <Sizes
              size={sizeOf(outfit)}
              nickname={player.nickname}
              onSize={(size) => change(sized(outfit, size))}
            />
            <ShirtNumber outfit={outfit} onNumber={(number) => change(numbered(outfit, number))} />
          </>
        )}
        {slot !== 'body' && (choices.length > 1 || comesOff(slot)) && (
          <ul className="rack">
            {comesOff(slot) && (
              <li>
                <button
                  type="button"
                  className="tile"
                  aria-pressed={!on}
                  onClick={() => change(takeOff(outfit, slot))}
                >
                  <Avatar avatar={takeOff(outfit, slot)} view={rack.view} />
                  <span>Nothing</span>
                </button>
              </li>
            )}
            {choices.map((item) => (
              <li key={item.id}>
                <Tile
                  item={item}
                  wearing={wear(outfit, item)}
                  view={rack.view}
                  on={on?.id === item.id}
                  locked={!canWear(item, theirs)}
                  win={wins.get(item.id)}
                  points={points}
                  onWear={() => change(wear(outfit, item))}
                  onWant={() => setWanted(item)}
                />
              </li>
            ))}
          </ul>
        )}
        {on?.color && (
          <Colors
            offered={colorsFor(slot)}
            chosen={outfit[slot]?.color ?? on.color}
            onChoose={(color) => change(tint(outfit, slot, color))}
          />
        )}
      </section>

      {wanted && (
        <Buying
          item={wanted}
          points={points}
          player={player.id}
          wearing={wear(outfit, wanted)}
          view={RACKS.find((each) => each.slot === wanted.id.split('.')[0])?.view}
          onBought={(item) => {
            setWanted(undefined);
            setTheirs((before) => new Set(before).add(item.id));
            setPoints((before) => before - (item.cost ?? 0));
            // It is theirs now, so it goes straight on, and this device has seen them get it.
            change(wear(outfit, item));
            justWon(player.id, item.id).catch(() => {});
            unlocked({ item, avatar: outfit });
          }}
          onClose={() => setWanted(undefined)}
        />
      )}

      {trouble && (
        <p className="trouble" role="alert">
          This isn't saved yet. {trouble}{' '}
          <button type="button" className="quiet" onClick={retry}>
            Try again
          </button>
        </p>
      )}
      <Link to="/" className="door">
        Back to the arcade
      </Link>
      <Link to="/players" className="back">
        All the players
      </Link>
    </main>
  );
}

type TileProps = {
  item: Item;
  wearing: Outfit;
  view: string;
  on: boolean;
  locked: boolean;
  /** The game that awards it, and what for, if a game on the shelf does. */
  win: { title: string; for: string } | undefined;
  /** The points the player has left. */
  points: number;
  onWear: () => void;
  /** They want to buy it. */
  onWant: () => void;
};

function Tile({ item, wearing, view, on, locked, win, points, onWear, onWant }: TileProps) {
  // A locked item says how to get it: what it costs, where to win it, or both. That is
  // the reason to go and play.
  const price = locked && item.cost ? (item.cost === 1 ? '1 point' : `${item.cost} points`) : '';
  const place = locked && win ? `Win it in ${win.title}: ${win.for}` : '';
  const how = [price, place].filter(Boolean).join('. Or ');
  const affordable = locked && !!item.cost && points >= item.cost;
  const name = affordable ? `${item.name}, ${price}` : `${item.name}, locked`;
  return (
    <button
      type="button"
      className={locked ? (affordable ? 'tile locked for-sale' : 'tile locked') : 'tile'}
      aria-pressed={locked ? undefined : on}
      aria-label={locked ? [name, affordable ? place : how].filter(Boolean).join('. ') : undefined}
      disabled={locked && !affordable}
      onClick={locked ? onWant : onWear}
    >
      {/* Something still to unlock is a glimpse behind a padlock, with its price on it. */}
      <span className="peek">
        <Avatar avatar={wearing} view={view} />
        {locked && (
          <span className="padlock">
            <Lock />
            {!!item.cost && <b>{item.cost}</b>}
          </span>
        )}
      </span>
      <span>{item.name}</span>
      {locked && <small>{affordable ? 'Locked. Tap to unlock' : place || 'Locked'}</small>}
    </button>
  );
}

type BuyingProps = {
  item: Item;
  points: number;
  player: string;
  wearing: Outfit;
  view: string | undefined;
  onBought: (item: Item) => void;
  onClose: () => void;
};

/** Asks once before spending points, because a purchase can't be undone. */
function Buying({ item, points, player, wearing, view, onBought, onClose }: BuyingProps) {
  const [buying, setBuying] = useState(false);
  const [trouble, setTrouble] = useState('');
  const cost = item.cost ?? 0;
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => box.current?.showModal(), []);

  async function spend() {
    setBuying(true);
    setTrouble('');
    try {
      await buy(player, item.id, cost);
      onBought(item);
    } catch (refusal) {
      setTrouble(refusal instanceof Error ? refusal.message : String(refusal));
      setBuying(false);
    }
  }

  return (
    <dialog ref={box} className="buying" aria-labelledby="buying-title" onClose={onClose}>
      <h2 id="buying-title">Buy the {item.name}?</h2>
      <Avatar className="buying-look" avatar={wearing} {...(view ? { view } : {})} />
      <p>
        It costs {cost === 1 ? '1 point' : `${cost} points`}. You will have {points - cost} left.
      </p>
      {trouble && (
        <p className="trouble" role="alert">
          {trouble}
        </p>
      )}
      <button type="button" onClick={spend} disabled={buying}>
        Buy it
      </button>
      <button type="button" className="quiet" onClick={onClose}>
        Not now
      </button>
    </dialog>
  );
}

/**
 * Shows the "You unlocked" card for anything this device hasn't seen the player get: a gift
 * from a grown-up, with its note, or something won on another computer.
 */
function useNews(player: Player, held: Held[] | undefined) {
  useEffect(() => {
    if (!held) return;
    let here = true;
    news(
      player.id,
      held.map((each) => each.item),
    ).then(
      (fresh) => {
        if (!here) return;
        for (const each of held) {
          const item = fresh.includes(each.item) ? itemCalled(each.item) : undefined;
          if (item) unlocked({ item, avatar: player.avatar, note: each.note });
        }
      },
      () => {},
    );
    return () => {
      here = false;
    };
  }, [player, held]);
}

const Lock = () => (
  <svg className="lock" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M7 11V8a5 5 0 0 1 10 0v3"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    <rect x="4.5" y="11" width="15" height="10" rx="2.5" fill="currentColor" />
  </svg>
);

type SizesProps = {
  size: Size;
  nickname: string;
  onSize: (size: Partial<Size>) => void;
};

// Where a height is along a slider that ends at `most`, as a share of its length.
const along = (height: number, most: number) =>
  (height - HEIGHTS.smallest) / (most - HEIGHTS.smallest);

/**
 * How tall and how wide a player is. Anybody chooses among children's heights. Past Tall is
 * a grown-up's: the slider goes on, or moves at all for a player who is already taller,
 * only once a grown-up has given their PIN. Width is anybody's to choose.
 */
function Sizes({ size, nickname, onSize }: SizesProps) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (asking) box.current?.showModal();
  }, [asking]);

  const grown = size.tall > HEIGHTS.tallest;
  const most = open || grown ? HEIGHTS.grownUp : HEIGHTS.tallest;
  const marks = [
    ...HEIGHTS.named,
    ...(most > HEIGHTS.tallest ? [{ at: HEIGHTS.grownUp, name: 'Grown-up' }] : []),
  ];
  const within = (least: number, value: number, top: number) =>
    Math.min(top, Math.max(least, value));

  return (
    <fieldset className="sizes">
      <legend>Size</legend>
      <label>
        <span>How tall</span>
        <input
          type="range"
          min={HEIGHTS.smallest}
          max={most}
          value={within(HEIGHTS.smallest, size.tall, most)}
          disabled={grown && !open}
          onChange={(event) => onSize({ tall: Number(event.target.value) })}
        />
      </label>
      <div className="marks" aria-hidden="true">
        {marks.map(({ at, name }) => {
          const share = along(at, most) * 100;
          return (
            <span
              key={at}
              className="mark"
              style={{ left: `${share}%`, transform: `translateX(-${share}%)` }}
            >
              {name}
            </span>
          );
        })}
      </div>
      {open ? (
        <p className="small">Grown-up heights are open until you leave this page.</p>
      ) : (
        <button type="button" className="quiet taller" onClick={() => setAsking(true)}>
          <Lock />
          {grown ? `Change how tall ${nickname} is` : 'Taller, for grown-ups'}
        </button>
      )}
      <label>
        <span>How wide</span>
        <input
          type="range"
          min={WIDTHS.thinnest}
          max={WIDTHS.widest}
          value={within(WIDTHS.thinnest, size.wide, WIDTHS.widest)}
          onChange={(event) => onSize({ wide: Number(event.target.value) })}
        />
      </label>
      {asking && (
        <dialog
          ref={box}
          className="buying"
          aria-labelledby="taller-title"
          onClose={() => setAsking(false)}
        >
          <h2 id="taller-title">Grown-ups only</h2>
          <p>Heights past Tall are for grown-ups, so they stand over the kids in a game.</p>
          <Door
            onOpen={() => {
              setOpen(true);
              setAsking(false);
            }}
          />
          <button type="button" className="quiet" onClick={() => setAsking(false)}>
            Not now
          </button>
        </dialog>
      )}
    </fieldset>
  );
}

type ShirtNumberProps = {
  outfit: Outfit;
  onNumber: (number: number | undefined) => void;
};

/**
 * The number a player likes on a shirt. A game that gives its players shirts with numbers
 * puts this one on theirs, so it is shown here on such a shirt, whatever they are wearing.
 */
function ShirtNumber({ outfit, onNumber }: ShirtNumberProps) {
  const number = numberOn(outfit);
  const inAJersey = { ...outfit, top: { item: 'top.jersey', ...colorOf(outfit.top) } };
  return (
    <fieldset className="shirt-number">
      <legend>Number</legend>
      <Avatar className="numbered-shirt" avatar={inAJersey} view={VIEWS.top} />
      <label>
        <span>The number on your shirt in a game</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={HIGHEST_NUMBER}
          placeholder="None"
          value={number ?? ''}
          onChange={(event) => {
            const said = event.target.value.trim();
            const whole = Math.round(Number(said));
            onNumber(
              said === '' || Number.isNaN(whole)
                ? undefined
                : Math.min(HIGHEST_NUMBER, Math.max(0, whole)),
            );
          }}
        />
      </label>
      {number !== undefined && (
        <button type="button" className="quiet" onClick={() => onNumber(undefined)}>
          No number
        </button>
      )}
    </fieldset>
  );
}

// The color a player chose for what is in a slot, to try another item on in it.
const colorOf = (worn: { color?: string } | undefined) =>
  worn?.color ? { color: worn.color } : {};

type ColorsProps = {
  offered: readonly string[];
  chosen: string;
  onChoose: (color: string) => void;
};

function Colors({ offered, chosen, onChoose }: ColorsProps) {
  return (
    <fieldset className="colors">
      <legend>Color</legend>
      {offered.map((color, at) => (
        <button
          key={color}
          type="button"
          className="swatch"
          style={{ background: color }}
          aria-label={`Color ${at + 1}`}
          aria-pressed={color.toLowerCase() === chosen.toLowerCase()}
          onClick={() => onChoose(color)}
        />
      ))}
      <label className="any-color">
        <span>Any color</span>
        <input type="color" value={chosen} onChange={(event) => onChoose(event.target.value)} />
      </label>
    </fieldset>
  );
}

/**
 * Shows each change at once and saves it a moment later, so a run of changes is one save.
 * The contract: every change is saved as it is made, and a save replaces the whole avatar,
 * so only the newest one matters.
 */
function useSaving(player: string, show: (outfit: Outfit) => void) {
  const [trouble, setTrouble] = useState('');
  const [saved, setSaved] = useState<keyof typeof SAYS>('unchanged');
  const newest = useRef<Outfit | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saving = useRef(false);

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    // One save at a time: whatever changes meanwhile is sent when this one is back.
    if (saving.current || !newest.current) return;
    const sending = newest.current;
    saving.current = true;
    try {
      await dress(player, sending);
      setTrouble('');
    } catch (refusal) {
      setTrouble(refusal instanceof Error ? refusal.message : String(refusal));
      return;
    } finally {
      saving.current = false;
    }
    if (newest.current === sending) {
      newest.current = undefined;
      setSaved('saved');
    } else await save();
  }, [player]);

  const change = useCallback(
    (outfit: Outfit) => {
      show(outfit);
      setSaved('saving');
      newest.current = outfit;
      clearTimeout(timer.current);
      timer.current = setTimeout(save, SAVE_AFTER_MS);
    },
    [show, save],
  );

  // Leaving the room mid-thought still saves the last thing tried on.
  useEffect(
    () => () => {
      if (timer.current) save();
    },
    [save],
  );

  return { change, saved, trouble, retry: save };
}

function NoSuchPlayer() {
  return (
    <main>
      <h1>Nobody here</h1>
      <p className="note">The arcade has no player at this address.</p>
      <Link to="/players" className="door">
        Back to the players
      </Link>
    </main>
  );
}
