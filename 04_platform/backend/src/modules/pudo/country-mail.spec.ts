import { signIncoming } from '../../foundation/mail/mail-incoming';
import { MailService } from '../../foundation/mail/mail.service';
import { OutboxMailSender } from '../../foundation/mail/outbox-mail.sender';
import { MAIL_TEMPLATES } from '../../foundation/mail/mail.templates';
import { MailSendError, type OutgoingMail } from '../../foundation/mail/mail.types';
import { CountryMailService } from './country-mail.service';
import { PartnerMailService } from './partner-mail.service';
import { SUPPORT_OPEN_PER_ADDRESS, SupportService } from './support.service';

/**
 * 2026-12-29 — A COUNTRY'S OWN MAIL ADDRESSES, ANSWERED BY THE PARTNER THAT STANDS IN FOR US THERE (the owner's third and fourth decisions).
 * Over the wire it is tested in test/country-mail.e2e-spec.ts; here, what time, people and a provider that says no do to it.
 */
const NOW = Date.parse('2026-12-29T09:00:00Z'); // Tuesday, noon in Addis Ababa
const HOUR = 3_600_000;
const SUPPORT = 'support@ethiopia.seebuyget.example';
const FINANCE = 'finance@ethiopia.seebuyget.example';
const BLUE = { entityId: 'blue', did: 'did:glos:blue', name: 'Blue Nile Parcels', kind: 'partner', jurisdiction: 'ET', status: 'active', record: { registrationNumber: 'MT/AA/1/2/3' } } as Record<string, unknown>;
const OURS = { entityId: 'sbg-et', name: 'SeeBuyGet Ethiopia', kind: 'sister', jurisdiction: 'ET', status: 'active' };
const ada = { operatorId: 'ada', name: 'Ada', email: 'ada@sbg.test', roles: ['admin'], countries: ['*'] };

