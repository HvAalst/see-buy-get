import { MAIL_TEMPLATES, renderMail, writeMail, type MailTemplateId } from './mail.templates';
import { ENGLISH_MAIL_WORDS, type MailWords as MailWordsOf } from './mail.kit';
import { NOTICE_EN, NOTICE_TRANSLATIONS } from '../../modules/pudo/notice-words/catalog';
import { andList, listOf, orList, said } from '../../modules/pudo/notice-words/say';

/*
 * 2026-11-27 — EVERY EMAIL IN THE READER'S LANGUAGE (the owner: "fix everything except those waiting for a lawyer"). Held to
 * here: every template writes its words as phrases; written with its sample data in each language, every phrase of it is
 * there — the whole email in that language, never a raw key, a place left unfilled or an English fallback; and English is
 * what it always was (the byte-for-byte comparison of every email before and after was made when the templates were turned).
 */
const LANGS = ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const;
const samples = (Object.keys(MAIL_TEMPLATES) as MailTemplateId[]).flatMap((id) => {
  const def = MAIL_TEMPLATES[id];
  return [{ id, key: 'sample', sample: def.sample }, ...(def.also ?? []).map((v) => ({ id, key: v.key, sample: v.sample }))];
});
const textOf = (doc: ReturnType<typeof writeMail>): string => JSON.stringify(doc);

describe('every email in the reader’s language', () => {
  it('in Arabic, an email reads right to left, and the drawn mark keeps its order (2026-12-22)', () => {
    const ar = renderMail('password-reset', MAIL_TEMPLATES['password-reset'].sample, undefined, { lang: 'ar' });
    expect(ar.html).toContain('<html lang="ar" dir="rtl">');
    const fr = renderMail('password-reset', MAIL_TEMPLATES['password-reset'].sample, undefined, { lang: 'fr' });
    expect(fr.html).toContain('<html lang="fr">');
    expect(fr.html).not.toContain('dir="rtl"');
  });

  it('every template is written in phrases', () => {
    const unphrased = (Object.keys(MAIL_TEMPLATES) as MailTemplateId[]).filter((id) => !MAIL_TEMPLATES[id].phrased);
    expect(unphrased).toEqual([]);
  });

  it('in English, every phrase is found: no raw key and no place left in any email', () => {
    for (const s of samples) {
      const doc = MAIL_TEMPLATES[s.id].build(s.sample as never, ENGLISH_MAIL_WORDS);
      const text = textOf(doc);
      expect(`${s.id}|${s.key}: ${/\bmail\.[a-z][\w-]*\.[\w.-]+/.exec(text)?.[0] ?? 'no raw key'}`).toBe(`${s.id}|${s.key}: no raw key`);
      expect(`${s.id}|${s.key}: ${/\{[a-zA-Z]+\}/.exec(text)?.[0] ?? 'no place'}`).toBe(`${s.id}|${s.key}: no place`);
    }
  });

  it.each(LANGS)('in %s, every email is written wholly in the language — its own words and the footer too', (lang) => {
    for (const s of samples) {
      const doc = writeMail(MAIL_TEMPLATES[s.id] as never, s.sample as never, { lang });
      expect(`${s.id}|${s.key}: ${doc.lang ?? 'fell back to English'}`).toBe(`${s.id}|${s.key}: ${lang}`);
      const text = textOf(doc);
      expect(`${s.id}|${s.key}: ${/\{[a-zA-Z]+\}/.exec(text)?.[0] ?? 'no place'}`).toBe(`${s.id}|${s.key}: no place`);
      expect(doc.footer?.noReply).toBeDefined();
      expect(doc.footer?.noReply).not.toBe(NOTICE_EN['mail.footer.noReply']);
    }
  });

  it('the rendered email’s footer and an app’s name are the language’s own, not the English', () => {
    const mail = renderMail('password-reset', MAIL_TEMPLATES['password-reset'].sample, undefined, { lang: 'nl' });
    expect(mail.text).not.toContain('Please do not reply');
    expect(mail.text).toContain(NOTICE_TRANSLATIONS.nl['mail.footer.noReply']!);
    expect(mail.text).toContain(NOTICE_TRANSLATIONS.nl['mail.app.agent']!);
    expect(mail.text).not.toContain('Shop app');
  });

  it('one phrase not written in the language, and the whole email is English — the html marked so', () => {
    const p = { ...MAIL_TEMPLATES['account-safety'].sample, next: said('no.such.phrase' as never) };
    const mail = renderMail('account-safety', p, undefined, { lang: 'nl' });
    expect(mail.html).toContain('<html lang="en">');
    expect(mail.text).toContain('Please do not reply — this address is not read.');
  });

  it('a language no email is written in is English, as is no language at all', () => {
    const def = MAIL_TEMPLATES['password-reset'];
    const english = writeMail(def, def.sample);
    expect(writeMail(def, def.sample, { lang: 'de' })).toEqual(english);
    expect(writeMail(def, def.sample, { lang: 'en' })).toEqual(english);
    expect(english.lang).toBeUndefined();
  });
});

describe('a list inside an email (2026-11-29)', () => {
  const template = {
    title: 'A list',
    sentWhen: 'never: a test',
    wired: false,
    sendLater: false as const,
    phrased: true as const,
    sample: {},
    build: (_p: object, w: MailWordsOf) => ({
      subject: w.text(orList([said('refuse.work.endPickup'), said('refuse.work.endDelivery')])),
      preheader: w.text(andList([said('refuse.work.endPickup'), said('refuse.work.endDelivery')])),
      blocks: [],
      reason: w.text(listOf([said('refuse.work.endPickup'), 'KDA 123A'], '; ')),
    }),
  };

  it('is said item by item, joined the English way in English and by the reader’s own “or” and “and”', () => {
    expect(writeMail(template, {}).subject).toBe('pickup or delivery');
    expect(writeMail(template, {}).preheader).toBe('pickup and delivery');
    const nl = writeMail(template, {}, { lang: 'nl' });
    const [p, d] = [NOTICE_TRANSLATIONS.nl['refuse.work.endPickup'], NOTICE_TRANSLATIONS.nl['refuse.work.endDelivery']];
    expect(nl.subject).toBe(`${p} of ${d}`);
    expect(nl.preheader).toBe(`${p} en ${d}`);
    expect(nl.reason).toBe(`${p}; KDA 123A`);
  });
});
