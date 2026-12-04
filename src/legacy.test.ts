// "Nothing got lost": parse the ORIGINAL content files (git commit d8ebd06, before the skills restructuring) with the ORIGINAL parser
// and check that every lesson, exercise and concert still exists, unchanged, in the new content. Skipped when that commit is not available.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mergeParsed } from './content';
import { parseContent } from './dsl';

const OLD = 'd8ebd06';
const show = (path: string) => execSync(`git show ${OLD}:${path}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

let oldParse: ((t: string) => { lessons: any[]; exercises: any[]; songs: any[]; errors: string[] }) | null = null;
try {
  const mod: { exports: any } = { exports: {} };
  new Function('module', show('dsl.js'))(mod);
  oldParse = mod.exports.parseContent;
} catch { /* old commit not reachable (e.g. shallow clone) */ }

const files = readFileSync('content/index.txt', 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const items = mergeParsed(files.map((file) => ({ file, ...parseContent(readFileSync(`content/${file}`, 'utf8')) }))).skills.flatMap((s) => s.items);
const byId = new Map(items.map((x) => [x.id, x]));
const plain = (v: unknown) => JSON.parse(JSON.stringify(v));

describe.skipIf(!oldParse)('old content is fully kept', () => {
  const old = oldParse ? ['lessons.txt', 'exercises.txt', 'concerts.txt'].map((f) => oldParse!(show(`content/${f}`))) : [];
  const steps = old.flatMap((o) => [...o.lessons, ...o.exercises]);
  const songs = old.flatMap((o) => o.songs);

  it('the old files had no errors', () => expect(old.flatMap((o) => o.errors)).toEqual([]));
  for (const x of steps) {
    it(`${x.kind} ${x.id} "${x.title}": same steps`, () => {
      const n = byId.get(x.id) as any;
      expect(n, `${x.id} missing`).toBeTruthy();
      expect(n.kind).toBe(x.kind);
      expect(n.title).toBe(x.title);
      expect(plain(n.steps)).toEqual(plain(x.steps));
    });
  }
  for (const x of songs) {
    it(`concert ${x.id} "${x.title}": same tune, tempo, fingers`, () => {
      const n = byId.get(x.id) as any;
      expect(n, `${x.id} missing`).toBeTruthy();
      expect(n.kind).toBe('concert');
      expect(n.title).toBe(x.title);
      // lengths were simplified on purpose where they had not been taught yet, so compare the tune (the pitches in order), tempo and fingering
      const tune = (v: [number | null, number][]) => v.filter(([m]) => m !== null).map(([m]) => m);
      expect(tune(n.notes)).toEqual(tune(x.notes));
      expect(plain({ bpm: n.bpm, hand: n.hand, fingers: n.fingers })).toEqual(plain({ bpm: x.bpm, hand: x.hand, fingers: x.fingers }));
    });
  }
});
