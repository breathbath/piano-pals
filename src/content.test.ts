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
});
