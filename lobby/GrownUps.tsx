import { getRouteApi, Link } from '@tanstack/react-router';
import { type FormEvent, useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { Item } from '../jamma/avatar/item';
import { slotOf } from '../jamma/avatar/items';
import { PAY } from '../jamma/points';
import { fetchChanged, fits, inForce, type Setting, type Values } from '../jamma/settings';
import { Avatar } from './Avatar';
import { adjust, whose } from './adjusting';
import { COSTS } from './costs';
import type { Game } from './games';
import { RACKS, wear } from './outfit';

const route = getRouteApi('/grown-ups');

const UNREACHABLE = "The arcade can't be reached right now.";

/** Who opened the page, and the PIN they opened it with. It is kept only while the page is. */
type GrownUp = { pin: string; name: string };

/** The page where a grown-up adjusts the arcade, behind their PIN. */
export function GrownUps() {
  const { games } = route.useLoaderData();
  const [opened, setOpened] = useState<GrownUp>();
  // A game links here with its own name after the #, to open on its settings.
  const [first] = useState(() => location.hash.slice(1));
  const from = games.find((game) => game.name === first);

  return (
    <main className="grown-ups">
      <h1>For grown-ups</h1>
      {opened ? (
        <Desk by={opened} games={games} first={first} onLock={() => setOpened(undefined)} />
      ) : (
        <Door onOpen={setOpened} />
      )}
      {from && (
        <a className="door" href={from.address}>
          Back to {from.title}
        </a>
      )}
      <Link to="/" className={from ? 'back' : 'door'}>
        Back to the arcade
      </Link>
    </main>
  );
}

/** Asks for a PIN, and opens for one that is a grown-up's. */
function Door({ onOpen }: { onOpen: (by: GrownUp) => void }) {
  const [pin, setPin] = useState('');
  const [asking, setAsking] = useState(false);
  const [trouble, setTrouble] = useState('');

  async function open(event: FormEvent) {
    event.preventDefault();
    setAsking(true);
    setTrouble('');
    try {
      onOpen({ pin, name: await whose(pin) });
    } catch (refusal) {
      setTrouble(refusal instanceof Error ? refusal.message : String(refusal));
      setPin('');
      setAsking(false);
    }
  }

  return (
    <form className="pin" onSubmit={open}>
      <label>
        <span>Your PIN</span>
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={8}
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/[^0-9]/g, ''))}
        />
      </label>
      {trouble && (
        <p className="trouble" role="alert">
          {trouble}
        </p>
      )}
      <button type="submit" disabled={asking || pin.length < 4}>
        Open
      </button>
      <p className="small">
        No PIN yet? An admin sets one on <a href="/admin/">the admin page</a>, on their own user.
      </p>
    </form>
  );
}

/** One page of settings: the arcade's own, or one game's. */
type Page = {
  id: string;
  name: string;
  says: string;
  /** The game they belong to. Left out, they are the arcade's own. */
  game?: string;
  dials: readonly { setting: Setting; item?: Item }[];
};

function pagesFor(games: readonly Game[]): Page[] {
  return [
    {
      id: 'points',
      name: 'Points',
      says: 'What playing pays, in every game. A change is for what is earned from now on.',
      dials: PAY.map((setting) => ({ setting })),
    },
    {
      id: 'costs',
      name: 'Costs',
      says: 'What each thing costs in the dressing room: up to 10000 points. 0 makes it free for everyone.',
      dials: COSTS,
    },
    ...games.flatMap((game) =>
      game.settings
        ? [
            {
              id: game.name,
              name: game.title,
              says: `For everyone who plays ${game.title}. A change is there the next time a round starts.`,
              game: game.name,
              dials: game.settings.map((setting) => ({ setting })),
            },
          ]
        : [],
    ),
  ];
}

// What has been changed is kept for the arcade and for each game. The arcade's own is under ''.
const under = (page: Page) => page.game ?? '';

type DeskProps = { by: GrownUp; games: readonly Game[]; first: string; onLock: () => void };

