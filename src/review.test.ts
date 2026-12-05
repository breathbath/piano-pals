import { describe, expect, it } from 'vitest';
import { parseContent } from './dsl';
import { buildReview, daysAway, sampleSteps } from './review';

const { skills } = parseContent(`
unit a "1 · A" blurb="x"
lesson la "Lesson A"
  quiz "q" pool="C4 D4" count=8
exercise ea "Ex A"
  play "p" notes="C4 D4"
unit b "2 · B" blurb="y"
lesson lb "Lesson B"
  info "only info"
exercise eb "Ex B"
  ear "e" pool="C4 D4 E4" len=3 count=4
  finger "f" hand="right C4" count=10
unit c "3 · C" blurb="z"
exercise ec "Ex C"
  quiz "q" pool="C4 D4" count=6
`);
const all = (_: string) => true;
const DAY = 86400000, now = 100 * DAY;

describe('warm-up', () => {
  it('copies short question steps', () => {
    const eb = skills[1].items[1] as any;
    expect(sampleSteps(eb).map((s: any) => [s.type, s.count])).toEqual([['ear', 2], ['finger', 3]]);
    expect(sampleSteps(skills[0].items[1] as any)[0].type).toBe('play'); // no questions: a short play step
    expect(sampleSteps(skills[1].items[0] as any)).toEqual([]);            // info only: nothing to ask
  });
  it('is null when nothing was finished', () => expect(buildReview({ skills, seen: () => false, doneAt: {}, now })).toBeNull());
  it('takes the stalest item of each skill, stalest skill first', () => {
    const r = buildReview({ skills, seen: all, doneAt: { la: now - DAY, ea: now - 5 * DAY, eb: now - 2 * DAY, ec: now - 3 * DAY }, now })!;
    expect(r.from.map((x) => x.id)).toEqual(['ea', 'ec', 'eb']);
    expect(r.def.reviewOf).toEqual(['ea', 'ec', 'eb']);
    expect(r.def.steps.length).toBeGreaterThan(0);
  });
  it('can be limited to one skill (the shortcut before a new skill)', () => {
    const r = buildReview({ skills, seen: all, doneAt: {}, now, onlySkill: 'a' })!;
    expect(r.from.every((x) => x.unit?.id === 'a')).toBe(true);
    expect(r.from.length).toBe(2);
  });
  it('only reviews what was finished', () => {
    const r = buildReview({ skills, seen: (id) => id === 'ec', doneAt: {}, now })!;
    expect(r.from.map((x) => x.id)).toEqual(['ec']);
  });
  it('skips a skill whose lesson was never finished', () => {
    expect(buildReview({ skills, seen: (id) => id === 'ea', doneAt: {}, now })).toBeNull();               // practice done, lesson not
    expect(buildReview({ skills, seen: (id) => id === 'ea' || id === 'la', doneAt: { la: now - 5 * DAY, ea: now - DAY }, now })!.from.map((x) => x.id)).toEqual(['la']);
  });
  it('counts days away', () => {
    expect(daysAway(0, now)).toBeNull(); expect(daysAway(now - 3 * DAY - 5, now)).toBe(3); expect(daysAway(now - 1000, now)).toBe(0);
  });
});
