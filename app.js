// Piano Pals — proof of concept. No build step; libraries load from CDN as ES modules.
const $ = (s) => document.querySelector(s);
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const noteName = (m) => NAMES[m % 12];
const isBlack = (m) => [1, 3, 6, 8, 10].includes(m % 12);
// Real-piano-like keyboard: 61 keys (C2..C7) on wide screens, 37 keys (C3..C6) on phones. Lessons live around middle C (C4 = 60).
const WIDE = innerWidth >= 1000;
const LOW = WIDE ? 36 : 48, HIGH = WIDE ? 96 : 84;

/* ---------- persistence ---------- */
const saved = JSON.parse(localStorage.getItem('pianoPals') || '{}');
const state = {
  input: saved.input || 'screen',
  midiSound: saved.midiSound ?? false, concertView: saved.concertView || 'drops', hands: saved.hands ?? true,
  labels: saved.labels ?? true,
  stars: saved.stars || {},
  handler: null, cleanup: null, ignore: false,
};
const persist = () => localStorage.setItem('pianoPals', JSON.stringify(
  { input: state.input, midiSound: state.midiSound, concertView: state.concertView, hands: state.hands, labels: state.labels, stars: state.stars }));

/* ---------- audio: smplr piano with synth fallback ---------- */
let ac, piano = null, pianoStatus = 'loading';
function audio() {
  if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
async function loadPiano() {
  try {
    const { SplendidGrandPiano } = await import('https://esm.sh/smplr');
    const p = new SplendidGrandPiano(audio());
    await p.load;
    piano = p; // only use the piano once its samples are loaded; until then the synth plays
    pianoStatus = 'ready';
  } catch (e) { console.warn('smplr failed, using synth', e); piano = null; pianoStatus = 'synth'; }
  updateBadge();
}
function tone(m, dur = 0.9, when = 0) {
  const a = audio(), t = when || a.currentTime;
  if (piano) { piano.start({ note: m, velocity: 85, time: t, duration: dur }); return; }
  const f = 440 * 2 ** ((m - 69) / 12), g = a.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + Math.max(dur, 0.5) + 0.6);
  g.connect(a.destination);
  [[f, 'triangle', 1], [f * 2, 'sine', 0.3]].forEach(([fr, type, v]) => {
    const o = a.createOscillator(), og = a.createGain();
    o.type = type; o.frequency.value = fr; og.gain.value = v; o.connect(og); og.connect(g);
    o.start(t); o.stop(t + dur + 1.2);
  });
}

// plain <audio> beep (no Web Audio) to tell apart "Web Audio problem" from "computer output problem"
function basicBeep() {
  const sr = 8000, n = sr * 0.6, v = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(2 * Math.PI * 440 * i / sr) * 12000 * Math.min(1, (n - i) / 800), true);
  const a = new Audio(URL.createObjectURL(new Blob([v], { type: 'audio/wav' }))); a.play().catch((e) => alert('Basic beep blocked: ' + e.message));
}

