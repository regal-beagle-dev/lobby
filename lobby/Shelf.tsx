import { getRouteApi, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { look, switchLook } from '../jamma/look';
import type { Player } from '../jamma/store';
import { Avatar } from './Avatar';
import type { Game } from './games';
import { everyone } from './roster';

const route = getRouteApi('/');

/** The shelf of games: the lobby's front page. Picking a player happens in each game. */
export function Shelf() {
  const { games, unsent } = route.useLoaderData();
  const holding = unsent.nobodys.length + unsent.waiting + unsent.refused.length;
  return (
    <main>
      <h1>The Arcade</h1>
      <Who />
      {games.length === 0 ? (
        <p className="note">No games on the shelf yet.</p>
      ) : (
        <ul className="shelf">
          {games.map((game) => (
            <li key={game.name}>
              <Card game={game} />
            </li>
          ))}
        </ul>
      )}
      {/* Only there when the device is holding something, and loudest when it needs a person. */}
      {unsent.nobodys.length > 0 ? (
        <Link to="/unsent" className="notice">
          Someone played without saying who. Whose game was it?
        </Link>
      ) : (
        holding > 0 && (
          <Link to="/unsent" className="back">
            {holding === 1 ? '1 thing is' : `${holding} things are`} still on this device
          </Link>
        )
      )}
      <LookSwitch />
    </main>
  );
}

/** Light or dark, for whoever finds the arcade too dark or too bright. */
function LookSwitch() {
  const [now, setNow] = useState(look);
  return (
    <button type="button" className="quiet" onClick={() => setNow(switchLook())}>
      {now === 'dark' ? 'Make it light' : 'Make it dark'}
    </button>
  );
}

// How many faces the door to the players shows before it stops adding them.
const FACES = 8;

/**
 * The door to the players' page, with their faces on it. The shelf doesn't wait for them:
 * they turn up when conduit, or this device's copy, has said who plays here.
 */
function Who() {
  const [players, setPlayers] = useState<Player[]>([]);
  useEffect(() => {
    let here = true;
    everyone().then(
      (list) => here && setPlayers(list),
      () => {},
    );
    return () => {
      here = false;
    };
  }, []);

  return (
    <Link to="/players" className="who">
      {players.slice(0, FACES).map((player) => (
        <Avatar key={player.id} avatar={player.avatar} view="40 30 160 160" />
      ))}
      <span>Players</span>
    </Link>
  );
}

function Card({ game }: { game: Game }) {
  return (
    <a className="card" href={game.address}>
      {game.picture ? (
        <img src={game.picture} alt="" width="200" height="200" />
      ) : (
        <span className="no-picture" aria-hidden="true">
          {game.title.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span className="title">{game.title}</span>
    </a>
  );
}

/** Shown while the list is on its way, if that takes long enough to notice. */
export function ShelfLoading() {
  return (
    <main>
      <h1>The Arcade</h1>
      <p className="note">Opening the arcade…</p>
    </main>
  );
}

/** Shown when the list of games couldn't be fetched at all. */
export function ShelfUnreachable() {
  return (
    <main>
      <h1>The Arcade</h1>
      <p className="note">The arcade can't be reached right now.</p>
      <button type="button" onClick={() => location.reload()}>
        Try again
      </button>
      <Link to="/unsent" className="back">
        What is still on this device
      </Link>
    </main>
  );
}
