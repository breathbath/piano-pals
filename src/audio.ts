// Audio: smplr sampled grand piano (loaded from a CDN) with a small synth fallback.
interface Sampler { start(o: { note: number; velocity: number; time: number; duration: number }): void }

let ac: AudioContext | undefined;
let piano: Sampler | null = null;
export let pianoStatus: 'loading' | 'ready' | 'synth' = 'loading';
export const audioContext = () => ac;

export function audio(): AudioContext {
  if (!ac) ac = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  if (ac.state === 'suspended') void ac.resume();
  return ac;
}

export async function loadPiano(onChange: () => void) {
  try {
    const url = 'https://esm.sh/smplr';
    const { SplendidGrandPiano } = await import(/* webpackIgnore: true */ url);
    const p = new SplendidGrandPiano(audio());
    await p.load;
    piano = p; // only use the piano once its samples are loaded; until then the synth plays
    pianoStatus = 'ready';
  } catch (e) { console.warn('smplr failed, using synth', e); piano = null; pianoStatus = 'synth'; }
  onChange();
}

export function tone(m: number, dur = 0.9, when = 0) {
  const a = audio(), t = when || a.currentTime;
  if (piano) { piano.start({ note: m, velocity: 85, time: t, duration: dur }); return; }
  const f = 440 * 2 ** ((m - 69) / 12), g = a.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + Math.max(dur, 0.5) + 0.6);
  g.connect(a.destination);
  ([[f, 'triangle', 1], [f * 2, 'sine', 0.3]] as const).forEach(([fr, type, v]) => {
    const o = a.createOscillator(), og = a.createGain();
    o.type = type; o.frequency.value = fr; og.gain.value = v; o.connect(og); og.connect(g);
    o.start(t); o.stop(t + dur + 1.2);
  });
}

/** Plain <audio> beep (no Web Audio): tells "Web Audio problem" from "computer output problem". */
export function basicBeep() {
  const sr = 8000, n = sr * 0.6, v = new DataView(new ArrayBuffer(44 + n * 2));
  const w = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(2 * Math.PI * 440 * i / sr) * 12000 * Math.min(1, (n - i) / 800), true);
  const a = new Audio(URL.createObjectURL(new Blob([v], { type: 'audio/wav' })));
  a.play().catch((e) => alert('Basic beep blocked: ' + e.message));
}
