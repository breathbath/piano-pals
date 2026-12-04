import { describe, expect, it } from 'vitest';
import { codeFromText, decodeProgress, encodeProgress, linkFor, mergeProgress, type Snapshot } from './progress-link';

const snap = (stars: Record<string, number>, seen: string[] = Object.keys(stars)): Snapshot => ({ stars, seen: Object.fromEntries(seen.map((k) => [k, true])) });

describe('progress code', () => {
  it('round-trips visited items and stars (a visited item with 0 stars stays visited)', async () => {
    const s = snap({ l1: 3, e2: 1 }, ['l1', 'e2', 'c9']);
    expect(await decodeProgress(await encodeProgress(s))).toEqual({ stars: { l1: 3, e2: 1 }, seen: { l1: true, e2: true, c9: true } });
  });
  it('gives the same code for the same progress, whatever the key order', async () => {
    expect(await encodeProgress(snap({ a: 1, b: 2 }))).toBe(await encodeProgress(snap({ b: 2, a: 1 })));
  });
  it('is small enough for a QR code even with everything done', async () => {
    const all: Record<string, number> = {}; for (let i = 1; i <= 120; i++) all[`${'lecq'[i % 4]}${i}`] = (i % 3) + 1;
    const code = await encodeProgress(snap(all));
    expect(linkFor('https://breathbath.github.io/piano-pals/', code).length).toBeLessThan(700);
  });
  it('rejects garbage', async () => {
    await expect(decodeProgress('hello')).rejects.toThrow(/not a Piano Pals/);
    await expect(decodeProgress('1.@@@')).rejects.toThrow(/damaged/);
  });
  it('rejects a well-formed code with bad content', async () => {
    const { default: zlib } = await import('node:zlib');
    const bad = (t: string) => '1.' + zlib.deflateRawSync(Buffer.from(t)).toString('base64url');
    await expect(decodeProgress(bad('l1:9'))).rejects.toThrow(/damaged/);
    await expect(decodeProgress(bad('<script>:1'))).rejects.toThrow(/damaged/);
  });
});

describe('merge', () => {
  it('keeps the best stars and unites visited items; progress never goes down', () => {
    const a = snap({ l1: 3, e1: 1 }), b = snap({ l1: 1, e1: 2, c1: 1 });
    expect(mergeProgress(a, b)).toBe(2); // e1 improved, c1 new
    expect(a.stars).toEqual({ l1: 3, e1: 2, c1: 1 });
    expect(Object.keys(a.seen).sort()).toEqual(['c1', 'e1', 'l1']);
  });
  it('merging the same progress twice changes nothing', () => {
    const a = snap({ l1: 2 }), b = snap({ l1: 2 });
    expect(mergeProgress(a, b)).toBe(0);
  });
  it('counts a newly visited zero-star item', () => {
    const a = snap({}), b = snap({}, ['q1']);
    expect(mergeProgress(a, b)).toBe(1); expect(a.seen.q1).toBe(true);
  });
});

describe('links', () => {
  it('extracts the code from a link, a link with noise, or the bare code', async () => {
    const code = await encodeProgress(snap({ l1: 2 }));
    const link = linkFor('https://x.github.io/piano-pals/#old', code);
    expect(link.startsWith('https://x.github.io/piano-pals/#p=1.')).toBe(true);
    expect(codeFromText(link)).toBe(code);
    expect(codeFromText(`  ${link}  \n`)).toBe(code);
    expect(codeFromText(code)).toBe(code);
    expect(codeFromText('https://example.com/')).toBeNull();
  });
});
