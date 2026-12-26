// Adding a player and dressing one: the two things the lobby's player pages tell conduit.
//
// The contract: `POST /players` adds a player, with the browser's time zone, and
// `PATCH /players/<player>` with `avatar` replaces everything they wear. Anyone at home can
// do both.

import { sentence } from '../jamma/api';
import { callAsDevice } from '../jamma/device';
import type { Held } from '../jamma/held';
import { knownPlayers, type Player, rememberPlayers } from '../jamma/store';
import type { Avatar } from './outfit';

const UNREACHABLE = "The arcade can't be reached right now.";

/**
 * Everyone in the group: conduit's list, or this device's copy when conduit can't be reached.
 * It rejects only when there is neither, which a page says rather than show nobody.
 */
export async function everyone(): Promise<Player[]> {
  const answer = await callAsDevice('GET', '/players').catch(() => undefined);
  const list = (answer?.body as { players?: unknown } | null | undefined)?.players;
  if (answer?.status === 200 && Array.isArray(list)) {
    await rememberPlayers(list as Player[]).catch(() => {});
    return list as Player[];
  }
  const copy = await knownPlayers().catch(() => undefined);
  if (!copy) throw new Error(UNREACHABLE);
  return copy;
}

/** Adds a player. It rejects with a sentence to show: conduit's own, when conduit answered. */
export function addPlayer(nickname: string, avatar: Avatar): Promise<Player> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return told('POST', '/players', 201, { nickname, avatar, ...(timeZone ? { timeZone } : {}) });
}

/** Changes what a player wears, all of it at once. It rejects the way `addPlayer` does. */
export function dress(player: string, avatar: Avatar): Promise<Player> {
  return told('PATCH', `/players/${player}`, 200, { avatar });
}

async function told(
  method: 'POST' | 'PATCH',
  path: string,
  expected: number,
  body: unknown,
): Promise<Player> {
  const answer = await callAsDevice(method, path, body).catch(() => {
    throw new Error(UNREACHABLE);
  });
  if (answer.status !== expected) throw new Error(sentence(answer));
  const player = answer.body as Player;
  await noted(player).catch(() => {});
  return player;
}

// The device's own copy is what a game's menu draws from when conduit is slow or away, so a
// new look or a new player is there the next time a game opens.
async function noted(player: Player): Promise<void> {
  const known = (await knownPlayers()) ?? [];
  const at = known.findIndex((each) => each.id === player.id);
  await rememberPlayers(
    at < 0 ? [...known, player] : known.map((each) => (each.id === player.id ? player : each)),
  );
}

/**
 * Buys an item with a player's points, at the cost the list gives it. The contract:
 * `PUT /players/<player>/items/<item>` with `cost`, safe to repeat, and never undone. It
 * rejects with a sentence to show, such as how many points the player has.
 */
export async function buy(player: string, item: string, cost: number): Promise<Held> {
  const answer = await callAsDevice('PUT', `/players/${player}/items/${item}`, { cost }).catch(
    () => {
      throw new Error(UNREACHABLE);
    },
  );
  if (answer.status !== 200) throw new Error(sentence(answer));
  return answer.body as Held;
}
