// Progress math. Nothing is ever locked: an item is simply "visited" (finished at least once) or "not yet".
import { isSeen, starsOf } from './state';
import type { Item, ItemKind, Skill } from './types';

export interface Progress { seen: number; total: number; stars: number; maxStars: number; done: boolean }

export function progressOf(items: Item[]): Progress {
  const seen = items.filter((x) => isSeen(x.id)).length;
  return { seen, total: items.length, stars: items.reduce((t, x) => t + starsOf(x.id), 0), maxStars: items.length * 3, done: items.length > 0 && items.filter((x) => !x.optional).every((x) => isSeen(x.id)) };
}
export const skillProgress = (s: Skill) => progressOf(s.items);

/** Per kind (lesson / exercise / quiz / concert) progress inside a skill, in path order. */
export function byKind(s: Skill): { kind: ItemKind; items: Item[]; progress: Progress }[] {
  const order: ItemKind[] = ['lesson', 'exercise', 'quiz', 'concert'];
  return order.map((kind) => ({ kind, items: s.items.filter((x) => x.kind === kind) }))
    .filter((g) => g.items.length).map((g) => ({ ...g, progress: progressOf(g.items) }));
}

/** First item not visited yet (a suggestion only, never a gate). */
export const firstUnseen = (items: Item[]) => items.find((x) => !x.optional && !isSeen(x.id));
export const firstUnfinishedSkill = (skills: Skill[]) => skills.find((s) => !skillProgress(s).done);

export const KIND_LABEL: Record<ItemKind, string> = { lesson: 'Lesson', exercise: 'Practice', quiz: 'Quiz', concert: 'Concert' };
export const KIND_ICON: Record<ItemKind, string> = { lesson: '📖', exercise: '🎯', quiz: '❓', concert: '🎭' };
