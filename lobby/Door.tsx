import { type FormEvent, useState } from 'react';
import { whose } from './adjusting';

/** Who opened a door, and the PIN they opened it with. It is kept only while the page is. */
export type GrownUp = { pin: string; name: string };

/** Asks for a PIN, and opens for one that is a grown-up's. */
export function Door({ onOpen }: { onOpen: (by: GrownUp) => void }) {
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
