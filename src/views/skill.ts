// One skill as a path along a music staff: lesson -> practice -> quiz -> concerts. Everything is open; visited items are marked.
import { $, escapeHtml } from '../dom';
import { KIND_ICON, KIND_LABEL, firstUnseen, skillProgress } from '../progress';
import { isSeen, starStr } from '../state';
import type { Item, Skill } from '../types';

const GAP = 124, PAD = 84, LS = 26, TOP = 76, BOT = TOP + 4 * LS, H = BOT + 84, DOT = 54;

export function drawSkillPath(skill: Skill) {
  const tr = $('#trail'), list = skill.items; if (!tr || !list.length) return;
  const cw = $('#panel').clientWidth - 32, next = firstUnseen(list);
  const total = PAD * 0.4 + list.length * GAP + 40, off = Math.max(0, (cw - total) / 2), W = total + off * 2;
  const xs = list.map((_, i) => PAD * 0.4 + 30 + GAP / 2 + i * GAP);
  const endX = off + total - 30, n = list.length;
  const pitch = (i: number) => (n > 1 ? Math.round(1 + (i * 6) / (n - 1)) : 3); // easy = low note, hard = high note
  const ny = (i: number) => BOT - pitch(i) * (LS / 2);
  // the lit part of the staff stretches to the last visited item
  let lastSeen = -1; list.forEach((x, i) => { if (isSeen(x.id)) lastSeen = i; });
  const progX = lastSeen < 0 ? off + 6 : off + xs[lastSeen] + GAP / 2;
  let staff = '';
  for (let k = 0; k < 5; k++) staff += `<line class="sl far" x1="${off + 6}" x2="${endX}" y1="${TOP + k * LS}" y2="${TOP + k * LS}"/>`;
  for (let k = 0; k < 5; k++) staff += `<line class="sl near" x1="${off + 6}" x2="${Math.min(progX, endX)}" y1="${TOP + k * LS}" y2="${TOP + k * LS}"/>`;
  staff += `<line class="bar" x1="${off + 6}" x2="${off + 6}" y1="${TOP}" y2="${BOT}"/>`;
  list.forEach((x, i) => { if (i && x.kind !== list[i - 1].kind) { const bx = off + (xs[i - 1] + xs[i]) / 2; staff += `<line class="bar" x1="${bx}" x2="${bx}" y1="${TOP}" y2="${BOT}"/>`; } });
  staff += `<line class="bar" x1="${endX - 7}" x2="${endX - 7}" y1="${TOP}" y2="${BOT}"/><line class="bar thick" x1="${endX}" x2="${endX}" y1="${TOP}" y2="${BOT}"/>`;
  staff += `<text class="clef" x="${off + 12}" y="${BOT + 20}">\u{1D11E}</text>`;

  const nodes = list.map((x, i) => {
    const seen = isSeen(x.id), cls = (x === next ? 'next' : seen ? 'done' : 'todo') + (x.optional ? ' bonus' : '');
    return `<button class="node k-${x.kind} ${cls}" style="left:${off + xs[i]}px" data-kind="${x.kind}" data-id="${x.id}" aria-label="${KIND_LABEL[x.kind]}: ${escapeHtml(x.title)}${seen ? ' (visited)' : ' (not visited yet)'}">
      <span class="dot" style="top:${ny(i) - DOT / 2}px">${KIND_ICON[x.kind]}${seen ? '<span class="ok">✓</span>' : ''}${x === next ? '<span class="here">Next!</span>' : ''}</span>
      <span class="nm" style="top:${BOT + 16}px">${x.optional ? '<i class="bn">bonus</i>' : ''}${escapeHtml(shortTitle(x))}</span>
      <span class="nstars" style="top:${BOT + 50}px">${seen ? starStr(x.id) : '<em>not yet</em>'}</span></button>`;
  }).join('');
  tr.innerHTML = `<div class="road" style="width:${W}px;height:${H}px"><svg width="${W}" height="${H}">${staff}</svg>${nodes}</div>`;
  const c = tr.querySelector<HTMLElement>('.next, .node'); if (c && W > cw) tr.scrollLeft = Math.max(0, c.offsetLeft - cw / 2);
}

const shortTitle = (x: Item) => x.title.replace(/^Lesson \d+: /, '');

/** Header of the skill page: title, blurb and a legend of what the icons mean. */
export function skillHeader(skill: Skill): string {
  const p = skillProgress(skill);
  const kinds = (['lesson', 'exercise', 'quiz', 'concert'] as const).filter((k) => skill.items.some((x) => x.kind === k));
  return `<div class="skhead"><div><h2>${escapeHtml(skill.title)}</h2><p>${escapeHtml(skill.blurb)}</p></div>
    <div class="sklegend">${kinds.map((k) => `<span class="lg k-${k}">${KIND_ICON[k]} ${KIND_LABEL[k]}</span>`).join('')}${skill.items.some((x) => x.optional) ? '<span class="lg bonus" title="Extra practice. Skip it if you feel ready, play it if you want more.">🌟 bonus = optional</span>' : ''}<span class="lg">✓ visited ${p.seen}/${p.total} · ★ ${p.stars}/${p.maxStars}</span></div></div>`;
}
