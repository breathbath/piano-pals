// Glue between the saved progress (state) and the progress code: build the link / QR, and take progress in from a link.
import qrcode from 'qrcode-generator';
import { codeFromText, decodeProgress, encodeProgress, linkFor, mergeProgress } from './progress-link';
import { persist, state } from './state';

export async function progressLink(): Promise<string> {
  return linkFor(location.origin + location.pathname, await encodeProgress({ stars: state.stars, seen: state.seen }));
}

export function qrSvg(text: string): string {
  const q = qrcode(0, 'L'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
}

/** Merge progress from a pasted link / code or the page's own #p=... fragment. Returns a message for the player. */
export async function importProgress(text: string): Promise<{ ok: boolean; message: string }> {
  const code = codeFromText(text);
  if (!code) return { ok: false, message: 'That is not a Piano Pals progress link.' };
  try {
    const n = mergeProgress(state, await decodeProgress(code));
    persist();
    return { ok: true, message: n ? `Progress added: ${n} item${n === 1 ? '' : 's'} updated.` : 'Nothing new: this device already has that progress.' };
  } catch (e) { return { ok: false, message: (e as Error).message }; }
}

/** If the page was opened from a progress link (e.g. by scanning the QR code), take the progress in and clean the address bar. */
export async function importFromLocation(): Promise<{ ok: boolean; message: string } | null> {
  if (!location.hash.startsWith('#p=')) return null;
  const r = await importProgress(location.href);
  history.replaceState(null, '', location.pathname + location.search);
  return r;
}
