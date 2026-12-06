// Browser smoke test: builds nothing, serves dist/ and drives the real app in headless Chrome with a bot that plays the lessons.
// Usage: npm run build && node e2e/smoke.mjs   (set CHROME=/path/to/chrome if it is not the macOS default; SHOTS=dir to keep screenshots)
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOTS = process.env.SHOTS || 'e2e/shots';
await mkdir(SHOTS, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain', '.webp': 'image/webp', '.map': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (p.endsWith('/')) p += 'index.html';
    const body = await readFile(join('dist', p));
    res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/`;

let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failed++; };

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/esm\.sh|fonts\.g|net::ERR/.test(m.text())) errors.push(m.text()); });
await page.route(/esm\.sh|fonts\.g/, (r) => r.abort()); // no network needed: the app falls back to the synth

await page.goto(url);
await page.waitForSelector('.skill');
const skills = await page.locator('.skill').count();
ok(skills >= 8, `home lists ${skills} skills`);
ok((await page.locator('.skill .pips .pip').count()) >= skills * 3, 'each skill card shows lesson / practice / quiz / concert progress');
await page.screenshot({ path: `${SHOTS}/1-home.png` });

// open the 2nd skill (nothing is locked, no need to finish skill 1 first)
await page.locator('.skill').nth(1).click();
await page.waitForSelector('.node');
const nodes = await page.locator('.node').count();
const kinds = await page.locator('.node').evaluateAll((els) => [...new Set(els.map((e) => e.dataset.kind))]);
ok(nodes >= 8, `skill page shows ${nodes} items`);
ok(['lesson', 'exercise', 'quiz', 'concert'].every((k) => kinds.includes(k)), `all kinds present: ${kinds.join(', ')}`);
ok((await page.locator('.node.todo, .node.next').count()) === nodes, 'nothing visited yet: every item is "not yet"');
await page.screenshot({ path: `${SHOTS}/2-skill.png` });

// a bot that plays whatever the app asks for
async function botFinish(label) {
  for (let i = 0; i < 600; i++) {
    if (await page.locator('#nextItem').count()) return true;
    if (await page.locator('#go').count()) { await page.click('#go'); continue; }
    const m = await page.evaluate(() => document.querySelector('.key.target')?.dataset.m ?? null);
    // no highlighted key: press C4 on purpose - after 2 misses the app highlights the answer
    await page.locator(`.key[data-m="${m ?? 60}"]`).click({ force: true, timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(40);
  }
  ok(false, `${label}: bot did not finish`); return false;
}

// free navigation: jump straight to the QUIZ of this skill, then a practice item, then the lesson
for (const kind of ['quiz', 'exercise', 'lesson']) {
  await page.locator(`.node[data-kind="${kind}"]`).first().click();
  ok(await botFinish(kind), `played a ${kind} to the end`);
  await page.screenshot({ path: `${SHOTS}/3-done-${kind}.png` });
  await page.click('#skill');
  await page.waitForSelector('.node');
}
ok((await page.locator('.node.done, .node.next').count()) >= 3, 'visited items are marked');
ok((await page.locator('.node .ok').count()) === 3, 'exactly the 3 played items carry a tick');
const seen = await page.evaluate(() => Object.keys(JSON.parse(localStorage.pianoPals).seen).length);
ok(seen === 3, `progress saved (${seen} visited)`);

// concert: open directly, change speed, play a few seconds
await page.locator('.node[data-kind="concert"]').first().click();
await page.waitForSelector('#bigplay');
const barIds = () => page.evaluate(() => [...document.querySelectorAll('#actions button, #actions input')].map((b) => b.id || b.dataset.v || b.type).join(','));
const idleBar = await barIds();
await page.click('#more'); // speed lives in the drop-down
await page.locator('.speed input').evaluate((el) => { el.value = '0.75'; el.dispatchEvent(new Event('input', { bubbles: true })); });
ok((await page.locator('.sval').first().innerText()) === '75%', 'speed slider shows 75%');
await page.click('#bigplay');
await page.waitForTimeout(5500);
await page.screenshot({ path: `${SHOTS}/4-concert.png` });
ok((await barIds()) === idleBar, `concert: the same buttons while playing as while waiting (${idleBar})`);
await page.click('#bigplay');
ok((await page.locator('#bigplay.show').count()) === 1, 'concert: tapping the stage pauses (big play button shows)');
await page.waitForTimeout(300);
await page.screenshot({ path: `${SHOTS}/4b-paused.png` });
await page.keyboard.press('Space');
ok((await page.locator('#bigplay.show').count()) === 0, 'concert: Space resumes');
await page.click('#restart'); // restart from the count-in, same bar
await page.click('#skill');

// reload: speed + progress are remembered
await page.reload();
await page.waitForSelector('.skill');
const saved = await page.evaluate(() => JSON.parse(localStorage.pianoPals));
ok(saved.speed === 0.75, `speed remembered after reload (${saved.speed})`);
ok(Object.keys(saved.seen).length === 3, 'progress remembered after reload');
await page.screenshot({ path: `${SHOTS}/5-home-after.png` });

// the hand must also show when the note to play is the upper C (an octave above the hand)
await page.locator('.skill[data-skill="s2"]').click();
await page.locator('.node[data-id="e7"]').click();
let upperHand = 0, upperSeen = 0;
for (let i = 0; i < 40 && !(await page.locator('#nextItem').count()); i++) {
  const m = await page.evaluate(() => document.querySelector('.key.target')?.dataset.m ?? null);
  if (m === '72') { upperSeen++; if (await page.locator('#hand svg').count()) upperHand++; }
  if (m) await page.locator(`.key[data-m="${m}"]`).click({ force: true });
  await page.waitForTimeout(60);
}
ok(upperSeen > 0 && upperHand === upperSeen, `hand shown for the upper C (${upperHand}/${upperSeen} times)`);
await page.click('#homeBtn');

// ear exercise: the tune appears on the staff while it is heard and stays there; the hint can be switched off
const ear = await page.evaluate(() => { for (const sk of __pp.content.skills) for (const it of sk.items) { const st = it.steps?.[0]?.type === 'ear' ? it.steps[0] : null; if (st) return { skill: sk.id, id: it.id, len: st.len }; } });
await page.click('#homeBtn');
await page.locator(`.skill[data-skill="${ear.skill}"]`).click();
await page.locator(`.node[data-id="${ear.id}"]`).click();
await page.waitForSelector('#staff svg');
await page.waitForFunction((n) => document.querySelectorAll('#staff svg ellipse').length === n, ear.len, { timeout: 8000 });
ok(true, `ear: the ${ear.len}-note tune is drawn on the staff after it is heard`);
await page.screenshot({ path: `${SHOTS}/7-ear.png` });
await page.click('#hints');
ok((await page.locator('#staff svg ellipse').count()) === 0, 'ear: "Notes: off" hides the tune');
await page.click('#homeBtn');

// slide lesson: the hand glides between positions with a caption; finger game; bonus items can be skipped; left hand is on the bass clef
await page.locator('.skill[data-skill="s1b"]').click();
await page.locator('.node[data-id="l13"]').click();
await page.waitForSelector('#cap');
const left0 = await page.evaluate(() => parseFloat(document.querySelector('#hand svg').style.left));
await page.waitForTimeout(3200);
const left1 = await page.evaluate(() => parseFloat(document.querySelector('#hand svg').style.left));
ok(left1 > left0, `slide: the hand moved right (${left0} -> ${left1})`);
ok((await page.locator('#cap').innerText()).length > 3, 'slide: caption shown');
await page.click('#go'); // the next step (new notes on the staff) keeps the hand on screen
await page.waitForSelector('#staff svg');
ok((await page.locator('#hand svg').count()) === 1, 'hand is still shown while the new notes are explained');
await page.click('#homeBtn');
await page.locator('.skill[data-skill="s1"]').click();
ok((await page.locator('.node.bonus').count()) >= 3, 'bonus items are marked on the skill path');
await page.locator('.node[data-id="e42"]').click();
for (let i = 0; i < 12 && !(await page.locator('#nextItem').count()); i++) {
  const f = await page.evaluate(() => document.querySelector('.bigf')?.textContent ?? null);
  if (f) await page.locator(`.key[data-m="${[60, 62, 64, 65, 67][+f - 1]}"]`).click({ force: true }); // right hand, thumb on C4: finger n = n-th white key from C4
  await page.waitForTimeout(40);
}
await page.click('#homeBtn');
await page.locator('.skill[data-skill="s1"]').click();
await page.locator('.node[data-id="e43"]').click();
ok((await page.locator('#skipBonus').count()) === 1, 'bonus exercise offers "Skip this bonus"');
await page.click('#skipBonus');
ok((await page.locator('h2').first().innerText()).length > 0, 'skipping a bonus goes on to the next item');
await page.click('#homeBtn');
await page.locator('.skill[data-skill="s1c"]').click();
await page.locator('.node[data-id="l14"]').click();
await page.click('#go');
ok((await page.locator('#staff svg').innerHTML()).includes('C3'), 'left hand staff shows the octave: C3');
await page.screenshot({ path: `${SHOTS}/7-left-hand.png` });
await page.click('#homeBtn');

// octave game: the shown note must be played one octave higher / lower
await page.locator('.skill[data-skill="s2"]').click();
await page.locator('.node[data-id="e56"]').click();
let octDone = 0;
for (let i = 0; i < 40 && !(await page.locator('#nextItem').count()); i++) {
  const info = await page.evaluate(() => {
    const t = document.querySelector('#staff svg text:last-of-type')?.textContent ?? '';
    return { label: t, up: /higher/.test(document.querySelector('#desc')?.textContent ?? '') };
  });
  const m = /^([A-G])(\d)$/.exec(info.label);
  if (m) { const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + 12 * (+m[2] + 1); await page.locator(`.key[data-m="${base + (info.up ? 12 : -12)}"]`).click({ force: true }); octDone++; }
  await page.waitForTimeout(800);
}
ok(octDone >= 12 && (await page.locator('#nextItem').count()) === 1, `octave game finished with the right octave keys (${octDone} answers)`);
await page.click('#homeBtn');

// neighbour drill: play the white key 1-2 steps right/left of the shown note
await page.locator('.skill[data-skill="s4"]').click();
await page.locator('.node[data-id="e58"]').click();
await page.waitForSelector('.bigarrow');
await page.screenshot({ path: `${SHOTS}/8-near.png` });
let nearDone = 0;
const WH = [0, 2, 4, 5, 7, 9, 11];
for (let i = 0; i < 40 && !(await page.locator('#nextItem').count()); i++) {
  const info = await page.evaluate(() => {
    const txt = document.querySelector('#desc')?.textContent ?? '';
    return { label: document.querySelector('#staff svg text:last-of-type')?.textContent ?? '', right: /to the right/.test(txt), two: /2 keys/.test(txt) };
  });
  const m = /^([A-G])(\d)$/.exec(info.label);
  if (m) {
    const pc = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]], idx = WH.indexOf(pc) + 7 * (+m[2] + 1) + (info.right ? 1 : -1) * (info.two ? 2 : 1);
    await page.locator(`.key[data-m="${WH[((idx % 7) + 7) % 7] + 12 * Math.floor(idx / 7)}"]`).click({ force: true }); nearDone++;
  }
  await page.waitForTimeout(800);
}
ok(nearDone >= 14 && (await page.locator('#nextItem').count()) === 1, `neighbour drill finished (${nearDone} answers)`);
await page.click('#homeBtn');

// beat drill: notes must be pressed on the metronome clicks (the speed slider is at 75% here: read the beat from the page)
await page.locator('.skill[data-skill="s1"]').click();
await page.locator('.node[data-id="e60"]').click();
await page.click('#start');
const spbMs = await page.evaluate(() => 60000 / 50);
await page.waitForTimeout(4 * spbMs - 120);
for (let i = 0; i < 5; i++) {
  const m = await page.evaluate(() => document.querySelector('.key.target')?.dataset.m ?? null);
  if (m) await page.locator(`.key[data-m="${m}"]`).click({ force: true });
  if (i < 4) await page.waitForTimeout(spbMs); // (the drill moves on 1.4 s after the last note: read the result before that)
}
await page.waitForTimeout(300);
ok((await page.locator('#fb').innerText()).startsWith('In time: 5 of 5'), 'beat drill: 5 of 5 notes in time');
await page.click('#homeBtn');

// review: a card on the home screen offers a warm-up from finished items, with links back to lessons
ok((await page.locator('.review [data-warm]').count()) === 1, 'home offers a warm-up');
ok((await page.locator('.review .chip').count()) >= 1, 'warm-up card links to lessons');
await page.locator('.skill[data-skill="s1c"]').click();
ok((await page.locator('.review [data-warm="s1b"]').count()) === 1, 'skill page offers a review of the previous skill');
await page.click('#homeBtn');
await page.click('.review [data-warm]');
await page.waitForSelector('.dots');
ok((await page.locator('#title').innerText()) === 'Warm-up', 'warm-up runs');
ok((await page.locator('#desc #staff').count()) === 0 && (await page.locator('#panel > #staff').count()) === 1, 'page template: the staff sits in its own row, not inside the description');
await page.click('#homeBtn');

// progress transfer: settings show a QR code; its link brings the progress to a brand-new device (empty storage)
await page.click('#gearBtn');
await page.waitForSelector('#qr svg');
ok(true, 'settings show a QR code with the progress');
await page.screenshot({ path: `${SHOTS}/6-transfer.png` });
await page.click('#copylink');
const link = await page.evaluate(() => navigator.clipboard.readText());
ok(/#p=1\./.test(link), `link carries the progress (${link.length} chars)`);
const mine = await page.evaluate(() => Object.keys(JSON.parse(localStorage.pianoPals).seen).length);
const other = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
other.on('pageerror', (e) => errors.push(e.message));
await other.route(/esm\.sh|fonts\.g/, (r) => r.abort());
await other.goto(link);
await other.waitForSelector('.toast');
ok((await other.locator('.toast').innerText()).startsWith(`Progress added: ${mine}`), 'new device: toast says progress was added');
const got = await other.evaluate(() => Object.keys(JSON.parse(localStorage.pianoPals).seen).length);
ok(got === mine, `new device has all ${mine} visited items (${got})`);
ok(!(await other.evaluate(() => location.hash)), 'the address bar is cleaned after import');
await other.goto('about:blank'); await other.goto(link); // scanning the same picture again changes nothing
await other.waitForSelector('.toast');
ok((await other.locator('.toast').innerText()).startsWith('Nothing new'), 'importing the same link twice adds nothing');

ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close(); server.close();
console.log(failed ? `\n${failed} check(s) FAILED` : '\nall browser checks passed');
process.exit(failed ? 1 : 0);
