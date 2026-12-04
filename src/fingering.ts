// Where the drawn hand sits when no fingering is given. Pure maths on white-key indexes (no DOM), so it can be tested.
import type { Side } from './types';

export interface Placement { wpos: number; finger: number }

/**
 * `key` = white-key index of the note, `anchor` = white-key index under the thumb (right hand) / little finger (left hand) at rest,
 * `keys` = number of white keys on the keyboard.
 * Inside the hand's five keys the finger is simply the one over the key. Outside (e.g. the second C an octave up) the hand moves:
 * up -> the thumb lands on the note, down -> the little finger does. The hand never leaves the keyboard.
 */
export function placeHand(key: number, anchor: number, side: Side, keys: number): Placement {
  const fingerAt = (off: number) => (side === 'right' ? off + 1 : 5 - off);
  const off = key - anchor;
  if (off >= 0 && off <= 4) return { wpos: anchor, finger: fingerAt(off) };
  const f = off > 4 ? 1 : 5;
  let wpos = key - (side === 'right' ? f - 1 : 5 - f);
  wpos = Math.max(0, Math.min(keys - 5, wpos));
  const o = key - wpos;
  return { wpos, finger: o >= 0 && o <= 4 ? fingerAt(o) : f };
}
