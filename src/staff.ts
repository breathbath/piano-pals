// Treble-clef staff drawing (SVG string) for lessons.
import { diatonic, isSharp, noteLabel } from './music';

/** A tune entirely below middle C is drawn on the bass clef (left hand). */
export const isBass = (notes: number[]) => notes.length > 0 && notes.every((m) => m < 60);
export const BOTTOM_LINE = { treble: 30, bass: 18 }; // diatonic index of the bottom line (E4 / G2)

/** notes: midi list; cur = index of the note to play now (-1 none); done = how many are already played; names = print note names under the notes */
export function staffSVG(notes: number[], cur = -1, done = 0, dx = 30, Wmin = 0, scale = 1, names = true, reveal = Infinity): string {
  const base = 80, half = 5, x0 = 52, H = 118, W = Math.max(x0 + dx * notes.length + 10, Wmin), pad = Math.max(0, (W - x0 - 10 - dx * notes.length) / 2);
  const y = (p: number) => base - p * half;
  const bass = isBass(notes), bottom = bass ? BOTTOM_LINE.bass : BOTTOM_LINE.treble;
  let g = '';
  for (let p = 0; p <= 8; p += 2) g += `<line x1="4" x2="${W - 4}" y1="${y(p)}" y2="${y(p)}" stroke="#333" stroke-width="1.2"/>`;
  g += bass ? `<text x="8" y="${y(4) + 2}" font-size="58" fill="#222" font-family="'Noto Music','Apple Symbols','Segoe UI Symbol',serif">\u{1D122}</text>`
    : `<text x="6" y="${y(0) + 8}" font-size="66" fill="#222" font-family="'Noto Music','Apple Symbols','Segoe UI Symbol',serif">\u{1D11E}</text>`;
  notes.forEach((m, k) => {
    if (k >= reveal) return; // not heard yet: its place stays empty
    const p = diatonic(m) - bottom, x = x0 + pad + dx * k + dx / 2; // 30 = E4, the bottom line
    const col = k < done ? '#2fa56c' : k === cur ? '#e6a800' : '#222';
    for (let q = -2; q >= p; q -= 2) g += `<line x1="${x - 11}" x2="${x + 11}" y1="${y(q)}" y2="${y(q)}" stroke="#333" stroke-width="1.2"/>`;
    for (let q = 10; q <= p; q += 2) g += `<line x1="${x - 11}" x2="${x + 11}" y1="${y(q)}" y2="${y(q)}" stroke="#333" stroke-width="1.2"/>`;
    if (k === cur) g += `<circle cx="${x}" cy="${y(p)}" r="12" fill="#ffd23f55"/>`;
    g += `<ellipse cx="${x}" cy="${y(p)}" rx="7.5" ry="5.2" transform="rotate(-20 ${x} ${y(p)})" fill="${col}"/>`;
    g += p >= 4 ? `<line x1="${x - 7}" x2="${x - 7}" y1="${y(p)}" y2="${y(p) + 30}" stroke="${col}" stroke-width="1.6"/>`
                : `<line x1="${x + 7}" x2="${x + 7}" y1="${y(p)}" y2="${y(p) - 30}" stroke="${col}" stroke-width="1.6"/>`;
    if (isSharp(m)) g += `<text x="${x - 20}" y="${y(p) + 5}" font-size="16" fill="${col}">♯</text>`;
    if (names) g += `<text x="${x}" y="${H - 4}" font-size="12" text-anchor="middle" font-weight="700" fill="${col}">${noteLabel(m)}</text>`;
  });
  return `<svg width="${W * scale}" height="${H * scale}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}

/** Fill the full width: scale the drawing up and spread the notes out; very long songs scroll sideways. `reveal` = how many notes to draw (default all). */
export function mountStaff(el: HTMLElement, notes: number[], cur: number, done: number, names = true, reveal = Infinity) {
  const cw = el.clientWidth || 600, sc = Math.min(2.6, Math.max(0.6, Math.min(cw / 380, innerHeight * 0.3 / 118))), vw = cw / sc;
  const dx = Math.max(32, Math.min(150, (vw - 62) / notes.length));
  el.innerHTML = staffSVG(notes, cur, done, dx, vw, sc, names, reveal);
  el.scrollLeft = Math.max(0, (52 + dx * (Math.max(cur, 0) + 0.5)) * sc - cw / 2);
}