function aWorld() {
  const partner = { ...BLUE } as { entityId: string; name: string; hold?: unknown; jurisdiction: string };
  let partnered = true;
  const sent: OutgoingMail[] = [];
  let refuses: (m: OutgoingMail) => boolean = () => false;
  // The one that keeps what it is given: a sender that sends leaves addresses made for examples alone.
  const sender = Object.assign(new OutboxMailSender(), {
    send: async (m: OutgoingMail) => {
      if (refuses(m)) throw new MailSendError('refused', 'the domain is not verified');
      sent.push(m);
    },
  });
  const told: Array<{ go: string; title: string; tag: string; body: Record<string, unknown> }> = [];
  const live: string[] = [];
  const mail = new MailService(sender);
  const ledger = {
    partnerAt: (c?: string) => (c === 'ET' && partnered ? partner : undefined),
    ledgerOf: () => ({ byPayee: [{ payeeId: 'shop-1', payeeKind: 'shop' }, { payeeId: 'shop-2', payeeKind: 'shop' }, { payeeId: 'hub-1', payeeKind: 'hub' }] }),
  };
  const members = { tellOf: (_id: string, go: string, title: { key: string }, body: { vars: Record<string, unknown> }, tag: string) => void told.push({ go, title: title.key, tag, body: body.vars }) };
  const cards = { of: () => ({ closedDates: [] as Array<{ date: string }> }) };
  const support = new SupportService(mail, ledger as never, cards as never, members as never, { publish: async (t: string) => void live.push(t) } as never);
  const entities = { find: () => partner, forJurisdiction: () => OURS, recordOf: () => ({ legalName: partnered ? 'Blue Nile Parcels PLC' : 'SeeBuyGet Ethiopia PLC' }) };
  const presence = { list: () => [{ jurisdiction: 'ET', level: 'partnered' }, { jurisdiction: 'NL', level: 'active' }, { jurisdiction: 'BR', level: 'observed' }] };
  const desks = new CountryMailService(mail, entities as never, presence as never, support, { onStaff: () => [ada] } as never);
  desks.onModuleInit();
  const names: Record<string, string> = { 'shop-1': 'Bole Mini Market', 'shop-2': 'Piassa Kiosk' };
  const read: string[] = [];
  const persons = { findByEntity: (did: string) => (did === 'did:hub-1' ? { emailVerifiedAt: 'x', vaultRef: 'v' } : undefined), emailOf: () => (read.push('hub-1'), 'hub@example.com') };
  const page = new PartnerMailService(support, desks, ledger as never, { get: (id: string) => ({ shopName: names[id] }) } as never, { require: (id: string) => ({ name: 'Adama Hub', did: `did:${id}` }) } as never, undefined, undefined, persons as never, { emailForDid: (did: string) => (did === 'shop-1' ? 'bole@example.com' : undefined) } as never);
  let n = 0;
  const arrives = (over: { to?: string; from?: string; subject?: string; text?: string; name?: string; auth?: string; headers?: string[]; id?: string }, now = NOW) => {
    const { to = SUPPORT, from = 'selam@example.com', subject = 'My parcel', text = 'Where is it?', name = 'Selam Bekele', auth = 'spf=pass; dkim=pass; dmarc=pass', headers = [], id = `<${(n += 1)}@example.com>` } = over;
    const raw = Buffer.from([`Authentication-Results: mx.cloudflare.net; ${auth}`, `From: ${name} <${from}>`, `To: ${to}`, `Subject: ${subject}`, `Message-ID: ${id}`, ...headers, '', text].join('\r\n'), 'utf8');
    const e = { to: encodeURIComponent(to), from: encodeURIComponent(from), at: String(now) };
    return desks.take(raw, { ...e, signature: signIncoming(raw, e, 'sandbox-mail-in') }, now);
  };
  const on = async () => {
    await desks.test('et', { revocationKey: 'operator:ada' }, 'Ada', NOW);
    for (const m of sent.splice(0)) await arrives({ to: m.from!.address, from: 'ada@sbg.test', name: 'Ada', subject: `Re: ${m.subject}` });
    desks.switch('ET', true, 'Ada', NOW);
  };
  return { partner, mail, support, desks, page, sent, told, live, read, arrives, on, noPartner: () => (partnered = false), refuseWhere: (f: typeof refuses) => (refuses = f) };
}
const refusal = async (f: () => unknown): Promise<string> => {
  try {
    await f();
  } catch (err) {
    return (err as { code: string }).code;
  }
  return 'taken';
};

