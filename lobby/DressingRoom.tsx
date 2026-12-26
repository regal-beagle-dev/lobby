import { getRouteApi, Link } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Item } from '../jamma/avatar/item';
import { itemsIn } from '../jamma/avatar/items';
import type { Player } from '../jamma/store';
import { Avatar } from './Avatar';
import {
  canWear,
  colorsFor,
  comesOff,
  type Avatar as Outfit,
  RACKS,
  type Rack,
  surprise,
  takeOff,
  tint,
  wear,
  worn,
} from './outfit';
import { dress } from './roster';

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

// Until conduit can say what a player has won, they have what is free and nothing else.
const NOTHING_WON: ReadonlySet<string> = new Set();

/** A player's dressing room: everything they can wear, one rack for each slot. */
export function DressingRoom() {
  const { player } = route.useLoaderData();
  if (!player) return <NoSuchPlayer />;
  // A different player is a different room, with nothing carried over from the last one.
  return <Room key={player.id} player={player} />;
}

function Room({ player }: { player: Player }) {
  const [outfit, setOutfit] = useState(player.avatar as Outfit);
  const [rack, setRack] = useState<Rack>(RACKS[0]);
  const { slot } = rack;
  const { change, saved, trouble, retry } = useSaving(player.id, setOutfit);

  const on = worn(outfit, slot);
  const choices = itemsIn(slot);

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
        <button
          type="button"
          className="quiet"
          onClick={() => change(surprise(outfit, NOTHING_WON))}
        >
          Surprise me
        </button>
      </div>

      <div className="racks" role="tablist" aria-label="What to change">
        {RACKS.map((each) => (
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
        {/* One body is all there is so far, so its rack is only its colors. */}
        {choices.length > 1 && (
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
                  onWear={() => change(wear(outfit, item))}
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
  onWear: () => void;
};

function Tile({ item, wearing, view, on, onWear }: TileProps) {
  const locked = !canWear(item, NOTHING_WON);
  return (
    <button
      type="button"
      className="tile"
      aria-pressed={on}
      aria-label={locked ? `${item.name}, locked` : undefined}
      disabled={locked}
      onClick={onWear}
    >
      <Avatar avatar={wearing} view={view} />
      <span>{item.name}</span>
      {locked && <Lock />}
    </button>
  );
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
