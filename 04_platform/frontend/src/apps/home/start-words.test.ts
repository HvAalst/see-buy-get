import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { enStart } from './startWords';
import { en } from '../../shared/i18n/catalogs/en';
import { enHome } from '../../shared/i18n/catalogs/en.home';
import { enFront } from '../../shared/i18n/catalogs/en.front';
import { enPages } from '../../shared/i18n/catalogs/en.pages';
import { enForPartners } from '../../shared/i18n/catalogs/en.for-partners';
import { enPrivacy } from '../../shared/i18n/catalogs/en.privacy';
import { enEnergy } from '../../shared/i18n/catalogs/en.energy';

/*
 * 2026-12-21 — THE FRONT PAGE'S FIRST WORDS (startWords.ts, written by `npm run start-words`): only what its first screen shows
 * is in the first download, the rest comes straight after. Whether the first download names a word it does not carry is
 * checked on what was built (scripts/check-start.mjs); this checks the words' English and the order they come in.
 */
const src = (rel: string) => readFileSync(resolve(__dirname, rel), 'utf8');
const all: Record<string, string> = { ...en, ...enHome, ...enFront, ...enPages, ...enForPartners, ...enPrivacy, ...enEnergy };

describe('the front page’s first words', () => {
  it('say what their catalogues say — run `npm run start-words` after changing one', () => {
    const stale = Object.entries(enStart).filter(([k, v]) => all[k] !== v).map(([k]) => k);
    expect(stale, 'changed in a catalogue, not in startWords.ts: run npm run start-words').toEqual([]);
    expect(Object.keys(enStart).length).toBeGreaterThan(200);
    // Only the first screen's: well under the whole.
    expect(Object.keys(enStart).length).toBeLessThan(Object.keys(all).length / 2);
  });

  it('are all the front door carries at first: the common catalogue is not in shared/i18n, nor in its english.ts', () => {
    expect(src('../../shared/i18n/index.ts')).not.toMatch(/^import \{[^}]*\ben\b[^}]*\} from '\.\/catalogs\/en';/m);
    const english = src('./english.ts');
    expect(english).not.toMatch(/^import [^;]*catalogs\/en(\.[a-z-]+)?';/m);
    expect(english).toContain('addEnglish(enStart)');
    for (const c of ['en', 'en.home', 'en.front', 'en.pages', 'en.for-partners', 'en.privacy', 'en.energy']) expect(english).toContain(`import('../../shared/i18n/catalogs/${c}')`);
  });

  it('every other app adds the common catalogue before its own', () => {
    for (const app of ['agent', 'business', 'driver', 'fleet', 'genesis', 'mdp', 'partner', 'tower', 'tv', 'vendor']) {
      expect(src(`../${app}/english.ts`).split('\n')[0], app).toBe("import '../../shared/i18n/base';");
    }
  });

  it('the rest is fetched as the page starts, and a screen fetched later or a help sheet waits for it', () => {
    expect(src('./main.tsx')).toMatch(/initI18n\(\);[^\n]*\n(\/\/[^\n]*\n)*loadRestOfEnglish\(\)/);
    const lazy = src('./lazyScreens.ts');
    expect(lazy).toMatch(/lazy\(\(\) => Promise\.all\(\[load\(\), englishFirst\(\)\]\)/);
    expect(lazy).toMatch(/function loadDirectoryPage\(\)[^{]*\{[^}]*englishFirst\(\)/);
    expect(lazy).toMatch(/function loadFrontNear\(\)[^{]*\{\s*await englishFirst\(\);/);
    expect(lazy).toMatch(/function loadTown\(\)[^{]*\{\s*await englishFirst\(\);/);
    expect(src('../../shared/i18n/index.ts')).toMatch(/helpLoading \?\?= Promise\.all\(\[[\s\S]{0,400}loadRestOfEnglish\(\)/);
  });
});

describe('the rest of the English', () => {
  it('comes once, redraws, and is asked again after no signal', async () => {
    vi.resetModules();
    const i18n = await import('../../shared/i18n');
    const key = 'home.test.rest' as Parameters<typeof i18n.t>[0];
    let calls = 0;
    let fail = true;
    i18n.restOfEnglish(() => {
      calls += 1;
      return fail ? Promise.reject(new Error('no signal')) : Promise.resolve([{ [key]: 'The rest' }]);
    });
    expect(i18n.t(key)).toBe(key);
    await expect(i18n.loadRestOfEnglish()).rejects.toThrow('no signal');
    fail = false;
    await i18n.loadRestOfEnglish();
    expect(i18n.t(key)).toBe('The rest');
    await i18n.loadRestOfEnglish();
    expect(calls).toBe(2);
  });
});