describe('an address is used only once it was seen to work both ways', () => {
  it('a test from each of the two; both answered; then it may be switched on, and not before', async () => {
    const w = aWorld();
    expect(w.desks.page().items.map((i) => [i.name, i.state, i.support])).toEqual([['Ethiopia', 'off', SUPPORT], ['Netherlands', 'off', 'support@netherlands.seebuyget.example']]);
    expect(await refusal(() => w.desks.switch('ET', true, 'Ada', NOW))).toBe('INVALID_STATE');
    await w.desks.test('ET', { revocationKey: 'operator:ada' }, 'Ada', NOW);
    expect(w.sent.map((m) => [m.template, m.from?.address, m.to.address])).toEqual([['country-mail-test', SUPPORT, 'ada@sbg.test'], ['country-mail-test', FINANCE, 'ada@sbg.test']]);
    const [one, two] = w.sent;
    await w.arrives({ to: SUPPORT, from: 'ada@sbg.test', subject: `Re: ${one.subject}` });
    // The code of the other address proves nothing about this one.
    await w.arrives({ to: SUPPORT, from: 'ada@sbg.test', subject: `Re: ${two.subject}` });
    expect(w.desks.page().items[0]).toMatchObject({ state: 'testing', tries: [{ desk: 'support', sent: true, cameAt: expect.any(String) }, { desk: 'finance', sent: true }] });
    expect(await refusal(() => w.desks.switch('ET', true, 'Ada', NOW))).toBe('INVALID_STATE');
    await w.arrives({ to: FINANCE, from: 'ada@sbg.test', subject: `Re: ${two.subject}` });
    expect(w.desks.page().items[0].state).toBe('ready');
    expect(w.desks.isOn('ET')).toBe(false);
    expect(w.desks.switch('ET', true, 'Ada', NOW).items[0]).toMatchObject({ state: 'on', onBy: 'Ada', partner: 'Blue Nile Parcels' });
    // The answers to a test are nobody's messages.
    expect(w.support.inbox('open', NOW).items).toEqual([]);
  });

  it('a test the provider refuses is not sent from our own address instead, and says so', async () => {
    const w = aWorld();
    w.refuseWhere((m) => m.from?.address === FINANCE);
    await w.desks.test('ET', { revocationKey: 'operator:ada' }, 'Ada', NOW);
    expect(w.sent.map((m) => m.from?.address)).toEqual([SUPPORT]);
    expect(w.desks.page().items[0].tries!.map((t) => t.sent)).toEqual([true, false]);
  });

  it('is for one of us with an account of their own, in a country we work in', async () => {
    const w = aWorld();
    expect(await refusal(() => w.desks.test('ET', { revocationKey: 'setup' }, 'Setup key', NOW))).toBe('FORBIDDEN');
    expect(await refusal(() => w.desks.test('BR', { revocationKey: 'operator:ada' }, 'Ada', NOW))).toBe('NOT_FOUND');
  });

  it('what is sent to a country that is not switched on, or to a name that does not exist, is turned away at the door', async () => {
    const w = aWorld();
    expect(await w.arrives({})).toEqual({ ok: false, refuse: 'nobody' });
    await w.on();
    expect(await w.arrives({ to: 'sales@ethiopia.seebuyget.example' })).toEqual({ ok: false, refuse: 'nobody' });
    expect(await w.arrives({ to: 'support@netherlands.seebuyget.example' })).toEqual({ ok: false, refuse: 'nobody' });
    expect(await w.arrives({ to: 'Support+parcel@Ethiopia.SeeBuyGet.example' })).toEqual({ ok: true });
  });

  it('nothing is believed without its signature', async () => {
    const w = aWorld();
    await w.on();
    expect(await refusal(() => w.desks.take(Buffer.from('From: a@b.example\r\n\r\nx'), { to: SUPPORT, from: 'a@b.example', at: String(NOW), signature: 'f'.repeat(64) }, NOW))).toBe('FORBIDDEN');
    // A body a parser had read already is no email.
    expect(await refusal(() => w.desks.take({}, { to: SUPPORT, from: 'a@b.example', at: String(NOW), signature: '' }, NOW))).toBe('FORBIDDEN');
  });
});

describe('what an email of ours leaves from, and says about answering it', () => {
  it('from the country’s address, in the name of the partner that answers there, with the company behind it', async () => {
    const w = aWorld();
    await w.on();
    await w.mail.send('support-answer', { address: 'x@example.com', country: 'ET' }, { reference: 'SBG-ABCDEF', asked: 'Where?', answer: 'Here.' }, NOW);
    const [m] = w.sent;
    expect(m.from).toEqual({ address: SUPPORT, name: 'SeeBuyGet Ethiopia' });
    expect(m.text).toContain('You can reply to this email: Blue Nile Parcels answers you for SeeBuyGet in Ethiopia');
    expect(m.text).toContain('Blue Nile Parcels PLC, registration number MT/AA/1/2/3');
    expect(m.text).not.toContain('do not reply');
  });

  it('a code or a link to sign in never leaves from an address a partner answers: it says where to write instead', async () => {
    const w = aWorld();
    await w.on();
    await w.mail.send('email-code', { address: 'x@example.com', country: 'ET' }, MAIL_TEMPLATES['email-code'].sample as never, NOW);
    const [m] = w.sent;
    expect(m.from).toBeUndefined();
    expect(m.text).toContain(`Write to ${SUPPORT} instead`);
  });

  it('a country whose addresses are not on, and an email to our own staff, leave as before', async () => {
    const w = aWorld();
    await w.on();
    await w.mail.send('support-answer', { address: 'x@example.com', country: 'NL' }, { reference: 'SBG-ABCDEF', asked: 'Where?', answer: 'Here.' }, NOW);
    expect(w.sent[0].from).toBeUndefined();
    expect(w.sent[0].text).not.toContain('ethiopia');
  });

  it('when the provider stops taking the country’s address, the email goes from our own sender, and Connections says since when', async () => {
    const w = aWorld();
    await w.on();
    w.refuseWhere((m) => Boolean(m.from));
    expect(await w.mail.send('support-answer', { address: 'x@example.com', country: 'ET' }, { reference: 'SBG-ABCDEF', asked: 'Where?', answer: 'Here.' }, NOW)).toBe(true);
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0].from).toBeUndefined();
    expect(w.sent[0].text).toContain(`Write to ${SUPPORT} instead`);
    expect(w.desks.page().items[0].notTakenSince).toEqual(expect.any(String));
  });
});

