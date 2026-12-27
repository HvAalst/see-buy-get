/**
 * WHICH LINE OF OURS AN ERROR WAS (2026-12-27, slice 5 of analytics.html). The console's "App health" says an error by its place in the built app,
 * `driver:1:20345`: the whole app is on one line there. This builds that app again, with the map from the built code back to ours, in a folder of its
 * own, and says the file and the line.
 *
 *   npm run fault -- driver driver:1:20345
 *   npm run fault -- send index:1:20345 https://seebuyget.com     # built for that address (the release's is the default)
 *
 * RUN IT ON THE COMMIT THAT RELEASE WAS MADE FROM. The marks of the files built here are said with the answer: where the app's own is the version the
 * console names, the place is exact; where it is not, the code has changed since and the line can be another. The map itself is never on the website.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { SourceMap } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [, , asked, place, site = 'https://seebuyget.com'] = process.argv;
/** The console says "Send"; its folder is genesis. */
const app = asked === 'send' ? 'genesis' : asked;
const at = /^([\w-]+):(\d+):(\d+)$/.exec(place ?? '');
if (!app || !at) {
  console.error('Say which app and where: npm run fault -- driver driver:1:20345');
  process.exit(1);
}

const out = mkdtempSync(join(tmpdir(), 'sbg-fault-'));
try {
  const built = spawnSync(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--sourcemap', 'hidden', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], {
    cwd: ROOT,
    env: { ...process.env, SBG_APP: app, VITE_SBG_API: site, VITE_SBG_SITE: site },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  if (built.status !== 0) process.exit(built.status ?? 1);
  const files = readdirSync(join(out, 'assets')).filter((f) => f.endsWith('.js.map'));
  const nameOf = (f) => f.replace(/-[\w-]{8}\.js\.map$/, '').replace(/[^\w-]/g, '-').slice(0, 40);
  const mine = files.filter((f) => nameOf(f) === at[1]);
  if (!mine.length) {
    console.error(`No file ${at[1]} in this app. There are: ${[...new Set(files.map(nameOf))].sort().join(', ')}`);
    process.exit(1);
  }
  if (mine.length > 1) console.log(`${mine.length} files of this app carry that name: the line is in one of them.`);
  for (const file of mine) {
    const map = new SourceMap(JSON.parse(readFileSync(join(out, 'assets', file), 'utf8')));
    const found = map.findEntry(Number(at[2]) - 1, Number(at[3]) - 1);
    console.log(`\n${file.replace(/\.map$/, '')}`);
    if (!found?.originalSource) {
      console.log('  that place is in no file of ours');
      continue;
    }
    const source = relative(ROOT, resolve(out, 'assets', found.originalSource)).replace(/\\/g, '/');
    console.log(`  ${source}:${found.originalLine + 1}:${found.originalColumn + 1}`);
    const text = map.payload.sourcesContent?.[map.payload.sources.indexOf(found.originalSource)]?.split('\n') ?? [];
    for (let i = Math.max(0, found.originalLine - 2); i <= Math.min(text.length - 1, found.originalLine + 2); i += 1) console.log(`  ${i === found.originalLine ? '>' : ' '} ${i + 1}  ${text[i]}`);
  }
} finally {
  rmSync(out, { recursive: true, force: true });
}
