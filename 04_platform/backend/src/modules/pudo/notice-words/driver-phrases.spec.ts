import { NOTICE_AREAS, NOTICE_EN, NOTICE_TRANSLATIONS, type NoticeKey } from './catalog';
import { DRIVER_PHRASES, driverReads } from './driver-phrases';
import { DRIVER_LANGS, NOTICE_LANGS, noticeIn, noticeLangOf, noticeOf, placesOf, said, sayIn, wholeLangOf } from './say';

/*
 * 2026-12-30 — WHAT A DRIVER READS, IN POLISH AND RUSSIAN (driver-phrases.ts). Every phrase of the families named there is written in both,
 * with the places of its English and in the forms each counts in; nothing else is, so neither is mistaken for a language our papers, our
 * emails to receivers or our apps are in.
 */
describe('the phrases a driver reads', () => {
  const keys = Object.keys(NOTICE_EN) as NoticeKey[];
  const theirs = keys.filter(driverReads);

  it('each name in the list has a phrase, and the list is of a size that says it was read', () => {
    expect(DRIVER_PHRASES.filter((p) => !keys.some((k) => k === p || k.startsWith(`${p}.`)))).toEqual([]);
    expect(new Set(DRIVER_PHRASES).size).toBe(DRIVER_PHRASES.length);
    expect(theirs.length).toBeGreaterThan(3000);
    expect(theirs.length).toBeLessThan(keys.length * 0.7);
    // By family, never by the first letters: "refuse.driver" is not "refuse.driverSignupDoor".
    expect(driverReads('refuse.driver.anything')).toBe(true);
    expect(driverReads('refuse.driverSignupDoor.anything')).toBe(false);
    expect(driverReads('refuse.controller.companyNotReadyToSwitchOn')).toBe(false);
  });

  it.each(DRIVER_LANGS)('every one of them is written in %s, with the places of its English and every form it counts in, and nothing else is', (lang) => {
    const words = NOTICE_TRANSLATIONS[lang] as Record<string, string>;
    expect(theirs.filter((k) => !words[k]?.trim())).toEqual([]);
    expect(Object.keys(words).filter((k) => !driverReads(k))).toEqual([]);
    expect(Object.keys(words).filter((k) => !(k in NOTICE_EN))).toEqual([]);
    const odd: string[] = [];
    for (const k of theirs) {
      if (placesOf(words[k]) !== placesOf(NOTICE_EN[k])) odd.push(`${k}: ${placesOf(words[k])} for ${placesOf(NOTICE_EN[k])}`);
      if (words[k].split('{').length !== words[k].split('}').length) odd.push(`${k}: a brace left open`);
      // One, few, many and a part of one: a phrase that lacks a form says "5 paczka".
      if (/,\s*plural\s*,/.test(NOTICE_EN[k])) for (const form of ['one', 'few', 'many', 'other']) if (!new RegExp(`(^|[\\s}])${form}\\s*\\{`).test(words[k])) odd.push(`${k}: no "${form}"`);
      if (words[k].includes('\uFFFD')) odd.push(`${k}: a letter was lost`);
    }
    expect(odd.slice(0, 20)).toEqual([]);
  });

  it('none is left in English: one that is its English has no word in it, or only names, codes and words the language writes the same', () => {
    const SAME = new Set(['seebuyget', 'pin', 'kg', 'km', 't', 'm³', 'hub', 'autobus', 'driver', 'store', 'fleet', 'send', 'shop', 'business', 'partner', 'mollie', 'importer', 'tuktuk', 'tuk-tuk', 'app', 'status', 'adr', 'indigo']);
    const left: string[] = [];
    for (const lang of DRIVER_LANGS) {
      for (const k of theirs) {
        const en = NOTICE_EN[k] as string;
        if (NOTICE_TRANSLATIONS[lang][k] !== en) continue;
        const words: string[] = en.replace(/\{\s*\w+\s*\}/g, ' ').match(/\p{L}[\p{L}\p{N}’'³-]*/gu) ?? [];
        if (words.some((w) => !SAME.has(w.toLowerCase()))) left.push(`${lang} ${k}: ${en}`);
      }
    }
    expect(left.slice(0, 20)).toEqual([]);
  });

  it('a driver is told a load, a break and a refusal in Polish; a notice made of anything else is English, whole', () => {
    const load = noticeOf(said('dispatch.assigned.title', { code: 'FRT-001' }), said('shiftBreak.over.body'));
    expect(noticeIn('pl', load).title).toContain('FRT-001');
    expect(noticeIn('pl', load).title).not.toBe(load.title);
    expect(noticeIn('ru', load).title).toMatch(/[а-я]/);
    // A phrase only a business is told, beside one a driver is: never half and half.
    const other = keys.find((k) => !driverReads(k) && !NOTICE_EN[k].includes('{'))!;
    const mixed = noticeOf(said('dispatch.assigned.title', { code: 'FRT-001' }), said(other));
    expect(noticeIn('pl', mixed)).toMatchObject({ title: mixed.title, body: mixed.body });
    expect(sayIn('pl', said(other))).toBeUndefined();
  });

  it('their apps ask in them; a paper and an email to a receiver cannot be asked in them', () => {
    expect(noticeLangOf('pl')).toBe('pl');
    expect(noticeLangOf('ru-RU')).toBe('ru');
    // Ukrainian is not answered in Russian.
    expect(noticeLangOf('uk')).toBeUndefined();
    expect(wholeLangOf('pl')).toBeUndefined();
    expect(wholeLangOf('nl')).toBe('nl');
    for (const l of DRIVER_LANGS) expect(NOTICE_LANGS as readonly string[]).not.toContain(l);
    // The catalogue's parts are the seven's, whole: these two stand beside them.
    expect(Object.keys(NOTICE_AREAS).length).toBeGreaterThan(40);
  });
});
