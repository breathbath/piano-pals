// Guided steps: info / play (waits for each right note) / chord / quiz (name -> key) / read (staff -> key) / ear (hear -> play back).
import { audio, tone } from '../audio';
import { $ } from '../dom';
import { FINGER, handFor, handForQuiz, handRest, setHand } from '../hands';
import { sameNote } from '../input';
import { WHITES, flash, keyEls, setTargets, wIdx } from '../keyboard';
import { nav } from '../nav';
import { noteLabel, noteName, pick } from '../music';
import type { HandView } from '../state';
import { markReviewed, persist, recordResult, state } from '../state';
import { mountStaff } from '../staff';
import type { Guided, Step } from '../types';
import { later } from '../timers';
import { autoAdvance, enterForNext, finishButtons, iconify, panel, setView } from '../ui';

/** Play notes as a demo; handOf(i) gives the hand for the i-th note, restore() puts the hand back afterwards. */
export function listen(notes: number[], step = 0.42 / state.speed, handOf?: (i: number) => ReturnType<typeof handFor>, restore?: () => void) {
  const a = audio(); state.ignore = true;
  notes.forEach((m, i) => {
    tone(m, step * 0.9, a.currentTime + 0.05 + i * step);
    later(() => { flash(m, 'good', 350); if (handOf) setHand(handOf(i)); }, 50 + i * step * 1000);
  });
  later(() => { state.ignore = false; restore?.(); }, notes.length * step * 1000 + 300);
}

export const stars = (mistakes: number) => (mistakes <= 1 ? 3 : mistakes <= 4 ? 2 : 1);

