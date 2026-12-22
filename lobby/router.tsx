import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { shelf } from './games';
import { Shelf, ShelfLoading, ShelfUnreachable } from './Shelf';

// The lobby's pages. There is one so far: the shelf, at /.
const rootRoute = createRootRoute();

const shelfRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  loader: shelf,
  component: Shelf,
  pendingComponent: ShelfLoading,
  errorComponent: ShelfUnreachable,
});

export const router = createRouter({
  routeTree: rootRoute.addChildren([shelfRoute]),
});

// Tells the router's hooks and links which pages exist, so a link to a missing one fails the build.
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
