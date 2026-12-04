// Checks the real content files in content/: they parse, ids are unique, nothing from the old app was lost, and every skill is complete.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mergeParsed } from './content';
import { parseContent } from './dsl';

const files = readFileSync('content/index.txt', 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const merged = mergeParsed(files.map((file) => ({ file, ...parseContent(readFileSync(`content/${file}`, 'utf8')) })));
const items = merged.skills.flatMap((s) => s.items);

// ids that existed before the skills restructuring: player progress is saved under them
const LEGACY = ['l1', 'l2', ...Array.from({ length: 10 }, (_, i) => `e${i + 1}`), ...Array.from({ length: 7 }, (_, i) => `c${i + 1}`)];

describe('content files', () => {
  it('parse without errors', () => expect(merged.errors).toEqual([]));
  it('keep every legacy id (saved stars stay valid)', () => expect(LEGACY.filter((id) => !items.some((x) => x.id === id))).toEqual([]));
  it('have unique ids', () => expect(new Set(items.map((x) => x.id)).size).toBe(items.length));
  it('have at least 8 skills', () => expect(merged.skills.length).toBeGreaterThanOrEqual(8));
  for (const s of merged.skills) {
    it(`skill ${s.id} has lesson, exercises, a quiz and concerts in that order`, () => {
      const kinds = s.items.map((x) => x.kind);
      expect(kinds).toContain('lesson'); expect(kinds).toContain('quiz'); expect(kinds).toContain('concert');
      expect(kinds.filter((k) => k === 'exercise').length).toBeGreaterThanOrEqual(3);
      expect(kinds.filter((k) => k === 'quiz')).toHaveLength(1);
      const order = ['lesson', 'exercise', 'quiz', 'concert'];
      expect(kinds.map((k) => order.indexOf(k))).toEqual([...kinds.map((k) => order.indexOf(k))].sort((a, b) => a - b));
      expect(s.blurb.length).toBeGreaterThan(5);
    });
  }

  // A concert may only use what the player has already learned: lengths and pitches.
  it('concerts before the Rhythm skill use quarter notes only (long notes are played as a quarter note plus rests)', () => {
    const upto = merged.skills.findIndex((s) => s.id === 's5');
    expect(upto).toBeGreaterThan(0);
    for (const s of merged.skills.slice(0, upto)) for (const x of s.items) if (x.kind === 'concert') {
      for (const [m, d] of x.notes) if (m !== null) expect(d, `${x.id} (${s.id}) has a note of ${d} beats`).toBe(1); else expect(Number.isInteger(d), `${x.id} rest ${d}`).toBe(true);
    }
  });
  it('later concerts only use lengths taught in the Rhythm skill (eighth, quarter, dotted quarter, half, dotted half, whole)', () => {
    const upto = merged.skills.findIndex((s) => s.id === 's5'), ok = [0.5, 1, 1.5, 2, 3, 4];
    for (const s of merged.skills.slice(upto)) for (const x of s.items) if (x.kind === 'concert')
      for (const [m, d] of x.notes) if (m !== null) expect(ok, `${x.id} has a note of ${d} beats`).toContain(d);
  });
  it('concerts only use pitches that lessons or exercises of this or an earlier skill have already shown', () => {
    const taught = new Set<number>();
    for (const s of merged.skills) {
      for (const x of s.items) if (x.kind !== 'concert') for (const st of x.steps) {
        if (st.type === 'info' && st.show) st.show.forEach((m) => taught.add(m));
        if ('notes' in st) st.notes.forEach((m) => taught.add(m));
        if ('pool' in st) st.pool.forEach((m) => taught.add(m));
      }
      for (const x of s.items) if (x.kind === 'concert') {
        const missing = [...new Set(x.notes.map(([m]) => m).filter((m): m is number => m !== null && !taught.has(m)))];
        expect(missing, `${x.id} (${s.id}) uses notes not taught yet`).toEqual([]);
      }
    }
  });
});
