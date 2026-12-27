import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { Avatar } from './Avatar';
import { starter } from './outfit';
import { addPlayer } from './roster';

const route = getRouteApi('/players');

// The contract: a nickname is 1 to 20 characters.
const LONGEST_NICKNAME = 20;

/** Everyone who plays here, and the way to add someone. Each player leads to their dressing room. */
export function Players() {
  const { players } = route.useLoaderData();
  return (
    <main>
      <h1>Players</h1>
      {players.length === 0 ? (
        <p className="note">Nobody plays here yet. Who is first?</p>
      ) : (
        <ul className="players">
          {players.map((player) => (
            <li key={player.id}>
              <Link className="card" to="/players/$player" params={{ player: player.id }}>
                <Avatar avatar={player.avatar} />
                <span className="title">{player.nickname}</span>
                {player.points !== undefined && (
                  <span className="points">
                    {player.points === 1 ? '1 point' : `${player.points} points`}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <NewPlayer />
      <Link to="/" className="door">
        Back to the arcade
      </Link>
    </main>
  );
}

function NewPlayer() {
  const navigate = useNavigate();
  const [nickname, setNickname] = useState('');
  const [adding, setAdding] = useState(false);
  const [trouble, setTrouble] = useState('');

  async function add(event: FormEvent) {
    event.preventDefault();
    setAdding(true);
    setTrouble('');
    try {
      // They start dressed, in something to change, and go straight to their dressing room.
      const added = await addPlayer(nickname.trim(), starter());
      await navigate({ to: '/players/$player', params: { player: added.id } });
    } catch (refusal) {
      setTrouble(refusal instanceof Error ? refusal.message : String(refusal));
      setAdding(false);
    }
  }

  return (
    <form className="new-player" onSubmit={add} aria-labelledby="new-player">
      <h2 id="new-player">New player</h2>
      <label>
        <span>What's your name?</span>
        <input
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          maxLength={LONGEST_NICKNAME}
          autoComplete="off"
          spellCheck={false}
          required
        />
      </label>
      <button type="submit" disabled={adding || nickname.trim() === ''}>
        Begin
      </button>
      {trouble && (
        <p className="trouble" role="alert">
          {trouble}
        </p>
      )}
    </form>
  );
}

/** Shown when the players couldn't be fetched and this device has no copy of them. */
export function PlayersUnreachable() {
  return (
    <main>
      <h1>Players</h1>
      <p className="note">The arcade can't be reached right now.</p>
      <button type="button" onClick={() => location.reload()}>
        Try again
      </button>
      <Link to="/" className="door">
        Back to the arcade
      </Link>
    </main>
  );
}
