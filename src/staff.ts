import { flash } from './keyboard';
// Staff drawing (SVG string) for lessons. Same look as the concert staff: a faint small clef, and a grand staff (treble above bass) when the "second staff" setting is on.
import { diatonic, isSharp, noteLabel } from './music';
import { state } from './state';

/** A tune entirely below middle C is drawn on the bass clef (left hand). */
export const isBass = (notes: number[]) => notes.length > 0 && notes.every((m) => m < 60);
export const BOTTOM_LINE = { treble: 30, bass: 18 }; // diatonic index of the bottom line (E4 / G2)

/** Tight vertical box of a single staff: lines, clef, the notes with their stems and (optionally) the names. Grand staff keeps a fixed box. */
export function staffBox(notes: number[], two: boolean, names = true): { vy: number; vh: number } {
  if (two) return { vy: 10, vh: 148 };
  const bass = isBass(notes), bottom = bass ? BOTTOM_LINE.bass : BOTTOM_LINE.treble, base = 80;
  let top = base - 48, bot = base + 14;
  for (const m of notes) {
    const p = diatonic(m) - bottom, yy = base - p * 5;
    if (p >= 4) { top = Math.min(top, yy - 8); bot = Math.max(bot, yy + 33); } else { top = Math.min(top, yy - 33); bot = Math.max(bot, yy + 8); }
  }
  if (names) bot += 14;
  return { vy: Math.floor(top), vh: Math.ceil(bot - top) };
}

/** notes: midi list; cur = index of the note to play now (-1 none); done = how many are already played; names = print note names under the notes */
export function staffSVG(notes: number[], cur = -1, done = 0, dx = 30, Wmin = 0, scale = 1, names = true, reveal = Infinity, grand = state.twoStaves): string {
  const two = grand, yT = two ? 62 : 80, yB = two ? yT + 66 : 80, half = 5, x0 = 52, box = staffBox(notes, two, names), H = box.vh, W = Math.max(x0 + dx * notes.length + 10, Wmin), pad = Math.max(0, (W - x0 - 10 - dx * notes.length) / 2);
  const bass = isBass(notes), bottom = bass ? BOTTOM_LINE.bass : BOTTOM_LINE.treble, base = bass && two ? yB : yT; // the tune sits on the bass staff (left hand) or the treble staff
  const y = (p: number) => base - p * half;
  let g = '';
  const clef = (c: string, x: number, yy: number) => `<text x="${x}" y="${yy}" font-size="40" fill="#2222222e" font-family="'Noto Music','Apple Symbols','Segoe UI Symbol',serif">${c}</text>`;
  for (const b of two ? [yT, yB] : [base]) for (let p = 0; p <= 8; p += 2) g += `<line x1="4" x2="${W - 4}" y1="${b - p * half}" y2="${b - p * half}" stroke="#333" stroke-width="1.2"/>`;
  if (two) g += clef('\u{1D11E}', 6, yT - 7) + clef('\u{1D122}', 8, yB - 8);
  else g += bass ? clef('\u{1D122}', 8, base - 8) : clef('\u{1D11E}', 6, base - 7);
  notes.forEach((m, k) => {
    if (k >= reveal) return; // not heard yet: its place stays empty
    const p = diatonic(m) - bottom, x = x0 + pad + dx * k + dx / 2; // 30 = E4, the bottom line
    const col = k < done ? '#2fa56c' : k === cur ? '#e6a800' : '#222';
    for (let q = -2; q >= p; q -= 2) g += `<line x1="${x - 11}" x2="${x + 11}" y1="${y(q)}" y2="${y(q)}" stroke="#333" stroke-width="1.2"/>`;
    for (let q = 10; q <= p; q += 2) g += `<line x1="${x - 11}" x2="${x + 11}" y1="${y(q)}" y2="${y(q)}" stroke="#333" stroke-width="1.2"/>`;
    if (k === cur) g += `<circle cx="${x}" cy="${y(p)}" r="12" fill="#ffd23f55"/>`;
    g += `<ellipse data-m="${m}" cx="${x}" cy="${y(p)}" rx="7.5" ry="5.2" transform="rotate(-20 ${x} ${y(p)})" fill="${col}"/>`;
    g += p >= 4 ? `<line x1="${x - 7}" x2="${x - 7}" y1="${y(p)}" y2="${y(p) + 30}" stroke="${col}" stroke-width="1.6"/>`
                : `<line x1="${x + 7}" x2="${x + 7}" y1="${y(p)}" y2="${y(p) - 30}" stroke="${col}" stroke-width="1.6"/>`;
    if (isSharp(m)) g += `<text x="${x - 20}" y="${y(p) + 5}" font-size="16" fill="${col}">♯</text>`;
    if (names) g += `<text x="${x}" y="${box.vy + box.vh - 4}" font-size="12" text-anchor="middle" font-weight="700" fill="${col}">${noteLabel(m)}</text>`;
  });
  return `<svg width="${W * scale}" height="${H * scale}" viewBox="0 ${box.vy} ${W} ${H}">${g}</svg>`;
}

