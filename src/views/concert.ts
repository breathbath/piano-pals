// Concert mode: a timed song with falling notes or moving sheet music; graded on timing.
import { audio, tone } from '../audio';
import { $ } from '../dom';
import { handFor, setHand } from '../hands';
import { sameNote } from '../input';
import { flash, keyEls, setTargets } from '../keyboard';
import { nav } from '../nav';
import { bindSpeed, speedControl } from '../speed';
import { drawCanvas, clefPrims, linesPrims, notePrims, PAPER } from '../staffdraw';
import { BOTTOM_LINE, isBass, mountStaff, stavesListeners } from '../staff';
import { HIGH, LOW, isBlack, noteName } from '../music';
import { persist, recordResult, state } from '../state';
import type { Concert } from '../types';
import { applyKb, enterForNext, ibtn, ICON, panel, setView } from '../ui';

let outsideBound = false; // one document listener for all concerts: a tap outside the drop-down closes it
if (!outsideBound) { outsideBound = true; document.addEventListener('pointerdown', (e) => { const mm = document.getElementById('moremenu'); if (mm && !mm.hidden && !(e.target as Element).closest('#moremenu, #more')) { mm.hidden = true; document.getElementById('more')?.classList.remove('sel'); } }); }

interface Ev { m: number; t: number; d: number; st: number; played?: boolean; sounded?: boolean }

