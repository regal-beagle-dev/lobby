// Ids the device makes for itself, so it can keep recording with no connection.
// The contract: a prefix that names what the id points at, an underscore, then 24 random
// letters and digits from a secure source. `plr_` and the others the API makes aren't here.

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const LENGTH = 24;

// A byte counts 0 to 255, and 248 is the largest multiple of 62 below that. Bytes from 248
// up are thrown away: keeping them would make the first eight characters a little likelier.
const FAIR_BELOW = 248;

export type IdPrefix = 'dev' | 'ses' | 'run' | 'evt' | 'sav';
export type Id<Prefix extends IdPrefix = IdPrefix> = `${Prefix}_${string}`;

export function newId<Prefix extends IdPrefix>(prefix: Prefix): Id<Prefix> {
  let random = '';
  while (random.length < LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(LENGTH))) {
      if (byte < FAIR_BELOW && random.length < LENGTH) {
        random += ALPHABET.charAt(byte % ALPHABET.length);
      }
    }
  }
  return `${prefix}_${random}`;
}
