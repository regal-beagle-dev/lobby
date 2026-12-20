import { expect, test } from 'vitest';
import * as jammaModule from './index';

test('the module exports jamma, the one name a game imports', () => {
  expect(Object.keys(jammaModule)).toEqual(['jamma']);
  expect(typeof jammaModule.jamma).toBe('object');
});
