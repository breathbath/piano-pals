// Drawn hands above the keyboard: which finger plays which note, and the hand picture itself.
import { $ } from './dom';
import { placeHand } from './fingering';
import { WHITES, wIdx } from './keyboard';
import { isBlack, noteLabel } from './music';
import { state, type HandView } from './state';
import type { HandOpts, Side } from './types';

export const FINGER = ['', 'thumb', 'index', 'middle', 'ring', 'little'];
const sideName = (x: Side) => (x === 'left' ? 'Left' : 'Right');

/** Which finger plays notes[i], and where the hand sits. */
export function handFor(opts: HandOpts, notes: number[], i: number): HandView | null {
  const side: Side = opts.hand?.side || 'right', n = notes[i];
  if (n == null) return null;
  let f: number, wpos: number;
  if (opts.fingers) {
    f = opts.fingers[i]; if (!f) return null;
    wpos = wIdx(n) - (side === 'right' ? f - 1 : 5 - f);
  } else { // automatic: the hand rests at the start position and moves when a note is out of reach (see placeHand)
    if (notes.some(isBlack)) return null;
    const anchor = opts.hand && opts.hand.pos != null ? wIdx(opts.hand.pos) : Math.min(...notes.map(wIdx));
    ({ wpos, finger: f } = placeHand(wIdx(n), anchor, side, WHITES.length));
  }
  return { side, wpos, active: f, tip: `${sideName(side)} hand · finger ${f} (${FINGER[f]})` };
}

/** Resting hand for an explanation step: right = thumb on pos, left = little finger on pos. */
export function handRest(opts: HandOpts, notes?: number[]): HandView | null {
  const side: Side = opts.hand?.side || 'right';
  const pos = opts.hand && opts.hand.pos != null ? opts.hand.pos : notes && notes.length ? Math.min(...notes) : null;
  if (pos == null || isBlack(pos)) return null;
  return { side, wpos: wIdx(pos), active: null, tip: `${sideName(side)} hand: ${side === 'right' ? 'thumb (1)' : 'little finger (5)'} on ${noteLabel(pos)}` };
}

/** Quiz questions: the hand sits over the quiz notes if they fit under five white keys, otherwise it moves so the asked note is under the middle finger. */
export function handForQuiz(cur: number, pool: number[]): HandView | null {
  const idx = pool.map(wIdx), lo = Math.min(...idx), hi = Math.max(...idx);
  const wpos = Math.max(0, Math.min(WHITES.length - 5, hi - lo <= 4 ? lo : wIdx(cur) - 2)), col = wIdx(cur) - wpos;
  if (col < 0 || col > 4) return null;
  const side: Side = Math.max(...pool) < 60 ? 'left' : 'right', f = side === 'right' ? col + 1 : 5 - col; // notes below middle C = left hand
  return { side, wpos, active: f, tip: `${sideName(side)} hand · finger ${f} (${FINGER[f]})` };
}

// hand.png: a right hand seen from the player's seat, drawn in Figma. Finger positions inside the picture (pixels):
// x0 = centre of the index finger, per = pixels per key
const HAND_IMG = { w: 431, h: 551, x0: 125, per: 88.3, top: 10,
  fing: { 1: { x: 45, y: 185 }, 2: { x: 122, y: 120 }, 3: { x: 215, y: 95 }, 4: { x: 310, y: 110 }, 5: { x: 392, y: 195 } } as Record<number, { x: number; y: number }> };

export function setHand(spec: HandView | null) { state.handSpec = spec; applyHand(); }

export function applyHand() {
  const spec = state.handSpec, on = !!(state.hands && spec), kb = $('#kb'), el = $('#hand');
  kb.classList.toggle('handon', on);
  const tip = document.getElementById('handtip'); if (tip) tip.textContent = on ? spec!.tip : '';
  if (!on || !spec) { el.innerHTML = ''; return; }
  // A picture of a curled right hand (thumb on the left); the left hand is the same picture mirrored. Index finger over the 2nd key, thumb over the 1st.
  const n = WHITES.length, kp = kb.clientWidth / n, H = kb.clientHeight, W = 5 * kp, I = HAND_IMG, s = kp / I.per, mir = spec.side === 'left';
  const ix = 1.5 * kp - I.x0 * s, iy = Math.min(H * 0.3 - I.top * s, H * 0.78 - 195 * s), // on a low keyboard the hand moves up so the lowest finger number stays inside it
    fade0 = H * 0.72, a = spec.active, F = I.fing;
  let g = `<defs><linearGradient id="hfd" x1="0" y1="${fade0}" x2="0" y2="${H}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
    <mask id="hms"><rect x="-50" y="-50" width="${W + 100}" height="${fade0 + 50}" fill="#fff"/><rect x="-50" y="${fade0}" width="${W + 100}" height="${H - fade0 + 2}" fill="url(#hfd)"/></mask></defs>`;
  g += `<g transform="${mir ? `translate(${W} 0) scale(-1 1)` : ''}"><g mask="url(#hms)"><image href="${__HAND_URL__}" x="${ix}" y="${iy}" width="${I.w * s}" height="${I.h * s}"/></g></g>`;
  for (let f = 1; f <= 5; f++) {
    const py = iy + F[f].y * s, X = (mir ? 5 - f + .5 : f - .5) * kp, hot = f === a, fs = Math.max(15, kp * .42); // numbers stay upright
    if (hot) g += `<circle cx="${X}" cy="${py}" r="${fs * .85}" fill="#ffd23f" stroke="#7a4a00" stroke-width="2"/>`;
    g += `<text x="${X}" y="${py + fs * .36}" text-anchor="middle" font-size="${fs}" font-weight="900" fill="${hot ? '#2b2d6e' : '#2a1608'}" style="paint-order:stroke;stroke:#fff;stroke-width:${hot ? 0 : 3.5}px;stroke-linejoin:round">${f}</text>`;
  }
  const lx = ix + 235 * s, ly = iy + 300 * s; // which hand: written on the back of the hand
  g += `<text x="${mir ? W - lx : lx}" y="${ly}" text-anchor="middle" font-size="${Math.max(12, kp * .3)}" font-weight="800" letter-spacing="1" fill="#fff" style="paint-order:stroke;stroke:#a8764f;stroke-width:2.5px;stroke-linejoin:round">${mir ? 'LEFT' : 'RIGHT'}</text>`;
  // the same picture is reused when the hand only moves, so the move is animated (CSS transition on left)
  const old = el.querySelector('svg');
  if (old) { old.setAttribute('width', String(W)); old.setAttribute('height', String(H)); old.setAttribute('viewBox', `0 0 ${W} ${H}`); old.innerHTML = g; old.style.left = `${spec.wpos * kp}px`; return; }
  el.innerHTML = `<svg style="position:absolute;left:${spec.wpos * kp}px;top:0;overflow:visible;transition:left .6s ease" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
