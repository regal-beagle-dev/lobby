// For the browser tests only. Built to /test-hooks.js beside the site, never into the image.
//
// Until a later stage gives jamma calls that make writes, a test has no way to put one in
// the outbox. These reach into the device's store directly. They only read and write the
// store: sending is left to the jamma the page itself loaded, which is what ships.

export { device, held, queue } from '../jamma/store';
