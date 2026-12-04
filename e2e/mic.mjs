// Microphone test: Chrome gets a fake microphone that plays a recorded tone (a WAV made here: C4, then G3 for the left hand).
// Checks that "Real piano" starts listening, the level meter moves and the notes are recognised.
// Usage: npm run build && node e2e/mic.mjs
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const dir = join(process.env.CLAUDE_JOB_DIR || 'e2e/shots', 'tmp-mic'); await mkdir(dir, { recursive: true });

// 16-bit mono WAV: 1.2 s of C4 (261.63 Hz), a short gap, 1.2 s of G3 (196 Hz), a gap; Chrome loops the file.
const rate = 44100, seg = (f, s) => Array.from({ length: Math.round(rate * s) }, (_, i) => (f ? Math.sin((2 * Math.PI * f * i) / rate) * 0.4 * Math.min(1, i / 400) : 0));
const pcm = [...seg(261.63, 1.2), ...seg(0, 0.4), ...seg(196, 1.2), ...seg(0, 0.4)];
const buf = Buffer.alloc(44 + pcm.length * 2);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + pcm.length * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(pcm.length * 2, 40);
pcm.forEach((v, i) => buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2));
const wav = join(dir, 'tones.wav'); await writeFile(wav, buf);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain', '.webp': 'image/webp', '.map': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
    res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }).end(await readFile(join('dist', p)));
  } catch { res.writeHead(404).end(); }
}).listen(0);

let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const browser = await chromium.launch({ executablePath: CHROME, headless: true,
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`, '--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['microphone'] });
const page = await context.newPage();
await page.route(/esm\.sh|fonts\.g/, (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForSelector('.skill');
await page.click('#gearBtn');
await page.click('[data-input="mic"]');
const heard = new Set(); let maxLevel = 0;
for (let i = 0; i < 80; i++) {
  const t = await page.locator('#badge').innerText();
  const h = /heard ([A-G]#?\d)/.exec(t); if (h) heard.add(h[1]);
  maxLevel = Math.max(maxLevel, (t.match(/▮/g) || []).length);
  if (heard.has('C4') && heard.has('G3')) break;
  await page.waitForTimeout(150);
}
ok((await page.locator('#badge').innerText()).includes('listening'), 'badge says listening');
ok(maxLevel > 0, `level meter moved (max ${maxLevel}/4)`);
ok(heard.has('C4'), `recognised C4 (heard: ${[...heard].join(', ') || 'nothing'})`);
ok(heard.has('G3'), 'recognised G3 (a left-hand note)');
await browser.close(); server.close();
if (failed) { console.log(`${failed} check(s) FAILED`); process.exit(1); }
console.log('mic checks passed');
