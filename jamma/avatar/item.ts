import type { Part } from './rig';
import type { Piece } from './shapes';

/**
 * How one item is drawn. Its id, name and cost are in the list, `items.json`.
 *
 * Everything is drawn where it sits on the character standing at rest. Each drawing belongs
 * to a part of the body and moves with it.
 */
export type Art = {
  /** The color it is drawn in until a player chooses one. Without it, it can't be tinted. */
  color?: string;
  /** Drawn behind the whole character, on its slot's own part: long hair, a cape. */
  back?: string;
  /** Drawn in its slot's turn, on its slot's own part: a shirt's body, a hat. */
  front: string;
  /** What it puts on other parts: a sleeve on each length of an arm, a shoe on each foot. */
  parts?: Partial<Record<Part, Piece>>;
  /**
   * Drawn in place of `front` when the character is seen from behind: a shirt without its
   * buttons, a cap without its peak. Without it the front does for the back as well.
   */
  rear?: string;
  /**
   * The skirt of a dress or a robe: the part that hangs from the hips, which is drawn under
   * the rest of it and swings with the legs. `skirtRear` is the same seen from behind.
   */
  skirt?: string;
  skirtRear?: string;
  /** A bottom that is all skirt, and swings with the legs. */
  sways?: boolean;
  /** Hair that leaves the sides and back of the head bare: a crest. */
  bare?: boolean;
  /** Hair tied behind the head, which a hat doesn't hide: a ponytail sticks out past it. */
  tied?: boolean;
  /** A body smaller than the tallest, as a share of it. The head stays the size it is. */
  build?: number;
  /** A boot whose leg goes on over the trousers. */
  overTrousers?: boolean;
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