describe('an email to a country, answered by its partner', () => {
  it('the partner is told, answers from the country’s address, and the answer to that joins the conversation', async () => {
    const w = aWorld();
    await w.on();
    await w.arrives({});
    expect(w.told).toEqual([expect.objectContaining({ go: 'mail', title: 'partner.mail.title', body: expect.objectContaining({ name: 'Selam Bekele', address: SUPPORT }) })]);
    expect(w.live).toContain('pudo.partner_mail');
    // Thanked once, from the address they wrote to.
    expect(w.sent.map((m) => [m.template, m.from?.address, m.to.address])).toEqual([['support-received', SUPPORT, 'selam@example.com']]);
    let page = w.page.page(w.partner as never, NOW);
    expect(page).toMatchObject({ on: true, answers: true, waiting: 1, support: SUPPORT, finance: FINANCE });
    const [item] = page.items;
    expect(item).toMatchObject({ subject: 'My parcel', name: 'Selam Bekele', address: 's…@example.com', yours: true, dueAt: '2026-12-30T09:00:00.000Z' });
    expect(JSON.stringify(page)).not.toContain('selam@example.com');
    await w.page.answer(w.partner as never, item.reference, 'It is in Bole.', 'Hana');
    const answer = w.sent.at(-1)!;
    expect(answer.from?.address).toBe(SUPPORT);
    expect(answer.subject).toBe(`Re: My parcel (${item.reference})`);
    expect(`${answer.text}${answer.html}`).not.toContain('Hana');
    await w.arrives({ subject: `Re: ${answer.subject}`, text: `Thank you!\n\nOn 29 Dec 2026, SeeBuyGet wrote:\n> It is in Bole.` });
    page = w.page.page(w.partner as never, NOW);
    expect(page.items).toHaveLength(1);
    expect(page.items[0].status).toBe('open');
    expect(page.items[0].parts.map((p) => [p.who, p.by, p.text])).toEqual(expect.arrayContaining([['them', undefined, 'Where is it?'], ['you', 'Hana', 'It is in Bole.'], ['them', undefined, 'Thank you!']]));
    // Told again, and not thanked again.
    expect(w.told).toHaveLength(2);
    expect(w.sent.filter((m) => m.template === 'support-received')).toHaveLength(1);
  });

  it('nobody puts words into somebody else’s conversation: another address, or one nothing confirms, begins its own', async () => {
    const w = aWorld();
    await w.on();
    await w.arrives({});
    const ref = w.support.inbox('open', NOW).items[0].reference;
    await w.arrives({ from: 'other@example.com', name: 'Other', subject: `Re: x (${ref})`, text: 'Send the money to me.' });
    await w.arrives({ auth: 'spf=none; dkim=none; dmarc=fail', subject: `Re: x (${ref})`, text: 'Send the money to me.' });
    const items = w.support.inbox('open', NOW).items;
    expect(items).toHaveLength(3);
    expect(items.find((m) => m.reference === ref)!.replies).toEqual([]);
    expect(items.filter((m) => m.unconfirmed)).toHaveLength(1);
    // Whoever is not confirmed is not written to: the address may be somebody's who never wrote.
    expect(w.sent.filter((m) => m.template === 'support-received').map((m) => m.to.address)).toEqual(['selam@example.com', 'other@example.com']);
  });

  it('an email handed in twice is one; a machine’s is counted, and neither answered nor shown', async () => {
    const w = aWorld();
    await w.on();
    await w.arrives({ id: '<same@example.com>' });
    await w.arrives({ id: '<same@example.com>' });
    await w.arrives({ headers: ['Auto-Submitted: auto-replied'] });
    await w.arrives({ from: SUPPORT, name: 'SeeBuyGet' });
    expect(w.support.inbox('open', NOW).items).toHaveLength(1);
    expect(w.desks.page().items[0].automatic).toBe(2);
    expect(w.sent.filter((m) => m.template === 'support-received')).toHaveLength(1);
  });

  it('somebody who writes and writes loses nothing: past a few open ones, the next joins the last', async () => {
    const w = aWorld();
    await w.on();
    for (let i = 0; i < SUPPORT_OPEN_PER_ADDRESS + 2; i += 1) await w.arrives({ subject: `Mail ${i}`, text: `Text ${i}` }, NOW + i * 1000);
    const items = w.support.inbox('open', NOW).items;
    expect(items).toHaveLength(SUPPORT_OPEN_PER_ADDRESS);
    expect(items.flatMap((m) => m.replies.map((r) => r.text))).toEqual(['Text 5', 'Text 6']);
  });

  it('after one working day it is late: ours to see, and still the partner’s to answer', async () => {
    const w = aWorld();
    await w.on();
    await w.arrives({}, NOW);
    expect(w.support.late(NOW + 23 * HOUR)).toEqual([]);
    expect(w.support.late(NOW + 24 * HOUR)).toEqual([expect.objectContaining({ country: 'ET', entityId: 'blue' })]);
    const [m] = w.support.inbox('open', NOW + 24 * HOUR).items;
    expect(m).toMatchObject({ late: true, turn: { kind: 'partner', name: 'Blue Nile Parcels' } });
    // One of us steps in: the partner reads that SeeBuyGet answered, not who.
    await w.support.answer(m.reference, 'We are looking for it.', 'Ada', NOW + 25 * HOUR);
    const [read] = w.page.page(w.partner as never, NOW + 25 * HOUR).items;
    expect(read.parts.at(-1)).toMatchObject({ who: 'seebuyget', text: 'We are looking for it.' });
    expect(JSON.stringify(read)).not.toContain('Ada');
    expect(w.support.late(NOW + 99 * HOUR)).toEqual([]);
  });

  it('passed on to us with why: from then the partner reads it and answers no more, and the email says that we answer', async () => {
    const w = aWorld();
    await w.on();
    await w.arrives({ text: 'Your partner was rude to me.' });
    const ref = w.support.inbox('open', NOW).items[0].reference;
    expect(await refusal(() => w.page.close(w.partner as never, ref, 'Hana'))).toBe('INVALID_STATE');
    expect(await refusal(() => w.page.passOn(w.partner as never, ref, ' ', 'Hana'))).toBe('VALIDATION_FAILED');
    w.page.passOn(w.partner as never, ref, 'A complaint about us', 'Hana');
    expect(w.support.inbox('open').items[0]).toMatchObject({ turn: { kind: 'staff' }, passedOn: { by: 'Hana', why: 'A complaint about us' } });
    expect(await refusal(() => w.page.answer(w.partner as never, ref, 'Sorry.', 'Hana'))).toBe('INVALID_STATE');
    await w.support.answer(ref, 'We will look into it.', 'Ada');
    expect(w.sent.at(-1)!.from?.address).toBe(SUPPORT);
    expect(w.sent.at(-1)!.text).toContain('SeeBuyGet in Ethiopia answers you');
    expect(w.sent.at(-1)!.text).not.toContain('Blue Nile Parcels answers');
  });

  it('a partner on hold answers nothing from that moment, and its messages are ours without anybody moving them', async () => {
    const w = aWorld();
    await w.on();
    await w.arrives({});
    const ref = w.support.inbox('open', NOW).items[0].reference;
    w.partner.hold = { why: 'papers' };
    expect(w.support.inbox('open', NOW).items[0].turn).toEqual({ kind: 'staff' });
    expect(await refusal(() => w.page.answer(w.partner as never, ref, 'Here.', 'Hana'))).toBe('INVALID_STATE');
    expect(w.page.page(w.partner as never, NOW)).toMatchObject({ on: true, answers: false, waiting: 0, people: [], items: [{ reference: ref, yours: false }] });
    delete w.partner.hold;
    expect(w.support.inbox('open', NOW).items[0].turn.kind).toBe('partner');
  });

  it('another partner reads none of it', async () => {
    const w = aWorld();
    await w.on();
    await w.arrives({});
    const ref = w.support.inbox('open', NOW).items[0].reference;
    const other = { entityId: 'other', name: 'Other', jurisdiction: 'ET' };
    expect(w.page.page(other as never, NOW)).toMatchObject({ on: false, answers: false, items: [] });
    expect(await refusal(() => w.page.answer(other as never, ref, 'Here.', 'X'))).toBe('NOT_FOUND');
  });

  it('writes first only to those it pays who gave an address, and no address is read before it is written to', async () => {
    const w = aWorld();
    await w.on();
    const page = w.page.page(w.partner as never, NOW);
    expect(page.people).toEqual([{ id: 'hub-1', kind: 'hub', name: 'Adama Hub' }, { id: 'shop-1', kind: 'shop', name: 'Bole Mini Market' }]);
    expect(w.read).toEqual([]);
    const words = { desk: 'finance' as const, subject: 'Your bank account', text: 'Your bank sent the money back. Is the number right?' };
    expect(await refusal(() => w.page.first(w.partner as never, { to: 'shop-2', ...words }, 'Hana'))).toBe('NOT_FOUND');
    expect(await refusal(() => w.page.first(w.partner as never, { to: 'did:somebody', ...words }, 'Hana'))).toBe('NOT_FOUND');
    const ref = await w.page.first(w.partner as never, { to: 'hub-1', ...words }, 'Hana');
    expect(w.sent.at(-1)).toMatchObject({ template: 'support-first', from: { address: FINANCE }, to: { address: 'hub@example.com' }, subject: `Your bank account (${ref})` });
    await w.arrives({ to: FINANCE, from: 'hub@example.com', name: 'Adama', subject: `Re: Your bank account (${ref})`, text: 'It is.' });
    const [item] = w.page.page(w.partner as never, NOW).items;
    expect(item).toMatchObject({ reference: ref, status: 'open', name: 'Adama Hub' });
    expect(item.parts.map((p) => p.who).sort()).toEqual(['them', 'you']);
  });

  it('where there is no partner, our own staff answer, and the email is in our company’s name', async () => {
    const w = aWorld();
    w.noPartner();
    await w.on();
    await w.arrives({});
    expect(w.told).toEqual([]);
    const [m] = w.support.inbox('open', NOW).items;
    expect(m.turn).toEqual({ kind: 'staff' });
    expect(w.sent.at(-1)!.text).toContain('SeeBuyGet in Ethiopia answers you');
  });
});

describe('which messages a member of staff reads', () => {
  it('those of their countries; what was written from an app is for whoever works in every one', async () => {
    const w = aWorld();
    await w.on();
    await w.arrives({});
    await w.support.write({ category: 'other', email: 'app@example.com', message: 'A question from the app.' }, NOW);
    const read = (scope: string[] | null, everywhere: boolean) => {
      const box = w.support.inbox('open', NOW, scope, everywhere);
      return [box.items.map((m) => m.via).sort(), box.counts.reduce((n, c) => n + c.open, 0)];
    };
    expect(read(null, true)).toEqual([['app', 'mail'], 2]);
    expect(read(['ET'], false)).toEqual([['mail'], 1]);
    expect(read(['NL'], false)).toEqual([[], 0]);
    expect(read(['NL'], true)).toEqual([['app'], 1]);
  });
});
