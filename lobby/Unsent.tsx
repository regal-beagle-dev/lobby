import { getRouteApi, Link } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { sendNow } from '../jamma/outbox';
import { device, giveRunTo, held, type Player, type Write } from '../jamma/store';
import { asFile, type NobodysRun, sortOut } from './holding';

const route = getRouteApi('/unsent');

// Other pages send from the same store, and the outbox works on by itself. Looking again
// every couple of seconds keeps this page true without anyone reloading it.
const LOOK_AGAIN_EVERY_MS = 2_000;

/** What this device is still holding: whose game was it, what is waiting, and the way out. */
export function Unsent() {
  const loaded = route.useLoaderData();
  const [writes, setWrites] = useState<Write[]>(loaded.writes);
  const lookAgain = useCallback(() => held().then(setWrites, () => {}), []);

  useEffect(() => {
    const timer = setInterval(lookAgain, LOOK_AGAIN_EVERY_MS);
    return () => clearInterval(timer);
  }, [lookAgain]);

  const { nobodys, waiting, refused } = sortOut(writes);
  const titleOf = (game: string) => loaded.titles.get(game) ?? game;

  return (
    <main>
      <h1>Still on this device</h1>

      {writes.length === 0 && (
        <p className="note">Nothing is waiting. Everything played here has reached the arcade.</p>
      )}

      {nobodys.length > 0 && (
        <section aria-labelledby="whose">
          <h2 id="whose">Whose game was it?</h2>
          <p className="note">
            {nobodys.length === 1 ? 'A game was' : 'Some games were'} played here without anyone
            picking themselves first.
          </p>
          <ul className="held">
            {nobodys.map((run) => (
              <li key={run.run}>
                <Whose
                  run={run}
                  title={titleOf(run.game)}
                  players={loaded.players}
                  onGiven={lookAgain}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {waiting > 0 && (
        <section aria-labelledby="waiting">
          <h2 id="waiting">Waiting to be sent</h2>
          <p className="note">
            {waiting === 1 ? '1 thing is' : `${waiting} things are`} waiting for the arcade. They go
            by themselves when it can be reached.
          </p>
          <button type="button" onClick={sendNow}>
            Try now
          </button>
        </section>
      )}

      {refused.length > 0 && (
        <section aria-labelledby="refused">
          <h2 id="refused">The arcade wouldn't take these</h2>
          <p className="note">They stay on this device. Show a grown-up, or download them below.</p>
          <ul className="held">
            {refused.map((write) => (
              <li key={write.n}>
                <strong>{write.what}</strong>
                <span className="reason">{write.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {writes.length > 0 && (
        <section aria-labelledby="keep">
          <h2 id="keep">Keep a copy</h2>
          <p className="note">
            Everything listed here, as a file. For a computer that can't reach the arcade again.
          </p>
          <button type="button" className="quiet" onClick={() => download(writes)}>
            Download
          </button>
        </section>
      )}

      <Link to="/" className="back">
        Back to the arcade
      </Link>
    </main>
  );
}

type WhoseProps = {
  run: NobodysRun;
  title: string;
  players: Player[];
  onGiven: () => void;
};

// Results are kept for good, and a run given to the wrong player can't be taken back. So a
// name is picked first, and then confirmed.
function Whose({ run, title, players, onGiven }: WhoseProps) {
  const [chosen, setChosen] = useState<Player>();

  async function give(player: Player) {
    await giveRunTo(run.run as `run_${string}`, player.id).catch(() => false);
    sendNow();
    onGiven();
  }

  return (
    <>
      <strong>{title}</strong>
      <span className="when">
        {played(run.startedAt)}
        {run.outcome ? `, ${run.outcome}` : ''}
      </span>
      {players.length === 0 ? (
        <span className="reason">
          There are no players yet. <Link to="/players">Add the first one</Link>, then come back.
        </span>
      ) : chosen ? (
        <div className="choices">
          <button type="button" onClick={() => give(chosen)}>
            Yes, it was {chosen.nickname}
          </button>
          <button type="button" className="quiet" onClick={() => setChosen(undefined)}>
            Someone else
          </button>
        </div>
      ) : (
        <div className="choices">
          {players.map((player) => (
            <button
              type="button"
              className="quiet"
              key={player.id}
              onClick={() => setChosen(player)}
            >
              {player.nickname}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

const played = (startedAt: string) =>
  new Date(startedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

async function download(writes: Write[]) {
  const { name, text } = asFile((await device()).id, writes);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}
