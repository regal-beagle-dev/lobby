/**
 * How one item is drawn. Its id, name and cost are in the list, `items.json`.
 */
export type Art = {
  /** The color it is drawn in until a player chooses one. Without it, it can't be tinted. */
  color?: string;
  /** Drawn behind the whole character: long hair, a cape. */
  back?: string;
  /** Drawn in its slot's turn. */
  front: string;
  /** Drawn over the bottoms, and under the top: the leg of a tall boot. */
  over?: string;
  /** A hat that hides the hair above its brim. */
  coversHair?: boolean;
  /** How far down the canvas its brim sits, for a hat that sits higher than most. */
  brim?: number;
};

/**
 * One thing an avatar wears or holds.
 *
 * The contract: an item's id is its slot and a name, such as `head.wizard-hat`, and is never
 * renamed or given to a different item, because players keep what they wear and win.
 */
export type Item = Art & {
  id: string;
  /** What a player sees it called. */
  name: string;
  /** In points. 0 is free to everyone, and null can't be bought: only won or given. */
  cost: number | null;
  /** It ships out of sight, until a grown-up shows it. */
  hidden?: boolean;
};
