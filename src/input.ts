// Note input: screen keys, USB MIDI keyboard, microphone pitch detection. Every source ends in noteOn().
import { PitchDetector } from 'pitchy';
import { audio, audioContext, pianoStatus, tone } from './audio';
import { $ } from './dom';
import { flash } from './keyboard';
import { nav } from './nav';
import { persist, state, type InputMode, type NoteSource } from './state';
import { noteLabel } from './music';
import { toast } from './ui';

export const input = { midiCount: 0, micOn: false, midiErr: '', micErr: '', micLevel: 0, micHeard: '' };

export function noteOn(m: number, source: NoteSource) {
  dispatchEvent(new Event('pp-note')); // a played note counts as activity (stops the automatic Next)
  const ac = audioContext();
  if (ac && ac.state !== 'running') void ac.resume().then(updateBadge);
  if (source === 'screen') tone(m);
  else if (source === 'midi' && state.midiSound) tone(m);
  if (source !== 'screen') flash(m, 'down', 220);
  if (state.ignore) return;
  state.handler?.(m, source);
}
/** mic mode forgives octave errors (the mic often confuses octaves) */
export const sameNote = (a: number, b: number) => a === b || (state.input === 'mic' && a % 12 === b % 12);

/* ---------- MIDI ---------- */
async function initMidi() {
  input.midiErr = '';
  try {
    if (!navigator.requestMIDIAccess) throw new Error('This browser has no Web MIDI');
    const acc = await navigator.requestMIDIAccess();
    const hook = () => {
      input.midiCount = 0;
      acc.inputs.forEach((inp) => { inp.onmidimessage = onMidi; input.midiCount++; });
      updateBadge(); if (document.body.dataset.view === 'home') nav.renderHome();
    };
    acc.onstatechange = hook; hook();
  } catch (e) { input.midiErr = (e as Error).message; updateBadge(); nav.renderHome(); }
}
function onMidi(e: MIDIMessageEvent) {
  const d = e.data; if (!d) return;
  const [st, n, v] = d;
  if ((st & 0xf0) === 0x90 && v > 0) noteOn(n, 'midi');
}

/* ---------- microphone ---------- */
let micTimer: number | undefined, micStream: MediaStream | null = null;
async function startMic() {
  input.micErr = '';
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('This page cannot use the microphone (it needs https and a modern browser)');
    const a = audio();
    micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const an = a.createAnalyser(); an.fftSize = 2048;
    a.createMediaStreamSource(micStream).connect(an);
    const detector = PitchDetector.forFloat32Array(an.fftSize);
    const buf = new Float32Array(an.fftSize);
    let cand = -1, cnt = 0, env = 0, armed = true, last = -1;
    input.micOn = true; updateBadge();
    micTimer = window.setInterval(() => {
      an.getFloatTimeDomainData(buf);
      let s = 0; for (const x of buf) s += x * x; const rms = Math.sqrt(s / buf.length);
      const lvl = rms < 0.008 ? 0 : rms < 0.02 ? 1 : rms < 0.05 ? 2 : rms < 0.12 ? 3 : 4; // a little level meter in the badge: shows the mic really hears something
      if (lvl !== input.micLevel) { input.micLevel = lvl; updateBadge(); }
      if (rms < 0.008) { cand = -1; cnt = 0; armed = true; last = -1; env = 0; return; }
      if (rms > env * 1.4 + 0.004) armed = true; // new attack, allows repeating the same note
      env = Math.max(rms, env * 0.97);
      const [f, clarity] = detector.findPitch(buf, a.sampleRate) as [number, number];
      if (clarity < 0.9 || f < 100 || f > 1200) return; // 100 Hz reaches the left-hand notes (C3 = 131 Hz)
      const fm = 69 + 12 * Math.log2(f / 440), m = Math.round(fm);
      if (Math.abs(fm - m) > 0.4) return;
      if (m === cand) cnt++; else { cand = m; cnt = 1; }
      if (cnt >= 3 && (armed || m !== last)) { armed = false; last = m; input.micHeard = noteLabel(m); updateBadge(); noteOn(m, 'mic'); }
    }, 25);
  } catch (e) {
    const n = (e as Error).name, msg = n === 'NotAllowedError' ? 'The microphone is blocked. Allow it in the browser (lock icon in the address bar) and choose Real piano again.' : n === 'NotFoundError' ? 'No microphone found.' : (e as Error).message || String(e);
    input.micErr = msg; stopMic(); toast(msg); nav.renderHome();
  }
}
function stopMic() {
  input.micLevel = 0; input.micHeard = ''; clearInterval(micTimer); micStream?.getTracks().forEach((t) => t.stop()); micStream = null; input.micOn = false; updateBadge();
}

export function setInput(mode: InputMode) {
  state.input = mode; persist(); stopMic();
  if (mode === 'midi') void initMidi(); else if (mode === 'mic') void startMic();
  updateBadge(); nav.renderHome();
}
export const startSavedInput = () => {
  if (state.input === 'midi') void initMidi();
  else if (state.input === 'mic') addEventListener('pointerdown', () => { if (!input.micOn) void startMic(); }, { once: true }); // browsers need a tap before the mic may start
};

export function updateBadge() {
  const ac = audioContext(), bits: string[] = [];
  bits.push(state.input === 'midi' ? `🎹 ${input.midiCount} device${input.midiCount === 1 ? '' : 's'}`
    : state.input === 'mic' ? (input.micOn ? `🎤 listening ${'▮'.repeat(input.micLevel)}${'▯'.repeat(4 - input.micLevel)}${input.micHeard ? ' · heard ' + input.micHeard : ''}` : '🎤 tap anywhere to start') : '👆 screen');
  bits.push(ac ? `audio: ${ac.state}` : 'audio: not started');
  bits.push(pianoStatus === 'ready' ? '🔊 piano' : pianoStatus === 'loading' ? '⏳ loading sound' : '🔊 synth');
  const text = bits.join('  ·  '), el = $('#badge');
  if (el.textContent !== text) el.textContent = text; // no DOM write when nothing changed
}
