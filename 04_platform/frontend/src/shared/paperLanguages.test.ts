import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOCALES } from './i18n/locales';
import { keepLanguages, keptLanguages, languagesOffered, MOST_LANGUAGES, toggled, withLanguages } from './paperLanguages';

/* 2026-12-23 — the consignment note's box names in more languages, for who asks for it: paperLanguages.ts says the rules. */
const tick = (l: string) => `<input class="in pick" type="checkbox" id="in-${l}">`;
const NOTE = `<body><p class="pick">Box names also in:</p>${['nl', 'bg', 'sw'].map(tick).join('')}<div class="sheet">1 Sender</div></body>`;

const store = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe('the languages of a consignment note', () => {
  it('reads the ticks as the server writes them', () => {
    const server = readFileSync(join('..', 'backend', 'src', 'modules', 'pudo', 'consignment-note.page.ts'), 'utf8');
    expect(server).toContain('<input class="in pick" type="checkbox" id="in-${l}">');
    expect(server).toContain('#in-${l}:checked ~ .sheet .l-${l}');
    // Every language the apps speak but English, each by the name it has for itself.
    for (const l of LOCALES) if (l !== 'en') expect(server).toMatch(new RegExp(`LANGUAGE_ITSELF.*\\b${l}: '`));
  });

  it('offers what the paper offers, in its order; a paper with no ticks offers nothing and is left as it came', () => {
    expect(languagesOffered(NOTE)).toEqual(['nl', 'bg', 'sw']);
    const invoice = '<body><input type="checkbox" id="in-nl"><p>Invoice</p></body>';
    expect(languagesOffered(invoice)).toEqual([]);
    expect(withLanguages(invoice, ['nl'])).toBe(invoice);
    expect(withLanguages(NOTE, [])).toBe(NOTE);
  });

  it('ticks those chosen, and only those', () => {
    const html = withLanguages(NOTE, ['bg', 'fr']);
    expect(html).toContain('id="in-bg" checked>');
    expect(html.match(/checked/g)).toHaveLength(1);
    expect(html.replace(' checked', '')).toBe(NOTE);
  });

  it('takes two beside the English, and no third; a tick comes off again', () => {
    expect(MOST_LANGUAGES).toBe(2);
    expect(toggled([], 'nl')).toEqual(['nl']);
    expect(toggled(['nl'], 'bg')).toEqual(['nl', 'bg']);
    expect(toggled(['nl', 'bg'], 'fr')).toEqual(['nl', 'bg']);
    expect(toggled(['nl', 'bg'], 'nl')).toEqual(['bg']);
  });

  it('is off until somebody chooses, then remembered on this phone — and forgotten when nothing is chosen', () => {
    const s = store();
    expect(keptLanguages(s)).toEqual([]);
    keepLanguages(['nl', 'bg'], s);
    expect(keptLanguages(s)).toEqual(['nl', 'bg']);
    keepLanguages([], s);
    expect(s.m.size).toBe(0);
    // What stands there is not trusted: a language we do not speak, one twice, or more than fit.
    s.setItem('sbg-paper-languages', 'xx,nl,nl,bg,fr');
    expect(keptLanguages(s)).toEqual(['nl', 'bg']);
    expect(keptLanguages(null)).toEqual([]);
  });
});
