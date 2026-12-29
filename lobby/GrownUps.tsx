import { getRouteApi, Link } from '@tanstack/react-router';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import type { Item } from '../jamma/avatar/item';
import { slotOf } from '../jamma/avatar/items';
import { FACTS, LEARNING } from '../jamma/math';
import { PAY } from '../jamma/points';
import {
  fetchChanged,
  keep,
  read,
  type Setting,
  same,
  type Value,
  type Values,
} from '../jamma/settings';
import type { Player } from '../jamma/store';
import { Avatar } from './Avatar';
import { adjust, type Place, whose } from './adjusting';
import { COSTS, HIDING } from './costs';
import { Dial } from './Dial';
import type { Game } from './games';
import { RACKS, wear } from './outfit';

const route = getRouteApi('/grown-ups');

const UNREACHABLE = "The arcade can't be reached right now.";

/** Who opened the page, and the PIN they opened it with. It is kept only while the page is. */
type GrownUp = { pin: string; name: string };

/** The page where a grown-up adjusts the arcade, behind their PIN. */
export function GrownUps() {
  const { games, players } = route.useLoaderData();
  const [opened, setOpened] = useState<GrownUp>();
  // A game links here with its own name after the #, to open on its settings.
  const [first] = useState(() => location.hash.slice(1));
  const from = games.find((game) => game.name === first);

  return (
    <main className="grown-ups">
      <h1>For grown-ups</h1>
      {opened ? (
        <Desk
          by={opened}
          games={games.filter((game) => game.settings)}
          players={players}
          first={first}
          onLock={() => setOpened(undefined)}
        />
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

// The parts of the page. What a grown-up comes for is rarely "a setting": it is what a kid
// practices, what playing is worth, or how a game behaves. Learning comes first, so it is
// never buried among the games that are only for fun.
const PARTS = [
  { part: 'learning', name: 'Learning' },
  { part: 'points', name: 'Points and prizes' },
  { part: 'games', name: 'Games' },
] as const;
type Part = (typeof PARTS)[number]['part'];

// What has been changed is kept by place: a game or the arcade, then a player or everyone.
const keyOf = ({ game, player }: Place) => `${game ?? ''}|${player ?? ''}`;

type DeskProps = {
  by: GrownUp;
  /** The games that have something to adjust. */
  games: readonly Game[];
  players: readonly Player[];
  /** What came after the # in the address: a part of the page, or a game. */
  first: string;
  onLock: () => void;
};

function Desk({ by, games, players, first, onLock }: DeskProps) {
  const asked = games.find((game) => game.name === first);
  const [part, setPart] = useState<Part>(
    asked || first === 'games' ? 'games' : first === 'points' ? 'points' : 'learning',
  );
  const [game, setGame] = useState(asked ?? games[0]);
  const [who, setWho] = useState<Player>();
  const [changed, setChanged] = useState<Record<string, Values>>({});
  const [trouble, setTrouble] = useState('');
  const [saved, setSaved] = useState('');
  // One change is sent at a time, so conduit's answers arrive in the order they were asked.
  const sending = useRef<Promise<unknown>>(Promise.resolve());

  // What playing pays and what things cost are for everyone. The rest can be one player's.
  const placeGame = part === 'games' ? game?.name : undefined;
  const placePlayer = part === 'points' ? undefined : who?.id;
  const everyones = changed[keyOf({ game: placeGame })];
  const theirs = placePlayer ? changed[keyOf({ game: placeGame, player: placePlayer })] : undefined;
  const ready = everyones !== undefined && (!placePlayer || theirs !== undefined);

  // The page shows what conduit has now, not this device's copy: a grown-up is about to
  // change it, and another may have since the copy was made.
  const open = useCallback(async (wanted: Place) => {
    setTrouble('');
    const layers: Place[] = wanted.player ? [{ game: wanted.game }, wanted] : [wanted];
    const answers = await Promise.all(layers.map((each) => fetchChanged(each.game, each.player)));
    if (answers.some((answer) => !answer)) {
      setTrouble(UNREACHABLE);
      return;
    }
    setChanged((before) => ({
      ...before,
      ...Object.fromEntries(layers.map((each, at) => [keyOf(each), answers[at] ?? {}])),
    }));
  }, []);

  useEffect(() => {
    open({ game: placeGame, player: placePlayer });
  }, [open, placeGame, placePlayer]);

  function send(changes: Record<string, number | string | null>, justSaved: string) {
    const here: Place = { game: placeGame, player: placePlayer };
    setTrouble('');
    setSaved('');
    sending.current = sending.current
      .then(() => adjust(by.pin, here, changes))
      .then((now) => {
        setChanged((before) => ({ ...before, [keyOf(here)]: now }));
        setSaved(justSaved);
      })
      .catch((refusal) => {
        setTrouble(refusal instanceof Error ? refusal.message : String(refusal));
      });
  }

  /** What one setting is here, what it falls back to, and whether this place set it. */
  function standing(setting: Setting) {
    const forEveryone = read(setting, everyones?.[setting.key]);
    const forThem = placePlayer ? read(setting, theirs?.[setting.key]) : undefined;
    const under = placePlayer ? (forEveryone ?? setting.default) : setting.default;
    const own = placePlayer ? forThem : forEveryone;
    return { value: own ?? under, under, own: own !== undefined };
  }

  function dial(setting: Setting, item?: Item) {
    const { value, under, own } = standing(setting);
    return (
      <Dial
        key={`${placeGame ?? ''}|${placePlayer ?? ''}|${setting.key}`}
        setting={setting}
        value={value}
        under={under}
        own={own}
        who={placePlayer ? who?.nickname : undefined}
        picture={item && <Avatar className="look" avatar={wear({}, item)} view={viewOf(item)} />}
        range={!item}
        saved={saved === setting.key}
        // Only what differs from what is underneath is kept, so a new default, or a new
        // choice for everyone, still reaches whoever never chose otherwise.
        onChange={(next: Value) =>
          send({ [setting.key]: same(next, under) ? null : keep(next) }, setting.key)
        }
      />
    );
  }

  const shown: readonly Setting[] =
    part === 'games' ? (game?.settings ?? []) : part === 'learning' ? FACTS : [];
  const setHere = shown.filter((setting) => standing(setting).own);

  return (
    <>
      <p className="hello">
        Hello, {by.name}.{' '}
        <button type="button" className="quiet snug" onClick={onLock}>
          Lock
        </button>
      </p>

      <div className="racks" role="tablist" aria-label="What to adjust">
        {PARTS.map((each) => (
          <button
            key={each.part}
            type="button"
            role="tab"
            aria-selected={each.part === part}
            onClick={() => {
              setPart(each.part);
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
          {!ready && (
            <button
              type="button"
              className="quiet"
              onClick={() => open({ game: placeGame, player: placePlayer })}
            >
              Try again
            </button>
          )}
        </p>
      )}

      {part === 'learning' && (
        <section role="tabpanel" aria-label="Learning">
          <Who
            players={players}
            who={who}
            onPick={(picked) => {
              setWho(picked);
              setSaved('');
            }}
          />
          <p className="small">
            {who
              ? `What ${who.nickname} practices. What isn't set here is as everyone has it.`
              : 'What everyone practices, unless a player has their own.'}{' '}
            Every math game asks these facts.
          </p>
          {ready &&
            LEARNING.map((group) => (
              <div className="group" key={group.name}>
                <h2>{group.name}</h2>
                <ul className="dials">{group.settings.map((setting) => dial(setting))}</ul>
              </div>
            ))}
          {ready && setHere.length > 0 && (
            <button
              type="button"
              className="quiet"
              onClick={() =>
                send(Object.fromEntries(setHere.map((setting) => [setting.key, null])), '')
              }
            >
              {who ? `Put everything back for ${who.nickname}` : 'Put everything back'}
            </button>
          )}
        </section>
      )}

      {part === 'points' && ready && (
        <section role="tabpanel" aria-label="Points and prizes">
          <h2>What playing pays</h2>
          <p className="small">
            In every game, for everyone. A change is for what is earned from now on.
          </p>
          <ul className="dials">{PAY.map((setting) => dial(setting))}</ul>
          <h2>What things cost</h2>
          <p className="small">
            In the dressing room: up to 10000 points. 0 makes it free for everyone.
          </p>
          <ul className="dials">{COSTS.map(({ setting, item }) => dial(setting, item))}</ul>
          <h2>What is hidden</h2>
          <p className="small">
            Yes keeps it out of the dressing room until you say otherwise. A player who already has
            it still sees it.
          </p>
          {RACKS.map((rack) => {
            const hideable = HIDING.filter(({ item }) => slotOf(item) === rack.slot);
            return (
              hideable.length > 0 && (
                <div key={rack.slot} className="group">
                  <h3>{rack.name}</h3>
                  <ul className="dials">
                    {hideable.map(({ setting, item }) => dial(setting, item))}
                  </ul>
                </div>
              )
            );
          })}
        </section>
      )}

      {part === 'games' && (
        <section role="tabpanel" aria-label="Games">
          {game ? (
            <>
              <div className="racks" role="tablist" aria-label="Which game">
                {games.map((each) => (
                  <button
                    key={each.name}
                    type="button"
                    role="tab"
                    aria-selected={each.name === game.name}
                    onClick={() => {
                      setGame(each);
                      setSaved('');
                    }}
                  >
                    {each.title}
                  </button>
                ))}
              </div>
              <Who
                players={players}
                who={who}
                onPick={(picked) => {
                  setWho(picked);
                  setSaved('');
                }}
              />
              <p className="small">
                {who
                  ? `Only for ${who.nickname}, in ${game.title}. What isn't set here is as everyone has it.`
                  : `For everyone who plays ${game.title}.`}{' '}
                A change is there the next time a round starts.
              </p>
              {ready && <ul className="dials">{shown.map((setting) => dial(setting))}</ul>}
              {ready && setHere.length > 0 && (
                <button
                  type="button"
                  className="quiet"
                  onClick={() =>
                    send(Object.fromEntries(setHere.map((setting) => [setting.key, null])), '')
                  }
                >
                  {who ? `Put everything back for ${who.nickname}` : 'Put everything back'}
                </button>
              )}
            </>
          ) : (
            <p className="note">No game has anything to adjust yet.</p>
          )}
        </section>
      )}
      {!ready && !trouble && (part !== 'games' || game) && <p className="note">Opening…</p>}
    </>
  );
}

type WhoProps = {
  players: readonly Player[];
  who: Player | undefined;
  onPick: (who: Player | undefined) => void;
};

/** Who a setting is for: everyone, or one player. */
function Who({ players, who, onPick }: WhoProps) {
  if (players.length === 0) return null;
  return (
    <div className="who-for" role="radiogroup" aria-label="Who it is for">
      {/* biome-ignore lint/a11y/useSemanticElements: a button with a face on it, which a radio input can't be */}
      <button
        type="button"
        className="one"
        role="radio"
        aria-checked={!who}
        onClick={() => onPick(undefined)}
      >
        Everyone
      </button>
      {players.map((player) => (
        // biome-ignore lint/a11y/useSemanticElements: as above
        <button
          key={player.id}
          type="button"
          className="one"
          role="radio"
          aria-checked={player.id === who?.id}
          onClick={() => onPick(player)}
        >
          <Avatar className="face" avatar={player.avatar} view="40 30 160 160" />
          {player.nickname}
        </button>
      ))}
    </div>
  );
}

// The part of the picture the dressing room shows an item in, so a hat is more than a dot.
const viewOf = (item: Item) =>
  RACKS.find((rack) => rack.slot === slotOf(item))?.view ?? RACKS[0].view;
