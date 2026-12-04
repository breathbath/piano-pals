// Publish the built site to the `gh-pages` branch (GitHub Pages: Settings -> Pages -> Deploy from a branch -> gh-pages / root).
//
//   npm run deploy         production: only from an up-to-date, committed `main`  ->  https://<user>.github.io/<repo>/
//   npm run preview        any other branch                                       ->  https://<user>.github.io/<repo>/preview/<branch>/
//   npm run preview:prune  delete previews of branches that no longer exist on origin
//   add --dry-run to build the site commit without pushing.
//
// gh-pages keeps its history (normal push, never forced): a production deploy replaces everything except preview/, a preview replaces only its own folder.
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2), mode = args.find((a) => !a.startsWith('--')) || 'prod', dry = args.includes('--dry-run');
const run = (cmd, a, opts = {}) => execFileSync(cmd, a, { stdio: 'inherit', ...opts });
const out = (cmd, a, opts = {}) => execFileSync(cmd, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
const fail = (msg) => { console.error(msg); process.exit(1); };

const branch = out('git', ['rev-parse', '--abbrev-ref', 'HEAD']), sha = out('git', ['rev-parse', '--short', 'HEAD']);
const remote = out('git', ['remote', 'get-url', 'origin']);
const slug = branch.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
const repoUrl = remote.replace(/\.git$/, '').replace(/^git@github\.com:/, 'https://github.com/').replace(/^https:\/\/github\.com\/([^/]+)\/(.+)$/, 'https://$1.github.io/$2');

if (!['prod', 'preview', 'prune'].includes(mode)) fail(`unknown mode "${mode}" (prod | preview | prune)`);
if (mode !== 'prune') {
  if (out('git', ['status', '--porcelain'])) fail('Uncommitted changes: commit first, so the published site always matches a commit.');
  if (mode === 'prod') {
    if (branch !== 'main') fail(`Production deploys come from main (you are on "${branch}"). Merge into main first, or use "npm run preview" to test this branch.`);
    run('git', ['fetch', '-q', 'origin', 'main']);
    if (out('git', ['rev-parse', 'HEAD']) !== out('git', ['rev-parse', 'origin/main'])) fail('main differs from origin/main: git pull / git push first, so the source on GitHub is what gets deployed.');
  } else if (branch === 'main') fail('You are on main: use "npm run deploy" for production.');
}

// work in a temporary clone of gh-pages (or a fresh one when the branch does not exist yet)
const dir = await mkdtemp(join(tmpdir(), 'piano-pages-'));
const git = (...a) => run('git', a, { cwd: dir });
try { run('git', ['clone', '-q', '--branch', 'gh-pages', '--single-branch', remote, dir]); }
catch { git('init', '-q', '-b', 'gh-pages'); git('remote', 'add', 'origin', remote); }
const clear = async (keep) => { for (const n of await readdir(dir)) if (!keep.includes(n)) await rm(join(dir, n), { recursive: true, force: true }); };

let message, where;
if (mode === 'prune') {
  const live = new Set(out('git', ['ls-remote', '--heads', 'origin']).split('\n').map((l) => l.split('refs/heads/')[1]).filter(Boolean)
    .map((b) => b.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')));
  let dropped = [];
  try { dropped = (await readdir(join(dir, 'preview'))).filter((n) => !live.has(n)); } catch { /* no previews yet */ }
  if (!dropped.length) { console.log('No stale previews.'); process.exit(0); }
  for (const n of dropped) await rm(join(dir, 'preview', n), { recursive: true, force: true });
  message = `Prune previews: ${dropped.join(', ')}`; where = `removed ${dropped.join(', ')}`;
} else {
  run('npm', ['run', 'check']);
  run('npm', ['run', 'build'], { env: { ...process.env, PP_PREVIEW: mode === 'preview' ? branch : '' } });
  if (mode === 'prod') { await clear(['.git', 'preview']); await cp('dist', dir, { recursive: true }); message = `Deploy main@${sha}`; where = repoUrl + '/'; }
  else { await rm(join(dir, 'preview', slug), { recursive: true, force: true }); await cp('dist', join(dir, 'preview', slug), { recursive: true }); message = `Preview ${branch}@${sha}`; where = `${repoUrl}/preview/${slug}/`; }
  await writeFile(join(dir, '.nojekyll'), '');
}

git('add', '-A');
if (!out('git', ['status', '--porcelain'], { cwd: dir })) { console.log('Nothing changed on gh-pages.'); process.exit(0); }
git('commit', '-q', '-m', message);
if (dry) { console.log(`\nDry run: gh-pages commit "${message}" is ready in ${dir} (nothing pushed).`); process.exit(0); }
git('push', 'origin', 'gh-pages');
console.log(`\n${message}\n-> ${where}\n(Pages updates in about a minute.)`);
