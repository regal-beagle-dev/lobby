import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { players } from '../jamma/playing';
import { held } from '../jamma/store';
import { shelf } from './games';
import { sortOut } from './holding';
import { Shelf, ShelfLoading, ShelfUnreachable } from './Shelf';
import { Unsent } from './Unsent';

// The lobby's pages: the shelf, at /, and what the device is still holding, at /unsent.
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

export const router = createRouter({
  routeTree: rootRoute.addChildren([shelfRoute, unsentRoute]),
});

// Tells the router's hooks and links which pages exist, so a link to a missing one fails the build.
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
