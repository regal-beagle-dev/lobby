// Joining: how a device gets the cookie that says which device it is.
// The contract: `PUT /devices/<device>` adds the device to the group, or joins it again, and
// hands back a cookie that lasts 30 days. When it has run out, a call answers 401 with the
// sentence below, and the device joins again with the same id and tries once more.

import { type Answer, call, type Method, sentence } from './api';
import { device, rememberJoined } from './store';

const NOT_JOINED = "This device hasn't joined the arcade";

/** Joins, or joins again. It rejects if conduit can't be reached or won't have the device. */
export async function join(): Promise<void> {
  const { id } = await device();
  const answer = await call('PUT', `/devices/${id}`);
  if (answer.status !== 204) {
    throw new Error(`This device couldn't join the arcade: ${sentence(answer)}`);
  }
  await rememberJoined();
}

/**
 * A call made as this device. It joins first if the device never has, and joins again when
 * conduit says the cookie has run out.
 *
 * A failed join rejects. It is never handed back as the answer to the call itself, because
 * the caller would take it for conduit's verdict on what was being sent.
 */
export async function callAsDevice(method: Method, path: string, body?: unknown): Promise<Answer> {
  if (!(await device()).joined) await join();

  const answer = await call(method, path, body);
  if (answer.status !== 401 || sentence(answer) !== NOT_JOINED) return answer;

  await join();
  return call(method, path, body);
}
