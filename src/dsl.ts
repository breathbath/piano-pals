// Parser for the content files (declarative lessons / exercises / quizzes / concerts). Syntax: content/README.md.
import type { Concert, Guided, HandSpec, Item, NoteLen, Parsed, Skill, Unit } from './types';

const BASE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NOTE_RE = /^([A-Ga-g])([#b♯♭]?)(-?\d)$/;

export function parseNote(tok: string): number | null {
  const m = NOTE_RE.exec(tok); if (!m) return null;
  let v = 12 * (+m[3] + 1) + BASE[m[1].toUpperCase()];
  if (m[2] === '#' || m[2] === '♯') v++; else if (m[2]) v--;
  return v;
}

/** "C4 E4/2 R/1 |" -> [[60,1],[64,2],[null,1]]  (note/length in beats; R = rest; | = bar line, ignored) */
export function parseNoteList(str: string): NoteLen[] {
  const out: NoteLen[] = [];
  for (const raw of str.split(/\s+/)) {
    if (!raw || raw === '|') continue;
    const [n, d] = raw.split('/');
    const rest = /^[Rr]$/.test(n), midi = rest ? null : parseNote(n);
    if (!rest && midi === null) throw new Error(`unknown note "${raw}" (use e.g. C4, F#4, Bb3, R for rest)`);
    const beats = d === undefined ? 1 : parseFloat(d);
    if (!(beats > 0)) throw new Error(`bad length in "${raw}"`);
    out.push([midi, beats]);
  }
  return out;
}

/** hand="right C4" | "left" | "left C3" */
export function parseHand(str: string): HandSpec {
  const [side, note] = str.trim().split(/\s+/);
  if (side !== 'right' && side !== 'left') throw new Error(`hand must start with "right" or "left", got "${side}"`);
  const pos = note ? parseNote(note) : null;
  if (note && pos === null) throw new Error(`unknown note "${note}" in hand=`);
  return { side, pos };
}

/** fingers="1 2 3 1" (1 = thumb ... 5 = little finger) */
export function parseFingers(str: string): number[] {
  return str.trim().split(/\s+/).filter(Boolean).map((x) => {
    const n = +x; if (!(n >= 1 && n <= 5)) throw new Error(`finger must be 1-5, got "${x}"`); return n;
  });
}

const justNotes = (str: string) => parseNoteList(str).filter(([m]) => m !== null).map(([m]) => m as number);

interface Tok { key?: string; val?: string; str?: string; quoted?: boolean }
function tokenize(line: string): Tok[] {
  const toks: Tok[] = [], re = /([A-Za-z_]+)=(?:"([^"]*)"|(\S+))|"([^"]*)"|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m[1]) toks.push({ key: m[1], val: m[2] !== undefined ? m[2] : m[3] });
    else toks.push({ str: m[4] !== undefined ? m[4] : m[5], quoted: m[4] !== undefined });
  }
  return toks;
}

/** Parse one content file. Units found in it become skills (blocks before any `unit` line are put in an untitled skill). */
export function parseContent(text: string): Parsed {
  const skills: Skill[] = [], errors: string[] = [];
  let cur: Item | null = null, curSkill: Skill | null = null;
  const err = (ln: number, msg: string) => errors.push(`line ${ln}: ${msg}`);

  text.split(/\r?\n/).forEach((raw, i) => {
    const ln = i + 1, trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) return;
    try {
      const toks = tokenize(trimmed), kw = toks[0].str ?? '', indented = /^\s/.test(raw);
      const opt: Record<string, string> = {}; toks.forEach((t) => { if (t.key) opt[t.key] = t.val ?? ''; });
      const pos = toks.slice(1).filter((t) => !t.key);

      if (!indented && kw === 'unit') { // unit <id> "<title>" blurb="..." : every block below belongs to this skill
        if (!pos[0] || !pos[1]) throw new Error('header needs: unit <id> "<title>"');
        curSkill = { id: pos[0].str!, title: pos[1].str!, blurb: opt.blurb || '', items: [] };
        skills.push(curSkill); cur = null; return;
      }
      if (!indented) { // block header
        const id = pos[0]?.str, title = pos[1]?.str;
        if (!id || !title) throw new Error(`header needs: ${kw} <id> "<title>"`);
        if (!curSkill) { curSkill = { id: '', title: '', blurb: '', items: [] }; skills.push(curSkill); }
        const unit: Unit | null = curSkill.id ? curSkill : null;
        if (kw === 'lesson' || kw === 'exercise' || kw === 'quiz') {
          cur = { kind: kw, id, title, unit, steps: [], optional: pos[2]?.str === 'optional' || undefined } as Guided;
        } else if (kw === 'concert') {
          const bpm = +(opt.bpm || 90); if (!(bpm > 0)) throw new Error('bpm must be a number');
          cur = { kind: 'concert', id, title, unit, bpm, notes: [], hand: opt.hand ? parseHand(opt.hand) : undefined } as Concert;
        } else throw new Error(`unknown block "${kw}" (use lesson, exercise, quiz or concert)`);
        curSkill.items.push(cur); return;
      }
      if (!cur) throw new Error('indented line before any lesson/exercise/quiz/concert');
      if (cur.kind === 'concert') {
        if (kw === 'fingers') { cur.fingers = (cur.fingers || []).concat(parseFingers(trimmed.replace(/^fingers\s*/, ''))); return; }
        if (kw !== 'notes') throw new Error('concert body lines must start with "notes" or "fingers"');
        cur.notes.push(...parseNoteList(trimmed.replace(/^notes\s*/, '')));
        return;
      }
      const text1 = pos.find((t) => t.quoted)?.str ?? '';
      const hand = opt.hand ? parseHand(opt.hand) : undefined;
      if (kw === 'info') {
        cur.steps.push({ type: 'info', text: text1, show: opt.show ? justNotes(opt.show) : undefined, hand });
      } else if (kw === 'play' || kw === 'chord') {
        if (!opt.notes) throw new Error(`${kw} needs notes="..."`);
        const notes = justNotes(opt.notes), fingers = opt.fingers ? parseFingers(opt.fingers) : undefined;
        if (fingers && fingers.length !== notes.length) throw new Error(`fingers has ${fingers.length} values but notes has ${notes.length}`);
        cur.steps.push({ type: kw, text: text1, title: opt.title, notes, fingers, hand });
      } else if (kw === 'quiz' || kw === 'read') {
        if (!opt.pool) throw new Error(`${kw} needs pool="..."`);
        cur.steps.push({ type: kw, text: text1, pool: justNotes(opt.pool), count: +(opt.count || 8) });
      } else if (kw === 'finger') {
        const h = hand ?? { side: 'right' as const, pos: null }; if (h.pos == null) throw new Error('finger needs hand="right C4" (side and the note under the thumb / little finger)');
        cur.steps.push({ type: 'finger', text: text1, side: h.side, pos: h.pos, count: +(opt.count || 10) });
      } else if (kw === 'octave') {
        if (!opt.pool) throw new Error('octave needs pool="..."');
        const dir = opt.dir || 'up'; if (dir !== 'up' && dir !== 'down' && dir !== 'both') throw new Error('dir must be up, down or both');
        cur.steps.push({ type: 'octave', text: text1, pool: justNotes(opt.pool), count: +(opt.count || 6), dir });
      } else if (kw === 'beat') {
        if (!opt.notes) throw new Error('beat needs notes="..."');
        cur.steps.push({ type: 'beat', text: text1, title: opt.title, notes: justNotes(opt.notes), bpm: +(opt.bpm || 60), hand });
      } else if (kw === 'near') {
        if (!opt.pool) throw new Error('near needs pool="..."');
        const dir = opt.dir || 'both'; if (dir !== 'up' && dir !== 'down' && dir !== 'both') throw new Error('dir must be up, down or both');
        cur.steps.push({ type: 'near', text: text1, pool: justNotes(opt.pool), count: +(opt.count || 8), dir, steps: +(opt.steps || 1) });
      } else if (kw === 'walk') {
        if (!opt.notes) throw new Error('walk needs notes="..."');
        cur.steps.push({ type: 'walk', text: text1, title: opt.title, notes: justNotes(opt.notes), caps: (opt.caps || '').split('|').map((x) => x.trim()).filter(Boolean), hand });
      } else if (kw === 'slide') {
        if (!opt.stops) throw new Error('slide needs stops="C4 G4 ..."');
        cur.steps.push({ type: 'slide', text: text1, title: opt.title, side: hand?.side || 'right', stops: justNotes(opt.stops), caps: (opt.caps || '').split('|').map((x) => x.trim()).filter(Boolean) });
      } else if (kw === 'ear') {
        if (!opt.pool) throw new Error('ear needs pool="..."');
        cur.steps.push({ type: 'ear', text: text1, pool: justNotes(opt.pool), len: +(opt.len || 3), count: +(opt.count || 4) });
      } else throw new Error(`unknown step "${kw}" (use info, play, chord, finger, slide, walk, octave, near, beat, quiz, read or ear)`);
    } catch (e) { err(ln, (e as Error).message); }
  });

  for (const sk of skills) for (const x of sk.items) {
    if (x.kind === 'concert') {
      const n = x.notes.filter(([m]) => m !== null).length;
      if (!n) errors.push(`concert "${x.id}" has no notes`);
      if (x.fingers && x.fingers.length !== n) errors.push(`concert "${x.id}": fingers has ${x.fingers.length} values but there are ${n} notes`);
    } else if (!x.steps.length) errors.push(`${x.kind} "${x.id}" has no steps`);
  }
  return { skills: skills.filter((s) => s.items.length), errors };
}
