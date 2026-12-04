import { describe, expect, it } from 'vitest';
import { placeHand } from './fingering';

describe('placeHand (right hand, thumb at key 10)', () => {
  it('keeps the position while the notes are under the hand', () => {
    expect(placeHand(10, 10, 'right', 36)).toEqual({ wpos: 10, finger: 1 });
    expect(placeHand(14, 10, 'right', 36)).toEqual({ wpos: 10, finger: 5 });
  });
  it('moves up with the thumb on a note above the hand (the second C an octave higher)', () => {
    expect(placeHand(17, 10, 'right', 36)).toEqual({ wpos: 17, finger: 1 });
  });
  it('moves down with the little finger on a note below the hand', () => {
    expect(placeHand(7, 10, 'right', 36)).toEqual({ wpos: 3, finger: 5 });
  });
  it('stays on the keyboard at the edges', () => {
    const p = placeHand(35, 10, 'right', 36);
    expect(p.wpos).toBeLessThanOrEqual(31); expect(p.finger).toBeGreaterThanOrEqual(1); expect(p.finger).toBeLessThanOrEqual(5);
    expect(placeHand(0, 10, 'right', 36).wpos).toBe(0);
  });
});

describe('placeHand (left hand, little finger at key 10)', () => {
  it('uses mirrored fingers inside the hand', () => {
    expect(placeHand(10, 10, 'left', 36)).toEqual({ wpos: 10, finger: 5 });
    expect(placeHand(14, 10, 'left', 36)).toEqual({ wpos: 10, finger: 1 });
  });
  it('puts the thumb on a note above and the little finger on a note below', () => {
    expect(placeHand(20, 10, 'left', 36)).toEqual({ wpos: 16, finger: 1 });
    expect(placeHand(5, 10, 'left', 36)).toEqual({ wpos: 5, finger: 5 });
  });
});
