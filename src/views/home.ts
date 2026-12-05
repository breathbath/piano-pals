// Home: the list of skills (cards with progress), one skill's path, and settings. Everything is open - progress only shows where you have been.
import { basicBeep, tone } from '../audio';
import { allItems, content, findItem, findSkill } from '../content';
import { $, escapeHtml } from '../dom';
import { input, midiReport, setInput, updateBadge } from '../input';
import { nav } from '../nav';
import { KIND_ICON, KIND_LABEL, byKind, firstUnfinishedSkill, progressOf, skillProgress } from '../progress';
import { isSeen, persist, state } from '../state';
import { buildReview, daysAway, lessonFor } from '../review';
import { panel, setView, currentView, toast } from '../ui';
import { drawSkillPath, skillHeader } from './skill';
import { importProgress, progressLink, qrSvg } from '../sync';

let section: 'main' | 'skill' | 'settings' = 'main', skillId = '';

export function openSkill(id: string) { section = 'skill'; skillId = id; setView('home'); renderHome(); }
export function goHome() { section = 'main'; setView('home'); renderHome(); }

const kindPips = (s: ReturnType<typeof findSkill>) => byKind(s!).map((g) =>
  `<span class="pip k-${g.kind}${g.progress.done ? ' full' : ''}" title="${KIND_LABEL[g.kind]}: ${g.progress.seen} of ${g.progress.total} visited">${KIND_ICON[g.kind]} ${g.progress.seen}/${g.progress.total}</span>`).join('');

