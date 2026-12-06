// Entry point: wires the modules together and boots the app.
import './styles/base.css';
import './styles/home.css';
import './styles/settings.css';
import './styles/keyboard.css';
import './styles/topbar.css';
import './styles/trail.css';
import { audio, loadPiano } from './audio';
import { content, loadContent, skillOf } from './content';
import { $ } from './dom';
import { applyHand } from './hands';
import { startSavedInput, noteOn, updateBadge } from './input';
import { addKeyHints, bindKeyboardInput, buildKeyboard } from './keyboard';
import { nav } from './nav';
import { persist, state } from './state';
import { remountStaves } from './staff';
import { importFromLocation } from './sync';
import { showErrors, watchForUpdates } from './update';
import { toast } from './ui';
import { bindHome, goHome, openSkill, renderHome } from './views/home';
import { runConcert } from './views/concert';
import { runSteps } from './views/steps';

nav.home = goHome;
nav.openSkill = openSkill;
nav.renderHome = renderHome;
nav.run = (item) => { if (item.kind === 'concert') runConcert(item); else runSteps(item); };
nav.next = (item, skipBonus = false) => {
  const skill = skillOf(item); if (!skill) return goHome();
  const nxt = skill.items.slice(skill.items.indexOf(item) + 1).find((x) => !(skipBonus && x.optional));
  if (nxt) nav.run(nxt); else openSkill(skill.id);
};

nav.hasNext = (item) => { const skill = skillOf(item); return !!skill && skill.items.indexOf(item) < skill.items.length - 1; }; // the last item of a unit does not jump anywhere by itself

// the page HTML can be an old cached copy: create the hands button if it is missing
if (!document.getElementById('handBtn')) {
  const b = document.createElement('button'); b.id = 'handBtn'; b.className = 'ico'; b.title = 'Show / hide hand hints'; b.textContent = '✋'; $('#toolbar').insertBefore(b, $('#badge'));
}
$('#lblBtn').onclick = () => { state.labels = !state.labels; persist(); $('#kb').classList.toggle('nolabels', !state.labels); $('#lblBtn').classList.toggle('sel', state.labels); };
$('#lblBtn').classList.toggle('sel', state.labels);
$('#stavesBtn').onclick = () => { state.twoStaves = !state.twoStaves; persist(); $('#stavesBtn').classList.toggle('sel', state.twoStaves); remountStaves(); };
$('#stavesBtn').classList.toggle('sel', state.twoStaves);
$('#handBtn').onclick = () => { state.hands = !state.hands; persist(); $('#handBtn').classList.toggle('sel', state.hands); applyHand(); };
$('#handBtn').classList.toggle('sel', state.hands);
document.addEventListener('pointerdown', () => audio(), { once: true }); // unlock audio on the first tap

showErrors(); watchForUpdates();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('no service worker', e));

buildKeyboard(); addKeyHints(); bindKeyboardInput(noteOn); bindHome();
renderHome(); updateBadge(); void loadContent(renderHome); startSavedInput();
void loadPiano(updateBadge); // start loading the piano samples right away (a suspended AudioContext can still decode); gestures resume it later
setInterval(updateBadge, 1000);

// opened from a progress link / QR code: take the progress in; and ask the browser not to wipe our saved data
void importFromLocation().then((r) => { if (r) { toast(r.message); renderHome(); } });
void navigator.storage?.persist?.();

// handy for tests and debugging in the browser console
(window as unknown as { __pp: unknown }).__pp = { content, state };
