// Parser for content.txt — the declarative lesson / exercise / concert language. See the header of content.txt for the syntax.
// Plain script (no modules) so it works in the browser; also exports for Node tests.
(function () {
  const BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const NOTE_RE = /^([A-Ga-g])([#b♯♭]?)(-?\d)$/;

  function parseNote(tok) {
    const m = NOTE_RE.exec(tok); if (!m) return null;
    let v = 12 * (+m[3] + 1) + BASE[m[1].toUpperCase()];
    if (m[2] === '#' || m[2] === '♯') v++; else if (m[2]) v--;
    return v;
  }
  // "C4 E4/2 R/1 |" -> [[60,1],[64,2],[null,1]]   (note/length-in-beats; R = rest; | = bar line, ignored)
  function parseNoteList(str) {
    const out = [];
    for (const raw of str.split(/\s+/)) {
      if (!raw || raw === '|') continue;
      const [n, d] = raw.split('/');
      const midi = /^[Rr]$/.test(n) ? null : parseNote(n);
      if (midi === undefined || (midi === null && !/^[Rr]$/.test(n))) throw new Error(`unknown note "${raw}" (use e.g. C4, F#4, Bb3, R for rest)`);
      const beats = d === undefined ? 1 : parseFloat(d);
      if (!(beats > 0)) throw new Error(`bad length in "${raw}"`);
      out.push([midi, beats]);
    }
    return out;
  }
  // hand="right C4" | "left" | "left C3"  -> { side, pos }
  function parseHand(str) {
    const [side, note] = str.trim().split(/\s+/);
    if (side !== 'right' && side !== 'left') throw new Error(`hand must start with "right" or "left", got "${side}"`);
    const pos = note ? parseNote(note) : null;
    if (note && pos === null) throw new Error(`unknown note "${note}" in hand=`);
    return { side, pos };
  }
  // fingers="1 2 3 1" -> [1,2,3,1]   (1 = thumb ... 5 = little finger)
  function parseFingers(str) {
    return str.trim().split(/\s+/).filter(Boolean).map((x) => { const n = +x; if (!(n >= 1 && n <= 5)) throw new Error(`finger must be 1-5, got "${x}"`); return n; });
  }
  const justNotes = (str) => parseNoteList(str).filter(([m]) => m !== null).map(([m]) => m);

  function tokenize(line) {
    const toks = [], re = /([A-Za-z_]+)=(?:"([^"]*)"|(\S+))|"([^"]*)"|(\S+)/g; let m;
    while ((m = re.exec(line))) {
      if (m[1]) toks.push({ key: m[1], val: m[2] !== undefined ? m[2] : m[3] });
      else toks.push({ str: m[4] !== undefined ? m[4] : m[5], quoted: m[4] !== undefined });
    }
    return toks;
  }

  function parseContent(text) {
    const res = { lessons: [], exercises: [], songs: [], errors: [] };
    let cur = null, curUnit = null;
    const err = (ln, msg) => res.errors.push(`line ${ln}: ${msg}`);
    text.split(/\r?\n/).forEach((raw, i) => {
      const ln = i + 1, trimmed = raw.trim();
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) return;
      try {
        const toks = tokenize(trimmed), kw = toks[0].str, indented = /^\s/.test(raw);
        const opt = {}; toks.forEach((t) => { if (t.key) opt[t.key] = t.val; });
        const pos = toks.slice(1).filter((t) => !t.key);
        if (!indented && kw === 'unit') { // unit <id> "<title>" : every block below belongs to this unit
          if (!pos[0] || !pos[1]) throw new Error('header needs: unit <id> "<title>"');
          curUnit = { id: pos[0].str, title: pos[1].str }; cur = null; return;
        }
        if (!indented) { // header line
          const id = pos[0] && pos[0].str, title = pos[1] && pos[1].str;
          if (!id || !title) throw new Error(`header needs: ${kw} <id> "<title>"`);
          if (kw === 'lesson' || kw === 'exercise') {
            cur = { kind: kw, id, title, unit: curUnit, steps: [] }; res[kw === 'lesson' ? 'lessons' : 'exercises'].push(cur);
          } else if (kw === 'concert') {
            cur = { kind: kw, id, title, unit: curUnit, bpm: +(opt.bpm || 90), notes: [], hand: opt.hand ? parseHand(opt.hand) : undefined, fingers: undefined }; res.songs.push(cur);
            if (!(cur.bpm > 0)) throw new Error('bpm must be a number');
          } else throw new Error(`unknown block "${kw}" (use lesson, exercise or concert)`);
          return;
        }
        if (!cur) throw new Error('indented line before any lesson/exercise/concert');
        if (cur.kind === 'concert') {
          if (kw === 'fingers') { cur.fingers = (cur.fingers || []).concat(parseFingers(trimmed.replace(/^fingers\s*/, ''))); return; }
          if (kw !== 'notes') throw new Error('concert body lines must start with "notes" or "fingers"');
          cur.notes.push(...parseNoteList(trimmed.replace(/^notes\s*/, '')));
          return;
        }
        const text1 = (pos.find((t) => t.quoted) || {}).str || '';
        if (kw === 'info') {
          cur.steps.push({ type: 'info', text: text1, show: opt.show ? justNotes(opt.show) : undefined, hand: opt.hand ? parseHand(opt.hand) : undefined });
        } else if (kw === 'play') {
          if (!opt.notes) throw new Error('play needs notes="..."');
          const notes = justNotes(opt.notes), fingers = opt.fingers ? parseFingers(opt.fingers) : undefined;
          if (fingers && fingers.length !== notes.length) throw new Error(`fingers has ${fingers.length} values but notes has ${notes.length}`);
          cur.steps.push({ type: 'play', text: text1, title: opt.title, notes, fingers, hand: opt.hand ? parseHand(opt.hand) : undefined });
        } else if (kw === 'quiz') {
          if (!opt.pool) throw new Error('quiz needs pool="..."');
          cur.steps.push({ type: 'quiz', text: text1, pool: justNotes(opt.pool), count: +(opt.count || 8) });
        } else throw new Error(`unknown step "${kw}" (use info, play or quiz)`);
      } catch (e) { err(ln, e.message); }
    });
    for (const x of [...res.lessons, ...res.exercises]) if (!x.steps.length) res.errors.push(`${x.kind} "${x.id}" has no steps`);
    for (const x of res.songs) {
      const n = x.notes.filter(([m]) => m !== null).length;
      if (!n) res.errors.push(`concert "${x.id}" has no notes`);
      if (x.fingers && x.fingers.length !== n) res.errors.push(`concert "${x.id}": fingers has ${x.fingers.length} values but there are ${n} notes`);
    }
    return res;
  }

  const api = { parseContent, parseNote, parseNoteList };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(window, api);
})();
