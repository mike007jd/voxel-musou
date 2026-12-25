// Optional static deployment. Copy only the pinned SDK revision, never a working tree.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sha = 'e0f534255a4457a3ae4babc0a3939e61003eb775';
const root = fileURLToPath(new URL('../', import.meta.url));
const sdk = process.argv[2];
if (!sdk) throw Error('Usage: node checks/phone-build.mjs ../sdk');
const git = (...args) => execFileSync('git', ['-C', sdk, ...args], { encoding: 'utf8' });
if (git('rev-parse', 'HEAD').trim() !== sha) throw Error('Expected Controller+ SDK v0.40.0');
const files = git('ls-tree', '-r', '--name-only', sha, 'src').trim().split('\n').filter(f => f.endsWith('.mjs'));
for (const file of ['LICENSE.md', ...files]) {
  const target = resolve(root, 'vendor/controller-plus', file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, git('show', sha + ':' + file));
}
const index = readFileSync(resolve(root, 'index.html'), 'utf8');
writeFileSync(resolve(root, 'phone.html'), index.replace('<body ', '<body data-phone '));