export function renderHome() {
  if (currentView() !== 'home') return;
  const loading = !content.loaded ? '<p class="msg">Loading lessons…</p>' : '';
  const errors = content.errors.length ? `<p class="msg" style="color:#ff9aa2">⚠️ Content problems:<br>${content.errors.map(escapeHtml).join('<br>')}</p>` : '';
  const titleEl = $('#title');

  if (section === 'settings') {
    titleEl.textContent = 'Settings';
    const opt = (m: string, icon: string, name: string, hint: string) =>
      `<button class="opt${state.input === m ? ' on' : ''}" data-input="${m}" aria-pressed="${state.input === m}"><span class="oi">${icon}</span><b>${name}</b><small>${hint}</small></button>`;
    const sw = (id: string, label: string, on: boolean) =>
      `<button class="swrow" id="${id}" role="switch" aria-checked="${on}"><span>${label}</span><i class="knob${on ? ' on' : ''}"></i></button>`;
    const status = input.midiErr ? '⚠️ ' + input.midiErr : input.micErr ? '⚠️ ' + input.micErr :
      state.input === 'midi' ? (input.midiCount ? `Found ${input.midiCount} MIDI device(s). Play a key!` : 'Plug in your keyboard (USB). Android needs a USB-OTG cable.') :
      state.input === 'mic' ? 'Put the phone near the piano. Play one note at a time, clearly.' : 'Tap the on-screen keys.';
    const head = (icon: string, title: string) => `<h3><span class="hi">${icon}</span>${title}</h3>`;
    panel(`<div class="side"><button class="alt back" data-act="home">← Back</button></div>
      <div class="settings">
        <section class="card wide">${head('🎹', 'How will you play?')}
          <div class="opts">${opt('midi', '🎹', 'Keyboard', 'USB / MIDI')}${opt('mic', '🎤', 'Real piano', 'microphone')}${opt('screen', '👆', 'Screen keys', 'tap or type')}</div>
          <p class="hint">${status}</p>${state.input === 'midi' ? `<pre class="midilog">${escapeHtml(midiReport())}</pre><div class="btns"><button class="alt" id="mlog">↻ Refresh log</button></div>` : ''}</section>
        <section class="card">${head('🔊', 'Sound')}
          <div class="btns"><button class="alt" id="testsnd">🔊 Test sound</button><button class="alt" id="testsnd2">🔔 Basic beep</button></div>
          ${state.input === 'midi' ? sw('msnd', 'Play sound on this device', state.midiSound) : '<p class="hint">With a MIDI keyboard you can also play its sound here.</p>'}</section>
        <section class="card">${head('🖥️', 'Screen')}
          ${sw('kbd', 'On-screen keyboard', state.showKb)}
          ${sw('lbl', 'Note names on the keys', state.labels)}
          ${sw('two', 'Second staff in concert sheet music', state.twoStaves)}
          <div class="btns"><button class="alt" id="force">🔄 Force refresh</button></div>
          <p class="hint">Force refresh clears the saved copy of the app, in case an old version shows.</p></section>
        <section class="card wide">${head('📲', 'Take your progress to another device')}<div class="xfer"><div class="qr" id="qr">…</div>
          <div class="col"><p>This picture <b>contains your progress</b>: no account, nothing is stored anywhere. Scan it with the camera of the other device, or take a photo of it and scan the photo later.
            An older picture never removes progress, it only adds. Save a new picture now and then.</p>
            <div class="btns"><button class="alt" id="savepic">💾 Save picture</button><button class="alt" id="copylink">🔗 Copy link</button></div>
            <div class="paste"><input id="pasted" placeholder="Paste a link from another device"><button class="alt" id="addlink">➕ Add</button></div></div></div></section>
        <section class="card wide danger"><button class="alt" id="resetp">🗑️ Reset all progress</button><p class="hint">Forgets every star and visited mark on this device.</p></section>
      </div>`);
    void fillTransfer();
    return;
  }

  if (section === 'skill') {
    const skill = findSkill(skillId);
    if (!skill) { section = 'main'; return renderHome(); }
    titleEl.textContent = skill.title;
    const idx = content.skills.indexOf(skill), prev = idx > 0 ? content.skills[idx - 1] : null;
    const before = prev ? reviewBox(prev.id, `Before you start: a quick review of <b>${escapeHtml(prev.title.replace(/^\d+ · /, ''))}</b>`) : '';
    panel(`<div class="side"><button class="alt back" data-act="home">← All skills</button></div>${loading}${errors}${skillHeader(skill)}${before}<div class="trail" id="trail"></div>`);
    drawSkillPath(skill);
    return;
  }

  titleEl.textContent = 'Piano Pals';
  const all = progressOf(allItems()), cont = firstUnfinishedSkill(content.skills);
  const cards = content.skills.map((s) => {
    const p = skillProgress(s), num = s.title.split(' · ')[0], name = s.title.includes(' · ') ? s.title.split(' · ').slice(1).join(' · ') : s.title;
    const pct = p.total ? Math.round((p.seen / p.total) * 100) : 0;
    return `<button class="skill${p.done ? ' done' : ''}${s === cont ? ' cont' : ''}" data-skill="${s.id}">
      ${s === cont ? '<span class="ribbon">Continue</span>' : p.done ? '<span class="ribbon ok">✓ Done</span>' : ''}
      <span class="sn">${escapeHtml(num)}</span><span class="st">${escapeHtml(name)}</span><span class="sb">${escapeHtml(s.blurb)}</span>
      <span class="pips">${kindPips(s)}</span>
      <span class="bar"><i style="width:${pct}%"></i></span><span class="sc">✓ ${p.seen}/${p.total} · ★ ${p.stars}/${p.maxStars}</span></button>`;
  }).join('');
  panel(`${loading}${errors}${welcomeBox()}<div class="overall"><b>Your skills</b><span>✓ ${all.seen}/${all.total} visited · ★ ${all.stars}/${all.maxStars}</span></div><div class="skills">${cards}</div>`);
}

