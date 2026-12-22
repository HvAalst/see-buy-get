import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { en } from './i18n/catalogs/en';
import { enFront } from './i18n/catalogs/en.front';
import { words as swBase } from './i18n/words/sw/base';
import { words as nlBase } from './i18n/words/nl/base';
import { words as amBase } from './i18n/words/am/base';
import { words as bgBase } from './i18n/words/bg/base';
import { words as swFront } from './i18n/words/sw/front';
import { words as nlFront } from './i18n/words/nl/front';
import { words as amFront } from './i18n/words/am/front';
import { words as bgFront } from './i18n/words/bg/front';

/*
 * 2026-11-29 — WHOSE THE APPS ARE, AND THAT THEY MAY NOT BE TAKEN APART (the owner: "also add copyright notice and reverse
 * engineering statement"). Every script the build writes starts with the notice, every app's Settings and the public footer
 * say it in five languages, and the code's LICENSE says the same. A notice that quietly goes missing protects nothing.
 */
const ROOT = '.';
const viteConfig = readFileSync(join(ROOT, 'vite.config.ts'), 'utf8');

describe('the copyright notice', () => {
  it('heads every script the build writes, with the reverse-engineering statement', () => {
    expect(viteConfig).toMatch(/plugins: \[\s*copyrightBanner\(\),/);
    expect(viteConfig).toMatch(/const COPYRIGHT_BANNER = `\/\*! © \$\{new Date\(\)\.getUTCFullYear\(\)\} SeeBuyGet\. All rights reserved\./);
    expect(viteConfig).toMatch(/may not be copied, modified, decompiled, disassembled or reverse engineered, except as far as the law expressly allows/);
    // Written into each chunk once the bundle is minified, so no minifier strips it.
    expect(viteConfig).toMatch(/generateBundle\(_options, bundle\) \{\s*for \(const file of Object\.values\(bundle\)\) if \(file\.type === 'chunk'\) file\.code = `\$\{COPYRIGHT_BANNER\}\\n\$\{file\.code\}`;/);
  });

  it('is said in every app’s Settings and at the foot of the public pages, in five languages', () => {
    const settings = [en, swBase, nlBase, amBase, bgBase].map((w) => (w as Record<string, string>)['account.settings.copyright']);
    const footer = [enFront, swFront, nlFront, amFront, bgFront].map((w) => (w as Record<string, string>)['front.foot.copyright']);
    for (const line of [...settings, ...footer]) {
      expect(line).toMatch(/^© \{year\} SeeBuyGet[.።]/);
    }
    expect(settings[0]).toMatch(/may not be copied, decompiled or reverse engineered, except as far as the law allows/);
    const sheet = readFileSync(join(ROOT, 'src', 'shared', 'account', 'SettingsSheet.tsx'), 'utf8');
    expect(sheet).toMatch(/t\('account\.settings\.copyright', \{ year: new Date\(\)\.getFullYear\(\) \}\)/);
    const shell = readFileSync(join(ROOT, 'src', 'apps', 'home', 'screens', 'PublicShell.tsx'), 'utf8');
    expect(shell).toMatch(/t\('front\.foot\.copyright', \{ year: new Date\(\)\.getFullYear\(\) \}\)/);
  });

  // 2026-11-29 — and the Driver app's listing on Google Play, in each language it is listed in, within Play's limits.
  it('closes the Driver app’s store listing, in five languages, within Google Play’s limits', () => {
    const listing = join(ROOT, '..', 'android-driver', 'fastlane', 'metadata', 'android');
    const listed = readdirSync(listing);
    expect(listed).toContain('en-US');
    expect(listed.length).toBeGreaterThanOrEqual(5);
    for (const locale of listed) {
      const read = (f: string) => readFileSync(join(listing, locale, f), 'utf8').trim();
      expect([...read('title.txt')].length).toBeLessThanOrEqual(30);
      expect([...read('short_description.txt')].length).toBeLessThanOrEqual(80);
      const full = read('full_description.txt');
      expect([...full].length).toBeLessThanOrEqual(4000);
      expect(full.split('\n').pop()).toMatch(/^© 2026 SeeBuyGet[.።] .+ https:\/\/seebuyget\.com\/terms\/$/);
    }
    expect(readFileSync(join(listing, 'en-US', 'full_description.txt'), 'utf8')).toMatch(/may not be copied, decompiled or reverse engineered, except as far as the law allows/);
  });

  it('is the code’s LICENSE too: all rights reserved, and no reverse engineering beyond what the law allows', () => {
    const licence = readFileSync(join(ROOT, '..', '..', 'LICENSE'), 'utf8');
    expect(licence).toMatch(/^Copyright © \d{4} SeeBuyGet\. All rights reserved\./);
    expect(licence).toMatch(/You may not decompile, disassemble or reverse engineer the software/);
    expect(licence).toMatch(/except as far\s+as the law that applies to you expressly allows it/);
  });
});
