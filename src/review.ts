// Spaced review: build a short "warm-up" from things the player has already finished, stalest first.
// Pure logic (no DOM), so it can be tested. The warm-up is a normal guided exercise made of a few questions copied from earlier items.
import type { Guided, Item, Skill, Step } from './types';

export interface ReviewPlan { def: Guided; from: Guided[] }
export interface ReviewInput {
  skills: Skill[];
  seen: (id: string) => boolean;
  doneAt: Record<string, number>; // last time each item was finished (ms); missing = long ago
  now: number;
  onlySkill?: string;             // review just this skill (the "before you start" shortcut)
  maxItems?: number;
}

const QUESTION = new Set<Step['type']>(['quiz', 'read', 'ear', 'finger', 'octave', 'near']);
const isGuided = (x: Item): x is Guided => x.kind !== 'concert';

/** Up to 2 short steps from an item: questions with fewer repeats, or (if it has none) its first short play step. */
export function sampleSteps(item: Guided): Step[] {
  const q = item.steps.filter((s) => QUESTION.has(s.type)).slice(0, 2).map((s): Step => {
    if (s.type === 'ear') return { ...s, count: Math.min(s.count, 2) };
    if (s.type === 'quiz' || s.type === 'read' || s.type === 'finger' || s.type === 'octave' || s.type === 'near') return { ...s, count: Math.min(s.count, 3) };
    return s;
  });
  if (q.length) return q;
  const p = item.steps.find((s) => s.type === 'play' && s.notes.length <= 8);
  return p ? [p] : [];
}

export function buildReview(inp: ReviewInput): ReviewPlan | null {
  const max = inp.maxItems ?? 3, picks: { item: Guided; age: number }[] = [];
  for (const sk of inp.skills) {
    if (inp.onlySkill && sk.id !== inp.onlySkill) continue;
    // everything is open, so a player may have tried a practice item without its lesson: don't quiz on a skill that was never taught
    const lesson = sk.items.find((x) => x.kind === 'lesson'); if (lesson && !inp.seen(lesson.id)) continue;
    // per skill: its stalest finished item that has something to ask
    let best: { item: Guided; age: number } | null = null;
    for (const x of sk.items) {
      if (!isGuided(x) || !inp.seen(x.id) || !sampleSteps(x).length) continue;
      const age = inp.now - (inp.doneAt[x.id] ?? 0);
      if (!best || age > best.age) best = { item: x, age };
    }
    if (best) picks.push(best);
  }
  if (!picks.length) return null;
  picks.sort((a, b) => b.age - a.age);
  const from = picks.slice(0, inp.onlySkill ? 2 : max).map((p) => p.item);
  if (inp.onlySkill) { // one skill: its two stalest items
    const sk = inp.skills.find((s) => s.id === inp.onlySkill)!;
    const more = sk.items.filter((x): x is Guided => isGuided(x) && inp.seen(x.id) && !from.includes(x) && sampleSteps(x).length > 0)
      .sort((a, b) => (inp.doneAt[a.id] ?? 0) - (inp.doneAt[b.id] ?? 0));
    if (from.length < 2 && more[0]) from.push(more[0]);
  }
  const steps = from.flatMap(sampleSteps);
  return { from, def: { kind: 'exercise', id: 'warmup', title: 'Warm-up', unit: null, steps, reviewOf: from.map((x) => x.id) } };
}

/** Whole days since the last finished item (null = never played). */
export function daysAway(lastPlay: number, now: number): number | null {
  return lastPlay ? Math.floor((now - lastPlay) / 86400000) : null;
}

/** The lesson that teaches an item's skill (a link target for "read it again"), or the item itself. */
export function lessonFor(skills: Skill[], item: Item): Item {
  const sk = skills.find((s) => s.items.includes(item));
  return sk?.items.find((x) => x.kind === 'lesson') ?? item;
}
