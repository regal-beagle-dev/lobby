// For the browser tests only. Built to /test-hooks.js beside the site, never into the image.
//
// These let a test look inside the device's store, and put a write straight into the outbox
// where no call of jamma's makes that kind yet. They only read and write the store: sending
// is left to the jamma the page itself loaded, which is what ships.

export { device, held, playing, queue } from '../jamma/store';
