// The one place that knows what a staff looks like: lines, clefs, a note (head, stem, flags, dot, sharp, ledger lines, glow, name).
// It only produces a list of simple shapes. `toSVG` (lessons) and `drawCanvas` (concert) are two thin printers of that list,
// so a change of the look is made here once.
import { diatonic, isSharp } from './music';

export type Prim =
  | { t: 'l'; x1: number; y1: number; x2: number; y2: number; w: number; c: string; cls?: string }
  | { t: 'e'; x: number; y: number; rx: number; ry: number; rot: number; fill: string; stroke?: string; sw?: number; m?: number }
  | { t: 'c'; x: number; y: number; r: number; fill: string }
  | { t: 'q'; x1: number; y1: number; cx: number; cy: number; x2: number; y2: number; w: number; c: string; cls?: string }
  | { t: 't'; x: number; y: number; size: number; fill: string; anchor: 'start' | 'middle' | 'end'; s: string; weight?: number; clef?: boolean };

export const INK = '#333', CLEF_INK = '#2222222e', PAPER = '#fffdf5';
export const CLEF_FONT = "'Noto Music','Apple Symbols','Segoe UI Symbol',serif";
export const GLOW = '#ffd23f80';

/** Five lines of one staff (or of a grand staff: pass both baselines) from x1 to x2. `base` = y of the bottom line. */
export function linesPrims(x1: number, x2: number, bases: number[], gap: number): Prim[] {
  const out: Prim[] = [];
  for (const b of bases) for (let p = 0; p <= 8; p += 2) out.push({ t: 'l', x1, y1: b - p * gap / 2, x2, y2: b - p * gap / 2, w: 1.2, c: INK });
  return out;
}

/** Faint clef(s): treble above bass on a grand staff, otherwise the one clef of the tune. */
export function clefPrims(o: { treble?: number; bass?: number }, gap: number): Prim[] {
  const out: Prim[] = [];
  if (o.treble !== undefined) out.push({ t: 't', x: 6, y: o.treble - gap * 0.7, size: gap * 4, fill: CLEF_INK, anchor: 'start', s: '\u{1D11E}', clef: true });
  if (o.bass !== undefined) out.push({ t: 't', x: 8, y: o.bass - gap * 0.8, size: gap * 4, fill: CLEF_INK, anchor: 'start', s: '\u{1D122}', clef: true });
  return out;
}

export interface NoteSpec {
  m: number;          // midi
  x: number;          // centre of the head
  base: number;       // y of the bottom line of the staff the note sits on
  bottom: number;     // diatonic index of that bottom line
  gap: number;        // distance between two staff lines
  col: string;        // colour of head, stem, flag and dot
  beats?: number;     // length in beats: 4 whole, 2 half, 1 quarter (default), 0.5 eighth, 0.25 sixteenth; dotted ones are 3, 1.5, 0.75
  hollowBg?: string;  // fill of a hollow head
  glow?: boolean;     // the note to play now
  label?: { y: number; s: string; size?: number }; // the name under the note
}

