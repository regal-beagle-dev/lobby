import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { heldBy } from '../jamma/held';
import { players } from '../jamma/playing';
import { changed } from '../jamma/settings';
import { held } from '../jamma/store';
import { DressingRoom } from './DressingRoom';
import { GrownUps } from './GrownUps';
import { shelf } from './games';
import { sortOut } from './holding';
import { Players, PlayersUnreachable } from './Players';
import { everyone } from './roster';
import { Shelf, ShelfLoading, ShelfUnreachable } from './Shelf';
import { Unsent } from './Unsent';

// The lobby's pages: the shelf, at /, the players and their dressing rooms, at /players,
// what a grown-up adjusts, at /grown-ups, and what the device is still holding, at /unsent.
// The image's nginx has to know each page's address too: see nginx/default.conf.
const rootRoute = createRootRoute();

// A device whose store can't be read is holding nothing that anyone could show.
const heldHere = () => held().catch(() => []);

const shelfRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  loader: async () => ({ games: await shelf(), unsent: sortOut(await heldHere()) }),
  // Coming back from /unsent, what is held may have changed.
  staleTime: 0,
  component: Shelf,
  pendingComponent: ShelfLoading,
  errorComponent: ShelfUnreachable,
});

const unsentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/unsent',
  // This page matters most when the arcade can't be reached, so nothing here waits on it
  // for long or fails without it: the players come from the device's copy, and a game
  // whose title can't be fetched goes by its folder's name.
  loader: async () => {
    const [writes, who, games] = await Promise.all([
      heldHere(),
      players().catch(() => []),
      shelf().catch(() => []),
    ]);
    return { writes, players: who, titles: new Map(games.map((game) => [game.name, game.title])) };
  },
  staleTime: 0,
  component: Unsent,
});

const playersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/players',
  loader: async () => ({ players: await everyone() }),
  // Coming back from a dressing room, someone looks different.
  staleTime: 0,
  component: Players,
  errorComponent: PlayersUnreachable,
});

const dressingRoomRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/players/$player',
  // What they have won decides what is unlocked, the games say where the rest is won, and
  // a grown-up may have changed what something costs. None of them holds the room up for
  // long or fails it: without them everything earned is locked, at the cost it shipped with.
  loader: async ({ params }) => {
    const player = (await everyone()).find((each) => each.id === params.player) ?? null;
    const [has, games, adjusted] = await Promise.all([
      player ? heldBy(player.id) : undefined,
      shelf().catch(() => []),
      changed(),
    ]);
    return { player, held: has, games, adjusted };
  },
  staleTime: 0,
  component: DressingRoom,
  errorComponent: PlayersUnreachable,
});

const grownUpsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/grown-ups',
  // The games say what can be adjusted in them, and a setting can be for one player. A
  // game that can't be asked has nothing to adjust, and with no players it is for everyone.
  loader: async () => {
    const [games, who] = await Promise.all([shelf().catch(() => []), everyone().catch(() => [])]);
    return { games, players: who };
  },
  staleTime: 0,
  component: GrownUps,
});

export const router = createRouter({
  routeTree: rootRoute.addChildren([
    shelfRoute,
    playersRoute,
    dressingRoomRoute,
    grownUpsRoute,
    unsentRoute,
  ]),
});

// Tells the router's hooks and links which pages exist, so a link to a missing one fails the build.
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