/** A review card: a "warm up" button plus links to the lessons the questions come from. */
function reviewBox(onlySkill: string | undefined, lead: string): string {
  const r = buildReview({ skills: content.skills, seen: isSeen, doneAt: state.doneAt, now: Date.now(), onlySkill });
  if (!r) return '';
  const lessons = [...new Set(r.from.map((x) => lessonFor(content.skills, x)))];
  return `<div class="review"><div class="rtxt"><p>${lead}</p><p class="rfrom">Read it again: ${lessons.map((l) => `<button class="chip" data-id="${l.id}">📖 ${escapeHtml(l.title.replace(/^Lesson \d+: /, ''))}</button>`).join(' ')}</p></div>
    <button class="rbtn" data-warm="${onlySkill ?? ''}">🔁 Warm up · 2 min</button></div>`;
}
function welcomeBox(): string {
  const d = daysAway(state.lastPlay, Date.now());
  if (d === null) return '';
  return reviewBox(undefined, d >= 1 ? `<b>Welcome back!</b> You last played ${d === 1 ? 'yesterday' : `${d} days ago`}. A short warm-up keeps your notes fresh.` : '<b>Warm-up</b>: a few quick questions from things you already learned.');
}
function startWarmup(onlySkill: string) {
  const r = buildReview({ skills: content.skills, seen: isSeen, doneAt: state.doneAt, now: Date.now(), onlySkill: onlySkill || undefined });
  if (r) nav.run(r.def);
}

let currentLink = '';
async function fillTransfer() {
  currentLink = await progressLink();
  const box = document.getElementById('qr'); if (box) box.innerHTML = qrSvg(currentLink);
}
function savePicture() {
  const svg = qrSvg(currentLink).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" ');
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 640; const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 640); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, 640, 640);
    const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `piano-pals-progress-${new Date().toISOString().slice(0, 10)}.png`; a.click();
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

async function forceRefresh() {
  try { (await navigator.serviceWorker.getRegistrations()).forEach((r) => void r.unregister()); (await caches.keys()).forEach((k) => void caches.delete(k)); } catch { /* ignore */ }
  location.reload();
}

export function bindHome() {
  const onClick = (e: Event) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b || currentView() !== 'home') return;
    if (b.dataset.skill) return openSkill(b.dataset.skill);
    if (b.dataset.warm !== undefined) return startWarmup(b.dataset.warm);
    if (b.dataset.act === 'home') return section === 'settings' && skillId ? openSkill(skillId) : goHome();
    if (b.dataset.input) return setInput(b.dataset.input as 'midi' | 'mic' | 'screen');
    if (b.id === 'testsnd') { tone(60, 1); setTimeout(() => tone(64, 1), 350); setTimeout(() => tone(67, 1.5), 700); return updateBadge(); }
    if (b.id === 'testsnd2') return basicBeep();
    if (b.id === 'force') return void forceRefresh();
    if (b.id === 'two') { state.twoStaves = !state.twoStaves; persist(); return renderHome(); }
    if (b.id === 'kbd') { state.showKb = !state.showKb; persist(); return renderHome(); }
    if (b.id === 'lbl') { state.labels = !state.labels; persist(); return renderHome(); }
    if (b.id === 'mlog') return renderHome();
    if (b.id === 'msnd') { state.midiSound = !state.midiSound; persist(); return renderHome(); }
    if (b.id === 'savepic') return savePicture();
    if (b.id === 'copylink') return void navigator.clipboard.writeText(currentLink).then(() => toast('Link copied'), () => toast('Could not copy: select the link by hand'));
    if (b.id === 'addlink') {
      const v = (document.getElementById('pasted') as HTMLInputElement).value;
      return void importProgress(v).then((r) => { toast(r.message); if (r.ok) renderHome(); });
    }
    if (b.id === 'resetp') { if (confirm('Forget all stars and visited marks?')) { state.stars = {}; state.seen = {}; state.doneAt = {}; state.lastPlay = 0; persist(); renderHome(); } return; }
    if (b.dataset.id) { const item = findItem(b.dataset.id); if (item) nav.run(item); }
  };
  $('#panel').addEventListener('click', onClick); $('#actions').addEventListener('click', onClick);
  $('#gearBtn').onclick = () => { if (currentView() === 'home') { section = section === 'settings' ? 'main' : 'settings'; renderHome(); } };
  $('#homeBtn').onclick = goHome;
}