/* ---------- music staff (treble clef) ---------- */
const STEP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6], SHARPS = [1, 3, 6, 8, 10];
const diatonic = (m) => 7 * (Math.floor(m / 12) - 1) + STEP[m % 12];
// notes: midi list; cur = index of the note to play now (-1 none); done = how many are already played
function staffSVG(notes, cur = -1, done = 0, dx = 30, Wmin = 0, scale = 1) {
  const base = 80, half = 5, x0 = 52, H = 118, W = Math.max(x0 + dx * notes.length + 10, Wmin), pad = Math.max(0, (W - x0 - 10 - dx * notes.length) / 2);
  const y = (p) => base - p * half;
  let g = '';
  for (let p = 0; p <= 8; p += 2) g += `<line x1="4" x2="${W - 4}" y1="${y(p)}" y2="${y(p)}" stroke="#333" stroke-width="1.2"/>`;
  g += `<text x="6" y="${y(0) + 8}" font-size="66" fill="#222" font-family="'Noto Music','Apple Symbols','Segoe UI Symbol',serif">\u{1D11E}</text>`;
  notes.forEach((m, k) => {
    const p = diatonic(m) - 30, x = x0 + pad + dx * k + dx / 2; // 30 = E4, the bottom line
    const col = k < done ? '#2fa56c' : k === cur ? '#e6a800' : '#222';
    for (let q = -2; q >= p; q -= 2) g += `<line x1="${x - 11}" x2="${x + 11}" y1="${y(q)}" y2="${y(q)}" stroke="#333" stroke-width="1.2"/>`;
    for (let q = 10; q <= p; q += 2) g += `<line x1="${x - 11}" x2="${x + 11}" y1="${y(q)}" y2="${y(q)}" stroke="#333" stroke-width="1.2"/>`;
    if (k === cur) g += `<circle cx="${x}" cy="${y(p)}" r="12" fill="#ffd23f55"/>`;
    g += `<ellipse cx="${x}" cy="${y(p)}" rx="7.5" ry="5.2" transform="rotate(-20 ${x} ${y(p)})" fill="${col}"/>`;
    g += p >= 4 ? `<line x1="${x - 7}" x2="${x - 7}" y1="${y(p)}" y2="${y(p) + 30}" stroke="${col}" stroke-width="1.6"/>`
                : `<line x1="${x + 7}" x2="${x + 7}" y1="${y(p)}" y2="${y(p) - 30}" stroke="${col}" stroke-width="1.6"/>`;
    if (SHARPS.includes(m % 12)) g += `<text x="${x - 20}" y="${y(p) + 5}" font-size="16" fill="${col}">♯</text>`;
    g += `<text x="${x}" y="${H - 4}" font-size="12" text-anchor="middle" font-weight="700" fill="${col}">${noteName(m)}</text>`;
  });
  return `<svg width="${W * scale}" height="${H * scale}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
function mountStaff(el, notes, cur, done) {
  // fill the full width: scale the drawing up and spread the notes out; very long songs scroll sideways
  const cw = el.clientWidth || 600, sc = Math.min(2.6, Math.max(0.6, Math.min(cw / 380, innerHeight * 0.3 / 118))), vw = cw / sc;
  const dx = Math.max(32, Math.min(150, (vw - 62) / notes.length));
  el.innerHTML = staffSVG(notes, cur, done, dx, vw, sc);
  el.scrollLeft = Math.max(0, (52 + dx * (Math.max(cur, 0) + 0.5)) * sc - cw / 2);
}

/* ---------- keyboard ---------- */
const keyEls = {};
let WHITES = [];
function buildKeyboard() {
  const kb = $('#kb'); kb.innerHTML = '';
  const whites = []; for (let m = LOW; m <= HIGH; m++) if (!isBlack(m)) whites.push(m);
  WHITES = whites;
  const w = 100 / whites.length;
  whites.forEach((m, i) => mk(m, 'white', i * w, w));
  whites.forEach((m, i) => { if (isBlack(m + 1) && m + 1 <= HIGH) mk(m + 1, 'black', (i + 1) * w - w * 0.3, w * 0.6); });
  function mk(m, cls, left, width) {
    const el = document.createElement('div');
    el.className = `key ${cls}`; el.dataset.m = m;
    el.style.left = left + '%'; el.style.width = width + '%';
    const oct = Math.floor(m / 12) - 1;
    el.innerHTML = `<span>${noteName(m)}${m % 12 === 0 ? `<small>${oct}</small>` : ''}${m === 60 ? '<br>★' : ''}</span>`;
    kb.appendChild(el); keyEls[m] = el;
  }
  const hand = document.createElement('div'); hand.id = 'hand'; kb.appendChild(hand);
  kb.classList.toggle('nolabels', !state.labels); kb.classList.toggle('many', whites.length > 22);
}
function flash(m, cls, ms = 300) {
  const el = keyEls[m]; if (!el) return;
  el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms);
}
let targets = [];
function setTargets(list) {
  targets.forEach((m) => keyEls[m]?.classList.remove('target'));
  targets = list; targets.forEach((m) => keyEls[m]?.classList.add('target'));
}
// on-screen keys (multi-touch via pointer events)
const heldPtr = new Map();
$('#kb').addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.key'); if (!el) return;
  e.preventDefault(); const m = +el.dataset.m; heldPtr.set(e.pointerId, m);
  el.classList.add('down'); noteOn(m, 'screen');
});
const release = (e) => { const m = heldPtr.get(e.pointerId); if (m != null) { keyEls[m].classList.remove('down'); heldPtr.delete(e.pointerId); } };
addEventListener('pointerup', release); addEventListener('pointercancel', release);

// computer keyboard: bottom row = C4..E5 (white Z X C V B N M , . /, black S D G H J L ;), top row = C5..C6 (white Q W E R T Y U I, black 2 3 5 6 7)
const KEYMAP = {
  KeyZ: 60, KeyS: 61, KeyX: 62, KeyD: 63, KeyC: 64, KeyV: 65, KeyG: 66, KeyB: 67, KeyH: 68, KeyN: 69, KeyJ: 70, KeyM: 71,
  Comma: 72, KeyL: 73, Period: 74, Semicolon: 75, Slash: 76,
  KeyQ: 72, Digit2: 73, KeyW: 74, Digit3: 75, KeyE: 76, KeyR: 77, Digit5: 78, KeyT: 79, Digit6: 80, KeyY: 81, Digit7: 82, KeyU: 83, KeyI: 84,
};
const KEYLABEL = { Comma: ',', Period: '.', Semicolon: ';', Slash: '/' };
const heldKeys = new Map();
addEventListener('keydown', (e) => {
  const m = KEYMAP[e.code];
  if (m == null || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault(); heldKeys.set(e.code, m);
  keyEls[m].classList.add('down'); noteOn(m, 'screen');
});
addEventListener('keyup', (e) => {
  const m = heldKeys.get(e.code); if (m == null) return;
  heldKeys.delete(e.code); keyEls[m].classList.remove('down');
});
// show the computer-key hint on each piano key (first mapping wins for the shared C5-E5 notes: the bottom row)
function addKeyHints() {
  const shown = {};
  for (const [code, m] of Object.entries(KEYMAP)) {
    if (shown[m]) continue; shown[m] = true;
    const i = document.createElement('i');
    i.textContent = KEYLABEL[code] || code.replace('Key', '').replace('Digit', ''); keyEls[m].appendChild(i);
  }
}

/* ---------- drawn hands above the keyboard ---------- */
const FINGER = ['', 'thumb', 'index', 'middle', 'ring', 'little'];
const wIdx = (m) => WHITES.indexOf(isBlack(m) ? m - 1 : m);
const sideName = (x) => (x === 'left' ? 'Left' : 'Right');
// Which finger plays notes[i], and where the hand sits. opts = { hand:{side,pos}, fingers:[...] } (both optional).
function handFor(opts, notes, i) {
  const side = (opts.hand && opts.hand.side) || 'right', n = notes[i];
  if (n == null) return null;
  let f, wpos;
  if (opts.fingers) {
    f = opts.fingers[i]; if (!f) return null;
    wpos = wIdx(n) - (side === 'right' ? f - 1 : 5 - f);
  } else { // automatic: one fixed hand position, only for tunes that fit under five white keys
    if (notes.some(isBlack)) return null;
    wpos = opts.hand && opts.hand.pos != null ? wIdx(opts.hand.pos) : Math.min(...notes.map(wIdx));
    const off = wIdx(n) - wpos; if (off < 0 || off > 4) return null;
    f = side === 'right' ? off + 1 : 5 - off;
  }
  return { side, wpos, active: f, tip: `${sideName(side)} hand · finger ${f} (${FINGER[f]})` };
}
// Resting hand for an explanation step: right = thumb on pos, left = little finger on pos.
function handRest(opts, notes) {
  const side = (opts.hand && opts.hand.side) || 'right';
  const pos = opts.hand && opts.hand.pos != null ? opts.hand.pos : notes && notes.length ? Math.min(...notes) : null;
  if (pos == null || isBlack(pos)) return null;
  return { side, wpos: wIdx(pos), active: null, tip: `${sideName(side)} hand: ${side === 'right' ? 'thumb (1)' : 'little finger (5)'} on ${noteName(pos)}` };
}

// Hand picture (hand.png: a right hand seen from the player's seat, drawn in Figma). Finger positions inside the picture (pixels):
const HAND_IMG = { w: 431, h: 551, x0: 125, per: 88.3, top: 10,                       // x0 = centre of the index finger, per = pixels per key
  fing: { 1: { x: 45, y: 185, rx: 32, ry: 62 }, 2: { x: 122, y: 120, rx: 42, ry: 80 }, 3: { x: 215, y: 95, rx: 44, ry: 88 }, 4: { x: 310, y: 110, rx: 38, ry: 70 }, 5: { x: 392, y: 195, rx: 32, ry: 65 } } };
// Quiz questions: the hand sits over the notes of the quiz if they fit under five white keys, otherwise it moves so the asked note is under the middle finger.
function handForQuiz(cur, pool) {
  const idx = pool.map(wIdx), lo = Math.min(...idx), hi = Math.max(...idx);
  const wpos = Math.max(0, Math.min(WHITES.length - 5, hi - lo <= 4 ? lo : wIdx(cur) - 2)), col = wIdx(cur) - wpos;
  if (col < 0 || col > 4) return null;
  return { side: 'right', wpos, active: col + 1, tip: `Right hand · finger ${col + 1} (${FINGER[col + 1]})` };
}
function setHand(spec) { state.handSpec = spec || null; applyHand(); }
function applyHand(over) {
  const spec = over || state.handSpec, on = !!(state.hands && spec), kb = $('#kb'), el = $('#hand');
  kb.classList.toggle('handon', on);
  const tip = $('#handtip'); if (tip) tip.textContent = on ? spec.tip : '';
  el.innerHTML = '';
  if (!on) return;
  // A picture of a curled right hand (thumb on the left); the left hand is the same picture mirrored. Index finger over the 2nd key, thumb over the 1st.
  const n = WHITES.length, kp = kb.clientWidth / n, H = kb.clientHeight, W = 5 * kp, I = HAND_IMG, s = kp / I.per, mir = spec.side === 'left';
  const ix = 1.5 * kp - I.x0 * s, iy = H * 0.3 - I.top * s, fade0 = H * 0.72, a = spec.active, F = I.fing;
  const P = (f) => ({ x: ix + F[f].x * s, y: iy + F[f].y * s, rx: F[f].rx * s, ry: F[f].ry * s });
  let g = `<defs><linearGradient id="hfd" x1="0" y1="${fade0}" x2="0" y2="${H}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
    <mask id="hms"><rect x="-50" y="-50" width="${W + 100}" height="${fade0 + 50}" fill="#fff"/><rect x="-50" y="${fade0}" width="${W + 100}" height="${H - fade0 + 2}" fill="url(#hfd)"/></mask>
    <mask id="hal" style="mask-type:alpha"><image href="hand.png" x="${ix}" y="${iy}" width="${I.w * s}" height="${I.h * s}"/></mask></defs>`;
  g += `<g transform="${mir ? `translate(${W} 0) scale(-1 1)` : ''}"><g mask="url(#hms)"><image href="hand.png" x="${ix}" y="${iy}" width="${I.w * s}" height="${I.h * s}"/>`;
  g += '</g></g>';
  for (let f = 1; f <= 5; f++) { const p = P(f), X = (mir ? 5 - f + .5 : f - .5) * kp, hot = f === a, fs = Math.max(15, kp * .42);   // numbers stay upright
    if (hot) g += `<circle cx="${X}" cy="${p.y}" r="${fs * .85}" fill="#ffd23f" stroke="#7a4a00" stroke-width="2"/>`;
    g += `<text x="${X}" y="${p.y + fs * .36}" text-anchor="middle" font-size="${fs}" font-weight="900" fill="${hot ? '#2b2d6e' : '#2a1608'}" style="paint-order:stroke;stroke:#fff;stroke-width:${hot ? 0 : 3.5}px;stroke-linejoin:round">${f}</text>`; }
  const lx = ix + 235 * s, ly = iy + 300 * s;                                   // which hand: written on the back of the hand
  g += `<text x="${mir ? W - lx : lx}" y="${ly}" text-anchor="middle" font-size="${Math.max(12, kp * .3)}" font-weight="800" letter-spacing="1" fill="#fff" style="paint-order:stroke;stroke:#a8764f;stroke-width:2.5px;stroke-linejoin:round">${mir ? 'LEFT' : 'RIGHT'}</text>`;
  const left = spec.wpos * kp;
  el.innerHTML = `<svg style="position:absolute;left:${left}px;top:0;overflow:visible" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
// the page HTML can be an old cached copy: create the button / load the parser ourselves if they are missing
if (!$('#handBtn')) { const b = document.createElement('button'); b.id = 'handBtn'; b.title = 'Show / hide hand hints'; b.textContent = '✋'; $('header').insertBefore(b, $('#badge')); }
$('#lblBtn').onclick = () => { state.labels = !state.labels; persist(); $('#kb').classList.toggle('nolabels', !state.labels); $('#lblBtn').classList.toggle('sel', state.labels); };
$('#lblBtn').classList.toggle('sel', state.labels);
$('#handBtn').onclick = () => { state.hands = !state.hands; persist(); $('#handBtn').classList.toggle('sel', state.hands); applyHand(); };
$('#handBtn').classList.toggle('sel', state.hands);

/* ---------- note input (screen / MIDI / microphone) ---------- */
function noteOn(m, source) {
  if (ac && ac.state !== 'running') ac.resume().then(updateBadge);
  if (source === 'screen') tone(m);
  else if (source === 'midi' && state.midiSound) tone(m);
  if (source !== 'screen') flash(m, 'down', 220);
  if (state.ignore) return;
  state.handler && state.handler(m, source);
}
const sameNote = (a, b) => a === b || (state.input === 'mic' && a % 12 === b % 12); // mic: forgive octave errors

let midiCount = 0, micOn = false, midiErr = '';
async function initMidi() {
  midiErr = '';
  try {
    if (!navigator.requestMIDIAccess) throw new Error('This browser has no Web MIDI');
    const acc = await navigator.requestMIDIAccess();
    const hook = () => {
      midiCount = 0;
      acc.inputs.forEach((inp) => { inp.onmidimessage = onMidi; midiCount++; });
      updateBadge(); if (document.body.dataset.view === 'home') renderHome();
    };
    acc.onstatechange = hook; hook();
  } catch (e) { midiErr = e.message; updateBadge(); renderHome(); }
}
function onMidi(e) {
  const [st, n, v] = e.data, cmd = st & 0xf0;
  if (cmd === 0x90 && v > 0) noteOn(n, 'midi');
}

let micTimer, micStream, detector, micErr = '';
async function startMic() {
  micErr = '';
  try {
    const { PitchDetector } = await import('https://esm.sh/pitchy');
    const a = audio();
    micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const an = a.createAnalyser(); an.fftSize = 2048;
    a.createMediaStreamSource(micStream).connect(an);
    detector = PitchDetector.forFloat32Array(an.fftSize);
    const buf = new Float32Array(an.fftSize);
    let cand = -1, cnt = 0, env = 0, armed = true, last = -1;
    micOn = true; updateBadge();
    micTimer = setInterval(() => {
      an.getFloatTimeDomainData(buf);
      let s = 0; for (const x of buf) s += x * x; const rms = Math.sqrt(s / buf.length);
      if (rms < 0.008) { cand = -1; cnt = 0; armed = true; last = -1; env = 0; return; }
      if (rms > env * 1.4 + 0.004) armed = true; // new attack, allows repeating the same note
      env = Math.max(rms, env * 0.97);
      const [f, clarity] = detector.findPitch(buf, a.sampleRate);
      if (clarity < 0.9 || f < 200 || f > 1200) return;
      const fm = 69 + 12 * Math.log2(f / 440), m = Math.round(fm);
      if (Math.abs(fm - m) > 0.4) return;
      if (m === cand) cnt++; else { cand = m; cnt = 1; }
      if (cnt >= 3 && (armed || m !== last)) { armed = false; last = m; noteOn(m, 'mic'); }
    }, 25);
  } catch (e) { micErr = e.message || String(e); stopMic(); renderHome(); }
}
function stopMic() {
  clearInterval(micTimer); micStream?.getTracks().forEach((t) => t.stop()); micStream = null; micOn = false; updateBadge();
}
function setInput(mode) {
  state.input = mode; persist(); stopMic();
  if (mode === 'midi') initMidi(); else if (mode === 'mic') startMic();
  updateBadge(); renderHome();
}
function updateBadge() {
  const bits = [];
  bits.push(state.input === 'midi' ? `🎹 ${midiCount} device${midiCount === 1 ? '' : 's'}`
    : state.input === 'mic' ? (micOn ? '🎤 listening' : '🎤 off') : '👆 screen');
  bits.push(ac ? `audio: ${ac.state}` : 'audio: not started');
  bits.push(pianoStatus === 'ready' ? '🔊 piano' : pianoStatus === 'loading' ? '⏳ loading sound' : '🔊 synth');
  $('#badge').textContent = bits.join('  ·  ');
}

/* ---------- content ---------- */
// Content (lessons, exercises, concerts) lives in content/*.txt, parsed by dsl.js. Fetched uncached so edits show up right after a push.
let LESSONS = [], EXERCISES = [], SONGS = [], contentErrors = [], contentLoaded = false;
async function loadContent() {
  const get = async (f) => {
    const r = await fetch(`content/${f}?v=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
    return r.text();
  };
  LESSONS = []; EXERCISES = []; SONGS = []; contentErrors = [];
  try {
    if (typeof parseContent === 'undefined') await new Promise((ok, no) => { const e = document.createElement('script'); e.src = 'dsl.js?v=' + Date.now(); e.onload = ok; e.onerror = () => no(new Error('cannot load dsl.js')); document.head.appendChild(e); });
    const files = (await get('index.txt')).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    for (const f of files) {
      try {
        const c = parseContent(await get(f));
        LESSONS.push(...c.lessons); EXERCISES.push(...c.exercises); SONGS.push(...c.songs);
        contentErrors.push(...c.errors.map((e) => `${f} ${e}`));
      } catch (e) { contentErrors.push(e.message); }
    }
  } catch (e) { contentErrors.push('Cannot load content: ' + e.message); }
  const seen = new Set();
  for (const x of [...LESSONS, ...EXERCISES, ...SONGS]) { if (seen.has(x.id)) contentErrors.push(`duplicate id "${x.id}"`); seen.add(x.id); }
  contentLoaded = true; renderHome();
}

/* ---------- views ---------- */
const panel = (h) => {
  const p = $('#panel'); p.innerHTML = h; const a = $('#actions'); a.innerHTML = '';
  const side = p.querySelector('.side'); if (side) { while (side.firstChild) a.appendChild(side.firstChild); side.remove(); } // controls live in the top bar
};
function setView(v, title) {
  state.cleanup && state.cleanup(); state.cleanup = null; state.handler = null; state.ignore = false;
  setTargets([]); setHand(null); document.body.dataset.view = v; $('#title').textContent = title || 'Piano Pals';
  $('#kb').classList.toggle('nolabels', !state.labels);
}
const starStr = (id) => { const n = state.stars[id] || 0; return '★'.repeat(n) + '☆'.repeat(3 - n); };

const ICON = {
  learn: '<svg viewBox="0 0 64 64"><path d="M32 12 8 24l24 12 24-12z" fill="#2a1f6b"/><path d="M16 31v10c0 4 7 8 16 8s16-4 16-8V31l-16 8z" fill="#3b2d8c"/><path d="M52 26v14" stroke="#ffd84a" stroke-width="3" stroke-linecap="round"/><circle cx="52" cy="43" r="3" fill="#ffd84a"/><g transform="translate(36 30) scale(1)"><path d="M10 2v14.2A5 5 0 1 0 14 21V8l10-2.4V17a5 5 0 1 0 4 4.8V0z" fill="#fff" transform="scale(.8)"/></g></svg>',
  ex: '<svg viewBox="0 0 64 64"><circle cx="30" cy="34" r="22" fill="#fff6e0"/><circle cx="30" cy="34" r="16" fill="#ec6b57"/><circle cx="30" cy="34" r="10" fill="#fff6e0"/><circle cx="30" cy="34" r="4.5" fill="#ec6b57"/><path d="M31 33 52 12" stroke="#3b2d8c" stroke-width="4" stroke-linecap="round"/><path d="M47 8l9-2-2 9-6-1z" fill="#3b2d8c"/></svg>',
  song: '<svg viewBox="0 0 64 64"><path d="M20 10l14 8-6 10-14-8z" fill="#3b2d8c"/><path d="M26 25 14 54h38L36 25z" fill="#ffe2c4" fill-opacity=".85"/><ellipse cx="33" cy="54" rx="22" ry="5" fill="#ffe2a0"/><path d="M10 54h46v3H10z" fill="#3b2d8c"/><path d="M46 12l1.8 4 4.2.4-3.2 2.8 1 4.2-3.8-2.2-3.8 2.2 1-4.2-3.2-2.8 4.2-.4z" fill="#fff"/></svg>'
};
let homeSec = 'main'; // main | learn | ex | song | settings
const SECTIONS = { learn: { title: 'Learn', list: () => LESSONS, kind: 'lesson', cls: 'm-learn' }, ex: { title: 'Exercises', list: () => EXERCISES, kind: 'ex', cls: 'm-ex' }, song: { title: 'Concerts', list: () => SONGS, kind: 'song', cls: 'm-song' } };
const starSum = (list) => { const got = list.reduce((t, x) => t + (state.stars[x.id] || 0), 0), max = list.length * 3; return max ? { got, max } : { got: 0, max: 0 }; };
function renderHome() {
  if (document.body.dataset.view !== 'home') return;
  const titleEl = $('#title'); titleEl.textContent = homeSec === 'main' ? 'Piano Pals' : homeSec === 'settings' ? 'Settings' : SECTIONS[homeSec].title;
  const loading = !contentLoaded ? '<p class="msg">Loading lessons…</p>' : '';
  const errors = contentErrors.length ? `<p class="msg" style="color:#ff9aa2">⚠️ Content problems:<br>${contentErrors.map((e) => e.replace(/</g, '&lt;')).join('<br>')}</p>` : '';
  if (homeSec === 'main') {
    const nextLesson = LESSONS.find((x) => !(state.stars[x.id] > 0)) || LESSONS[0];
    const stars = (list) => { const t = starSum(list); const n = t.max ? Math.round((t.got / t.max) * 3) : 0; return '★'.repeat(n) + '☆'.repeat(3 - n); };
    const mode = (sec, sub, cta) => `<button class="mode ${SECTIONS[sec].cls}" data-sec="${sec}"><div class="ico">${ICON[sec]}</div><div class="ttl">${SECTIONS[sec].title}</div><div class="sub">${sub}</div><div class="stars">${stars(SECTIONS[sec].list())}</div><div class="cta">${cta}</div></button>`;
    const arrow = '<span class="arrow"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>';
    panel(`${loading}${errors}<div class="modes">
      ${mode('learn', `${LESSONS.length} lessons with hands`, nextLesson ? `<span class="play" data-kind="lesson" data-id="${nextLesson.id}"><svg width="16" height="16" viewBox="0 0 24 24" fill="#2a1f6b"><path d="M6 3l15 9-15 9z"/></svg>Play</span>` : arrow)}
      ${mode('ex', `${EXERCISES.length} drills`, arrow)}
      ${mode('song', `${SONGS.length} songs on the big stage`, arrow)}</div>`);
    return;
  }
  if (homeSec === 'settings') {
    const inputBtn = (m, label) => `<button class="${state.input === m ? 'sel' : 'alt'}" data-input="${m}">${label}</button>`;
    panel(`<button class="alt back" data-sec="main">← Back</button>
      <div class="set"><h3>How will you play?</h3><div class="setup">${inputBtn('midi', '🎹 Keyboard (MIDI)')}${inputBtn('mic', '🎤 Piano sound (mic)')}${inputBtn('screen', '👆 Screen keys')}</div>
      <p class="msg">${midiErr ? '⚠️ ' + midiErr : micErr ? '⚠️ ' + micErr :
        state.input === 'midi' ? (midiCount ? `Found ${midiCount} MIDI device(s). Play a key!` : 'Plug in your keyboard (USB). Android needs a USB-OTG cable.') :
        state.input === 'mic' ? 'Put the phone near the piano. Play one note at a time, clearly.' : 'Tap the on-screen keys.'}</p></div>
      <div class="set"><h3>Sound</h3><div class="setup"><button class="alt" id="testsnd">🔊 Test sound</button><button class="alt" id="testsnd2">🔔 Basic beep</button>
        ${state.input === 'midi' ? `<button class="alt" id="msnd">Play sound here: ${state.midiSound ? 'on' : 'off'}</button>` : ''}</div></div>
      <div class="set"><h3>Screen</h3><div class="setup"><button class="alt" id="lbl">Note names: ${state.labels ? 'on' : 'off'}</button><button class="alt" id="force">🔄 Force refresh (clear cache)</button></div></div>`);
    return;
  }
  const sec = SECTIONS[homeSec], list = sec.list();
  panel(`<div class="side"><button class="alt back" data-sec="main">← Back</button></div>${loading}${errors}<div class="trail" id="trail"></div>`);
  drawTrail(sec, list);
}
// progress path (Duolingo style): units from easy to hard along a winding road; the first unfinished item is "next"
function drawTrail(sec, list) {
  const tr = $('#trail'); if (!tr || !list.length) return;
  const GAP = 132, PAD = 84, UGAP = 40, LS = 26, TOP = 76, BOT = TOP + 4 * LS, H = BOT + 78, DOT = 50;
  const cw = $('#panel').clientWidth - 32;
  const cur = Math.max(0, list.findIndex((x) => !(state.stars[x.id] > 0))), allDone = list.every((x) => state.stars[x.id] > 0);
  let cx = PAD; const xs = [], units = [], gates = [];
  list.forEach((x, i) => {
    const u = x.unit ? x.unit.id : '', last = units[units.length - 1];
    if (!last || last.id !== u) { if (last) { gates.push(cx + UGAP / 2 - GAP * 0 ); cx += UGAP; } units.push({ id: u, title: x.unit ? x.unit.title : '', from: i, to: i, x0: cx - PAD * 0.3 }); } else last.to = i;
    xs.push(cx + GAP / 2); cx += GAP; units[units.length - 1].x1 = cx - GAP / 2 + PAD * 0.3;
  });
  const total = cx + 30, off = Math.max(0, (cw - total) / 2), W = total + off * 2;
  gates.length = 0; units.forEach((u, k) => { if (k) gates.push((units[k - 1].x1 + u.x0) / 2); });
  const n = list.length, pitch = (i) => (n > 1 ? Math.round(1 + (i * 6) / (n - 1)) : 3); // easy = low note, hard = high note
  const ny = (i) => BOT - pitch(i) * (LS / 2);
  const progX = off + (allDone ? total - 30 : xs[cur] - GAP / 2);
  const line = (k, x2, cls) => `<line class="${cls}" x1="${off + 6}" x2="${x2}" y1="${TOP + k * LS}" y2="${TOP + k * LS}"/>`;
  let staff = ''; for (let k = 0; k < 5; k++) staff += line(k, off + total - 30, 'sl far') ; for (let k = 0; k < 5; k++) staff += line(k, progX, 'sl near');
  staff += `<line class="bar" x1="${off + 6}" x2="${off + 6}" y1="${TOP}" y2="${BOT}"/>`;
  gates.forEach((g) => { staff += `<line class="bar" x1="${off + g}" x2="${off + g}" y1="${TOP}" y2="${BOT}"/>`; });
  const ex = off + total - 30; staff += `<line class="bar" x1="${ex - 7}" x2="${ex - 7}" y1="${TOP}" y2="${BOT}"/><line class="bar thick" x1="${ex}" x2="${ex}" y1="${TOP}" y2="${BOT}"/>`;
  staff += `<text class="clef" x="${off + 12}" y="${BOT + 20}">\u{1D11E}</text>`;
  const nodes = list.map((x, i) => { const st = state.stars[x.id] || 0, st2 = i === cur && !allDone ? 'next' : st ? 'done' : 'todo', y = ny(i);
    return `<button class="node ${sec.cls} ${st2}" style="left:${off + xs[i]}px" data-kind="${sec.kind}" data-id="${x.id}">
      <span class="dot" style="top:${y - DOT / 2}px">${i + 1}${st2 === 'next' ? '<span class="here">Next!</span>' : ''}</span><span class="nm" style="top:${BOT + 18}px">${x.title.replace(/^Lesson \d+: /, '')}</span><span class="nstars" style="top:${BOT + 48}px">${starStr(x.id)}</span></button>`; }).join('');
  const banners = units.map((u) => {
    const got = list.slice(u.from, u.to + 1).reduce((t, x) => t + (state.stars[x.id] || 0), 0), max = (u.to - u.from + 1) * 3, l = off + u.x0, w = u.x1 - u.x0;
    const [num, ...rest] = u.title.split(' \u00b7 ');
    return u.title ? `<div class="unit ${sec.cls}" style="left:${l}px;width:${w}px"><b>${rest.length ? num : ''}</b><span>${rest.length ? rest.join(' \u00b7 ') : num}</span><i>\u2605 ${got}/${max}</i></div>` : ''; }).join('');
  tr.innerHTML = `<div class="road" style="width:${W}px;height:${H}px"><svg width="${W}" height="${H}">${staff}</svg>${banners}${nodes}</div>`;
  const c = tr.querySelector('.next, .node'); if (c && W > cw) tr.scrollLeft = Math.max(0, c.offsetLeft - cw / 2);
}
const onPanelClick = (e) => {
  const b = e.target.closest('button'); if (!b || document.body.dataset.view !== 'home') return;
  audio(); // unlock audio on first tap
  const play = e.target.closest('.play');
  if (play) { const x = LESSONS.find((l) => l.id === play.dataset.id); if (x) return runSteps(x); }
  if (b.dataset.sec) { homeSec = b.dataset.sec; return renderHome(); }
  if (b.dataset.input) return setInput(b.dataset.input);
  if (b.id === 'testsnd') { tone(60, 1); setTimeout(() => tone(64, 1), 350); setTimeout(() => tone(67, 1.5), 700); return updateBadge(); }
  if (b.id === 'testsnd2') { basicBeep(); return; }
  if (b.id === 'force') return forceRefresh();
  if (b.id === 'lbl') { state.labels = !state.labels; persist(); return renderHome(); }
  if (b.id === 'msnd') { state.midiSound = !state.midiSound; persist(); return renderHome(); }
  const { kind, id } = b.dataset;
  if (kind === 'lesson') runSteps(LESSONS.find((x) => x.id === id));
  if (kind === 'ex') runSteps(EXERCISES.find((x) => x.id === id));
  if (kind === 'song') runConcert(SONGS.find((x) => x.id === id));
};
$('#panel').addEventListener('click', onPanelClick); $('#actions').addEventListener('click', onPanelClick);
$('#gearBtn').onclick = () => { if (document.body.dataset.view === 'home') { homeSec = homeSec === 'settings' ? 'main' : 'settings'; renderHome(); } };
$('#homeBtn').onclick = goHome;
function goHome() { homeSec = 'main'; setView('home'); renderHome(); }

/* ---------- guided steps: info / play (wait mode) / quiz (check) ---------- */
function listen(notes, step = 0.55, handOf, restore) {   // handOf(i) -> hand spec of the i-th note; restore() puts the hand back afterwards
  const a = audio(); state.ignore = true;
  notes.forEach((m, i) => { tone(m, step * 0.9, a.currentTime + 0.05 + i * step); setTimeout(() => { flash(m, 'good', 350); if (handOf) setHand(handOf(i)); }, 50 + i * step * 1000); });
  setTimeout(() => { state.ignore = false; if (restore) restore(); }, notes.length * step * 1000 + 300);
}
function runSteps(def) {
  const run = { def, i: 0, mistakes: 0 };
  const dots = () => `<div class="dots">${def.steps.map((_, k) => (k < run.i ? '●' : k === run.i ? '◉' : '○')).join(' ')}</div>`;
  const next = () => { run.i++; show(); };
  const fb = (t, cls) => { const f = $('#fb'); if (f) { f.textContent = t; f.className = cls || ''; } };

  function show() {
    const s = def.steps[run.i];
    setView('lesson', def.title); setTargets([]);
    if (!s) return finish();
    if (s.type === 'info') {
      setTargets(s.show || []);
      panel(`<div class="row"><div class="grow"><h2>Let’s learn</h2><p>${s.text}</p><p class="handtip" id="handtip"></p></div>
        <div class="side"><button id="go">Next ▶</button></div></div>
        ${s.show ? '<div class="staff" id="staff"></div>' : ''}${dots()}`);
      if (s.show) mountStaff($('#staff'), s.show, -1, 0);
      if (s.hand || s.show) setHand(handRest(s, s.show));
      $('#go').onclick = next;
    } else if (s.type === 'play') {
      let idx = 0;
      panel(`<div class="row"><div class="grow"><h2>${s.title || 'Your turn!'}</h2><p>${s.text}</p><p class="handtip" id="handtip"></p><div id="fb"></div></div>
        <div class="side"><button id="listen" class="alt">🔊 Listen</button></div></div>
        <div class="staff" id="staff"></div>${dots()}`);
      $('#listen').onclick = () => listen(s.notes, 0.55, (i) => handFor(s, s.notes, i), () => setHand(handFor(s, s.notes, idx)));
      mountStaff($('#staff'), s.notes, 0, 0);
      setTargets([s.notes[0]]); setHand(handFor(s, s.notes, 0));
      state.handler = (m) => {
        const t = s.notes[idx];
        if (sameNote(m, t)) {
          flash(t, 'good'); idx++; mountStaff($('#staff'), s.notes, idx, idx);
          if (idx >= s.notes.length) { setTargets([]); state.handler = null; fb('Great job! ⭐', 'good'); setTimeout(next, 900); }
          else { setTargets([s.notes[idx]]); setHand(handFor(s, s.notes, idx)); }
        } else { run.mistakes++; flash(m, 'bad'); fb(`That was ${noteName(m)}. Look for the glowing ${noteName(t)}.`, 'bad'); }
      };
    } else if (s.type === 'quiz') {
      let n = 0, last = -1, wrong = 0, cur;
      const ask = () => {
        if (n >= s.count) return next();
        do { cur = s.pool[Math.floor(Math.random() * s.pool.length)]; } while (cur === last && s.pool.length > 1);
        last = cur; wrong = 0; setTargets([]); setHand(handForQuiz(cur, s.pool));
        panel(`<div class="row"><div class="grow"><h2>Check ${n + 1}/${s.count}</h2><p>${s.text}</p><p>Play this note:</p>
          <div class="big">${noteName(cur)}</div><div id="fb"></div></div></div>${dots()}`);
      };
      $('#kb').classList.add('nolabels');
      ask();
      state.handler = (m) => {
        if (m % 12 === cur % 12) { flash(m, 'good'); fb('Yes! ✓', 'good'); n++; state.handler = null; setTimeout(() => { state.handler = arguments_h; ask(); }, 600); }
        else { run.mistakes++; wrong++; flash(m, 'bad'); fb(`That was ${noteName(m)}, try again.`, 'bad'); if (wrong >= 2) setTargets(Object.keys(keyEls).map(Number).filter((k) => k % 12 === cur % 12)); }
      };
      const arguments_h = state.handler;
    }
  }
  function finish() {
    const stars = run.mistakes <= 1 ? 3 : run.mistakes <= 4 ? 2 : 1;
    state.stars[def.id] = Math.max(state.stars[def.id] || 0, stars); persist();
    setView('lesson', def.title);
    panel(`<h2>All done! ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</h2>
      <p>${run.mistakes} mistake${run.mistakes === 1 ? '' : 's'}. ${stars === 3 ? 'Perfect!' : 'Try again for more stars.'}</p>
      <div class="setup"><button id="again">Again</button><button id="home" class="alt">Menu</button></div>`);
    $('#again').onclick = () => runSteps(def); $('#home').onclick = goHome;
  }
  show();
}

/* ---------- concert mode: falling notes ---------- */
function runConcert(song) {
  let tempo = 0.75, raf, geo = {};
  const cv = $('#fall'), ctx = cv.getContext('2d');
  setView('concert', 'Concert: ' + song.title);
  const menu = () => {
    cancelAnimationFrame(raf); state.handler = null; state.ignore = false; setTargets([]); ctx.clearRect(0, 0, cv.width, cv.height);
    panel(`<div class="row"><div class="grow"><h2>${song.title}</h2><p>${state.concertView === 'staff' ? 'Play each note when it reaches the yellow line.' : 'Play each note when it reaches the keyboard.'}</p>
      <div class="setup"><button class="${tempo < 1 ? 'sel' : 'alt'}" data-t="0.75">🐢 Slow</button><button class="${tempo === 1 ? 'sel' : 'alt'}" data-t="1">🐇 Normal</button>
        <button class="${state.concertView !== 'staff' ? 'sel' : 'alt'}" data-v="drops">💧 Falling notes</button><button class="${state.concertView === 'staff' ? 'sel' : 'alt'}" data-v="staff">🎼 Sheet music</button></div></div>
      <div class="side"><button id="play">▶ Play</button><button id="demo" class="alt">👂 Listen</button></div></div>`);
    $('#panel').querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { tempo = +b.dataset.t; menu(); }));
    $('#panel').querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => { state.concertView = b.dataset.v; persist(); menu(); }));
    $('#play').onclick = () => start(false); $('#demo').onclick = () => start(true);
  };
  const resize = () => {
    const d = devicePixelRatio || 1, st = $('#stage');
    cv.width = st.clientWidth * d; cv.height = st.clientHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    geo.W = st.clientWidth; geo.H = st.clientHeight;
    const o = cv.getBoundingClientRect().left;
    for (const m in keyEls) { const r = keyEls[m].getBoundingClientRect(); geo[m] = { x: r.left - o, w: r.width }; }
  };
  addEventListener('resize', resize);
  const prevCleanup = () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); };
  state.cleanup = prevCleanup;

  function start(demo) {
    resize();
    const beat = 60 / (song.bpm * tempo), lead = 4 * beat;
    let b = 0; const notes = []; // R (rest, m = null) only advances time
    for (const [m, d] of song.notes) { if (m !== null) notes.push({ m, t: b * beat, d: d * beat, st: 0 }); b += d; }
    const midis = notes.map((n) => n.m); let lastK = -2;
    const t0 = performance.now() / 1000 + lead, win = state.input === 'mic' ? 0.6 : 0.35;
    const pps = geo.H / 3; let hits = 0, msg = '', msgT = 0, done = false;
    state.ignore = demo; setTargets([]);
    const a = audio();
    panel(`<div class="row"><div class="grow"><h2>${demo ? 'Listen…' : 'Play!'}</h2><div id="fb"></div></div>
      <div class="side"><button id="stop" class="alt">■ Stop</button></div></div>`);
    $('#stop').onclick = () => { done = true; menu(); };
    if (!demo) state.handler = (m) => {
      const now = performance.now() / 1000 - t0;
      let best = null;
      for (const n of notes) if (!n.st && sameNote(m, n.m) && Math.abs(n.t - now) <= win && (!best || Math.abs(n.t - now) < Math.abs(best.t - now))) best = n;
      if (best) { best.st = 1; hits++; const dt = now - best.t; flash(best.m, 'good');
        msg = Math.abs(dt) < 0.12 ? 'Perfect!' : dt < 0 ? 'A bit early' : 'A bit late'; msgT = now; }
      else { flash(m, 'bad'); msg = 'Oops'; msgT = now; }
    };
    if (demo) notes.forEach((n) => tone(n.m, n.d * 0.95, a.currentTime + lead + n.t));
    const frame = () => {
      if (done) return;
      const now = performance.now() / 1000 - t0, { W, H } = geo;
      ctx.clearRect(0, 0, W, H);
      const staffMode = state.concertView === 'staff', soon = [];
      const gap = Math.min(H / 10, 22), yb = H * 0.68, hitX = Math.max(gap * 9.5, W * 0.22), sx = W / 5, clefW = gap * 6;
      const yP = (p) => yb - p * gap / 2;
      const staffLines = (x1, x2) => { ctx.strokeStyle = '#333'; ctx.lineWidth = 1.2; for (let p = 0; p <= 8; p += 2) { ctx.beginPath(); ctx.moveTo(x1, yP(p)); ctx.lineTo(x2, yP(p)); ctx.stroke(); } };
      if (staffMode) { ctx.fillStyle = '#fffdf5'; ctx.fillRect(0, 0, W, H); staffLines(0, W); }
      else { ctx.fillStyle = '#ffffff10'; for (let m = LOW; m <= HIGH; m++) if (!isBlack(m) && geo[m]) ctx.fillRect(geo[m].x, 0, 1, H); }
      const nextN = notes.find((q) => !q.st && !q.played);
      const hotNow = (q) => (demo ? now >= q.t && now < q.t + q.d : q === nextN);
      for (const n of notes) {
        if (!n.st && now > n.t + win) n.st = 2;
        if (demo && !n.played && now >= n.t) { n.played = true; flash(n.m, 'good', n.d * 1000); }
        if (!n.st && n.t - now < 1 && n.t - now > -win) soon.push(n.m);
        if (staffMode) {
          const x = hitX + (n.t - now) * sx; if (x < -30 || x > W + 30) continue;
          const p = diatonic(n.m) - 30, y = yP(p), col = n.st === 1 ? '#2fa56c' : n.st === 2 ? '#bbb' : '#222';
          ctx.strokeStyle = '#333'; ctx.lineWidth = 1.2;
          for (let q = -2; q >= p; q -= 2) { ctx.beginPath(); ctx.moveTo(x - gap, yP(q)); ctx.lineTo(x + gap, yP(q)); ctx.stroke(); }
          for (let q = 10; q <= p; q += 2) { ctx.beginPath(); ctx.moveTo(x - gap, yP(q)); ctx.lineTo(x + gap, yP(q)); ctx.stroke(); }
          const hot = demo ? (now >= n.t && now < n.t + n.d) : n === nextN; // the note that is sounding now / the one to play next
          if (hot) { ctx.fillStyle = '#ffd23f99'; ctx.beginPath(); ctx.arc(x, y, gap * 1.7, 0, 7); ctx.fill(); }
          // note shape shows the length: whole (hollow, no stem), half (hollow + stem), quarter (filled + stem), eighth (+ flag), dot = +50%
          const db = n.d / beat, whole = db >= 3.9, hollow = db >= 1.9, dotted = (db >= 2.9 && db < 3.9) || (db >= 1.4 && db < 1.9) || (db >= 0.7 && db < 0.9);
          const flags = db >= 0.9 ? 0 : db >= 0.45 ? 1 : 2, stemUp = p < 4;
          ctx.lineWidth = 1.8; ctx.strokeStyle = col; ctx.beginPath(); ctx.ellipse(x, y, gap * 0.78, gap * 0.54, whole ? 0 : -0.35, 0, 7);
          if (hollow) { ctx.fillStyle = n.st === 1 ? '#d6f5e5' : '#fffdf5'; ctx.fill(); ctx.lineWidth = 2.2; ctx.stroke(); } else { ctx.fillStyle = col; ctx.fill(); }
          if (!whole) {
            const sxp = x + (stemUp ? 1 : -1) * gap * 0.74, ye = y + (stemUp ? -3 : 3) * gap;
            ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(sxp, y); ctx.lineTo(sxp, ye); ctx.stroke();
            for (let f = 0; f < flags; f++) { const o = f * gap * 0.7 * (stemUp ? 1 : -1); ctx.beginPath(); ctx.moveTo(sxp, ye + o); ctx.quadraticCurveTo(sxp + gap * 0.9, ye + o + (stemUp ? 1 : -1) * gap * 0.6, sxp + gap * 0.7, ye + o + (stemUp ? 1 : -1) * gap * 1.4); ctx.stroke(); }
          }
          if (dotted) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + gap * 1.25, y + (p % 2 === 0 ? -gap * 0.5 : 0), gap * 0.18, 0, 7); ctx.fill(); }
          ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.font = `700 ${Math.max(11, gap * 0.9)}px system-ui`;
          if (SHARPS.includes(n.m % 12)) ctx.fillText('♯', x - gap * 1.6, y + gap * 0.4);
          ctx.fillText(noteName(n.m), x, H - 4);
          continue;
        }
        const g = geo[n.m]; if (!g) continue;
        const yB = H - (n.t - now) * pps, h = Math.max(n.d * pps - 4, 10);
        if (yB - h > H || yB < 0) continue;
        const bw = isBlack(n.m) ? g.w * 0.9 : g.w * 0.8;
        ctx.fillStyle = n.st === 1 ? '#6ee7a8' : n.st === 2 ? '#ffffff30' : isBlack(n.m) ? '#a78bfa' : '#ffd23f';
        ctx.beginPath(); ctx.roundRect(g.x + (g.w - bw) / 2, yB - h, bw, h, 8); ctx.fill();
      }
      if (staffMode) { // clef area hides notes that already passed; then the "play now" line
        ctx.fillStyle = '#fffdf5'; ctx.fillRect(0, 0, clefW, H); staffLines(0, clefW);
        ctx.fillStyle = '#222'; ctx.textAlign = 'left'; ctx.font = `${gap * 6.6}px 'Noto Music','Apple Symbols','Segoe UI Symbol',serif`; ctx.fillText('\u{1D11E}', 4, yb + gap * 0.8);
        ctx.fillStyle = '#ffd23faa'; ctx.fillRect(hitX - 2, 0, 4, H);
      }
      if (!staffMode) { // "play now" line: a note is played when it touches this line (right above the keys)
        const gl = ctx.createLinearGradient(0, H - 34, 0, H); gl.addColorStop(0, '#ffd23f00'); gl.addColorStop(1, '#ffd23f55');
        ctx.fillStyle = gl; ctx.fillRect(0, H - 34, W, 34);
        ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 8; ctx.fillStyle = '#ffd23f'; ctx.fillRect(0, H - 5, W, 4); ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffd23f'; ctx.font = '800 12px system-ui'; ctx.textAlign = 'right'; ctx.fillText('▼ PLAY HERE ▼', W - 10, H - 12);
      }
      if (!demo) setTargets(soon);
      const k = demo ? notes.findIndex((n) => now >= n.t && now < n.t + n.d) : notes.findIndex((n) => !n.st && !n.played);
      if (k !== lastK && !(demo && k < 0)) { lastK = k; const hs = k < 0 ? null : handFor(song, midis, k);
        setHand(hs); }   // the hand always shows the finger to use for the next note; the keyboard shows what was pressed
      ctx.fillStyle = staffMode ? '#333' : '#fff'; ctx.textAlign = 'center';
      if (now < 0) { ctx.font = '700 64px system-ui'; ctx.fillText(Math.ceil(-now / beat), W / 2, H / 2); }
      else if (msg && now - msgT < 0.8) { ctx.font = '700 28px system-ui'; ctx.fillText(msg, W / 2, 40); }
      ctx.font = '600 14px system-ui'; ctx.textAlign = 'left';
      if (!demo) ctx.fillText(`⭐ ${hits}/${notes.length}`, 10, 20);
      if (notes.every((n) => n.st || n.played) && now > notes[notes.length - 1].t + notes[notes.length - 1].d + 0.5) return end();
      raf = requestAnimationFrame(frame);
    };
    function end() {
      state.handler = null; state.ignore = false; setTargets([]);
      if (demo) return menu();
      const pct = Math.round((hits / notes.length) * 100), stars = pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 40 ? 1 : 0;
      if (stars) state.stars[song.id] = Math.max(state.stars[song.id] || 0, stars); persist();
      panel(`<h2>${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} ${pct}%</h2><p>${hits} of ${notes.length} notes on time. ${stars === 3 ? 'Standing ovation! 👏' : 'Practise a bit more and try again!'}</p>
        <div class="setup"><button id="again">Again</button><button id="home" class="alt">Menu</button></div>`);
      $('#again').onclick = menu; $('#home').onclick = goHome;
    }
    raf = requestAnimationFrame(frame);
  }
  menu();
}

/* ---------- cache control ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('no service worker', e));
async function forceRefresh() {
  try { (await navigator.serviceWorker.getRegistrations()).forEach((r) => r.unregister()); (await caches.keys()).forEach((k) => caches.delete(k)); } catch (e) {}
  location.reload();
}

/* ---------- boot ---------- */
buildKeyboard(); addKeyHints(); renderHome(); updateBadge(); loadContent();
if (state.input === 'midi') initMidi();
// the sound library needs a user gesture to start audio; load samples on first tap
// start loading the piano samples right away (a suspended AudioContext can still decode); gestures resume it later
loadPiano.started = true; loadPiano();

setInterval(updateBadge, 1000);
