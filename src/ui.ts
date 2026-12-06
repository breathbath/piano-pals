// Shared page chrome: the main panel (top bar actions are lifted out of it) and switching between views.
import { skillOf } from './content';
import { $, escapeHtml } from './dom';
import { setTargets } from './keyboard';
import { setHand } from './hands';
import { state } from './state';
import { cancelAllLater } from './timers';
import type { Item } from './types';

/** Replace the panel content. Anything inside `.side` moves to the top bar (#actions). */
export function panel(html: string) {
  const p = $('#panel'); p.innerHTML = html;
  const a = $('#actions'); a.innerHTML = '';
  const side = p.querySelector('.side');
  if (side) { while (side.firstChild) a.appendChild(side.firstChild); side.remove(); }
  // the template: row 1 title + buttons (top bar), row 2 text and progress, row 3 staff (the panel), row 4 keyboard
  const d = $('#desc'); d.innerHTML = '';
  const g = document.body.dataset.view === 'home' ? null : p.querySelector('.row > .grow');
  if (g) { while (g.firstChild) d.appendChild(g.firstChild); g.remove(); }
  const info = $('#info'); info.innerHTML = ''; a.querySelectorAll('.stat').forEach((x) => info.appendChild(x)); // score / result go to the second row (with the title)
  iconify(document);
}

/** Top-bar and setup buttons show only their icon (big, so the button can be small); the words stay as the tooltip and the screen-reader name. */
export function iconify(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('#actions button, #panel .setup button, #panel .side button').forEach((b) => {
    if (b.classList.contains('ico') || b.id === 'go') return; // the Next button of a lesson keeps its word, so it is clear how to go on
    const words = (b.textContent || '').trim().split(/\s+/), sym = (w: string) => !!w && !/[\p{L}\p{N}]/u.test(w);
    const at = sym(words[0]) ? 0 : sym(words[words.length - 1]) ? words.length - 1 : -1;
    if (at < 0 || words.length < 2) return; // already icon-only, or no icon to keep
    const label = words.filter((_, i) => i !== at).join(' ');
    b.title = b.title || label; b.setAttribute('aria-label', label); b.textContent = words[at]; b.classList.add('ico');
  });
}

export function setView(v: 'home' | 'lesson' | 'concert', title?: string) {
  state.cleanup?.(); state.cleanup = null; state.handler = null; state.ignore = false; cancelAllLater();
  setTargets([]); setHand(null); document.getElementById('stavesBtn')?.classList.remove('dis'); document.getElementById('moremenu')?.remove(); document.body.dataset.view = v; $('#title').textContent = title || 'Piano Pals';
  $('#kb').classList.toggle('nolabels', !state.labels); applyKb();
}

/** Hide the on-screen keyboard when the setting says so (falling notes still need it: they land on its keys). */
export function applyKb() {
  const need = document.body.dataset.view === 'concert' && state.concertView === 'drops';
  document.body.classList.toggle('nokb', !state.showKb && !need);
}

export const currentView = () => document.body.dataset.view;

/** A short message at the bottom of the screen. */
export function toast(message: string, ms = 4500) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = message; el.setAttribute('role', 'status');
  document.body.appendChild(el); setTimeout(() => el.remove(), ms);
}

/** Icon-only round button (the label is the tooltip and the screen-reader name). */
/** Line icons for the round control buttons (emoji glyphs were yellow-on-yellow and unreadable). */
const svg = (d: string) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICON = {
  pause: svg('<path d="M8 5v14M16 5v14"/>'), play: svg('<path d="M7 4.5v15l12-7.5z"/>'), stop: svg('<rect x="6" y="6" width="12" height="12" rx="1.5"/>'),
  more: svg('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
  restart: svg('<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5"/>'), next: svg('<path d="M5 5l9 7-9 7z"/><path d="M18 5v14"/>'),
  map: svg('<path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>'),
};
export const ibtn = (id: string, icon: string, label: string, primary = false) =>
  `<button id="${id}" class="ibtn${primary ? '' : ' alt'}" title="${label}" aria-label="${label}">${icon}</button>`;
/** One row: control buttons on the left, text (score / result) on the right. */
export const ctlBar = (buttons: string, stat: string) => `<div class="ctlbar"><div class="ibtns">${buttons}</div><div class="stat">${stat}</div></div>`;
/** Next / Again / Skill map, the buttons every finish screen has. */
export function finishButtons(item?: Item) {
  const sk = item && skillOf(item), nxt = item && sk ? sk.items[sk.items.indexOf(item) + 1] : undefined;
  const label = nxt ? `Next: ${nxt.title.replace(/^Lesson \d+: /, '')}` : 'Back to the skill';
  const big = item ? `<button id="nextItem" class="nextbig" title="${escapeHtml(label)} (Enter)" aria-label="${escapeHtml(label)}"><span class="lbl">${escapeHtml(label)}</span>${ICON.next}</button>` : ibtn('nextItem', ICON.next, 'Next', true);
  return big + ibtn('again', ICON.restart, 'Again') + ibtn('skill', ICON.map, 'Skill map');
}
/** Enter = Next on a finish screen (removed when the view changes). */
export function enterForNext(go: () => void) {
  const h = (e: KeyboardEvent) => { if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) go(); };
  const prev = state.cleanup; addEventListener('keydown', h); state.cleanup = () => { removeEventListener('keydown', h); prev?.(); };
}

/** After a finished item the Next button turns into a Pause button with a ring that runs down; at the end it goes on by itself.
 *  Pressing it (or touching anything else, a key, a played note) cancels: the button becomes Next again and you stay here. */
export function autoAdvance(go: () => void, seconds = 5) {
  const next = document.getElementById('nextItem'); if (!next) return;
  const html = next.innerHTML, title = next.title, label = next.getAttribute('aria-label'), orig = next.onclick;
  next.classList.add('autonext'); next.title = 'Stay here (pause the automatic next)'; next.setAttribute('aria-label', 'Stay here');
  next.innerHTML = `${ICON.pause}<svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="100" style="animation-duration:${seconds}s"/></svg>`;
  next.onclick = () => stop(true);
  const timer = window.setTimeout(() => { stop(false); go(); }, seconds * 1000);
  const onAct = (e: Event) => { if (!(e.target instanceof Element) || !e.target.closest('#nextItem')) stop(true); };
  function stop(back: boolean) {
    clearTimeout(timer); removeEventListener('pointerdown', onAct, true); removeEventListener('keydown', onAct, true); removeEventListener('pp-note', onAct);
    if (!back) return;
    next!.classList.remove('autonext'); next!.innerHTML = html; next!.title = title; label ? next!.setAttribute('aria-label', label) : next!.removeAttribute('aria-label'); next!.onclick = orig;
  }
  addEventListener('pointerdown', onAct, true); addEventListener('keydown', onAct, true); addEventListener('pp-note', onAct);
  const prev = state.cleanup; state.cleanup = () => { stop(false); prev?.(); };
}
