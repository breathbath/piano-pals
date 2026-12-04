// App state: the part saved in localStorage (settings + progress) and the part that only lives while the page is open.
import type { HandSpec } from './types';

export type InputMode = 'midi' | 'mic' | 'screen';
export type NoteSource = 'screen' | 'midi' | 'mic';
export type ConcertView = 'drops' | 'staff';
export interface HandView { side: HandSpec['side']; wpos: number; active: number | null; tip: string }

interface Saved {
  input: InputMode; midiSound: boolean; concertView: ConcertView; hands: boolean; labels: boolean; speed: number; earHints: boolean;
  stars: Record<string, number>;   // best stars per item id
  seen: Record<string, boolean>;   // item ids the player has finished at least once (even with 0 stars)
}
const KEY = 'pianoPals';
const raw: Partial<Saved> = JSON.parse(localStorage.getItem(KEY) || '{}');

export const state = {
  input: (raw.input || 'screen') as InputMode,
  midiSound: raw.midiSound ?? false,
  concertView: (raw.concertView || 'drops') as ConcertView,
  hands: raw.hands ?? true,
  labels: raw.labels ?? true,
  earHints: raw.earHints ?? true, // ear exercises: show the tune on the staff
  speed: raw.speed ?? 0.8, // playback speed for concerts and demos (1 = the song's own bpm)
  stars: raw.stars || ({} as Record<string, number>),
  seen: raw.seen || ({} as Record<string, boolean>),
  // runtime only
  handler: null as null | ((m: number, source: NoteSource) => void),
  cleanup: null as null | (() => void),
  ignore: false,
  handSpec: null as HandView | null,
};

export function persist() {
  const s: Saved = { input: state.input, midiSound: state.midiSound, concertView: state.concertView, hands: state.hands, labels: state.labels, speed: state.speed, earHints: state.earHints, stars: state.stars, seen: state.seen };
  localStorage.setItem(KEY, JSON.stringify(s));
}

/** Record a finished attempt: keep the best stars and remember the item as visited. */
export function recordResult(id: string, stars: number) {
  state.stars[id] = Math.max(state.stars[id] || 0, stars);
  state.seen[id] = true; persist();
}
/** "Been here": finished at least once (older saves only had stars, so stars count too). */
export const isSeen = (id: string) => !!state.seen[id] || (state.stars[id] || 0) > 0;
export const starsOf = (id: string) => state.stars[id] || 0;
export const starStr = (id: string) => { const n = starsOf(id); return '★'.repeat(n) + '☆'.repeat(3 - n); };
