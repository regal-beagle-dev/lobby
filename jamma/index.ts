/**
 * jamma: the one script every game loads, from `/jamma.js`.
 *
 * A game imports it the way the contract shows, and plays on if the import fails:
 *
 *     const { jamma } = await import('/jamma.js').catch(() => ({}));
 *
 * It has no calls yet. They arrive stage by stage, each one after `docs/api.md` in the
 * arcade repository describes it.
 */
export const jamma = {};
