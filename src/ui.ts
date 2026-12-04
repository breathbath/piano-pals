// Shared page chrome: the main panel (top bar actions are lifted out of it) and switching between views.
import { $ } from './dom';
import { setTargets } from './keyboard';
import { setHand } from './hands';
import { state } from './state';
import { cancelAllLater } from './timers';

/** Replace the panel content. Anything inside `.side` moves to the top bar (#actions). */
export function panel(html: string) {
  const p = $('#panel'); p.innerHTML = html;
  const a = $('#actions'); a.innerHTML = '';
  const side = p.querySelector('.side');
  if (side) { while (side.firstChild) a.appendChild(side.firstChild); side.remove(); }
}

export function setView(v: 'home' | 'lesson' | 'concert', title?: string) {
  state.cleanup?.(); state.cleanup = null; state.handler = null; state.ignore = false; cancelAllLater();
  setTargets([]); setHand(null); document.body.dataset.view = v; $('#title').textContent = title || 'Piano Pals';
  $('#kb').classList.toggle('nolabels', !state.labels);
}

export const currentView = () => document.body.dataset.view;

/** A short message at the bottom of the screen. */
export function toast(message: string, ms = 4500) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = message; el.setAttribute('role', 'status');
  document.body.appendChild(el); setTimeout(() => el.remove(), ms);
}
