// Production build.
//  - src/main.ts (+ imported CSS) -> dist/app-<hash>.js / app-<hash>.css, minified (esbuild). The hash changes whenever the content changes,
//    so browsers and the GitHub Pages CDN can never serve a stale file: a new build simply has new file names.
//  - assets/*.png -> dist/<name>-<hash>.webp (sharp): smaller images, also cache-busted by name.
//  - public/index.html and public/sw.js are templates: file names and the build id are filled in, the HTML is minified.
//  - content/ is copied as is; the app requests it with ?v=<build id>.
// Usage: node scripts/build.mjs [--watch] [--serve]
import { build, context } from 'esbuild';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { watch } from 'node:fs';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const args = new Set(process.argv.slice(2));
const WATCH = args.has('--watch'), OUT = 'dist';
const hash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);

async function optimizeImages() {
  const urls = {};
  for (const f of (await readdir('assets')).filter((n) => /\.(png|jpe?g)$/i.test(n))) {
    const webp = await sharp(join('assets', f)).webp({ quality: 88, alphaQuality: 100, effort: 6 }).toBuffer();
    const name = `${f.replace(/\.\w+$/, '')}-${hash(webp)}.webp`;
    await writeFile(join(OUT, name), webp); urls[f.replace(/\.\w+$/, '')] = name;
  }
  return urls;
}

const minifyHtml = (h) => h.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim();

async function writePages(result, images, buildId) {
  const outs = Object.keys(result.metafile.outputs).map((p) => p.replace(/^dist\//, ''));
  const js = outs.find((n) => n.endsWith('.js')), css = outs.find((n) => n.endsWith('.css'));
  let html = (await readFile('public/index.html', 'utf8')).replace('%CSS%', css).replace('%JS%', js);
  if (process.env.PP_PREVIEW) html = html.replace('<title>Piano Pals</title>', `<title>Piano Pals [preview: ${process.env.PP_PREVIEW}]</title>`); // test builds are easy to tell apart
  await writeFile(join(OUT, 'index.html'), WATCH ? html : minifyHtml(html));
  const sw = (await readFile('public/sw.js', 'utf8')).replace(/%BUILD%/g, hash(outs.join() + Object.values(images).join() + buildId));
  await writeFile(join(OUT, 'sw.js'), sw);
  // drop hashed files from earlier watch rebuilds
  for (const n of await readdir(OUT)) if (/^app-[A-Z0-9]+\.(js|css)(\.map)?$/i.test(n) && !outs.includes(n) && !outs.includes(n.replace(/\.map$/, ''))) await rm(join(OUT, n));
  console.log(`built ${js} ${css} ${Object.values(images).join(' ')}`);
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
await cp('content', join(OUT, 'content'), { recursive: true });
const images = await optimizeImages();
// Versions are derived from file CONTENT, never from the clock: an untouched file keeps its URL (and stays cached), a changed one gets a new URL.
const contentVersion = hash(Buffer.concat(await Promise.all((await readdir('content')).sort().map((f) => readFile(join('content', f))))));

let current;
const options = {
  entryPoints: { app: 'src/main.ts' }, outdir: OUT, entryNames: '[name]-[hash]', bundle: true, format: 'iife', target: 'es2022',
  minify: !WATCH, sourcemap: true, metafile: true, logLevel: 'warning',
  define: { __BUILD_ID__: JSON.stringify(contentVersion), __HAND_URL__: JSON.stringify(images.hand) },
  plugins: [{ name: 'pages', setup(b) { b.onEnd(async (r) => { if (!r.errors.length) { current = r; await writePages(r, images, contentVersion); } }); } }],
};

if (!WATCH) {
  await build(options);
} else {
  const ctx = await context(options);
  await ctx.watch();
  watch('content', { recursive: true }, () => cp('content', join(OUT, 'content'), { recursive: true }).catch(console.error));
  watch('public', { recursive: true }, () => current && writePages(current, images, contentVersion).catch(console.error));
}

if (args.has('--serve')) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain', '.webp': 'image/webp', '.map': 'application/json' };
  createServer(async (req, res) => {
    try {
      let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
      if (p.endsWith('/')) p += 'index.html';
      const body = await readFile(join(OUT, p));
      res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    } catch { res.writeHead(404).end('not found'); }
  }).listen(8077, () => console.log('http://localhost:8077'));
}