export function runSteps(def: Guided) {
  const run = { i: 0, mistakes: 0 };
  const dots = () => `<div class="dots">${def.steps.map((_, k) => (k < run.i ? '●' : k === run.i ? '◉' : '○')).join(' ')}</div>${def.optional && run.i === 0 ? '<button id="skipBonus" class="alt skipbonus">Skip this bonus ▶▶</button>' : ''}`;
  const next = () => { run.i++; show(); };
  let lastNotes: number[] | null = null; // the last tune of the lesson: it stays on the staff on the finish screen
  const fb = (t: string, cls?: string) => { const f = document.getElementById('fb'); if (f) { f.textContent = t; f.className = cls || ''; } };
  const pcKeys = (n: number) => Object.keys(keyEls).map(Number).filter((k) => k % 12 === n % 12);

  function show() {
    render();
    const sk = document.getElementById('skipBonus'); if (sk) sk.onclick = () => nav.next(def, true);
  }

  function render() {
    const s = def.steps[run.i];
    setView('lesson', def.title); setTargets([]);
    if (!s) return finish();
    switch (s.type) {
      case 'info': return showInfo(s);
      case 'play': return showPlay(s);
      case 'chord': return showChord(s);
      case 'finger': return showFinger(s);
      case 'slide': return showSlide(s);
      case 'walk': return showWalk(s);
      case 'octave': return showOctave(s);
      case 'near': return showNear(s);
      case 'beat': return showBeat(s);
      case 'quiz': case 'read': return showAsk(s);
      case 'ear': return showEar(s);
    }
  }

  function showInfo(s: Extract<Step, { type: 'info' }>) {
    // no glowing key here: a key lights up only while it is pressed (the staff and the hand show where it is)
    panel(`<div class="row"><div class="grow"><h2>Let’s learn</h2><p>${s.text}</p><p class="handtip" id="handtip"></p><div id="fb"></div></div>
      <div class="side"><button id="go">Next ▶</button></div></div>
      ${s.show ? '<div class="staff" id="staff"></div>' : ''}${dots()}`);
    if (s.show) mountStaff($('#staff'), s.show, -1, 0);
    if (s.show) state.handler = (m) => fb(s.show!.some((n) => sameNote(m, n)) ? '✓ That is it! Press the yellow Next ▶ button (top right) to go on.' : 'Try the glowing key.', s.show!.some((n) => sameNote(m, n)) ? 'good' : '');
    if (s.hand || s.show) setHand(handRest(s, s.show));
    $('#go').onclick = next;
  }

  function showPlay(s: Extract<Step, { type: 'play' }>) {
    let idx = 0; lastNotes = s.notes;
    panel(`<div class="row"><div class="grow"><h2>${s.title || 'Your turn!'}</h2><p>${s.text}</p><p class="handtip" id="handtip"></p><div id="fb"></div></div>
      <div class="side"><button id="listen" class="alt">🔊 Listen</button></div></div>
      <div class="staff" id="staff"></div>${dots()}`);
    $('#listen').onclick = () => listen(s.notes, undefined, (i) => handFor(s, s.notes, i), () => setHand(handFor(s, s.notes, idx)));
    mountStaff($('#staff'), s.notes, 0, 0);
    setTargets([s.notes[0]]); setHand(handFor(s, s.notes, 0));
    state.handler = (m) => {
      const t = s.notes[idx];
      if (sameNote(m, t)) {
        flash(t, 'good'); idx++; mountStaff($('#staff'), s.notes, idx, idx);
        if (idx >= s.notes.length) { setTargets([]); state.handler = null; fb('Great job! ⭐', 'good'); later(next, 900); }
        else { setTargets([s.notes[idx]]); setHand(handFor(s, s.notes, idx)); }
      } else { run.mistakes++; flash(m, 'bad'); fb(`That was ${noteName(m)}. Look for the glowing ${noteName(t)}.`, 'bad'); }
    };
  }

  // finger: a finger number glows on the drawn hand, press the key under it (no note names: it trains the hand, not the eyes)
  function showFinger(s: Extract<Step, { type: 'finger' }>) {
    const base = wIdx(s.pos), right = s.side === 'right', keyOf = (f: number) => WHITES[base + (right ? f - 1 : 5 - f)];
    let n = 0, last = 0, f = 1, wrong = 0, locked = false;
    const ask = () => {
      if (n >= s.count) return next();
      do { f = 1 + Math.floor(Math.random() * 5); } while (f === last);
      last = f; wrong = 0; locked = false; setTargets([]);
      const view: HandView = { side: s.side, wpos: base, active: f, tip: `${right ? 'Right' : 'Left'} hand · finger ${f} (${FINGER[f]})` };
      panel(`<div class="row"><div class="grow"><h2>Finger ${n + 1}/${s.count}</h2><p>${s.text}</p><p>Press the key under finger <b class="bigf">${f}</b> (${FINGER[f]}).</p><div id="fb"></div></div></div>${dots()}`);
      setHand(view);
    };
    ask();
    state.handler = (m) => {
      if (locked) return;
      if (sameNote(m, keyOf(f))) { locked = true; flash(m, 'good'); fb('Yes! ✓', 'good'); n++; later(ask, 500); }
      else { run.mistakes++; wrong++; flash(m, 'bad'); fb(`That was ${noteName(m)}. Which finger is number ${f}?`, 'bad'); if (wrong >= 2) setTargets([keyOf(f)]); }
    };
  }

  // beat: a metronome counts in, then every note must be pressed on its beat (right key AND right moment)
  function showBeat(s: Extract<Step, { type: 'beat' }>) {
    lastNotes = s.notes;
    panel(`<div class="row"><div class="grow"><h2>${s.title || 'In time!'}</h2><p>${s.text}</p><p class="handtip" id="handtip"></p><div class="big" id="cnt" style="font-size:42px">&nbsp;</div><div id="fb"></div></div>
      <div class="side"><button id="start">▶ Start</button></div></div><div class="staff" id="staff"></div>${dots()}`);
    mountStaff($('#staff'), s.notes, 0, 0); setHand(handFor(s, s.notes, 0));
    $('#start').onclick = () => {
      $('#start').setAttribute('disabled', 'true');
      const spb = 60 / s.bpm, win = Math.max(0.2, spb * 0.3), t0 = performance.now() / 1000 + 4 * spb;
      let idx = 0, hits = 0, done = false;
      const cnt = (t: string) => { const c = document.getElementById('cnt'); if (c) c.textContent = t; };
      for (let k = 0; k < 4 + s.notes.length; k++) later(() => { tone(k % 4 === 0 ? 96 : 91, 0.08); if (k < 4) cnt(String(k + 1)); else cnt('♪'.repeat(1)); }, k * spb * 1000);
      const advance = () => {
        idx++; mountStaff($('#staff'), s.notes, idx, idx);
        if (idx >= s.notes.length) { done = true; setTargets([]); state.handler = null; fb(`In time: ${hits} of ${s.notes.length} ⭐`, hits === s.notes.length ? 'good' : ''); cnt(' '); later(next, 1400); }
        else { setTargets([s.notes[idx]]); setHand(handFor(s, s.notes, idx)); }
      };
      s.notes.forEach((_, i) => later(() => { if (!done && idx === i) { run.mistakes++; fb('Missed it. Keep the beat going!', 'bad'); advance(); } }, (t0 - performance.now() / 1000 + i * spb + win) * 1000));
      setTargets([s.notes[0]]);
      state.handler = (m) => {
        if (done) return;
        const d = performance.now() / 1000 - (t0 + idx * spb);
        if (d < -win) { run.mistakes++; flash(m, 'bad'); fb(d < -spb ? 'Wait for the count-in…' : 'Too early! Wait for the beat.', 'bad'); return; }
        if (!sameNote(m, s.notes[idx])) { run.mistakes++; flash(m, 'bad'); fb(`That was ${noteName(m)}. Look for the glowing ${noteName(s.notes[idx])}.`, 'bad'); return; }
        flash(m, 'good'); hits++; fb(Math.abs(d) < win / 2 ? 'Perfect timing! ✓' : d < 0 ? 'A little early ✓' : 'A little late ✓', 'good'); advance();
      };
    };
  }

  // near: a note is shown on the staff; play the white key 1 (or 2) steps above or below it. Trains finding a note from its neighbour.
  function showNear(s: Extract<Step, { type: 'near' }>) {
    let n = 0, last = -1, cur = 0, up = true, wrong = 0, locked = false;
    const word = s.steps === 1 ? 'one key' : `${s.steps} keys`;
    const aim = () => WHITES[wIdx(cur) + (up ? s.steps : -s.steps)];
    const ask = () => {
      if (n >= s.count) return next();
      do { cur = pick(s.pool); } while (cur === last && s.pool.length > 1);
      last = cur; wrong = 0; locked = false; setTargets([]); setHand(null);
      up = s.dir === 'up' ? true : s.dir === 'down' ? false : Math.random() < 0.5;
      panel(`<div class="row"><div class="grow"><h2>Neighbour ${n + 1}/${s.count}</h2><p>${s.text}</p>
        <p>Play the white key <b>${word} ${up ? 'to the right ➡' : 'to the left ⬅'}</b> of this note.</p><div id="fb"></div></div><div class="bigarrow" aria-hidden="true">${up ? '' : '<b>⬅</b>'}<span>${s.steps}</span>${up ? '<b>➡</b>' : ''}</div></div>
        <div class="staff" id="staff"></div>${dots()}`);
      mountStaff($('#staff'), [cur], -1, 0, true);
      flash(cur, 'good', 900);
    };
    $('#kb').classList.add('nolabels');
    ask();
    state.handler = (m) => {
      if (locked) return;
      if (sameNote(m, aim())) { locked = true; flash(m, 'good'); fb(`Yes! That is ${noteName(m)} ✓`, 'good'); n++; later(ask, 700); return; }
      run.mistakes++; wrong++; flash(m, 'bad'); fb(`That was ${noteName(m)}. Start from the note on the staff and move ${word} ${up ? 'right' : 'left'}.`, 'bad');
      if (wrong >= 2) setTargets([aim()]);
    };
  }

  // octave: a note is shown on the staff; play the same note one octave higher or lower
  function showOctave(s: Extract<Step, { type: 'octave' }>) {
    let n = 0, last = -1, cur = 0, up = true, wrong = 0, locked = false;
    const ask = () => {
      if (n >= s.count) return next();
      do { cur = pick(s.pool); } while (cur === last && s.pool.length > 1);
      last = cur; wrong = 0; locked = false; setTargets([]); setHand(null);
      up = s.dir === 'up' ? true : s.dir === 'down' ? false : Math.random() < 0.5;
      panel(`<div class="row"><div class="grow"><h2>Octave ${n + 1}/${s.count}</h2><p>${s.text}</p>
        <p>Play <b>the same note</b>, one octave <b>${up ? 'higher ⬆' : 'lower ⬇'}</b>.</p><div id="fb"></div></div><div class="bigarrow" aria-hidden="true"><b>${up ? '⬆' : '⬇'}</b><span>8</span></div></div>
        <div class="staff" id="staff"></div>${dots()}`);
      mountStaff($('#staff'), [cur], -1, 0, true);
      flash(cur, 'good', 900);
    };
    $('#kb').classList.add('nolabels');
    ask();
    state.handler = (m) => {
      if (locked) return;
      const target = cur + (up ? 12 : -12);
      if (sameNote(m, target)) { locked = true; flash(m, 'good'); fb('Yes! Same name, new octave ✓', 'good'); n++; later(ask, 700); return; }
      run.mistakes++; wrong++; flash(m, 'bad');
      fb(m % 12 === cur % 12 ? `Right name, wrong octave. Go ${up ? 'up' : 'down'} to the next ${noteName(cur)}: seven white keys away.` : `That was ${noteName(m)}. Look for another ${noteName(cur)}, ${up ? 'higher' : 'lower'}.`, 'bad');
      if (wrong >= 2) setTargets([target]);
    };
  }

  // walk: each note in turn on the staff, its key lights up, a caption says where the note sits (line or gap)
  function showWalk(s: Extract<Step, { type: 'walk' }>) {
    panel(`<div class="row"><div class="grow"><h2>${s.title || 'Where does each note live?'}</h2><p>${s.text}</p><p class="cap" id="cap">&nbsp;</p><p class="handtip" id="handtip"></p></div>
      <div class="side"><button id="go">Next ▶</button></div></div><div class="staff" id="staff"></div>${dots()}`);
    $('#go').onclick = next;
    let k = 0;
    const move = () => {
      const i = k % s.notes.length, m = s.notes[i];
      mountStaff($('#staff'), s.notes, i, 0); setTargets([m]); setHand(handFor(s, s.notes, i)); // the hand stays on screen, over the key being named
      const cap = document.getElementById('cap'); if (cap) cap.textContent = `${noteLabel(m)}: ${s.caps[i] || ''}`;
      tone(m, 0.7); k++; later(move, 2800);
    };
    move();
  }

  // slide: the hand glides from one position to the next, over and over, with a few words under it
  function showSlide(s: Extract<Step, { type: 'slide' }>) {
    panel(`<div class="row"><div class="grow"><h2>${s.title || 'Watch the hand'}</h2><p>${s.text}</p><p class="cap" id="cap">&nbsp;</p></div>
      <div class="side"><button id="go">Next ▶</button></div></div>${dots()}`);
    $('#go').onclick = next;
    let k = 0;
    const move = () => {
      const pos = s.stops[k % s.stops.length], w = wIdx(pos);
      setTargets(WHITES.slice(w, w + 5)); setHand({ side: s.side, wpos: w, active: null, tip: '' });
      const cap = document.getElementById('cap'); if (cap) cap.textContent = s.caps[k % s.caps.length] || '';
      tone(pos, 0.5); k++; later(move, 2300);
    };
    move();
  }

  // chord: press every note of the chord, in any order
  function showChord(s: Extract<Step, { type: 'chord' }>) {
    const got = new Set<number>();
    panel(`<div class="row"><div class="grow"><h2>${s.title || 'Chord time!'}</h2><p>${s.text}</p><p class="handtip" id="handtip"></p><div id="fb"></div></div>
      <div class="side"><button id="listen" class="alt">🔊 Listen</button></div></div>
      <div class="staff" id="staff"></div>${dots()}`);
    const sound = () => { state.ignore = true; s.notes.forEach((m) => { tone(m, 1.2); flash(m, 'good', 700); }); later(() => { state.ignore = false; }, 800); };
    $('#listen').onclick = sound;
    mountStaff($('#staff'), s.notes, -1, 0);
    setTargets(s.notes); setHand(handRest(s, s.notes));
    state.handler = (m) => {
      const t = s.notes.find((n) => sameNote(m, n) && !got.has(n));
      if (t !== undefined) {
        got.add(t); flash(t, 'good');
        setTargets(s.notes.filter((n) => !got.has(n)));
        if (got.size >= s.notes.length) { state.handler = null; fb('Lovely chord! ⭐', 'good'); later(next, 900); }
        else fb(`${got.size} of ${s.notes.length}…`, 'good');
      } else if (!s.notes.some((n) => sameNote(m, n))) { run.mistakes++; flash(m, 'bad'); fb(`That was ${noteName(m)}. Press the glowing keys.`, 'bad'); }
    };
  }

  // quiz: the name is shown, press the key (any octave). read: the note is drawn on the staff, press exactly that key.
  function showAsk(s: Extract<Step, { type: 'quiz' | 'read' }>) {
    const read = s.type === 'read';
    let n = 0, last = -1, wrong = 0, cur = 0, locked = false;
    const ask = () => {
      if (n >= s.count) return next();
      do { cur = pick(s.pool); } while (cur === last && s.pool.length > 1);
      last = cur; wrong = 0; locked = false; setTargets([]); setHand(handForQuiz(cur, s.pool));
      panel(`<div class="row"><div class="grow"><h2>${read ? 'Read' : 'Check'} ${n + 1}/${s.count}</h2><p>${s.text}</p><p>${read ? 'Which key is this note?' : 'Play this note:'}</p>
        ${read ? '<div class="staff" id="staff"></div>' : `<div class="qrow"><div class="big">${noteName(cur)}</div><div class="staff" id="staff"></div></div>`}<div id="fb"></div></div></div>${dots()}`);
      mountStaff($('#staff'), [cur], -1, 0, false);
    };
    $('#kb').classList.add('nolabels');
    ask();
    // Several keys pressed together do not count: a right key is confirmed only when no other key follows (or came just before) within CHORD ms.
    const CHORD = 140;
    let pending = 0, badAt = -1e9;
    const handler = (m: number) => {
      if (locked) return;
      const ok = read ? sameNote(m, cur) : m % 12 === cur % 12;
      const tint = (c: string) => document.querySelectorAll('#staff ellipse, #staff line[stroke-width="1.6"]').forEach((e) => { e.setAttribute('fill', c); e.setAttribute('stroke', e.tagName === 'line' ? c : 'none'); });
      const now = performance.now();
      if (ok) {
        if (now - badAt < CHORD || pending) return; // part of a chord with a wrong key
        pending = window.setTimeout(() => {
          pending = 0; if (state.handler !== handler || locked) return;
          locked = true; flash(m, 'good'); tint('#2fa56c'); n++; later(ask, 600);
        }, CHORD);
        return;
      }
      if (pending) { clearTimeout(pending); pending = 0; }
      badAt = now;
      run.mistakes++; wrong++; flash(m, 'bad');
      tint('#e0443e'); later(() => { if (!locked) tint('#222'); }, 500);
      if (wrong >= 2) setTargets(read ? [cur] : pcKeys(cur));
    };
    state.handler = handler;
  }

  // ear: a short random tune is played, the learner plays it back
  function showEar(s: Extract<Step, { type: 'ear' }>) {
    let n = 0, idx = 0, wrong = 0, mel: number[] = [], locked = false;
    // the tune on the staff: notes appear while they are heard, then stay as the thing to play back (can be switched off for a harder game)
    const drawStaff = (reveal: number) => { const el = document.getElementById('staff'); if (el && state.earHints) mountStaff(el, mel, idx, idx, true, reveal); else if (el) el.innerHTML = ''; };
    const hear = () => {
      drawStaff(0);
      listen(mel, 0.46 / state.speed, (i) => { drawStaff(i + 1); return null; }, () => drawStaff(mel.length));
    };
    const draw = () => {
      const f = document.getElementById('prog'); if (f) f.textContent = mel.map((_, k) => (k < idx ? '●' : '○')).join(' ');
      drawStaff(mel.length);
    };
    const hintsLabel = () => `👁 Notes: ${state.earHints ? 'on' : 'off'}`;
    const ask = () => {
      if (n >= s.count) return next();
      mel = []; for (let k = 0; k < s.len; k++) { let m: number; do { m = pick(s.pool); } while (k && m === mel[k - 1] && s.pool.length > 1); mel.push(m); }
      idx = 0; wrong = 0; locked = false; setTargets([]); setHand(null);
      panel(`<div class="row"><div class="grow"><h2>Listen ${n + 1}/${s.count}</h2><p>${s.text}</p><p>Play the tune back.</p><div class="big" id="prog" style="font-size:32px"></div><div id="fb"></div></div>
        <div class="side"><button id="hints" class="alt">${hintsLabel()}</button><button id="listen" class="alt">🔊 Hear again</button></div></div>
        <div class="staff" id="staff"></div>${dots()}`);
      $('#listen').onclick = hear;
      $('#hints').onclick = () => { state.earHints = !state.earHints; persist(); $('#hints').classList.remove('ico'); $('#hints').title = ''; $('#hints').textContent = hintsLabel(); iconify(document); drawStaff(mel.length); };
      draw(); later(hear, 350);
    };
    ask();
    state.handler = (m) => {
      if (locked) return;
      if (sameNote(m, mel[idx])) {
        flash(m, 'good'); idx++; draw(); setTargets([]);
        if (idx >= mel.length) { locked = true; fb('Great ears! ✓', 'good'); n++; later(ask, 800); }
      } else {
        run.mistakes++; wrong++; flash(m, 'bad'); fb(`That was ${noteName(m)}. Listen again!`, 'bad');
        if (wrong >= 2) setTargets([mel[idx]]);
      }
    };
  }

  function finish() {
    const st = stars(run.mistakes);
    if (def.reviewOf) markReviewed(def.reviewOf); else recordResult(def.id, st);
    setView('lesson', def.title);
    const task = document.querySelector('#panel .grow p')?.innerHTML ?? ''; // the task text stays, so nothing jumps
    const praise = [['Wonderful! 🎉', 'Great job! 🌟', 'You did it! 🎶'], ['Good work! 👍', 'Nice playing! 🎵', 'Well done! 😊'], ['Good try! 💪', 'Keep going, it gets easier! 🌱', 'Practice makes perfect! 🎹']][3 - st >= 2 ? 2 : 3 - st][Math.floor(Math.random() * 3)];
    const grow = `<div class="row"><div class="grow"><p><b class="praise">${praise}</b></p>${task ? `<p>${task}</p>` : ''}<p>${st === 3 ? 'No mistakes at all!' : `${run.mistakes} mistake${run.mistakes === 1 ? '' : 's'}. Play it again for more stars.`}</p></div></div>`;
    panel(`${grow}<div class="side">${finishButtons(def.reviewOf ? undefined : def)}<span class="stat" title="${run.mistakes} mistake${run.mistakes === 1 ? '' : 's'}">All done! <span class="stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span> · ${run.mistakes} mistake${run.mistakes === 1 ? '' : 's'}</span></div>`);
    if (lastNotes) { $('#panel').insertAdjacentHTML('beforeend', '<div class="staff" id="staff"></div>'); mountStaff($('#staff'), lastNotes, -1, lastNotes.length); } // the tune stays on the staff, all green
    $('#nextItem').onclick = () => nav.next(def); $('#again').onclick = () => runSteps(def);
    if (!def.reviewOf) { enterForNext(() => nav.next(def)); if (nav.hasNext(def)) autoAdvance(() => nav.next(def)); }
    $('#skill').onclick = () => (def.unit ? nav.openSkill(def.unit.id) : nav.home());
  }
  show();
}
