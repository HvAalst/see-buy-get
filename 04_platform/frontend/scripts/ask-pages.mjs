/**
 * THE SERVER'S COPY OF THE HELP (2026-12-24) — written from the apps' own words, so a question asked in the help is answered from the pages
 * its reader can open (backend ask-pages.ts).
 *
 *   npm run ask-pages     # after any change of a help word or article: writes backend/assets/ask/<lang>.json and staff.json
 *
 * src/shared/guide/ask-pages.test.ts fails while the copy is behind.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, '../backend/assets/ask');

const server = await createServer({ configFile: false, root: ROOT, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true }, esbuild: { jsx: 'automatic', jsxImportSource: 'preact' } });
try {
  const { askFiles } = await server.ssrLoadModule(join(ROOT, 'src/shared/guide/askFiles.ts'));
  const files = await askFiles();
  mkdirSync(OUT, { recursive: true });
  let changed = 0;
  for (const [name, text] of Object.entries(files)) {
    const at = join(OUT, name);
    if (existsSync(at) && readFileSync(at, 'utf8') === text) continue;
    writeFileSync(at, text);
    changed++;
  }
  console.log(`ask-pages: ${changed} of ${Object.keys(files).length} files written`);
} finally {
  await server.close();
}
