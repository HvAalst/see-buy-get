/**
 * EVERY APP CARRIES THE WORDS IT SHOWS — checked on the source, with no build (2026-12-08; the owner: "the testing of
 * translations takes quite some time, see to simplify that").
 *
 * The same question check-words.mjs asks of a built app, asked of the source: every word key an app's code names must be
 * an entry of an English catalog that app adds. It takes about two seconds and no build, so it runs before every push;
 * the pipeline's build still runs check-words.mjs on what was built.
 *
 * HOW IT FOLLOWS AN APP. From the app's main.tsx it follows what is used, not merely what is imported — as the build's
 * tree-shaking does — so an app that borrows one function of another app's file is not held to that file's other words:
 *   - a module's top-level statements that do something (a call, `addEnglish(…)`) count when the module is reached;
 *   - a top-level declaration (a function, a const, a class) counts when something that counts names it;
 *   - an import names the declaration it brings in, through re-exports; `import * as` and a lazy `import()` bring the
 *     whole module.
 * Each file is read with the TypeScript parser, so a key in a comment or a type is no use, and a catalog's entry is told
 * from a word named. A name inside a declaration is taken for the top-level one of that name even where a local one
 * hides it: that can only count more, never miss a word.
 *
 *   node scripts/check-words-source.mjs              # every app
 *   node scripts/check-words-source.mjs agent mdp    # some
 *   node scripts/check-words-source.mjs driver --list # the words the Driver app can show, as JSON (translations/tools)
 *
 * TWO MORE QUESTIONS, ASKED OF THE OTHER LANGUAGES (2026-12-30).
 *   - Every word an app shows is in a words file that app fetches (wordsOf, helpWordsOf). A driver's own vehicle's upkeep was read in
 *     English in every language: its screen brought its English in and never named its catalogue.
 *   - Polish and Russian are written for whoever drives, and only for them (locales.ts DRIVER_LOCALES): they are held here to every word
 *     the Driver app can show, its help, and the message a fleet sends its driver.
 *
 * A key named with a variable end (`agent.status.${s}`, or a prefix handed to a function) is satisfied by any entry under
 * it. A tip's id (src/shared/tips.ts) looks like a key and is not one.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const CATALOGS = join(SRC, 'shared/i18n/catalogs');

const discovered = readdirSync(join(SRC, 'apps'), { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(join(SRC, 'apps', e.name, 'index.html')))
  .map((e) => e.name);
const listing = process.argv.includes('--list');
const asked4 = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const apps = asked4.length ? asked4 : discovered;

/** The words of one language, by words file: { base: Set, driver: Set, … }. */
const WORDS = join(SRC, 'shared/i18n/words');
const wordFiles = (lang) =>
  Object.fromEntries(
    (existsSync(join(WORDS, lang)) ? readdirSync(join(WORDS, lang)) : [])
      .filter((f) => f.endsWith('.ts'))
      .map((f) => [f.slice(0, -3), new Set([...readFileSync(join(WORDS, lang, f), 'utf8').matchAll(/^\s*("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1])))]),
  );
/** A language that is written whole says which file each word is in. */
const WHOLE = wordFiles('nl');
const DRIVER_LOCALES = /DRIVER_LOCALES = \[([^\]]*)\]/.exec(readFileSync(join(SRC, 'shared/i18n/locales.ts'), 'utf8'))?.[1].match(/'([a-z]{2,3})'/g)?.map((s) => s.slice(1, -1)) ?? [];
/**
 * Said to a driver without the Driver app naming it: the message a fleet sends with its invitation (fleet/screens/InviteDriver.tsx, tIn), and
 * what the server's answers about countries and firms are made of (shared/guide/askPages.ts, askSay).
 */
const SAID_TO_A_DRIVER = ['fleet.invite.message', 'fleet.invite.messageAgain', ...sayWords()];
function sayWords() {
  return ['help', 'directory-card', 'specialisms'].flatMap((f) =>
    [...readFileSync(join(CATALOGS, `en.${f}.ts`), 'utf8').matchAll(/^\s*'((?:help\.ui\.ask\.data|directory\.kind|home\.agents\.spec)\.[^']+)':/gm)].map((m) => m[1]),
  );
}
/** The help a driver reads: each article of the Driver app (shared/guide/articles.ts). */
const driverArticles = [...readFileSync(join(SRC, 'shared/guide/articles.ts'), 'utf8').matchAll(/\{\s*id: '([^']+)',\s*apps: \[([^\]]*)\]/g)].filter((m) => m[2].includes("'driver'")).map((m) => m[1]);

const namespaces = new Set();
for (const f of readdirSync(CATALOGS).filter((f) => /^en.*\.ts$/.test(f) && !f.includes('.test.'))) {
  for (const m of readFileSync(join(CATALOGS, f), 'utf8').matchAll(/^\s*'([a-z][A-Za-z]*)\.[^']+':/gm)) namespaces.add(m[1]);
}
const tips = new Set([...readFileSync(join(SRC, 'shared/tips.ts'), 'utf8').matchAll(/\|\s*'([a-z][\w.-]+)'/g)].map((m) => m[1]));
if (namespaces.size < 20 || tips.size < 5) {
  console.error(`check-words-source: read ${namespaces.size} namespaces and ${tips.size} tip ids — the catalogs or tips.ts moved`);
  process.exit(1);
}

const KEY = /^[a-z][A-Za-z]*\.[A-Za-z0-9_.-]*$/;
const isEnglishCatalog = (file) => dirname(file) === CATALOGS && /^en(\..+)?\.ts$/.test(file.slice(CATALOGS.length + 1));
const isOtherLanguage = (file) => dirname(file) === CATALOGS && !isEnglishCatalog(file);
const isWord = (s) => KEY.test(s) && namespaces.has(s.split('.')[0]);

function resolveImport(from, spec) {
  if (!spec.startsWith('.')) return null; // a package: none of ours
  const base = resolve(dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (/\.(tsx?)$/.test(c) && existsSync(c) && statSync(c).isFile()) return c;
  }
  return null; // a .css, a .json, an asset
}

const isTypeOnly = (node) =>
  ts.isTypeAliasDeclaration(node) ||
  ts.isInterfaceDeclaration(node) ||
  (node.kind >= ts.SyntaxKind.FirstTypeNode && node.kind <= ts.SyntaxKind.LastTypeNode && !ts.isExpressionWithTypeArguments(node));

/** One piece of a file: the words it names or carries, the names it uses, the modules it loads lazily. */
const unit = () => ({ named: [], carried: [], refs: new Set(), lazy: [] });

/** Fill a unit from a node: everything under it. */
function collect(node, into, catalog, file) {
  const visit = (n) => {
    if (isTypeOnly(n)) return;
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) {
      const to = resolveImport(file, n.arguments[0].text);
      if (to) into.lazy.push(to);
      return;
    }
    if (ts.isPropertyAssignment(n) && (ts.isStringLiteral(n.name) || ts.isIdentifier(n.name))) {
      if (catalog && KEY.test(n.name.text)) into.carried.push(n.name.text);
      visit(n.initializer);
      return;
    }
    if (ts.isIdentifier(n)) into.refs.add(n.text);
    else if (!catalog && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n))) {
      if (isWord(n.text)) into.named.push(n.text);
    } else if (!catalog && ts.isTemplateExpression(n)) {
      if (n.head.text.includes('.') && isWord(n.head.text)) into.named.push(`${n.head.text}\${`);
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
}

const boundNames = (name) => (ts.isIdentifier(name) ? [name.text] : name.elements.flatMap((e) => (ts.isOmittedExpression(e) ? [] : boundNames(e.name))));
const exported = (node) => !!ts.getModifiers?.(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
const isDefault = (node) => !!ts.getModifiers?.(node)?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);

/** A file, read once: its declarations, what runs when it loads, its imports and exports. */
const modules = new Map();
function moduleOf(file) {
  const hit = modules.get(file);
  if (hit) return hit;
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const catalog = isEnglishCatalog(file);
  const m = { decls: new Map(), side: unit(), imports: new Map(), exports: new Map(), reexports: new Map(), stars: [], loads: [] };
  const declare = (names, node) => {
    const u = unit();
    collect(node, u, catalog, file);
    for (const n of names) m.decls.set(n, u);
  };
  for (const st of source.statements) {
    if (ts.isImportDeclaration(st)) {
      const to = resolveImport(file, st.moduleSpecifier.text);
      const clause = st.importClause;
      if (!to || clause?.isTypeOnly) continue;
      if (!clause) {
        m.loads.push(to); // import './x' — loaded for what it does
        continue;
      }
      m.loads.push(to);
      if (clause.name) m.imports.set(clause.name.text, { to, name: 'default' });
      const nb = clause.namedBindings;
      if (nb && ts.isNamespaceImport(nb)) m.imports.set(nb.name.text, { to, name: '*' });
      else if (nb) for (const el of nb.elements) if (!el.isTypeOnly) m.imports.set(el.name.text, { to, name: (el.propertyName ?? el.name).text });
      continue;
    }
    if (ts.isExportDeclaration(st)) {
      if (st.isTypeOnly) continue;
      const to = st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? resolveImport(file, st.moduleSpecifier.text) : null;
      if (st.moduleSpecifier && !to) continue;
      if (to) m.loads.push(to);
      if (!st.exportClause) {
        if (to) m.stars.push(to);
      } else if (ts.isNamespaceExport(st.exportClause)) {
        if (to) m.reexports.set(st.exportClause.name.text, { to, name: '*' });
      } else {
        for (const el of st.exportClause.elements) {
          if (el.isTypeOnly) continue;
          const local = (el.propertyName ?? el.name).text;
          if (to) m.reexports.set(el.name.text, { to, name: local });
          else m.exports.set(el.name.text, local);
        }
      }
      continue;
    }
    if (ts.isExportAssignment(st)) {
      declare(['default'], st.expression);
      m.exports.set('default', 'default');
      continue;
    }
    if (isTypeOnly(st)) continue;
    if (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st) || ts.isEnumDeclaration(st)) {
      const name = st.name?.text ?? 'default';
      declare([name], st);
      if (exported(st)) m.exports.set(isDefault(st) ? 'default' : name, name);
      continue;
    }
    if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        const names = boundNames(d.name);
        declare(names, d);
        if (exported(st)) for (const n of names) m.exports.set(n, n);
      }
      continue;
    }
    collect(st, m.side, catalog, file); // a statement that does something when the module loads
  }
  modules.set(file, m);
  return m;
}

let failed = false;
for (const app of apps) {
  const entry = join(SRC, 'apps', app, 'main.tsx');
  if (!existsSync(entry)) {
    console.error(`check-words-source: ${app} — no ${relative(ROOT, entry)}`);
    failed = true;
    continue;
  }
  const carried = new Set();
  const named = new Map();
  const loaded = new Set();
  const used = new Set(); // `${file}#${decl}`
  const asked = new Set(); // `${file}#${export}`
  const work = [];

  const take = (u, file) => {
    for (const k of u.carried) carried.add(k);
    for (const k of u.named) if (!named.has(k)) named.set(k, relative(ROOT, file));
    for (const to of u.lazy) work.push(() => askAll(to));
    for (const r of u.refs) work.push(() => useName(file, r));
  };
  const load = (file) => {
    if (loaded.has(file) || isOtherLanguage(file) || /\.test\.tsx?$/.test(file)) return;
    loaded.add(file);
    const m = moduleOf(file);
    take(m.side, file);
    for (const to of m.loads) work.push(() => load(to));
  };
  const useDecl = (file, name) => {
    const key = `${file}#${name}`;
    if (used.has(key)) return;
    used.add(key);
    take(moduleOf(file).decls.get(name), file);
  };
  /** A name used inside a file: its own declaration, or what it imports under that name. */
  const useName = (file, name) => {
    const m = moduleOf(file);
    if (m.decls.has(name)) return useDecl(file, name);
    const imp = m.imports.get(name);
    if (imp) work.push(() => ask(imp.to, imp.name));
  };
  /** Something asks a module for one of its exports. */
  const ask = (file, name) => {
    if (isOtherLanguage(file) || /\.test\.tsx?$/.test(file)) return;
    if (name === '*') return askAll(file);
    const key = `${file}#${name}`;
    if (asked.has(key)) return;
    asked.add(key);
    load(file);
    const m = moduleOf(file);
    const local = m.exports.get(name);
    if (local) return useName(file, local);
    const re = m.reexports.get(name);
    if (re) return work.push(() => ask(re.to, re.name));
    for (const to of m.stars) work.push(() => ask(to, name));
  };
  const askAll = (file) => {
    if (isOtherLanguage(file) || /\.test\.tsx?$/.test(file)) return;
    const key = `${file}#*`;
    if (asked.has(key)) return;
    asked.add(key);
    load(file);
    const m = moduleOf(file);
    for (const local of m.exports.values()) useName(file, local);
    for (const re of m.reexports.values()) work.push(() => ask(re.to, re.name));
    for (const to of m.stars) work.push(() => askAll(to));
  };

  askAll(entry);
  // The entry runs from top to bottom: every declaration in it counts.
  for (const name of moduleOf(entry).decls.keys()) useDecl(entry, name);
  while (work.length) work.pop()();

  if (carried.size < 200 || named.size < 100) {
    console.error(`check-words-source: ${app} — read ${carried.size} words and ${named.size} uses from ${loaded.size} files; is it an app?`);
    failed = true;
    continue;
  }
  const keys = [...carried];
  const under = (stem) => keys.some((k) => k.startsWith(stem));
  const missing = [...named].filter(([k]) => {
    if (carried.has(k) || tips.has(k)) return false;
    if (k.endsWith('${')) return !under(k.slice(0, -2));
    if (k.endsWith('.')) return !under(k);
    return !under(`${k}.`);
  });

  // Every word it can show: those it names, and those under a name with a variable end.
  const shown = new Set();
  const helpStem = (k) => k.startsWith('help.');
  for (const k of named.keys()) {
    if (carried.has(k)) shown.add(k);
    else if (!tips.has(k)) for (const c of keys) if (!helpStem(k) && c.startsWith(k.endsWith('${') ? k.slice(0, -2) : k.endsWith('.') ? k : `${k}.`)) shown.add(c);
  }
  // In a words file it fetches: its own list, the common one, the help's.
  const fetches = new Set(['base', 'help']);
  for (const f of loaded) for (const m of readFileSync(f, 'utf8').matchAll(/^\s*(?:void )?(?:helpW|w)ordsOf\(([^)]*)\)/gm)) for (const n of m[1].matchAll(/'([^']+)'/g)) fetches.add(n[1]);
  const unfetched = [...shown].filter((k) => Object.values(WHOLE).some((w) => w.has(k)) && ![...fetches].some((f) => WHOLE[f]?.has(k)));
  if (unfetched.length) {
    failed = true;
    console.error(`\ncheck-words-source: the ${app} app shows ${unfetched.length} word(s) whose translation it never fetches — they stay English in every language:`);
    for (const k of unfetched.slice(0, 20)) console.error(`  ${k}   (words/<language>/${Object.keys(WHOLE).filter((f) => WHOLE[f].has(k)).join(', ')}.ts)`);
    console.error('  Name that catalogue with wordsOf(…), in the app’s english.ts or where its English is added.');
  }
  if (app === 'driver') {
    const all = new Set([...shown, ...SAID_TO_A_DRIVER]);
    for (const w of Object.values(WHOLE)) for (const k of w) if (driverArticles.some((id) => k.startsWith(`help.${id}.`))) all.add(k);
    if (all.size < 4000 || driverArticles.length < 50) {
      console.error(`check-words-source: the Driver app shows ${all.size} words and has ${driverArticles.length} help articles; was it read?`);
      failed = true;
    }
    if (listing) {
      console.log(JSON.stringify([...all]));
      process.exit(0);
    }
    for (const lang of DRIVER_LOCALES) {
      const files = wordFiles(lang);
      const none = [...all].filter((k) => !Object.keys(WHOLE).some((f) => WHOLE[f].has(k) && files[f]?.has(k)));
      if (none.length) {
        failed = true;
        console.error(`\ncheck-words-source: ${lang} is written for whoever drives, and ${none.length} word(s) of the Driver app are not in it:`);
        for (const k of none.slice(0, 30)) console.error(`  ${k}   (words/${lang}/${Object.keys(WHOLE).filter((f) => WHOLE[f].has(k)).join(', ')}.ts)`);
      } else console.log(`check-words-source: ${lang} has all ${all.size} words a driver reads`);
    }
  }
  if (missing.length) {
    failed = true;
    console.error(`\ncheck-words-source: the ${app} app names ${missing.length} word(s) it does not carry — it would show their keys:`);
    for (const [k, f] of missing.slice(0, 60)) console.error(`  ${k}   (${f})`);
    if (missing.length > 60) console.error(`  … and ${missing.length - 60} more`);
    console.error(`  Add the catalog they are in to src/apps/${app}/english.ts — or, for a few words of another app's, move them to a shared catalog both add.`);
  } else {
    console.log(`check-words-source: ${app} carries every word it names (${named.size} named, ${carried.size} carried, ${loaded.size} files)`);
  }
}
if (failed) process.exit(1);
