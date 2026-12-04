// On-screen piano keyboard: building it, highlighting keys, and note input from touch / computer keys.
import { $ } from './dom';
import { HIGH, LOW, isBlack, noteName } from './music';
import { state } from './state';

export const keyEls: Record<number, HTMLElement> = {};
export let WHITES: number[] = [];
/** index of the white key under a note (black keys use the white key to their left) */
export const wIdx = (m: number) => WHITES.indexOf(isBlack(m) ? m - 1 : m);

type NoteOn = (m: number, source: 'screen') => void;

export function buildKeyboard() {
  const kb = $('#kb'); kb.innerHTML = '';
  const whites: number[] = []; for (let m = LOW; m <= HIGH; m++) if (!isBlack(m)) whites.push(m);
  WHITES = whites;
  const w = 100 / whites.length;
  const mk = (m: number, cls: string, left: number, width: number) => {
    const el = document.createElement('div');
    el.className = `key ${cls}`; el.dataset.m = String(m);
    el.style.left = left + '%'; el.style.width = width + '%';
    const oct = Math.floor(m / 12) - 1;
    el.innerHTML = `<span>${noteName(m)}${m % 12 === 0 ? `<small>${oct}</small>` : ''}${m === 60 ? '<br>★' : ''}</span>`;
    kb.appendChild(el); keyEls[m] = el;
  };
  whites.forEach((m, i) => mk(m, 'white', i * w, w));
  whites.forEach((m, i) => { if (isBlack(m + 1) && m + 1 <= HIGH) mk(m + 1, 'black', (i + 1) * w - w * 0.3, w * 0.6); });
  const hand = document.createElement('div'); hand.id = 'hand'; kb.appendChild(hand);
  kb.classList.toggle('nolabels', !state.labels); kb.classList.toggle('many', whites.length > 22);
}

export function flash(m: number, cls: string, ms = 300) {
  const el = keyEls[m]; if (!el) return;
  el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms);
}

let targets = new Set<number>();
/** Highlight the keys to press. Only touches keys whose state changed, so it is cheap to call every animation frame. */
export function setTargets(list: number[]) {
  const next = new Set(list);
  targets.forEach((m) => { if (!next.has(m)) keyEls[m]?.classList.remove('target'); });
  next.forEach((m) => { if (!targets.has(m)) keyEls[m]?.classList.add('target'); });
  targets = next;
}

// computer keyboard: bottom row = C4..E5 (white Z X C V B N M , . /, black S D G H J L ;), top row = C5..C6 (white Q W E R T Y U I, black 2 3 5 6 7)
const KEYMAP: Record<string, number> = {
  KeyZ: 60, KeyS: 61, KeyX: 62, KeyD: 63, KeyC: 64, KeyV: 65, KeyG: 66, KeyB: 67, KeyH: 68, KeyN: 69, KeyJ: 70, KeyM: 71,
  Comma: 72, KeyL: 73, Period: 74, Semicolon: 75, Slash: 76,
  KeyQ: 72, Digit2: 73, KeyW: 74, Digit3: 75, KeyE: 76, KeyR: 77, Digit5: 78, KeyT: 79, Digit6: 80, KeyY: 81, Digit7: 82, KeyU: 83, KeyI: 84,
};
const KEYLABEL: Record<string, string> = { Comma: ',', Period: '.', Semicolon: ';', Slash: '/' };

/** Wire touch (multi-touch pointer events) and computer-keyboard input; every press goes to `noteOn`. */
export function bindKeyboardInput(noteOn: NoteOn) {
  const heldPtr = new Map<number, number>();
  $('#kb').addEventListener('pointerdown', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('.key'); if (!el) return;
    e.preventDefault(); const m = +el.dataset.m!; heldPtr.set(e.pointerId, m);
    el.classList.add('down'); noteOn(m, 'screen');
  });
  const release = (e: PointerEvent) => { const m = heldPtr.get(e.pointerId); if (m != null) { keyEls[m].classList.remove('down'); heldPtr.delete(e.pointerId); } };
  addEventListener('pointerup', release); addEventListener('pointercancel', release);

  const heldKeys = new Map<string, number>();
  addEventListener('keydown', (e) => {
    const m = KEYMAP[e.code];
    if (m == null || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); heldKeys.set(e.code, m);
    keyEls[m].classList.add('down'); noteOn(m, 'screen');
  });
  addEventListener('keyup', (e) => {
    const m = heldKeys.get(e.code); if (m == null) return;
    heldKeys.delete(e.code); keyEls[m].classList.remove('down');
  });
}

/** show the computer-key hint on each piano key (first mapping wins for the shared C5-E5 notes: the bottom row) */
export function addKeyHints() {
  const shown: Record<number, boolean> = {};
  for (const [code, m] of Object.entries(KEYMAP)) {
    if (shown[m]) continue; shown[m] = true;
    const i = document.createElement('i');
    i.textContent = KEYLABEL[code] || code.replace('Key', '').replace('Digit', ''); keyEls[m].appendChild(i);
  }
}
