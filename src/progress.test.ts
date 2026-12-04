import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Item } from './types';

// state.ts reads localStorage and music.ts reads innerWidth when imported: provide them first.
const store: Record<string, string> = {};
vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } });
vi.stubGlobal('innerWidth', 1200);

const it_ = (id: string, kind: Item['kind']) => ({ id, kind, title: id, unit: null, steps: [], notes: [], bpm: 90 }) as unknown as Item;

describe('progress', () => {
  let st: typeof import('./state'), pr: typeof import('./progress');
  beforeAll(async () => { st = await import('./state'); pr = await import('./progress'); });

  it('nothing is visited at first, nothing is locked', () => {
    const items = [it_('a', 'lesson'), it_('b', 'exercise'), it_('c', 'quiz')];
    expect(pr.progressOf(items)).toMatchObject({ seen: 0, total: 3, done: false });
    expect(pr.firstUnseen(items)?.id).toBe('a');
  });
  it('a finished item counts as visited even with zero stars, and keeps the best stars', () => {
    st.recordResult('x', 0); expect(st.isSeen('x')).toBe(true);
    st.recordResult('y', 3); st.recordResult('y', 1); expect(st.starsOf('y')).toBe(3);
  });
  it('old saves with only stars still count as visited', () => {
    st.state.stars['old'] = 2; expect(st.isSeen('old')).toBe(true);
  });
  it('any item can be visited out of order', () => {
    const items = [it_('p', 'lesson'), it_('q', 'quiz')];
    st.recordResult('q', 2);
    expect(pr.progressOf(items).seen).toBe(1); expect(pr.firstUnseen(items)?.id).toBe('p');
  });
});
