// What things cost and which are hidden, as settings a grown-up can change.
//
// The contract: the lobby's list holds each item's cost as it shipped. `cost.<item>`, among
// the arcade's own settings, is a grown-up's cost for it, from 0 to 10000, and 0 makes it
// free for everyone. Only an item that shipped with a cost has one to change: a free item,
// and one that can only be won or given, stay as they are.
//
// The list also says which items ship hidden, and `hidden.<item>` is a grown-up's say on
// it: `yes` keeps the item out of the dressing room and `no` shows it. Any item that isn't
// free from the start can be hidden. A player who has one still sees it.

import type { Item } from '../jamma/avatar/item';
import { items } from '../jamma/avatar/items';
import { fits, type Setting, type Values } from '../jamma/settings';

const MOST = 10_000;

/** The setting for what an item costs, if it has a cost to change. */
export function costOf(item: Item): Setting | undefined {
  if (typeof item.cost !== 'number' || item.cost <= 0) return undefined;
  return { key: `cost.${item.id}`, name: item.name, min: 0, max: MOST, default: item.cost };
}

/** Every item with a cost, and the setting that changes it, in the list's order. */
export const COSTS: readonly { item: Item; setting: Setting }[] = items.flatMap((item) => {
  const setting = costOf(item);
  return setting ? [{ item, setting }] : [];
});

/** The setting that hides an item or shows it, if it is one that can be hidden. */
export function hidingOf(item: Item): Setting | undefined {
  if (item.cost === 0) return undefined;
  return {
    key: `hidden.${item.id}`,
    name: item.name,
    choices: ['yes', 'no'],
    default: item.hidden ? 'yes' : 'no',
  };
}

/** Every item that can be hidden, and the setting that hides it, in the list's order. */
export const HIDING: readonly { item: Item; setting: Setting }[] = items.flatMap((item) => {
  const setting = hidingOf(item);
  return setting ? [{ item, setting }] : [];
});

/** Whether the dressing room keeps an item out of sight: as a grown-up said, or as it shipped. */
export function isHidden(item: Item, changed: Values): boolean {
  const setting = hidingOf(item);
  if (!setting) return false;
  const chosen = changed[setting.key];
  return (fits(setting, chosen) ? chosen : setting.default) === 'yes';
}

/** An item at the cost a grown-up gave it, if they gave it one that fits. */
export function priced(item: Item, changed: Values): Item {
  const setting = costOf(item);
  const chosen = setting ? changed[setting.key] : undefined;
  return setting && fits(setting, chosen) ? { ...item, cost: chosen as number } : item;
}