export function notePrims(o: NoteSpec): Prim[] {
  const { m, x, base, gap, col } = o, p = diatonic(m) - o.bottom, y = base - p * gap / 2, out: Prim[] = [];
  const db = o.beats ?? 1, whole = db >= 3.9, hollow = db >= 1.9, flags = db >= 0.9 ? 0 : db >= 0.45 ? 1 : 2, stemUp = p < 4;
  const dotted = (db >= 2.9 && db < 3.9) || (db >= 1.4 && db < 1.9) || (db >= 0.7 && db < 0.9); // dot = +50%
  const yl = (q: number) => base - q * gap / 2;
  for (let q = -2; q >= p; q -= 2) out.push({ t: 'l', x1: x - gap * 1.1, y1: yl(q), x2: x + gap * 1.1, y2: yl(q), w: 1.2, c: INK });
  for (let q = 10; q <= p; q += 2) out.push({ t: 'l', x1: x - gap * 1.1, y1: yl(q), x2: x + gap * 1.1, y2: yl(q), w: 1.2, c: INK });
  if (o.glow) out.push({ t: 'c', x, y, r: gap * 1.5, fill: GLOW });
  out.push({ t: 'e', x, y, rx: gap * 0.78, ry: gap * 0.54, rot: whole ? 0 : -0.35, fill: hollow ? (o.hollowBg ?? PAPER) : col, stroke: hollow ? col : undefined, sw: 2.2, m });
  if (!whole) {
    const sx = x + (stemUp ? 1 : -1) * gap * 0.74, ye = y + (stemUp ? -3 : 3) * gap, d = stemUp ? 1 : -1;
    out.push({ t: 'l', x1: sx, y1: y, x2: sx, y2: ye, w: 1.8, c: col, cls: 'stem' });
    for (let f = 0; f < flags; f++) { const off = f * gap * 0.7 * d; out.push({ t: 'q', x1: sx, y1: ye + off, cx: sx + gap * 0.9, cy: ye + off + d * gap * 0.6, x2: sx + gap * 0.7, y2: ye + off + d * gap * 1.4, w: 1.8, c: col, cls: 'stem' }); }
  }
  if (dotted) out.push({ t: 'c', x: x + gap * 1.25, y: y + (p % 2 === 0 ? -gap * 0.5 : 0), r: gap * 0.18, fill: col });
  if (isSharp(m)) out.push({ t: 't', x: x - gap * 1.7, y: y + gap * 0.45, size: gap * 1.6, fill: col, anchor: 'middle', s: '♯', weight: 700 });
  if (o.label) out.push({ t: 't', x, y: o.label.y, size: o.label.size ?? Math.max(11, gap * 1.2), fill: col, anchor: 'middle', s: o.label.s, weight: 700 });
  return out;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Print the shapes as SVG markup (the heads carry data-m, the stems class "stem": the feedback code finds them by that). */
export function toSVG(prims: Prim[]): string {
  let g = '';
  for (const s of prims) {
    if (s.t === 'l') g += `<line${s.cls ? ` class="${s.cls}"` : ''} x1="${r2(s.x1)}" x2="${r2(s.x2)}" y1="${r2(s.y1)}" y2="${r2(s.y2)}" stroke="${s.c}" stroke-width="${s.w}"/>`;
    else if (s.t === 'q') g += `<path${s.cls ? ` class="${s.cls}"` : ''} d="M${r2(s.x1)} ${r2(s.y1)}Q${r2(s.cx)} ${r2(s.cy)} ${r2(s.x2)} ${r2(s.y2)}" fill="none" stroke="${s.c}" stroke-width="${s.w}"/>`;
    else if (s.t === 'c') g += `<circle cx="${r2(s.x)}" cy="${r2(s.y)}" r="${r2(s.r)}" fill="${s.fill}"/>`;
    else if (s.t === 'e') g += `<ellipse${s.m !== undefined ? ` data-m="${s.m}"` : ''} cx="${r2(s.x)}" cy="${r2(s.y)}" rx="${r2(s.rx)}" ry="${r2(s.ry)}" transform="rotate(${r2(s.rot * 180 / Math.PI)} ${r2(s.x)} ${r2(s.y)})" fill="${s.fill}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.sw ?? 2}"` : ''}/>`;
    else g += `<text x="${r2(s.x)}" y="${r2(s.y)}" font-size="${r2(s.size)}" fill="${s.fill}" text-anchor="${s.anchor}"${s.weight ? ` font-weight="${s.weight}"` : ''}${s.clef ? ` font-family="${CLEF_FONT}"` : ''}>${s.s}</text>`;
  }
  return g;
}

/** Print the same shapes on a canvas. */
export function drawCanvas(ctx: CanvasRenderingContext2D, prims: Prim[]) {
  for (const s of prims) {
    if (s.t === 'l') { ctx.strokeStyle = s.c; ctx.lineWidth = s.w; ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke(); }
    else if (s.t === 'q') { ctx.strokeStyle = s.c; ctx.lineWidth = s.w; ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.quadraticCurveTo(s.cx, s.cy, s.x2, s.y2); ctx.stroke(); }
    else if (s.t === 'c') { ctx.fillStyle = s.fill; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); }
    else if (s.t === 'e') {
      ctx.beginPath(); ctx.ellipse(s.x, s.y, s.rx, s.ry, s.rot, 0, 7); ctx.fillStyle = s.fill; ctx.fill();
      if (s.stroke) { ctx.strokeStyle = s.stroke; ctx.lineWidth = s.sw ?? 2; ctx.stroke(); }
    } else {
      ctx.fillStyle = s.fill; ctx.textAlign = s.anchor === 'middle' ? 'center' : s.anchor === 'end' ? 'right' : 'left';
      ctx.font = s.clef ? `${s.size}px ${CLEF_FONT}` : `${s.weight ?? 400} ${s.size}px system-ui`; ctx.fillText(s.s, s.x, s.y);
    }
  }
}
