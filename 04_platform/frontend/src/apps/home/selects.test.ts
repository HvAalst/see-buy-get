import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 2026-12-09 — NO CHOICE ON THE FRONT DOOR OPENS THE PHONE'S OWN LIST, AND NO COUNTRY IS TYPED (the owner, of "Find a
 * clearing agent": "the dropdown selector should open in a slide down sheet. Also the Country should open a selector and
 * not depend on writing"). Every choice in the home app is the shared `Choice`, whose sheet rises where the thumb is; a
 * country is picked by its name in the reader's language. This refuses a new `<select>` or `<datalist>` anywhere in the
 * app, and a box a country is typed into. Comments may name the elements.
 */
const ROOT = join('src', 'apps', 'home');

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return tsxFiles(path);
    return e.name.endsWith('.tsx') && !e.name.includes('.test.') ? [path] : [];
  });
}

const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

describe('the front door’s choices', () => {
  const files = tsxFiles(ROOT).map((file) => ({ file, src: code(readFileSync(file, 'utf8')) }));

  it('reads the app it guards', () => {
    // A guard that found no files passes for ever: it must have read the screens, and seen the control it asks for.
    expect(files.length).toBeGreaterThan(12);
    expect(files.some((f) => f.file.endsWith('AgentsScreen.tsx'))).toBe(true);
    expect(files.some((f) => f.file.endsWith('JoinScreen.tsx'))).toBe(true);
    expect(files.filter((f) => f.src.includes('<Choice')).length).toBeGreaterThanOrEqual(2);
  });

  it('opens no native select or datalist anywhere in it', () => {
    const found = files.flatMap(({ file, src }) => [...src.matchAll(/<(select|datalist)\b/g)].map((m) => `${file}: <${m[1]}>`));
    expect(found).toEqual([]);
  });

  it('types no country: a box named for a country, or two letters long, is refused', () => {
    const typed = files.flatMap(({ file, src }) =>
      // An arrow (`=>`) inside the tag is not its end.
      [...src.matchAll(/<input\b(?:=>|[^>])*>/g)]
        .map((m) => m[0])
        .filter((tag) => /id=["{`'][^>]*country/i.test(tag) || /maxLength=\{2\}/.test(tag) || /placeholder="[A-Z]{2}"/.test(tag))
        .map((tag) => `${file}: ${tag.slice(0, 80)}`),
    );
    expect(typed).toEqual([]);
  });

  it('the finder’s specialism and country are each one control that opens the sheet', () => {
    const agents = files.find((f) => f.file.endsWith('AgentsScreen.tsx'))!.src;
    expect(agents).toMatch(/<Choice\s+id="agent-specialism"\s+as="sheet"/);
    expect(agents).toMatch(/<Choice\s+id="agent-country"\s+as="sheet"/);
  });
});
