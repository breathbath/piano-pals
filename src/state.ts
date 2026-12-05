// App state: the part saved in localStorage (settings + progress) and the part that only lives while the page is open.
import type { HandSpec } from './types';

export type InputMode = 'midi' | 'mic' | 'screen';
export type NoteSource = 'screen' | 'midi' | 'mic';
export type ConcertView = 'drops' | 'staff';
export interface HandView { side: HandSpec['side']; wpos: number; active: number | null; tip: string }

interface Saved {
  input: InputMode; midiSound: boolean; concertView: ConcertView; hands: boolean; labels: boolean; showKb: boolean; twoStaves: boolean; speed: number; earHints: boolean;
  stars: Record<string, number>;   // best stars per item id
  seen: Record<string, boolean>;   // item ids the player has finished at least once (even with 0 stars)
  doneAt: Record<string, number>;  // when each item was last finished (ms); local only, used to offer a review
  lastPlay: number;                // when anything was last finished (ms)
}
const KEY = 'pianoPals';
const raw: Partial<Saved> = JSON.parse(localStorage.getItem(KEY) || '{}');

export const state = {
  input: (raw.input || 'screen') as InputMode,
  midiSound: raw.midiSound ?? false,
  concertView: (raw.concertView || 'drops') as ConcertView,
  hands: raw.hands ?? true,
  labels: raw.labels ?? true,
  showKb: raw.showKb ?? true, // the on-screen keyboard can be hidden (play on a real piano, the staff gets the room)
  twoStaves: raw.twoStaves ?? true, // concert sheet music: a second (bass) staff under the first, for the two-hand pieces to come
  earHints: raw.earHints ?? true, // ear exercises: show the tune on the staff
  speed: raw.speed !== undefined && raw.speed > 0 && raw.speed <= 1 ? raw.speed : 1, // playback speed for concerts and demos: 100% = the song's own bpm (anything above 100% is reset)
  stars: raw.stars || ({} as Record<string, number>),
  seen: raw.seen || ({} as Record<string, boolean>),
  doneAt: raw.doneAt || ({} as Record<string, number>),
  lastPlay: raw.lastPlay || 0,
  // runtime only
  handler: null as null | ((m: number, source: NoteSource) => void),
  cleanup: null as null | (() => void),
  ignore: false,
  handSpec: null as HandView | null,
};

export function persist() {
  const s: Saved = { input: state.input, midiSound: state.midiSound, concertView: state.concertView, hands: state.hands, labels: state.labels, showKb: state.showKb, twoStaves: state.twoStaves, speed: state.speed, earHints: state.earHints, stars: state.stars, seen: state.seen, doneAt: state.doneAt, lastPlay: state.lastPlay };
  localStorage.setItem(KEY, JSON.stringify(s));
}

/** Record a finished attempt: keep the best stars and remember the item as visited. */
export function recordResult(id: string, stars: number) {
  state.stars[id] = Math.max(state.stars[id] || 0, stars);
  state.seen[id] = true; state.doneAt[id] = state.lastPlay = Date.now(); persist();
}
/** A warm-up was finished: the repeated items count as freshly practised (stars and visited marks stay as they are). */
export function markReviewed(ids: string[]) {
  const t = Date.now(); ids.forEach((id) => { state.doneAt[id] = t; }); state.lastPlay = t; persist();
}
/** "Been here": finished at least once (older saves only had stars, so stars count too). */
export const isSeen = (id: string) => !!state.seen[id] || (state.stars[id] || 0) > 0;
export const starsOf = (id: string) => state.stars[id] || 0;
export const starStr = (id: string) => { const n = starsOf(id); return '★'.repeat(n) + '☆'.repeat(3 - n); };