function Desk({ by, games, first, onLock }: DeskProps) {
  const pages = useMemo(() => pagesFor(games), [games]);
  const [page, setPage] = useState(() => pages.find((each) => each.id === first) ?? pages[0]);
  const [changed, setChanged] = useState<Record<string, Values>>();
  const [trouble, setTrouble] = useState('');
  const [saved, setSaved] = useState('');

  // The page shows what conduit has now, not this device's copy: a grown-up is about to
  // change it, and another may have since the copy was made.
  const read = useCallback(async () => {
    setTrouble('');
    const scopes = [...new Set(pages.map(under))];
    const answers = await Promise.all(scopes.map((game) => fetchChanged(game || undefined)));
    if (answers.some((answer) => !answer)) {
      setTrouble(UNREACHABLE);
      return;
    }
    setChanged(Object.fromEntries(scopes.map((game, at) => [game, answers[at] ?? {}])));
  }, [pages]);

  useEffect(() => {
    read();
  }, [read]);

  async function change(setting: Setting, value: number | string) {
    if (!page) return;
    setTrouble('');
    setSaved('');
    try {
      // Only what differs from what shipped is kept, so a new default still reaches it.
      const now = await adjust(by.pin, page.game, {
        [setting.key]: value === setting.default ? null : value,
      });
      setChanged((before) => ({ ...before, [under(page)]: now }));
      setSaved(setting.key);
    } catch (refusal) {
      setTrouble(refusal instanceof Error ? refusal.message : String(refusal));
    }
  }

  const values =
    page && changed
      ? inForce(
          page.dials.map((dial) => dial.setting),
          changed[under(page)] ?? {},
        )
      : undefined;

  return (
    <>
      <p className="hello">
        Hello, {by.name}.{' '}
        <button type="button" className="quiet" onClick={onLock}>
          Lock
        </button>
      </p>

      <div className="racks" role="tablist" aria-label="What to adjust">
        {pages.map((each) => (
          <button
            key={each.id}
            type="button"
            role="tab"
            aria-selected={each.id === page?.id}
            onClick={() => {
              setPage(each);
              setSaved('');
            }}
          >
            {each.name}
          </button>
        ))}
      </div>

      {trouble && (
        <p className="trouble" role="alert">
          {trouble}{' '}
          {!changed && (
            <button type="button" className="quiet" onClick={read}>
              Try again
            </button>
          )}
        </p>
      )}

      {page && values && (
        <section role="tabpanel" aria-label={page.name}>
          <p className="small">{page.says}</p>
          <ul className="dials">
            {page.dials.map(({ setting, item }) => (
              <Dial
                key={setting.key}
                setting={setting}
                value={values[setting.key] ?? setting.default}
                item={item}
                saved={saved === setting.key}
                onChange={(value) => change(setting, value)}
              />
            ))}
          </ul>
        </section>
      )}
      {!changed && !trouble && <p className="note">Opening…</p>}
    </>
  );
}

type DialProps = {
  setting: Setting;
  value: number | string;
  /** The item whose cost this is, to show beside it. */
  item: Item | undefined;
  /** Whether this is the one that was just saved. */
  saved: boolean;
  onChange: (value: number | string) => void;
};

/** One setting: its name, what it is now, and the way back to what it shipped as. */
function Dial({ setting, value, item, saved, onChange }: DialProps) {
  const id = useId();
  const isChanged = value !== setting.default;
  return (
    <li className={'choices' in setting ? 'dial choice' : 'dial'}>
      {item && <Avatar className="look" avatar={wear({}, item)} view={viewOf(item)} />}
      <label htmlFor={id}>{setting.name}</label>
      {'choices' in setting ? (
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
          {setting.choices.map((choice) => (
            <option key={choice}>{choice}</option>
          ))}
        </select>
      ) : (
        <Whole id={id} setting={setting} value={value as number} onChange={onChange} />
      )}
      <p className="small">
        {/* A page of costs says their range once, above them all. */}
        {'choices' in setting || item ? '' : `From ${setting.min} to ${setting.max}. `}
        {isChanged && (
          <>
            It was {setting.default}.{' '}
            <button
              type="button"
              className="quiet"
              aria-label={`Put ${setting.name} back`}
              onClick={() => onChange(setting.default)}
            >
              Put back
            </button>
          </>
        )}
        {saved && (
          <span className="saved done" role="status">
            {' '}
            Saved!
          </span>
        )}
      </p>
    </li>
  );
}

// The part of the picture the dressing room shows an item in, so a hat is more than a dot.
const viewOf = (item: Item) =>
  RACKS.find((rack) => rack.slot === slotOf(item))?.view ?? RACKS[0].view;

type WholeProps = {
  id: string;
  setting: Setting;
  value: number;
  onChange: (value: number) => void;
};

/** A whole number, saved when the grown-up has finished typing it: on Enter, or on leaving. */
function Whole({ id, setting, value, onChange }: WholeProps) {
  const [typed, setTyped] = useState(String(value));
  useEffect(() => setTyped(String(value)), [value]);

  function finish() {
    const wanted = typed.trim() === '' ? Number.NaN : Number(typed);
    // What doesn't fit goes back to what it was, which is still what is saved.
    if (!fits(setting, wanted)) setTyped(String(value));
    else if (wanted !== value) onChange(wanted);
  }

  return (
    <input
      id={id}
      type="number"
      inputMode="numeric"
      step={1}
      {...('min' in setting ? { min: setting.min, max: setting.max } : {})}
      value={typed}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={finish}
      onKeyDown={(event) => {
        if (event.key === 'Enter') finish();
      }}
    />
  );
}
