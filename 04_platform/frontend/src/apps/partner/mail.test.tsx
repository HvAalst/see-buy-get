// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { sectionShown, sectionsOf } from './carrier';
import { exampleMail } from './learn/mail-world';
import { firstMissing, hasMail, lastLine, mailWaits, mayAnswer, mayClose, mayPassOn, sorted, writtenWith, type PartnerMailPage, type PartnerMailView } from './mail';
import { MailBody, MailNote, MailScreen } from './screens/MailScreen';

/*
 * 2026-12-29 — THE EMAIL OF A COUNTRY, ANSWERED BY THE PARTNER THERE (the owner: "messages from the partner come with the SBG branding and
 * are dedicated via us"). Held to here: who waits comes first; what our staff answer has no answer box; an email nobody could confirm says
 * so above its words; what a stranger wrote is words and never a link; and nothing is ended that was not answered.
 */
const tt = t as never;
const plain = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ');
const mail = (over: Partial<PartnerMailView> = {}): PartnerMailView => ({ reference: 'SBG-AAA111', status: 'open', desk: 'support', subject: 'Where is my parcel?', name: 'Amina', address: 'a•••@example.org', at: '2026-12-28T08:00:00Z', yours: true, dueAt: '2026-12-29T08:00:00Z', parts: [{ who: 'them', at: '2026-12-28T08:00:00Z', text: 'It should have come yesterday.' }], ...over });
const answered = (over: Partial<PartnerMailView> = {}) => mail({ reference: 'SBG-BBB222', status: 'answered', subject: 'Paid twice', dueAt: undefined, parts: [...mail().parts, { who: 'you', by: 'Kamau', at: '2026-12-28T10:00:00Z', text: 'It comes today.' }], ...over });
const page = (over: Partial<PartnerMailPage> = {}): PartnerMailPage => ({ on: true, support: 'support@kenya.example.com', finance: 'finance@kenya.example.com', answers: true, waiting: (over.items ?? []).filter((m) => m.yours && m.status === 'open').length, items: [], people: [], closesAfterDays: 28, keptDays: 180, ...over });
const body = (p: PartnerMailPage) => plain(renderToString(<MailBody page={p} live="live" error={null} onOpen={() => undefined} onFirst={() => undefined} t={tt} />));

