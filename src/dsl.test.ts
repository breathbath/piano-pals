import { describe, expect, it } from 'vitest';
import { parseContent, parseNote, parseNoteList } from './dsl';
import type { Concert, Guided } from './types';

describe('notes', () => {
  it('parses names, sharps, flats', () => {
    expect(parseNote('C4')).toBe(60);
    expect(parseNote('F#4')).toBe(66);
    expect(parseNote('Bb3')).toBe(58);
    expect(parseNote('H4')).toBeNull();
  });
  it('parses lengths, rests and bar lines', () => {
    expect(parseNoteList('C4 E4/2 R/.5 | D4/1.5')).toEqual([[60, 1], [64, 2], [null, 0.5], [62, 1.5]]);
  });
  it('rejects unknown notes', () => { expect(() => parseNoteList('C4 Q9x')).toThrow(/unknown note/); });
});

const SRC = `
unit s1 "1 · Middle C" blurb="Find C"
lesson l1 "Lesson 1: Meet C"
  info "Hi <b>C</b>" show="C4" hand="right C4"
  play "Go" notes="C4 D4" fingers="1 2"
  chord "Together" notes="C4 E4 G4" hand="right C4"
  quiz "Name it" pool="C4 D4" count=3
  read "Read it" pool="C4 D4" count=2
  ear "Echo" pool="C4 D4 E4" len=3 count=2
exercise e1 "Drill"
  play "x" notes="C4"
quiz q1 "Test"
  quiz "x" pool="C4"
concert c1 "Song" bpm=100
  notes C4 D4 | E4/2
  fingers 1 2 3
unit s2 "2 · Next"
exercise e2 "Other"
  play "x" notes="D4"
`;

describe('parseContent', () => {
  const r = parseContent(SRC);
  it('has no errors for valid content', () => expect(r.errors).toEqual([]));
  it('groups blocks into skills in file order', () => {
    expect(r.skills.map((s) => [s.id, s.items.map((x) => x.id)])).toEqual([['s1', ['l1', 'e1', 'q1', 'c1']], ['s2', ['e2']]]);
    expect(r.skills[0].blurb).toBe('Find C');
  });
  it('reads every step type', () => {
    const l = r.skills[0].items[0] as Guided;
    expect(l.steps.map((s) => s.type)).toEqual(['info', 'play', 'chord', 'quiz', 'read', 'ear']);
    expect(l.steps[5]).toMatchObject({ len: 3, count: 2 });
  });
  it('knows the block kind and unit of each item', () => {
    expect(r.skills[0].items.map((x) => x.kind)).toEqual(['lesson', 'exercise', 'quiz', 'concert']);
    expect(r.skills[0].items[3].unit?.id).toBe('s1');
  });
  it('reads concerts', () => {
    const c = r.skills[0].items[3] as Concert;
    expect(c.bpm).toBe(100); expect(c.notes).toHaveLength(3); expect(c.fingers).toEqual([1, 2, 3]);
  });
  it('reports errors with line numbers', () => {
    const bad = parseContent('exercise e1 "x"\n  play "x" notes="C4 Z9"\nexercise e2 "y"\n  play "p" notes="C4 D4" fingers="1"\n');
    expect(bad.errors.some((e) => e.startsWith('line 2:'))).toBe(true);
    expect(bad.errors.some((e) => e.includes('fingers has 1 values but notes has 2'))).toBe(true);
    expect(bad.errors.some((e) => e.includes('has no steps'))).toBe(true);
  });
  it('flags a concert whose fingers do not match the notes', () => {
    const bad = parseContent('concert c1 "x"\n  notes C4 D4\n  fingers 1\n');
    expect(bad.errors.join()).toMatch(/fingers has 1 values but there are 2 notes/);
  });
});
