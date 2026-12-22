// One call to conduit, the arcade's API. Everything jamma sends goes through here.
// The address is the contract's: /api/v1/, on the same origin as the games. The browser adds
// the device's cookie by itself, and the Origin header conduit insists on for a write.

const API = '/api/v1';

// A call that hangs would hold up everything queued behind it.
const GIVE_UP_AFTER_MS = 30_000;

export type Method = 'GET' | 'PUT' | 'POST' | 'PATCH' | 'DELETE';

export type Answer = {
  status: number;
  /** The JSON conduit sent back, or null if it sent none. */
  body: unknown;
  /** How many seconds conduit asked us to wait, when it said so. */
  retryAfter?: number;
};

/**
 * Sends one request and gives back conduit's answer, whatever its status.
 * It rejects only when there is no answer at all: no connection, or none in time.
 */
export async function call(method: Method, path: string, body?: unknown): Promise<Answer> {
  const response = await fetch(API + path, {
    method,
    signal: AbortSignal.timeout(GIVE_UP_AFTER_MS),
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });

  const text = await response.text();
  let json: unknown = null;
  try {
    json = text === '' ? null : JSON.parse(text);
  } catch {
    // Not JSON: a proxy's error page, say. The status still tells the caller what happened.
  }

  const retryAfter = Number(response.headers.get('Retry-After'));
  return {
    status: response.status,
    body: json,
    ...(retryAfter > 0 ? { retryAfter } : {}),
  };
}

/** conduit's own sentence for an error: `{"error": "a sentence a person can read"}`. */
export function sentence(answer: Answer): string {
  const { body } = answer;
  if (typeof body === 'object' && body !== null && 'error' in body) {
    if (typeof body.error === 'string') return body.error;
  }
  return `conduit answered ${answer.status}`;
}
