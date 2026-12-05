// Concert mode: a timed song with falling notes or moving sheet music; graded on timing.
import { audio, tone } from '../audio';
import { $ } from '../dom';
import { handFor, setHand } from '../hands';
import { sameNote } from '../input';
import { flash, keyEls, setTargets } from '../keyboard';
import { nav } from '../nav';
import { bindSpeed, speedControl } from '../speed';
import { BOTTOM_LINE, isBass, mountStaff, stavesListeners } from '../staff';
import { HIGH, LOW, diatonic, isBlack, isSharp, noteName } from '../music';
import { persist, recordResult, state } from '../state';
import type { Concert } from '../types';
import { applyKb, autoAdvance, enterForNext, finishButtons, ibtn, ICON, panel, setView } from '../ui';

interface Ev { m: number; t: number; d: number; st: number; played?: boolean; sounded?: boolean }

export function runConcert(song: Concert) {
  let raf = 0;
  const geo: { W: number; H: number; keys: Record<number, { x: number; w: number }> } = { W: 0, H: 0, keys: {} };
  const cv = $<HTMLCanvasElement>('#fall'), ctx = cv.getContext('2d')!;
  setView('concert', 'Concert: ' + song.title);

  const bp = $('#bigplay');
  /** The centre button of the stage: shows an icon (or nothing) and says what a tap on the stage does. */
  const stageBtn = (icon: string | null, tap: (() => void) | null) => {
    bp.classList.toggle('show', !!icon); bp.classList.toggle('off', !tap); bp.querySelector('.ic')!.innerHTML = icon || ''; bp.onclick = tap ? () => tap() : null;
    bp.setAttribute('aria-label', icon === ICON.restart ? 'Play again' : icon ? 'Play' : 'Pause');
  };
  let inMenu = false, onResult = false; // the second-staff button in the top bar redraws the preview in the menu and on the result screen
  const onStaves = () => { if (inMenu) menu(); else if (onResult) start(false, true); };
  stavesListeners.add(onStaves);
  const menu = () => {
    inMenu = true; onResult = false;
    cancelAnimationFrame(raf); state.handler = null; state.ignore = false; setTargets([]); ctx.clearRect(0, 0, cv.width, cv.height); applyKb();
    // every control lives in the top bar (the panel stays empty), so the stage never changes size between menu, play and result
    panel(`<div class="side">${speedControl()}
        <button class="${state.concertView !== 'staff' ? 'sel' : 'alt'}" data-v="drops">💧 Falling notes</button><button class="${state.concertView === 'staff' ? 'sel' : 'alt'}" data-v="staff">🎼 Sheet music</button>
        <button id="demo" class="alt">👂 Listen</button></div>`);
    bindSpeed();
    document.querySelectorAll<HTMLElement>('#actions [data-v]').forEach((b) => (b.onclick = () => { state.concertView = b.dataset.v as 'drops' | 'staff'; persist(); menu(); }));
    if (state.concertView === 'staff') start(false, true); // the sheet music is shown already in the menu
    $('#demo').onclick = () => start(true);
    const go = () => { if (inMenu) start(false); };
    stageBtn(ICON.play, go); state.handler = go; // a tap on the stage or any key (screen, MIDI or mic) starts the concert
  };

  const resize = () => {
    const d = devicePixelRatio || 1, st = $('#stage');
    cv.width = st.clientWidth * d; cv.height = st.clientHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    geo.W = st.clientWidth; geo.H = st.clientHeight;
    const o = cv.getBoundingClientRect().left;
    for (const m in keyEls) { const r = keyEls[m].getBoundingClientRect(); geo.keys[+m] = { x: r.left - o, w: r.width }; }
  };
  addEventListener('resize', resize);
  state.cleanup = () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); stavesListeners.delete(onStaves); };

  function start(demo: boolean, preview = false) { // preview: draw one still frame of the song for the menu, nothing else
    resize();
    let beat = 60 / (song.bpm * state.speed), curSpeed = state.speed; const lead = 2 * beat; // two beats of count-in: long waits before the first note are annoying
    let b = 0; const notes: Ev[] = []; // R (rest, m = null) only advances time
    for (const [m, d] of song.notes) { if (m !== null) notes.push({ m, t: b * beat, d: d * beat, st: 0 }); b += d; }
    const midis = notes.map((n) => n.m); let lastK = -2;
    const bass = isBass(midis), bottom = bass ? BOTTOM_LINE.bass : BOTTOM_LINE.treble;
    // Notes are sorted by time, so each frame only walks the notes that can be on screen (lo..hi) instead of the whole song.
    let badN: Ev | null = null, badT = -9;
    let lo = 0, open = 0; // lo: first note that may still be visible; open: first note not yet hit / missed / played
    let t0 = performance.now() / 1000 + lead; const win = state.input === 'mic' ? 0.6 : 0.35;
    // Pause: the song clock stands still. On resume it goes back two beats, so you get a run-up to the note where you stopped.
    let paused = false, pauseAt = 0;
    const clock = () => (paused ? pauseAt : performance.now() / 1000) - t0;
    const togglePause = () => {
      if (demo || done) return;
      const t = performance.now() / 1000;
      if (!paused) { paused = true; pauseAt = t; state.ignore = true; }
      else { t0 += t - pauseAt + 2 * beat; paused = false; state.ignore = false; }
      stageBtn(paused ? ICON.play : null, togglePause);
      const b = document.getElementById('pause'); if (b) { b.innerHTML = paused ? ICON.play : ICON.pause; b.title = b.ariaLabel = paused ? 'Resume' : 'Pause'; }
    };
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); togglePause(); } };
    if (!preview) { inMenu = false; onResult = false; addEventListener('keydown', onKey); state.cleanup = () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); removeEventListener('keydown', onKey); stavesListeners.delete(onStaves); }; }
    let pps = geo.H / 3 * state.speed; // falling speed follows the tempo: a faster setting also shortens the wait for notes to arrive
    let shownHits = 0, hits = 0, msg = '', msgT = 0, done = false;
    state.ignore = demo; setTargets([]);
    const a = preview ? null : audio();
    if (!preview) {
    panel(`<div class="side">${demo ? '' : ibtn('pause', ICON.pause, 'Pause') + ibtn('restart', ICON.restart, 'Restart')}${ibtn('stop', ICON.stop, 'Stop')}${speedControl()}<span class="stat">${demo ? 'Listen…' : `<span class="score" id="score">⭐ 0/${notes.length}</span>`}</span></div>`);
    if (state.concertView !== 'staff') $('#panel').insertAdjacentHTML('beforeend', '<div class="mini" id="mini" aria-label="The next notes"></div>'); // falling notes: the next notes are still shown on a small staff
    stageBtn(null, demo ? null : togglePause);
    $('#stop').onclick = () => { done = true; removeEventListener('keydown', onKey); state.ignore = false; menu(); };
    bindSpeed(() => { // speed change while playing: the notes' times are rescaled, the song position stays where it is
      const cur = clock(), ratio = curSpeed / state.speed; curSpeed = state.speed; beat *= ratio; pps = geo.H / 3 * state.speed;
      for (const n of notes) { n.t *= ratio; n.d *= ratio; }
      t0 = (paused ? pauseAt : performance.now() / 1000) - cur * ratio;
    });
    if (!demo) $('#pause').onclick = togglePause;
    if (!demo) $('#restart').onclick = restart;
    if (!demo) state.handler = (m) => {
      if (paused) return;
      const now = clock();
      let best: Ev | null = null;
      for (const n of notes) if (!n.st && sameNote(m, n.m) && Math.abs(n.t - now) <= win && (!best || Math.abs(n.t - now) < Math.abs(best.t - now))) best = n;
      if (best) {
        best.st = 1; hits++; const dt = now - best.t; flash(best.m, 'good');
        msg = Math.abs(dt) < 0.12 ? 'Perfect!' : dt < 0 ? 'A bit early' : 'A bit late'; msgT = now;
      } else { flash(m, 'bad'); msg = 'Oops'; msgT = now; badN = null; for (const n of notes) if (!n.st && (!badN || Math.abs(n.t - now) < Math.abs(badN.t - now))) badN = n; badT = now; } // the staff note that was meant turns red for a moment
    };
    }

    const frame = () => {
      if (done) return;
      const now = clock() - (preview ? 1.3 : 0), { W, H } = geo; // the still preview shows the tune waiting to the right of the line, not already on it
      ctx.clearRect(0, 0, W, H);
      const staffMode = state.concertView === 'staff', soon: number[] = [];
      const two = state.concertView === 'staff' && state.twoStaves; // sheet music as a grand staff (treble above bass) so the second hand fits later; the setting can switch it to one staff for more room
      const stv = state.concertView === 'staff', gap = Math.min(H / (two ? 15 : stv ? 9.4 : 10), stv ? 24 : 22), ybT = two ? gap * 6.2 : stv ? gap * 6.4 : H * 0.68, ybB = ybT + gap * 6.6, yb = bass && two ? ybB : ybT, hitX = Math.max(gap * 7.2, W * 0.13), sx = W / 5 * state.speed, clefW = gap * 6;
      const yP = (p: number) => yb - p * gap / 2;
      const staffLines = (x1: number, x2: number) => { ctx.strokeStyle = '#333'; ctx.lineWidth = 1.2; for (const y0 of two ? [ybT, ybB] : [yb]) for (let p = 0; p <= 8; p += 2) { ctx.beginPath(); ctx.moveTo(x1, y0 - p * gap / 2); ctx.lineTo(x2, y0 - p * gap / 2); ctx.stroke(); } };
      if (staffMode) { ctx.fillStyle = '#fffdf5'; ctx.fillRect(0, 0, W, H); staffLines(0, W); }
      else { ctx.fillStyle = '#ffffff10'; for (let m = LOW; m <= HIGH; m++) if (!isBlack(m) && geo.keys[m]) ctx.fillRect(geo.keys[m].x, 0, 1, H); }
      while (lo < notes.length && notes[lo].t + notes[lo].d < now - 8) lo++; // 8 s margin: a resume goes back two beats
      while (open < notes.length && (notes[open].st || notes[open].played)) open++;
      const nextN = notes[open];
      for (let i = lo; i < notes.length; i++) {
        const n = notes[i];
        if (n.t - now > 6) break; // too far ahead to be visible or playable
        if (!n.st && now > n.t + win) n.st = 2;
        if (demo && !n.sounded && n.t - now < 0.2) { n.sounded = true; tone(n.m, n.d * 0.95, a!.currentTime + Math.max(0, n.t - now)); } // the demo sounds each note just before its time, so a speed change applies to the notes still to come
        if (demo && !n.played && now >= n.t) { n.played = true; flash(n.m, 'good', n.d * 1000); }
        if (!n.st && n.t - now < 1 && n.t - now > -win) soon.push(n.m);
        if (staffMode) {
          const x = hitX + (n.t - now) * sx; if (x < -30 || x > W + 30) continue;
          const p = diatonic(n.m) - bottom, y = yP(p), col = n.st === 1 ? '#2fa56c' : n.st === 2 ? '#bbb' : n === badN && now - badT < 0.5 ? '#e0443e' : '#222';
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
          if (isSharp(n.m)) ctx.fillText('♯', x - gap * 1.6, y + gap * 0.4);
          ctx.fillText(noteName(n.m), x, H - 4);
          continue;
        }
        const g = geo.keys[n.m]; if (!g) continue;
        const yB = H - (n.t - now) * pps, h = Math.max(n.d * pps - 4, 10);
        if (yB - h > H || yB < 0) continue;
        const bw = isBlack(n.m) ? g.w * 0.9 : g.w * 0.8;
        ctx.fillStyle = n.st === 1 ? '#6ee7a8' : n.st === 2 ? '#ffffff30' : isBlack(n.m) ? '#a78bfa' : '#ffd23f';
        ctx.beginPath(); ctx.roundRect(g.x + (g.w - bw) / 2, yB - h, bw, h, 8); ctx.fill();
      }
      if (staffMode) { // clef area hides notes that already passed; then the "play now" line
        ctx.fillStyle = '#fffdf5'; ctx.fillRect(0, 0, clefW, H); staffLines(0, clefW);
        ctx.fillStyle = '#2222222e'; ctx.textAlign = 'left'; ctx.font = `${gap * 4}px 'Noto Music','Apple Symbols','Segoe UI Symbol',serif`;
        if (two) { ctx.fillText('\u{1D11E}', 6, ybT - gap * 0.7); ctx.fillText('\u{1D122}', 8, ybB - gap * 0.8); } else if (bass) ctx.fillText('\u{1D122}', 8, yb - gap * 0.8); else ctx.fillText('\u{1D11E}', 6, yb - gap * 0.7);
        ctx.fillStyle = '#ffd23faa'; ctx.fillRect(hitX - 2, 0, 4, H);
      } else { // "play now" line: a note is played when it touches this line (right above the keys)
        const gl = ctx.createLinearGradient(0, H - 34, 0, H); gl.addColorStop(0, '#ffd23f00'); gl.addColorStop(1, '#ffd23f55');
        ctx.fillStyle = gl; ctx.fillRect(0, H - 34, W, 34);
        ctx.fillStyle = '#ffd23f44'; ctx.fillRect(0, H - 8, W, 10); ctx.fillStyle = '#ffd23f'; ctx.fillRect(0, H - 5, W, 4); // glow without shadowBlur (which is slow every frame)
        ctx.fillStyle = '#ffd23f'; ctx.font = '800 12px system-ui'; ctx.textAlign = 'right'; ctx.fillText('▼ PLAY HERE ▼', W - 10, H - 12);
      }
      if (!demo && !preview) setTargets(soon);
      let k = open < notes.length ? open : -1;
      if (demo) { k = -1; for (let i = lo; i < notes.length && notes[i].t <= now; i++) if (now < notes[i].t + notes[i].d) { k = i; break; } }
      if (!preview && k !== lastK && !(demo && k < 0)) { lastK = k; setHand(k < 0 ? null : handFor(song, midis, k)); const mini = document.getElementById('mini'); if (mini) { if (k < 0) mini.innerHTML = ''; else mountStaff(mini, [midis[k]], 0, 0); } } // the hand shows the finger for the next note; the keyboard shows what was pressed
      ctx.fillStyle = staffMode ? '#333' : '#fff'; ctx.textAlign = 'center';
      if (now < 0) { ctx.font = '700 64px system-ui'; ctx.fillText(String(Math.ceil(-now / beat)), W / 2, H / 2); }
      else if (msg && now - msgT < 0.8) { ctx.font = '700 28px system-ui'; ctx.fillText(msg, W / 2, 40); }
      ctx.font = '600 14px system-ui'; ctx.textAlign = 'left';
      if (!demo && hits !== shownHits) { shownHits = hits; const sc = document.getElementById('score'); if (sc) sc.textContent = `⭐ ${hits}/${notes.length}`; } // the score is real page text (readable on any background)
      if (paused && !preview) { ctx.fillStyle = '#0008'; ctx.fillRect(0, 0, W, H); } // the big play button in the middle says how to go on
      const lastN = notes[notes.length - 1];
      if (open >= notes.length && now > lastN.t + lastN.d + 0.5) return end();
      if (preview) return;
      raf = requestAnimationFrame(frame);
    };

    function restart() { done = true; cancelAnimationFrame(raf); removeEventListener('keydown', onKey); state.ignore = false; setHand(null); start(false); } // same song again from the count-in

    function end() {
      removeEventListener('keydown', onKey);
      state.handler = null; state.ignore = false; setTargets([]);
      if (demo) return menu();
      const pct = Math.round((hits / notes.length) * 100), st = pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 40 ? 1 : 0;
      recordResult(song.id, st);
      panel(`<div class="side">${finishButtons(song)}<span class="stat" title="${hits} of ${notes.length} notes on time"><span class="stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span> ${pct}%</span></div>`);
      stageBtn(ICON.restart, restart);
      onResult = true; if (state.concertView === 'staff') start(false, true); // the song stays on the staff on the result screen
      $('#nextItem').onclick = () => nav.next(song); $('#again').onclick = restart; enterForNext(() => nav.next(song)); if (nav.hasNext(song)) autoAdvance(() => nav.next(song));
      $('#skill').onclick = () => (song.unit ? nav.openSkill(song.unit.id) : nav.home());
    }
    if (preview) { paused = true; pauseAt = t0; frame(); } else raf = requestAnimationFrame(frame);
  }
  menu();
}