describe('where it stands', () => {
  it('a page of its own once the addresses are on, or something was written while they were', () => {
    expect([hasMail(null), hasMail(page({ on: false })), hasMail(page()), hasMail(page({ on: false, items: [answered()] }))]).toEqual([false, false, true, true]);
    expect(sectionsOf(false, true, true)).toEqual(['home', 'hands', 'money', 'bank', 'mail']);
    expect(sectionsOf(false, true)).not.toContain('mail');
    expect([sectionShown('mail', false, true, true), sectionShown('mail', false, true, false)]).toEqual(['mail', 'home']);
  });

  it('who waits, then what our staff answer, then what was answered; what is over behind its link', () => {
    const items = [answered(), mail({ reference: 'C', status: 'closed', subject: 'Long ago' }), mail({ reference: 'D', subject: 'With you', yours: false }), mail()];
    expect(Object.values(sorted(items)).map((l) => l.map((m) => m.reference))).toEqual([['SBG-AAA111'], ['D'], ['SBG-BBB222'], ['C']]);
    const html = body(page({ items }));
    const at = ['partner.app.mail.waiting', 'partner.app.mail.withUs', 'partner.app.mail.answered'].map((k) => html.indexOf(t(k as never, { n: 1 })));
    expect(at.every((n) => n > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(html).toContain(`${t('partner.app.mail.closed')} (1)`);
    expect(html).not.toContain('Long ago');
    expect(html).toContain('support@kenya.example.com');
  });

  it('late is said in a word, and on Home', () => {
    const late = page({ items: [mail({ late: true })] });
    expect(body(late)).toContain(`>${t('partner.app.mail.late')}<`);
    expect(mailWaits(late)).toEqual({ n: 1, late: true });
    const note = renderToString(<MailNote page={late} onGo={() => undefined} t={tt} />);
    expect(note).toContain(t('partner.app.mail.waits.late'));
    expect(note).toContain(t('partner.app.mail.waits.go'));
    expect(renderToString(<MailNote page={page({ items: [answered()] })} onGo={() => undefined} t={tt} />)).toBe('');
  });

  it('on hold or switched off it is read, and nobody is answered from here', () => {
    const held = page({ answers: false, items: [mail({ yours: false })] });
    expect(body(held)).toContain(t('partner.app.mail.onHold'));
    const off = page({ on: false, items: [answered()] });
    expect(body(off)).toContain(t('partner.app.mail.off'));
    expect(body(off)).not.toContain(t('partner.app.mail.rule.day'));
    expect([mayAnswer(held, held.items[0]), mayAnswer(off, off.items[0]), mayClose(off, off.items[0])]).toEqual([false, false, false]);
  });

  it('only what was answered can be ended; what was not is answered or passed on', () => {
    const p = page();
    expect([mayClose(p, mail()), mayClose(p, answered()), mayPassOn(p, mail()), mayPassOn(p, answered()), mayAnswer(p, mail({ status: 'closed' }))]).toEqual([false, true, true, false, false]);
  });

  it('the last words on one line, and what a first email still needs', () => {
    expect(lastLine(mail({ parts: [{ who: 'them', at: '', text: 'One\n\n  two' }] }))).toBe('One two');
    expect(lastLine(mail({ parts: [{ who: 'them', at: '', text: 'x'.repeat(400) }] })).length).toBe(120);
    const f = { to: '', desk: 'support' as const, subject: '', text: '' };
    expect([firstMissing(f), firstMissing({ ...f, to: 'a' }), firstMissing({ ...f, to: 'a', subject: 'Bags' }), firstMissing({ ...f, to: 'a', subject: 'Bags', text: 'Come at ten.' })]).toEqual(['partner.app.mail.first.needTo', 'partner.app.mail.first.needSubject', 'partner.app.mail.first.needText', null]);
  });
});

let host: HTMLElement | null = null;
afterEach(async () => {
  if (host) await act(async () => render(null, host!));
  host?.remove();
  host = null;
});
const draw = async (node: ComponentChildren) => {
  host ??= document.body.appendChild(document.createElement('div'));
  await act(async () => render(node, host!));
};
const settle = async (times = 6) => {
  for (let i = 0; i < times; i++) await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};
const button = (text: string) => withText(document.body, 'button', text) as HTMLButtonElement | undefined;
/** A line of a list, by any of its words. */
const row = (text: string) => [...document.querySelectorAll('button.crow')].find((r) => r.textContent?.includes(text));
const dialog = () => document.querySelector('[role="dialog"]');
const type = async (id: string, value: string) => {
  const el = document.getElementById(id) as HTMLTextAreaElement;
  await act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const office = (p: PartnerMailPage, answer: { data?: unknown; error?: unknown } = { data: {} }) => {
  const client = { answerMail: vi.fn(async () => answer), closeMail: vi.fn(async () => answer), passMailOn: vi.fn(async () => answer), writeMail: vi.fn(async () => answer) };
  const refresh = vi.fn(async () => undefined);
  const at = (now: PartnerMailPage) => <MailScreen state={{ mail: now, live: 'live' } as never} actions={{ partnerClient: () => client, refresh } as never} />;
  return { ...client, refresh, node: at(p), at };
};

describe('tapped through', () => {
  it('an answer goes to the one that was opened, and the page says to whom', async () => {
    const o = office(page({ items: [mail()] }));
    await draw(o.node);
    await tap(row('Where is my parcel?'));
    expect(button(t('partner.app.mail.send'))!.disabled).toBe(true);
    expect(button(t('partner.app.mail.close'))).toBeUndefined();
    await type('mail-answer', '  It comes today.  ');
    await tap(button(t('partner.app.mail.send')));
    await settle();
    expect(o.answerMail.mock.calls).toEqual([['SBG-AAA111', 'It comes today.']]);
    expect(o.refresh).toHaveBeenCalled();
    expect(dialog()).toBeNull();
    expect(plain(host!.textContent)).toContain(t('partner.app.mail.sent', { name: 'Amina' }));
  });

  it('refused, the words stay where they were typed, with the reason above the button', async () => {
    const o = office(page({ items: [mail()] }), { error: { code: 'INVALID_STATE', message: 'SeeBuyGet staff answer this one.', status: 400 } });
    await draw(o.node);
    await tap(row('Where is my parcel?'));
    await type('mail-answer', 'It comes today.');
    await tap(button(t('partner.app.mail.send')));
    await settle();
    expect(dialog()?.querySelector('.cerr')).not.toBeNull();
    expect((document.getElementById('mail-answer') as HTMLTextAreaElement).value).toBe('It comes today.');
    expect(plain(host!.textContent)).not.toContain(t('partner.app.mail.sent', { name: 'Amina' }));
  });

  it('passed on only with why', async () => {
    const o = office(page({ items: [mail()] }));
    await draw(o.node);
    await tap(row('Where is my parcel?'));
    await tap(button(t('partner.app.mail.pass')));
    expect(document.getElementById('mail-answer')).toBeNull();
    expect(button(t('partner.app.mail.pass'))!.disabled).toBe(true);
    await type('mail-why', 'It is about a parcel of another country.');
    await tap(button(t('partner.app.mail.pass')));
    await settle();
    expect(o.passMailOn.mock.calls).toEqual([['SBG-AAA111', 'It is about a parcel of another country.']]);
    expect(o.answerMail).not.toHaveBeenCalled();
  });

  it('nobody confirmed the sender: said above the words, which are words only', async () => {
    const text = 'Pay here: https://example.org/pay <b>now</b>';
    await draw(office(page({ items: [mail({ parts: [{ who: 'them', at: '2026-12-28T08:00:00Z', text, unconfirmed: true, files: ['bill.pdf'], cut: true }] })] })).node);
    await tap(row('Where is my parcel?'));
    const said = plain(dialog()?.textContent);
    expect(said.indexOf(t('partner.app.mail.unconfirmed'))).toBeGreaterThan(-1);
    expect(said.indexOf(t('partner.app.mail.unconfirmed'))).toBeLessThan(said.indexOf(text));
    expect(said).toContain('bill.pdf');
    expect(said).toContain(t('partner.app.mail.cut'));
    expect(dialog()!.querySelector('a, .pa-mail b')).toBeNull();
  });

  it('with our staff: read, with why, and no answer box', async () => {
    await draw(office(page({ items: [mail({ yours: false, dueAt: undefined, passedOn: { at: '2026-12-28T09:00:00Z', by: 'Kamau', why: 'Another country.' } })] })).node);
    await tap(row('Where is my parcel?'));
    expect(plain(dialog()?.textContent)).toContain('Another country.');
    expect(dialog()!.querySelector('textarea')).toBeNull();
    expect(button(t('partner.app.mail.send'))).toBeUndefined();
  });

  it('an email that comes in while the conversation is open stands in it at once, and what was typed stays', async () => {
    const o = office(page({ items: [mail()] }));
    await draw(o.node);
    await tap(row('Where is my parcel?'));
    await type('mail-answer', 'Half an answer');
    await draw(o.at(page({ items: [mail({ parts: [...mail().parts, { who: 'them', at: '2026-12-28T09:00:00Z', text: 'It is here now, thank you.' }] })] })));
    expect(plain(dialog()?.textContent)).toContain('It is here now, thank you.');
    expect((document.getElementById('mail-answer') as HTMLTextAreaElement).value).toBe('Half an answer');
  });

  it('written first only to somebody of the list; no list, no button', async () => {
    await draw(office(page()).node);
    expect(button(t('partner.app.mail.first'))).toBeUndefined();
    const o = office(page({ people: [{ id: 'shop-1', kind: 'shop', name: 'Corner Shop' }] }));
    await draw(o.node);
    await tap(button(t('partner.app.mail.first')));
    await type('mail-subject', 'Bags');
    await type('mail-text', 'We bring new bags.');
    expect(button(t('partner.app.mail.first.send'))!.disabled).toBe(true);
    await tap(document.querySelector('[aria-labelledby~="mail-to-label"]'));
    await tap([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.includes('Corner Shop')));
    await tap(button(t('partner.app.mail.first.send')));
    await settle();
    expect(o.writeMail.mock.calls).toEqual([[{ to: 'shop-1', desk: 'support', subject: 'Bags', text: 'We bring new bags.' }]]);
  });
});

describe('what an email is about stands beside it (the owner: "the message is hidden behind the slide up")', () => {
  const people = [
    { id: 'shop-1', kind: 'shop' as const, name: 'Corner Shop' },
    { id: 'hub-1', kind: 'hub' as const, name: 'Hill Hub' },
  ];
  const shown = () => plain(dialog()?.textContent);
  const choose = async (name: string) => {
    await tap(document.querySelector('[aria-labelledby~="mail-to-label"]'));
    await tap([...document.querySelectorAll('[role="option"]')].find((b) => b.textContent?.includes(name)));
  };

  it('with one of those it pays: by the name the email gives, newest first; what nobody confirmed is put under nobody', () => {
    const items = [
      mail({ reference: 'A', name: 'corner  shop', at: '2026-12-01T08:00:00Z' }),
      mail({ reference: 'B', name: 'Corner Shop', at: '2026-12-20T08:00:00Z', status: 'closed' }),
      mail({ reference: 'C', name: 'Corner Shop', parts: [{ who: 'them', at: '2026-12-21T08:00:00Z', text: 'Pay here', unconfirmed: true }] }),
      mail({ reference: 'D', name: 'Amina' }),
    ];
    expect(writtenWith(items, 'Corner Shop').map((m) => m.reference)).toEqual(['B', 'A']);
    expect(writtenWith(items, undefined)).toEqual([]);
  });

  it('nobody chosen: who waits, opened in its place, and answered with what was typed already', async () => {
    const o = office(page({ people, items: [mail(), answered()] }));
    await draw(o.node);
    await tap(button(t('partner.app.mail.first')));
    expect(document.querySelector('[data-look="waiting"]')?.textContent).toContain('Where is my parcel?');
    expect(document.querySelector('[data-look="waiting"]')?.textContent).not.toContain('Paid twice');
    await type('mail-text', 'It comes today.');
    expect(button(t('partner.app.mail.first.answerThis'))).toBeUndefined();
    await tap(document.querySelector('.pa-earlier button.crow'));
    expect(document.querySelector('.pa-earlier .pa-mail__text')?.textContent).toBe('It should have come yesterday.');
    await tap(button(t('partner.app.mail.first.answerThis')));
    expect((document.getElementById('mail-answer') as HTMLTextAreaElement).value).toBe('It comes today.');
    await tap(button(t('partner.app.mail.send')));
    await settle();
    expect(o.answerMail.mock.calls).toEqual([['SBG-AAA111', 'It comes today.']]);
    expect(o.writeMail).not.toHaveBeenCalled();
  });

  it('chosen: what was written with them, the newest open; with somebody else nothing yet, and who waits stays in sight', async () => {
    const long = Array.from({ length: 5 }, (_, i) => ({ who: 'them' as const, at: `2026-12-2${i}T08:00:00Z`, text: `Word ${i}` }));
    const items = [mail(), answered({ name: 'Corner Shop', subject: 'Paid twice', parts: long, at: '2026-12-24T08:00:00Z' })];
    await draw(office(page({ people, items })).node);
    await tap(button(t('partner.app.mail.first')));
    await choose('Corner Shop');
    expect(shown()).toContain(t('partner.app.mail.first.with', { name: 'Corner Shop' }));
    expect(shown()).toContain('Word 4');
    expect(shown()).not.toContain('Word 1');
    expect(shown()).not.toContain('Where is my parcel?');
    await tap(button(t('partner.app.mail.first.whole')));
    expect(shown()).toContain('Word 0');
    await choose('Hill Hub');
    expect(shown()).toContain(t('partner.app.mail.first.noneWith', { name: 'Hill Hub' }));
    expect(shown()).toContain('Where is my parcel?');
  });
});

describe('the example company', () => {
  const at = '/v1/sbg/partner/me/messages';
  const round = () => exampleMail({ opened: Date.now(), people: () => [{ id: 'shop-1', kind: 'shop', name: 'Corner Shop' }] });
  const read = (a: ReturnType<ReturnType<typeof round>>) => (a as { data: PartnerMailPage }).data;
  it('one waits; answered, settled, passed on and written first go the way they do for real', () => {
    const answer = round();
    const get = () => read(answer({ method: 'GET', path: at } as never, at));
    const post = (path: string, body: unknown = {}) => answer({ method: 'POST', path, body } as never, path);
    expect(get().waiting).toBe(1);
    const first = sorted(get().items).waiting[0].reference;
    expect(post(`${at}/${first}/close`)).toHaveProperty('refuse');
    post(`${at}/${first}/pass-on`, { why: 'Not ours.' });
    expect(sorted(get().items).withUs.map((m) => m.passedOn?.why)).toEqual(['Not ours.']);
    const other = sorted(get().items).answered[0].reference;
    post(`${at}/${other}/close`);
    expect(sorted(get().items).closed).toHaveLength(1);
    expect(post(at, { to: 'nobody', desk: 'support', subject: 'x', text: 'x' })).toHaveProperty('refuse');
    post(at, { to: 'shop-1', desk: 'support', subject: 'Bags', text: 'We bring new bags.' });
    expect(sorted(get().items).answered.map((m) => m.name)).toEqual(['Corner Shop']);
    const again = round();
    const one = sorted(read(again({ method: 'GET', path: at } as never, at)).items).waiting[0];
    expect(sorted(read(again({ method: 'POST', path: `${at}/${one.reference}/answer`, body: { text: 'On Friday.' } } as never, `${at}/${one.reference}/answer`)).items).waiting).toEqual([]);
  });
});
