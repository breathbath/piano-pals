// Moving progress between devices without any server: progress <-> a short text code (shown as a QR code / link).
// Pure functions (no DOM, no app state) so they are easy to test. Progress only ever grows (stars go up, items get visited),
// so merging two devices is conflict free: best stars win, visited marks are united.

export interface Snapshot { stars: Record<string, number>; seen: Record<string, boolean> }

const VERSION = '1.';
const ID_RE = /^[A-Za-z0-9_-]{1,16}$/;
const MAX_ITEMS = 1000;

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const w = stream.writable.getWriter();
  void w.write(bytes as BufferSource); void w.close();
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}
const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** "l1:3,e2:0,..." for every visited item (stars 0-3), sorted so the same progress always gives the same code. */
export async function encodeProgress(s: Snapshot): Promise<string> {
  const ids = [...new Set([...Object.keys(s.seen).filter((k) => s.seen[k]), ...Object.keys(s.stars).filter((k) => s.stars[k] > 0)])].sort();
  const text = ids.map((id) => `${id}:${Math.max(0, Math.min(3, Math.round(s.stars[id] || 0)))}`).join(',');
  return VERSION + toB64(await pipe(new TextEncoder().encode(text), new CompressionStream('deflate-raw')));
}

/** Inverse of encodeProgress. Throws on anything that is not a valid code (it may come from a link someone typed). */
export async function decodeProgress(code: string): Promise<Snapshot> {
  const c = code.trim();
  if (!c.startsWith(VERSION)) throw new Error('This is not a Piano Pals progress code.');
  let text: string;
  try { text = new TextDecoder().decode(await pipe(fromB64(c.slice(VERSION.length)), new DecompressionStream('deflate-raw'))); }
  catch { throw new Error('This progress code is damaged.'); }
  const out: Snapshot = { stars: {}, seen: {} };
  const parts = text ? text.split(',') : [];
  if (parts.length > MAX_ITEMS) throw new Error('This progress code is too big.');
  for (const p of parts) {
    const [id, st] = p.split(':'), n = Number(st);
    if (!ID_RE.test(id) || !Number.isInteger(n) || n < 0 || n > 3) throw new Error('This progress code is damaged.');
    out.seen[id] = true; if (n > 0) out.stars[id] = n;
  }
  return out;
}

/** Add `from` into `into` (mutates `into`). Returns how many items became visited or got more stars. */
export function mergeProgress(into: Snapshot, from: Snapshot): number {
  let changed = 0;
  for (const id of Object.keys(from.seen)) {
    const wasSeen = !!into.seen[id] || (into.stars[id] || 0) > 0, stars = from.stars[id] || 0;
    let better = !wasSeen;
    into.seen[id] = true;
    if (stars > (into.stars[id] || 0)) { into.stars[id] = stars; better = true; }
    if (better) changed++;
  }
  return changed;
}

const HASH_KEY = 'p=';
/** Link that opens the app and brings the progress along (kept in the #fragment, which is never sent to any server). */
export const linkFor = (base: string, code: string) => `${base.split('#')[0]}#${HASH_KEY}${code}`;
/** Accepts a whole link or just the code; returns the code or null. */
export function codeFromText(text: string): string | null {
  const t = text.trim(), i = t.indexOf(`#${HASH_KEY}`);
  const code = i >= 0 ? t.slice(i + 1 + HASH_KEY.length) : t;
  return code.startsWith(VERSION) ? code.split(/\s/)[0] : null;
}
