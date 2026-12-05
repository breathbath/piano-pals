import { describe, expect, it } from 'vitest';
import type * as D from './staffdraw';

(globalThis as { innerWidth?: number }).innerWidth = 800; // music.ts sizes the keyboard from the window
const { linesPrims, notePrims, toSVG } = (await import('./staffdraw')) as typeof D;

const spec = (m: number, beats?: number) => ({ m, x: 50, base: 80, bottom: 30, gap: 10, col: '#222', beats });

describe('shared staff drawing', () => {
  it('draws five lines per staff', () => expect(linesPrims(0, 100, [80, 146], 10)).toHaveLength(10));
  it('middle C sits on a ledger line below the staff, stem up', () => {
    const ps = notePrims(spec(60)), head = ps.find((p) => p.t === 'e'), stem = ps.find((p) => p.t === 'l' && p.cls === 'stem');
    expect(ps.filter((p) => p.t === 'l' && !p.cls)).toHaveLength(1);
    expect(head && head.t === 'e' && head.y).toBe(90);
    expect(stem && stem.t === 'l' && stem.y2 < stem.y1).toBe(true);
  });
  it('a high note has its stem down; a whole note has none', () => {
    const st = (m: number, b?: number) => notePrims(spec(m, b)).find((p) => p.t === 'l' && p.cls === 'stem');
    const hi = st(79); expect(hi && hi.t === 'l' && hi.y2 > hi.y1).toBe(true);
    expect(st(64, 4)).toBeUndefined();
  });
  it('note length changes the shape: half is hollow, eighth has a flag, dotted quarter has a dot', () => {
    const head = (b: number) => notePrims(spec(64, b)).find((p) => p.t === 'e');
    expect(head(2) && head(2)!.t === 'e' && (head(2) as { stroke?: string }).stroke).toBe('#222');
    expect(head(1) && (head(1) as { stroke?: string }).stroke).toBeUndefined();
    expect(notePrims(spec(64, 0.5)).some((p) => p.t === 'q')).toBe(true);
    expect(notePrims(spec(64, 1.5)).some((p) => p.t === 'c')).toBe(true);
  });
  it('the SVG head carries data-m for the feedback code', () => expect(toSVG(notePrims(spec(64)))).toContain('data-m="64"'));
});
