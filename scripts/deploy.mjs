// Local deploy: check + build, then publish dist/ as the `gh-pages` branch (GitHub Pages: Settings -> Pages -> Deploy from branch -> gh-pages / root).
// The branch only holds build output, so it is replaced on every deploy (force-push of that branch only; your source branches are never touched).
// Usage: npm run deploy            (or: node scripts/deploy.mjs --dry-run   to build the commit but not push)
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dry = process.argv.includes('--dry-run');
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });
const out = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', ...opts }).trim();

if (out('git', ['status', '--porcelain'])) {
  console.error('Uncommitted changes: commit (and push) your source first, so the deployed site always matches a commit.'); process.exit(1);
}
const sha = out('git', ['rev-parse', '--short', 'HEAD']), branch = out('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
const remote = out('git', ['remote', 'get-url', 'origin']);

run('npm', ['run', 'check']);
run('npm', ['run', 'build']);

const dir = await mkdtemp(join(tmpdir(), 'piano-pages-'));
await cp('dist', dir, { recursive: true });
await writeFile(join(dir, '.nojekyll'), '');
const git = (...a) => run('git', a, { cwd: dir });
git('init', '-q', '-b', 'gh-pages');
git('add', '-A');
git('commit', '-q', '-m', `Deploy ${branch}@${sha}`);
if (dry) { console.log(`\nDry run: site commit is ready in ${dir} (nothing pushed).`); process.exit(0); }
git('push', '--force', remote, 'gh-pages:gh-pages');
console.log(`\nDeployed ${branch}@${sha} to the gh-pages branch. Pages updates in about a minute.`);