/** Fill the full width: scale the drawing up and spread the notes out; very long songs scroll sideways. `reveal` = how many notes to draw (default all). */
const mounts = new Map<HTMLElement, [number[], number, number, boolean, number]>();
/** Redraw every staff that is on the page (the second-staff setting changed). */
export function remountStaves() { mounts.forEach((a, el) => { if (el.isConnected) mountStaff(el, ...a); else mounts.delete(el); }); stavesListeners.forEach((f) => f()); }
export const stavesListeners = new Set<() => void>();
export function mountStaff(el: HTMLElement, notes: number[], cur: number, done: number, names = true, reveal = Infinity) {
  mounts.set(el, [notes, cur, done, names, reveal]);
  const pan = el.id === 'staff' ? document.getElementById('panel') : null;
  // the lesson staff must fit into what is left of the panel (below the text), otherwise the lower staff is cut off.
  // If the grand staff would have to be drawn too small to read, this staff falls back to one staff.
  const room = pan ? pan.getBoundingClientRect().bottom - el.getBoundingClientRect().top - 22 : Infinity;
  const grand = state.twoStaves && el.id !== 'mini' && room / 148 >= 0.62, H = staffBox(notes, grand, names).vh;
  const cw = el.clientWidth || 600, sc = Math.min(2.6, Math.max(pan ? 0.4 : 0.6, Math.min(cw / 380, pan ? Infinity : innerHeight * 0.3 / H, room / H))), vw = cw / sc;
  const dx = Math.max(32, Math.min(150, (vw - 62) / notes.length));
  el.innerHTML = staffSVG(notes, cur, done, dx, vw, sc, names, reveal, grand);
  el.scrollLeft = Math.max(0, (52 + dx * (Math.max(cur, 0) + 0.5)) * sc - cw / 2);
}

/** One feedback rule for every exercise: the note being asked for turns green when the right key was pressed, red (briefly) when a wrong one was.
 *  `target` (a midi note) picks the note on the staff when the staff has no "current" note (chords, single-note questions). */
export function markStaff(ok: boolean, target?: number) {
  const els = [...document.querySelectorAll<SVGElement>('#staff ellipse')]; if (!els.length) return;
  const cur = els.find((e) => e.getAttribute('fill') === '#e6a800') ?? (target !== undefined ? els.find((e) => e.getAttribute('data-m') === String(target) && e.getAttribute('fill') === '#222') : undefined) ?? (els.length === 1 ? els[0] : undefined);
  if (!cur) return;
  const was = cur.getAttribute('fill') ?? '#222', col = ok ? '#2fa56c' : '#e0443e';
  const stems = [...document.querySelectorAll<SVGElement>('#staff line[stroke-width="1.6"]')].filter((l) => l.getAttribute('stroke') === was && Math.abs(+(l.getAttribute('x1') ?? 0) - +(cur.getAttribute('cx') ?? 0)) < 9);
  const paint = (c: string) => { cur.setAttribute('fill', c); stems.forEach((l) => l.setAttribute('stroke', c)); };
  paint(col);
  if (!ok) setTimeout(() => { if (cur.isConnected && cur.getAttribute('fill') === col) paint(was); }, 500);
}

/** Key + staff feedback in one call: the key lights green/red and so does the note on the staff. */
export function judge(m: number, ok: boolean, target?: number) { flash(m, ok ? 'good' : 'bad'); markStaff(ok, target); }
