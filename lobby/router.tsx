import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { Shelf } from './Shelf';

// The lobby's pages. There is one so far: the shelf, at /.
const rootRoute = createRootRoute();

const shelfRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: Shelf,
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