export function runConcert(song: Concert) {
  let raf = 0;
  const geo: { W: number; H: number; keys: Record<number, { x: number; w: number }> } = { W: 0, H: 0, keys: {} };
  const cv = $<HTMLCanvasElement>('#fall'), ctx = cv.getContext('2d')!;
  setView('concert', 'Concert: ' + song.title);

  const bp = $('#bigplay'); let downX = 0, downY = 0;
  bp.onpointerdown = (e) => { downX = e.clientX; downY = e.clientY; };
  /** The centre button of the stage: shows an icon (or nothing) and says what a tap on the stage does. */
  const stageBtn = (icon: string | null, tap: (() => void) | null) => {
    bp.classList.toggle('show', !!icon); bp.classList.toggle('off', !tap); bp.querySelector('.ic')!.innerHTML = icon || ''; bp.onpointerup = tap ? (e) => { if (Math.hypot(e.clientX - downX, e.clientY - downY) < 24) tap(); } : null; // a tap with a slightly sliding finger still counts (a plain click is dropped when the page starts to scroll)
    bp.onclick = tap ? (e) => { if (e.detail === 0) tap(); } : null; // keyboard (Enter / Space) on the focused button
    bp.setAttribute('aria-label', icon === ICON.restart ? 'Play again' : icon ? 'Play' : 'Pause');
  };
  let inMenu = false, onResult = false; // the second-staff button in the top bar redraws the preview in the menu and on the result screen
  const onStaves = () => { if (inMenu) menu(); else if (onResult) start(false, true); };
  stavesListeners.add(onStaves);
  /** The top bar of a concert: the SAME buttons in the same places in every state (waiting, playing, listening, result); only icons and what they do change. */
  let halt = () => {}; // stops whatever is running (set by start)
  const bar = (mode: 'idle' | 'play' | 'demo' | 'result', stat = '') => {
    const staff = state.concertView === 'staff';
    document.getElementById('moremenu')?.remove();
    panel(`<div class="side">${ibtn('restart', ICON.restart, 'Restart')}${ibtn('nextItem', ICON.next, 'Next', mode === 'result')}${ibtn('skill', ICON.map, 'Skill map')}${ibtn('more', ICON.more, 'Settings: speed, view, listen')}<span class="stat">${stat}</span></div>`);
    // the less used controls live in a drop-down under the "more" button
    document.body.insertAdjacentHTML('beforeend', `<div id="moremenu" hidden>${speedControl()}
      <div class="mrow"><button class="${!staff ? 'sel' : 'alt'}" data-v="drops"><span class="mi">💧</span><span>Falling notes</span></button><button class="${staff ? 'sel' : 'alt'}" data-v="staff"><span class="mi">🎼</span><span>Sheet music</span></button></div>
      <button id="demo" class="alt"><span class="mi">👂</span><span>Listen to the tune</span></button>
      <div class="mrow"><button id="mstaves" class="${state.twoStaves ? 'sel' : 'alt'}"><span class="mi">🎼</span><span>Two staves</span></button><button id="mhand" class="${state.hands ? 'sel' : 'alt'}"><span class="mi">✋</span><span>Hand hints</span></button><button id="mlbl" class="${state.labels ? 'sel' : 'alt'}"><span class="mi mt">Aa</span><span>Key names</span></button></div></div>`);
    const mm = $('#moremenu'), close = () => { mm.hidden = true; $('#more').classList.remove('sel'); };
    $('#more').onclick = (e) => { e.stopPropagation(); mm.hidden = !mm.hidden; $('#more').classList.toggle('sel', !mm.hidden); };
    mm.onclick = (e) => e.stopPropagation();
    // the page-wide tool buttons are hidden in a concert; these ones press them (the logic stays where it was)
    for (const [mid, oid] of [['mstaves', 'stavesBtn'], ['mhand', 'handBtn'], ['mlbl', 'lblBtn']]) {
      const mb = $(mid === 'mstaves' ? '#mstaves' : mid === 'mhand' ? '#mhand' : '#mlbl');
      mb.onclick = () => { $('#' + oid).click(); const on = $('#' + oid).classList.contains('sel'); mb.classList.toggle('sel', on); mb.classList.toggle('alt', !on); };
    }
    $('#mstaves').classList.toggle('dis', !staff); // two staves only make sense for sheet music
    mm.querySelectorAll<HTMLElement>('[data-v]').forEach((b) => (b.onclick = () => { halt(); close(); state.concertView = b.dataset.v as 'drops' | 'staff'; persist(); menu(); }));
    $('#demo').onclick = () => { close(); halt(); start(true); };
    $('#nextItem').onclick = () => nav.next(song);
    $('#skill').onclick = () => (song.unit ? nav.openSkill(song.unit.id) : nav.home());
  };
  const menu = () => {
    halt = () => {};
    inMenu = true; onResult = false;
    cancelAnimationFrame(raf); state.handler = null; state.ignore = false; setTargets([]); ctx.clearRect(0, 0, cv.width, cv.height); applyKb();
    bar('idle'); bindSpeed();
    if (state.concertView === 'staff') start(false, true); // the sheet music is shown already in the menu
    const go = () => { if (inMenu) start(false); };
    $('#restart').onclick = go; stageBtn(ICON.play, go); state.handler = go; // a tap on the stage or any key (screen, MIDI or mic) starts the concert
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
    let paused = false, pauseAt = 0, pausedReal = 0;
    const clock = () => (paused ? pauseAt : performance.now() / 1000) - t0;
    const togglePause = () => {
      if (demo || done) return;
      const t = performance.now() / 1000;
      if (!paused) { paused = true; pauseAt = t; pausedReal = performance.now(); }
      else { t0 += t - pauseAt + 2 * beat; paused = false; }
      stageBtn(paused ? ICON.play : null, togglePause);
    };
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); togglePause(); } };
    if (!preview) { inMenu = false; onResult = false; addEventListener('keydown', onKey); state.cleanup = () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); removeEventListener('keydown', onKey); stavesListeners.delete(onStaves); }; }
    let pps = geo.H / 3 * state.speed; // falling speed follows the tempo: a faster setting also shortens the wait for notes to arrive
    let shownHits = 0, hits = 0, msg = '', msgT = 0, done = false;
    state.ignore = demo; setTargets([]);
    const a = preview ? null : audio();
    if (!preview) {
    bar(demo ? 'demo' : 'play', demo ? 'Listen…' : `<span class="score" id="score">⭐ 0/${notes.length}</span>`);
    halt = () => { done = true; cancelAnimationFrame(raf); removeEventListener('keydown', onKey); state.ignore = false; setTargets([]); };
    if (state.concertView !== 'staff') $('#panel').insertAdjacentHTML('beforeend', '<div class="mini" id="mini" aria-label="The next notes"></div>'); // falling notes: the next notes are still shown on a small staff
    if (!preview) stageBtn(null, demo ? () => { halt(); menu(); } : togglePause); // a tap on the stage: pause / resume, or stop the listening // a preview must not take over the button (menu: start, result: play again)
    $('#restart').onclick = () => { halt(); setHand(null); start(false); };
    bindSpeed(() => { // speed change while playing: the notes' times are rescaled, the song position stays where it is
      const cur = clock(), ratio = curSpeed / state.speed; curSpeed = state.speed; beat *= ratio; pps = geo.H / 3 * state.speed;
      for (const n of notes) { n.t *= ratio; n.d *= ratio; }
      t0 = (paused ? pauseAt : performance.now() / 1000) - cur * ratio;
    });
    if (!demo) state.handler = (m) => {
      if (paused) { if (performance.now() - pausedReal > 400) togglePause(); return; } // any key goes on from the pause (not the one that was pressed to stop)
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
      const staffLines = (x1: number, x2: number) => drawCanvas(ctx, linesPrims(x1, x2, two ? [ybT, ybB] : [yb], gap));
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
          const hot = demo ? (now >= n.t && now < n.t + n.d) : n === nextN; // the note that is sounding now / the one to play next
          const col = n.st === 1 ? '#2fa56c' : n.st === 2 ? '#bbb' : n === badN && now - badT < 0.5 ? '#e0443e' : '#222';
          drawCanvas(ctx, notePrims({ m: n.m, x, base: yb, bottom, gap, col, beats: n.d / beat, hollowBg: n.st === 1 ? '#d6f5e5' : PAPER, glow: hot, label: { y: H - 4, s: noteName(n.m) } }));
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
        drawCanvas(ctx, clefPrims(two ? { treble: ybT, bass: ybB } : bass ? { bass: yb } : { treble: yb }, gap));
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
      if (now < 0 && !preview) { ctx.font = '700 64px system-ui'; ctx.fillText(String(Math.ceil(-now / beat)), W / 2, H / 2); }
      else if (!preview && msg && now - msgT < 0.8) { ctx.font = '700 28px system-ui'; ctx.fillText(msg, W / 2, 40); }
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
      bar('result', `<span class="stars" title="${hits} of ${notes.length} notes on time">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span> ${pct}%`); bindSpeed(); halt = () => {};
      $('#restart').onclick = restart;
      stageBtn(ICON.restart, restart);
      const shownAt = performance.now(); state.handler = () => { if (performance.now() - shownAt > 1000) restart(); }; // any key (screen, MIDI, mic) plays it again; the first second is ignored so the last note of the tune does not restart it
      onResult = true; if (state.concertView === 'staff') start(false, true); // the song stays on the staff on the result screen
      enterForNext(() => nav.next(song)); // a concert is something to play again: no automatic jump to the next item
    }
    if (preview) { paused = true; pauseAt = t0; frame(); } else raf = requestAnimationFrame(frame);
  }
  menu();
}
