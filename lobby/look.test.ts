import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const sheet = readFileSync(new URL('./lobby.css', import.meta.url), 'utf8');

// What a rule sets, as lines, for the first rule whose selector is this.
function rule(selector: string): string[] {
  const from = sheet.indexOf(`${selector} {`);
  if (from < 0) throw new Error(`lobby.css has no rule for ${selector}`);
  const body = sheet.slice(sheet.indexOf('{', from) + 1, sheet.indexOf('}', from));
  return body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('/*'));
}

test('dark by the device’s setting and dark by the switch are the same dark', () => {
  const byDevice = rule(':root:not([data-look="light"])');
  const bySwitch = rule(':root[data-look="dark"]');

  expect(byDevice.length).toBeGreaterThan(5);
  expect(bySwitch).toEqual(byDevice);
});

test('light and dark set the same things, so neither leaves one of the other’s colors behind', () => {
  const names = (lines: string[]) => lines.map((line) => line.slice(0, line.indexOf(':'))).sort();

  expect(names(rule(':root[data-look="dark"]'))).toEqual(names(rule(':root')));
});
