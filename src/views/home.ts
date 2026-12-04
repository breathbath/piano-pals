// Home: the list of skills (cards with progress), one skill's path, and settings. Everything is open - progress only shows where you have been.
import { basicBeep, tone } from '../audio';
import { allItems, content, findItem, findSkill } from '../content';
import { $, escapeHtml } from '../dom';
import { input, setInput, updateBadge } from '../input';
import { nav } from '../nav';
import { KIND_ICON, KIND_LABEL, byKind, firstUnfinishedSkill, progressOf, skillProgress } from '../progress';
import { persist, state } from '../state';
import { panel, setView, currentView } from '../ui';
import { drawSkillPath, skillHeader } from './skill';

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
    const inputBtn = (m: string, label: string) => `<button class="${state.input === m ? 'sel' : 'alt'}" data-input="${m}">${label}</button>`;
    panel(`<div class="side"><button class="alt back" data-act="home">← Back</button></div>
      <div class="set"><h3>How will you play?</h3><div class="setup">${inputBtn('midi', '🎹 Keyboard (MIDI)')}${inputBtn('mic', '🎤 Piano sound (mic)')}${inputBtn('screen', '👆 Screen keys')}</div>
      <p class="msg">${input.midiErr ? '⚠️ ' + input.midiErr : input.micErr ? '⚠️ ' + input.micErr :
        state.input === 'midi' ? (input.midiCount ? `Found ${input.midiCount} MIDI device(s). Play a key!` : 'Plug in your keyboard (USB). Android needs a USB-OTG cable.') :
        state.input === 'mic' ? 'Put the phone near the piano. Play one note at a time, clearly.' : 'Tap the on-screen keys.'}</p></div>
      <div class="set"><h3>Sound</h3><div class="setup"><button class="alt" id="testsnd">🔊 Test sound</button><button class="alt" id="testsnd2">🔔 Basic beep</button>
        ${state.input === 'midi' ? `<button class="alt" id="msnd">Play sound here: ${state.midiSound ? 'on' : 'off'}</button>` : ''}</div></div>
      <div class="set"><h3>Screen</h3><div class="setup"><button class="alt" id="lbl">Note names: ${state.labels ? 'on' : 'off'}</button><button class="alt" id="force">🔄 Force refresh (clear cache)</button>
        <button class="alt" id="resetp">Reset progress</button></div></div>`);
    return;
  }

  if (section === 'skill') {
    const skill = findSkill(skillId);
    if (!skill) { section = 'main'; return renderHome(); }
    titleEl.textContent = skill.title;
    panel(`<div class="side"><button class="alt back" data-act="home">← All skills</button></div>${loading}${errors}${skillHeader(skill)}<div class="trail" id="trail"></div>`);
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
  panel(`${loading}${errors}<div class="overall"><b>Your skills</b><span>✓ ${all.seen}/${all.total} visited · ★ ${all.stars}/${all.maxStars}</span></div><div class="skills">${cards}</div>`);
}

async function forceRefresh() {
  try { (await navigator.serviceWorker.getRegistrations()).forEach((r) => void r.unregister()); (await caches.keys()).forEach((k) => void caches.delete(k)); } catch { /* ignore */ }
  location.reload();
}

export function bindHome() {
  const onClick = (e: Event) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b || currentView() !== 'home') return;
    if (b.dataset.skill) return openSkill(b.dataset.skill);
    if (b.dataset.act === 'home') return section === 'settings' && skillId ? openSkill(skillId) : goHome();
    if (b.dataset.input) return setInput(b.dataset.input as 'midi' | 'mic' | 'screen');
    if (b.id === 'testsnd') { tone(60, 1); setTimeout(() => tone(64, 1), 350); setTimeout(() => tone(67, 1.5), 700); return updateBadge(); }
    if (b.id === 'testsnd2') return basicBeep();
    if (b.id === 'force') return void forceRefresh();
    if (b.id === 'lbl') { state.labels = !state.labels; persist(); return renderHome(); }
    if (b.id === 'msnd') { state.midiSound = !state.midiSound; persist(); return renderHome(); }
    if (b.id === 'resetp') { if (confirm('Forget all stars and visited marks?')) { state.stars = {}; state.seen = {}; persist(); renderHome(); } return; }
    if (b.dataset.id) { const item = findItem(b.dataset.id); if (item) nav.run(item); }
  };
  $('#panel').addEventListener('click', onClick); $('#actions').addEventListener('click', onClick);
  $('#gearBtn').onclick = () => { if (currentView() === 'home') { section = section === 'settings' ? 'main' : 'settings'; renderHome(); } };
  $('#homeBtn').onclick = goHome;
}
