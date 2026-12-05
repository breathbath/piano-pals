// Navigation hooks. Views call these instead of importing each other (avoids circular imports); main.ts wires them up.
import type { Item } from './types';

export const nav = {
  home: (): void => {},
  openSkill: (_id: string): void => {},
  /** start a lesson / exercise / quiz / concert */
  run: (_item: Item): void => {},
  /** open the item after `item` inside its skill (or the skill page when it was the last one) */
  next: (_item: Item, _skipBonus?: boolean): void => {},
  hasNext: (_item: Item): boolean => true,
  renderHome: (): void => {},
};
