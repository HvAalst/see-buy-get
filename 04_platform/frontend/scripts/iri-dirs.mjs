/**
 * 2026-12-17 — A PAGE IN A TOWN'S OWN SCRIPT, SERVED AT ITS OWN NAME. A town's address keeps its own script (`/towns/አዲስ-አበባ/`,
 * shared/townSlug.ts). The prerender plugin reads each page's address as a URL, so it writes that page to a folder named the
 * way the wire spells it — `towns/%E1%8A%A0%E1%8B%B2%E1%88%B5-…/index.html`. The web server (Caddyfile, `try_files {path}/index.html`)
 * looks a page up by its decoded address, so the folder is given back its own name here, after the build: what a browser
 * asks for as `/towns/%E1%8A%A0…/` is found as `towns/አዲስ-አበባ/index.html`. Only folders under a `towns` folder are renamed.
 *
 *   node scripts/iri-dirs.mjs [dist]       (build-all runs it after the front door's build)
 */
import { existsSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** `%E1%8A%A0` → `አ`; undefined where the name is not percent-encoded, or not validly. */
export function decodedName(name) {
  if (!name.includes('%')) return undefined;
  try {
    const said = decodeURIComponent(name);
    return said !== name && !/[\\/]/.test(said) ? said : undefined;
  } catch {
    return undefined;
  }
}

/** Every town folder under `dist/towns` and `dist/<language>/towns`, renamed to its decoded name. Returns what was renamed. */
export function decodeTownDirs(dist) {
  const renamed = [];
  const townsDirs = [join(dist, 'towns'), ...readdirSync(dist).map((n) => join(dist, n, 'towns'))].filter((d) => existsSync(d) && statSync(d).isDirectory());
  for (const dir of townsDirs) {
    for (const name of readdirSync(dir)) {
      const said = decodedName(name);
      if (!said) continue;
      const to = join(dir, said);
      // A page built again replaces the one before it.
      if (existsSync(to)) rmSync(to, { recursive: true, force: true });
      renameSync(join(dir, name), to);
      renamed.push(`${name} → ${said}`);
    }
  }
  return renamed;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'dist'));
  const renamed = existsSync(dist) ? decodeTownDirs(dist) : [];
  console.log(`iri-dirs: ${renamed.length} town page folder(s) given their own name`);
}
