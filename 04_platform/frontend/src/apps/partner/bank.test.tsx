// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { dayShort } from '../../shared/carrierPay';
import { t } from '../../shared/i18n';
import { cash } from '../../shared/money';
import { tap, withText } from '../../shared/taps';
import './english';
import { ACCOUNT_TERMS, accountBody, askedFirst, blankColumns, columnsOf, giveMissing, hasBank, signMissing, MEANINGS_IN, MEANINGS_OUT, meaningsOf, meaningWord, needsNote, suggested, waitsOf, type BankFileRead, type BankLineView, type PartnerAccountView, type PartnerBankPage, type PartnerBankView } from './bank';
import { sectionShown, sectionsOf } from './carrier';
import { BankBody, BankNote, BankScreen } from './screens/BankScreen';
import { AccountLink } from './screens/MoneyScreen';

/*
 * 2026-12-29 — A PARTNER'S OWN ACCOUNT FOR SEEBUYGET MONEY, in its app (the owner: "a dedicated bank account so we can track on the
 * payments"; read only). Held to here: what waits for the partner is said first and once; the number is never shown whole; a file is
 * looked at before it is kept; no line gets an answer without somebody's own tap; and a partner that need not have an account is not
 * pressed for one.
 */
const tt = t as never;
const plain = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ');
const line = (over: Partial<BankLineView> = {}): BankLineView => ({ lineId: 'l1', day: '2026-12-20', amount: 40, text: 'PAYOUT 77', state: 'open', ...over });
const shown = { accountId: 'a1', bankName: 'Harbour Bank', holder: 'Kilima Parcels Ltd', ends: '6677', currency: 'KES', givenAt: '2026-12-01T08:00:00Z', givenBy: 'Amina', confirmedAt: '2026-12-03T08:00:00Z' };
const account = (over: Partial<PartnerAccountView> = {}): PartnerAccountView => ({ wanted: 'needed', currency: 'KES', ...over });
const bank = (over: Partial<PartnerBankView> = {}): PartnerBankView => ({ currency: 'KES', files: [], totals: { in: 0, out: 0, lines: 0, known: 0, said: 0, open: 0, throughProvider: 0, fromProvider: 0 }, open: [], lines: [], linesAll: 0, notSeen: [], gaps: [], keptMonths: 24, ...over });
const page = (a: Partial<PartnerAccountView> = {}, b?: Partial<PartnerBankView>): PartnerBankPage => ({ account: account(a), ...(b ? { bank: bank(b) } : {}) });
const acts = () => ({ onGive: vi.fn(), onFile: vi.fn(), onHow: vi.fn(), onExplain: vi.fn(), onYes: vi.fn() });
const body = (p: PartnerBankPage, more: Record<string, unknown> = {}) => plain(renderToString(<BankBody page={p} live="live" busy={false} error={null} acts={acts()} t={tt} {...more} />));

describe('what waits for the partner', () => {
  it('one thing at a time: a "no" to read, then the account, then a question, then the file', () => {
    const asked = line({ asked: { question: 'What is this?', at: '2026-12-21T08:00:00Z' } });
    expect(waitsOf(null)).toBeNull();
    expect(waitsOf(page())).toBe('give');
    expect(waitsOf(page({ waiting: shown }))).toBeNull();
    expect(waitsOf(page({ turnedDown: { bankName: 'Harbour Bank', ends: '6677', at: '', reason: 'x' } }))).toBe('again');
    expect(waitsOf(page({ current: shown }, { open: [asked], fileDueSince: '2026-12-27' }))).toBe('asked');
    expect(waitsOf(page({ current: shown }, { open: [line()], fileDueSince: '2026-12-27' }))).toBe('file');
    expect(waitsOf(page({ current: shown }, { open: [line()] }))).toBeNull();
    // A carrier that sells its own trips need not have one, and is not asked for it.
    expect(waitsOf(page({ wanted: 'optional' }))).toBeNull();
  });

  it('said on Home with the way there; nothing where nothing waits', () => {
    expect(renderToString(<BankNote page={page({ current: shown }, {})} onGo={() => undefined} t={tt} />)).toBe('');
    for (const [p, waits] of [[page(), 'give'], [page({ current: shown }, { fileDueSince: '2026-12-27' }), 'file']] as const) {
      const html = renderToString(<BankNote page={p} onGo={() => undefined} t={tt} />);
      expect(html).toContain(t(`partner.app.bank.waits.${waits}`));
      expect(html).toContain(t(`partner.app.bank.waits.${waits}.go`));
    }
  });

  it('a section of its own for whoever must have one, under Money for a carrier, nowhere where a country asks none', () => {
    expect([hasBank(null), hasBank(page()), hasBank(page({ wanted: 'off' })), hasBank(page({ wanted: 'off', current: shown }))]).toEqual([false, true, false, true]);
    expect(sectionsOf(false, true)).toEqual(['home', 'hands', 'money', 'bank']);
    expect(sectionsOf(true, true)).toEqual(['home', 'pay', 'prices', 'money']);
    expect([sectionShown('bank', true, true), sectionShown('bank', false, false)]).toEqual(['bank', 'home']);
    expect(renderToString(<AccountLink state={{ bank: page({ wanted: 'optional' }) }} onGo={() => undefined} t={tt} />)).toContain(t('partner.app.bank.optional'));
    expect(renderToString(<AccountLink state={{ bank: page({ wanted: 'off' }) }} onGo={() => undefined} t={tt} />)).toBe('');
  });
});

describe('the account', () => {
  it('none yet: what it is for and when we can pay from it, before the button; no file is asked for', () => {
    const html = body(page());
    for (const key of ['partner.app.bank.rule.only', 'partner.app.bank.rule.read', 'partner.app.bank.rule.start', 'partner.app.bank.give'] as const) expect(html).toContain(t(key));
    expect(html).toContain('KES');
    expect(html).not.toContain(t('partner.app.bank.file.choose'));
    expect(html).not.toContain(t('partner.app.bank.optional'));
    expect(body(page({ wanted: 'optional' }))).toContain(t('partner.app.bank.optional'));
  });

  // 2027-01-01 — its payment key pays only from an account at the provider itself: one opened at another bank would have to be opened again.
  it('where its shops and drivers are paid through one provider, the account has to be there: said before it is opened, and beside the field', async () => {
    const at = t('partner.app.bank.rule.ownAt', { provider: 'Revolut Business', currency: 'KES' });
    expect(body(page(), { payAt: 'Revolut Business' })).toContain(at);
    expect(body(page())).not.toContain('Revolut');
    const o = office(page(), {}, { asked: true, provider: 'revolut', state: 'none' });
    await draw(o.node);
    expect(plain(host!.textContent)).toContain(at);
    await tap(button(t('partner.app.bank.give')));
    expect(sheet()).toContain(t('partner.app.bank.give.bankAt', { provider: 'Revolut Business' }));
    // One that sells its own trips is paid by the sender itself, and keeps its account where it likes.
    render(null, host!);
    await draw(office(page({ wanted: 'optional' }), {}, { asked: true, provider: 'revolut', state: 'none' }).node);
    expect(host!.textContent).not.toContain('Revolut');
  });

  it('being checked, confirmed, or turned down with the words of our staff — by its bank and its end, never whole', () => {
    expect(body(page({ waiting: shown }))).toContain(t('partner.app.bank.checking'));
    const both = body(page({ current: shown, waiting: { ...shown, accountId: 'a2', bankName: 'Lake Bank', ends: '1122' } }, {}));
    expect(both).toContain(t('partner.app.bank.checkingOther'));
    expect(both).toContain(t('partner.app.bank.name', { bank: 'Harbour Bank', ends: '6677' }));
    const no = body(page({ turnedDown: { bankName: 'Harbour Bank', ends: '6677', at: '2026-12-02T08:00:00Z', reason: 'The letter names another company.' } }));
    expect(no).toContain('The letter names another company.');
    expect(no).toContain(t('partner.app.bank.giveAgain'));
  });

  it('what the form still needs is said one at a time, first to last', () => {
    const f = { bankName: 'Harbour Bank', holder: 'Kilima', number: '0110 2233', letter: 'data:x' };
    expect(giveMissing(f)).toBeNull();
    expect([giveMissing({ ...f, bankName: ' ' }), giveMissing({ ...f, holder: '' }), giveMissing({ ...f, number: '1 2-3' }), giveMissing({ ...f, letter: '' })]).toEqual(['needBank', 'needHolder', 'needNumber', 'needLetter'].map((k) => `partner.app.bank.give.${k}`));
  });

  it('agreed by somebody: a name, the number they sign in with and that they read it, each asked for in turn', () => {
    const s = { name: ' Ivana Dimitrova ', phone: '+359888100200', read: true };
    expect(signMissing(s)).toBeNull();
    expect([signMissing({ ...s, name: ' ' }), signMissing({ ...s, phone: '+359 88' }), signMissing({ ...s, read: false })]).toEqual(['needName', 'needPhone', 'needRead'].map((k) => `partner.app.bank.agree.${k}`));
    expect(accountBody({ bankName: 'Harbour Bank', holder: 'Kilima', number: '0110 2233', letter: 'data:x' }, s)).toEqual({ bankName: 'Harbour Bank', holder: 'Kilima', number: '0110 2233', letter: 'data:x', agreed: true, signedName: 'Ivana Dimitrova', signedPhone: '+359888100200', terms: ACCOUNT_TERMS });
  });

  it('the wording somebody agrees to has its day: change a point and this fails until ACCOUNT_TERMS has the new day too', () => {
    expect({ terms: ACCOUNT_TERMS, said: ([1, 2, 3, 4] as const).map((n) => t(`partner.app.bank.agree.${n}`)) }).toEqual({
      terms: '2027-01-01',
      said: [
        'The account is in the name of our company, and we use it for SeeBuyGet money alone.',
        'Each week we give SeeBuyGet the lines of this account, and SeeBuyGet reads them.',
        'SeeBuyGet pays from it only with a key that we put in ourselves, and only what we owe.',
        'What was filled in is true, and I may agree to this for the company.',
      ],
    });
  });

  it('who agreed, and when, stands with the account', () => {
    expect(body(page({ waiting: { ...shown, confirmedAt: undefined, agreedBy: 'Ivana Dimitrova', agreedAt: '2027-01-01T08:00:00Z' } }))).toContain('Agreed by Ivana Dimitrova on');
    expect(body(page({ current: shown }, {}))).not.toContain('Agreed by');
  });
});

describe('its lines', () => {
  it('money in and money out each have their own meanings, every one with its words', () => {
    expect(meaningsOf(line({ amount: 5 }))).toBe(MEANINGS_IN);
    expect(meaningsOf(line({ amount: -5 }))).toBe(MEANINGS_OUT);
    for (const [amount, list] of [[1, MEANINGS_IN], [-1, MEANINGS_OUT]] as const) for (const m of list) expect(t(meaningWord(m, amount))).not.toBe(meaningWord(m, amount));
    expect([...MEANINGS_IN, ...MEANINGS_OUT].filter(needsNote)).toEqual(['wrong', 'other', 'wrong', 'other']);
  });

  it('what they look like, together, for one yes — never one that wants a word beside it', () => {
    const open = [line({ looksLike: 'provider' }), line({ lineId: 'l2', amount: -2, looksLike: 'costs' }), line({ lineId: 'l3', looksLike: 'provider' }), line({ lineId: 'l4', looksLike: 'other' }), line({ lineId: 'l5' })];
    expect(suggested(open)).toEqual([
      { as: 'provider', lineIds: ['l1', 'l3'] },
      { as: 'costs', lineIds: ['l2'] },
    ]);
    const html = body(page({ current: shown }, { open }));
    expect(html).toContain(t('partner.app.bank.yesAll', { n: 3 }));
    expect(html).toContain(t('partner.app.bank.open', { n: 5 }));
    // One alone has its own button already.
    expect(body(page({ current: shown }, { open: [line({ looksLike: 'provider' })] }))).not.toContain(t('partner.app.bank.yesAll', { n: 1 }));
  });

  it('what our staff ask about stands first', () => {
    const asked = line({ lineId: 'q', asked: { question: 'What is this?', at: '' } });
    expect(askedFirst([line(), asked, line({ lineId: 'l3' })]).map((l) => l.lineId)).toEqual(['q', 'l1', 'l3']);
  });

  it('what our books know is said beside the line and asks nothing; money out carries its sign', () => {
    const known = line({ lineId: 'k', amount: -300, who: 'Bole Duka', text: 'EX-9', state: 'known', match: { to: 'payout', reference: 'EX-9', name: 'Bole Duka' } });
    const html = plain(renderToString(<BankBody page={page({ current: shown }, { lines: [known], linesAll: 1, from: '2026-12-13', to: '2026-12-20', totals: { in: 0, out: -300, lines: 1, known: 1, said: 0, open: 0, throughProvider: 0, fromProvider: 0 } })} live="live" busy={false} error={null} acts={acts()} t={tt} />));
    expect(html).toContain(`${t('partner.app.bank.explained')} (1)`);
    expect(html).toContain(plain(cash(300, 'KES')));
    expect(html).not.toContain(t('partner.app.bank.throughProvider'));
  });

  it('days that are missing and money our books paid that never went: said, with somebody to call', () => {
    const contact = { contact: 'Cora', office: { company: 'SeeBuyGet Kenya', phone: '+254700000000' } } as never;
    const html = body(page({ current: shown }, { gaps: [{ after: '2026-12-10', before: '2026-12-14', held: 100, then: 60 }], notSeen: [{ day: '2026-12-15', amount: -80, match: { to: 'payout', reference: 'P-1', name: 'Juma' } }] }), { contact });
    expect(html).toContain(t('partner.app.bank.gap', { after: dayShort('2026-12-10'), before: dayShort('2026-12-14') }));
    expect(html).toContain(t('partner.app.bank.notSeen'));
    expect(html).toContain('Cora');
    expect(body(page({ current: shown }, {}), { contact })).not.toContain('Cora');
  });

  it('which column is which: a day and an amount, or one for in and one for out', () => {
    expect(columnsOf(blankColumns, 0)).toBeNull();
    expect(columnsOf({ ...blankColumns, day: '0', amount: '2' }, 3)).toEqual({ heading: 3, day: 0, amount: 2 });
    expect(columnsOf({ ...blankColumns, day: '0', amount: '2', two: true }, 3)).toBeNull();
    expect(columnsOf({ day: '0', amount: '2', in: '3', out: '4', text: '1', two: true }, 0)).toEqual({ heading: 0, day: 0, in: 3, out: 4, text: 1 });
  });
});

/* ------------------------------------------------------------------------------ tapped -- */

let host: HTMLElement | null = null;
afterEach(async () => {
  if (host) await act(async () => render(null, host!));
  host = null;
  document.body.innerHTML = '';
});
const draw = async (node: ComponentChildren) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(node, host!));
};
const settle = async (times = 8) => {
  for (let i = 0; i < times; i++) await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};
const button = (text: string) => withText(document.body, 'button', text) as HTMLButtonElement | undefined;
/** The slide-up on top: one may stand over another. */
const sheet = () => plain([...document.querySelectorAll('[role="dialog"]')].pop()?.textContent);
const type = async (id: string, value: string) => {
  const el = document.getElementById(id) as HTMLInputElement;
  await act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const choose = async (input: Element | null, file: File) => {
  Object.defineProperty(input, 'files', { configurable: true, value: [file] });
  await act(async () => void input!.dispatchEvent(new Event('change', { bubbles: true })));
  await settle();
};

const office = (p: PartnerBankPage, answers: Partial<Record<'giveAccount' | 'bankFile' | 'explainLines', Array<{ data?: unknown; error?: unknown }>>> = {}, payoutKey: unknown = null) => {
  const said = (of: keyof typeof answers) => vi.fn(async (_body: unknown) => answers[of]?.shift() ?? { data: {} });
  const client = { giveAccount: said('giveAccount'), bankFile: said('bankFile'), explainLines: said('explainLines') };
  const refresh = vi.fn(async () => undefined);
  return { ...client, refresh, node: <BankScreen state={{ bank: p, live: 'live', partner: null, phone: '+254700100200', payoutKey } as never} actions={{ partnerClient: () => client, refresh, go: vi.fn() } as never} carrier={false} /> };
};
const refusal = { error: { code: 'INVALID_STATE', message: 'This line was answered already.', status: 409 } };

describe('tapped through', () => {
  it('the account goes only when everything is there, and somebody agreed by name and number; then it is said what happens', async () => {
    const o = office(page(), { giveAccount: [refusal, { error: { code: 'VALIDATION_FAILED', detail: 'That account number does not look right.', status: 400, params: { field: 'number' } } }, { data: {} }] });
    await draw(o.node);
    await tap(button(t('partner.app.bank.give')));
    const next = () => button(t('partner.app.bank.give.next'))!;
    expect(next().disabled).toBe(true);
    expect(sheet()).toContain(t('partner.app.bank.give.way.statement'));
    await type('bank-bankName', 'Harbour Bank');
    await type('bank-holder', 'Kilima Parcels Ltd');
    await type('bank-number', '0110 2233 4455');
    expect(sheet()).toContain(t('partner.app.bank.give.needLetter'));
    await choose(document.querySelector('[role="dialog"] input[type="file"][accept^="application/pdf"]'), new File(['%PDF-1.4 letter'], 'letter.pdf', { type: 'application/pdf' }));
    expect(sheet()).toContain(t('partner.app.bank.give.added', { name: 'letter.pdf' }));
    await tap(next());
    expect(o.giveAccount).not.toHaveBeenCalled();
    expect(sheet()).toContain(t('partner.app.bank.name', { bank: 'Harbour Bank', ends: '4455' }));
    // The cursor is in no field: on a phone the keyboard would stand over the four points.
    expect(document.activeElement?.getAttribute('type')).toBe('checkbox');
    const agree = () => button(t('partner.app.bank.agree.yes'))!;
    expect(agree().disabled).toBe(true);
    await type('agree-name', 'Ivana Dimitrova');
    await type('agree-phone', '0700 100 200');
    expect(sheet()).toContain(t('partner.app.bank.agree.needRead'));
    await act(async () => document.querySelector<HTMLInputElement>('.pa-agree input[type="checkbox"]')!.click());
    await tap(agree());
    await settle();
    // A refusal is read where the button is, and nothing typed is lost: not here, and not on the sheet under it.
    expect(sheet()).toContain(t('partner.app.bank.agree.title'));
    expect([...document.querySelectorAll('[role="dialog"]')].pop()!.querySelector('[role="alert"]')).not.toBeNull();
    expect((document.getElementById('bank-number') as HTMLInputElement).value).toBe('0110 2233 4455');
    await tap(agree());
    await settle();
    // Refused for what was typed on the first sheet: that one is in front again, with why, and the name and number are kept for after.
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(sheet()).toContain('That account number does not look right.');
    await tap(next());
    expect((document.getElementById('agree-name') as HTMLInputElement).value).toBe('Ivana Dimitrova');
    await act(async () => document.querySelector<HTMLInputElement>('.pa-agree input[type="checkbox"]')!.click());
    await tap(agree());
    await settle();
    expect(o.giveAccount.mock.calls[2][0]).toMatchObject({ bankName: 'Harbour Bank', holder: 'Kilima Parcels Ltd', number: '0110 2233 4455', agreed: true, signedName: 'Ivana Dimitrova', signedPhone: '+254700100200', terms: ACCOUNT_TERMS });
    expect(o.refresh).toHaveBeenCalled();
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(sheet()).toContain(t('partner.app.bank.sent.title'));
    expect(sheet()).toContain(t('partner.app.bank.sent.2'));
    await tap(button(t('common.close')));
    await settle();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('one yes to every suggestion: a request for each kind, one after another, and none past a refusal', async () => {
    const open = [line({ looksLike: 'provider' }), line({ lineId: 'l2', amount: -2, looksLike: 'costs' })];
    const o = office(page({ current: shown }, { open }), { explainLines: [{ data: {} }, refusal] });
    await draw(o.node);
    await tap(button(t('partner.app.bank.yesAll', { n: 2 })));
    await settle();
    expect(o.explainLines.mock.calls.map((c) => c[0])).toEqual([
      { as: 'provider', lineIds: ['l1'] },
      { as: 'costs', lineIds: ['l2'] },
    ]);
    expect(host!.querySelector('.cerr')).not.toBeNull();
    expect(o.refresh).toHaveBeenCalledTimes(1);
  });

  it('a line our staff ask about: their question above the answers, a word asked for where the answer says nothing by itself', async () => {
    const o = office(page({ current: shown }, { open: [line({ amount: -50, asked: { question: 'Who is this for?', at: '2026-12-22T08:00:00Z' } })] }));
    await draw(o.node);
    await tap(button(t('partner.app.bank.answer')));
    expect(sheet()).toContain('Who is this for?');
    const save = () => button(t('partner.app.bank.save'))!;
    expect(save().disabled).toBe(true);
    const radios = () => [...document.querySelectorAll<HTMLInputElement>('[role="dialog"] input[type="radio"]')];
    await act(async () => radios()[MEANINGS_OUT.indexOf('other')].click());
    expect(save().disabled).toBe(true);
    expect(sheet()).toContain(t('partner.app.bank.noteNeeded'));
    await type('bank-note', 'Fuel, by mistake from this account');
    await tap(save());
    await settle();
    expect(o.explainLines.mock.calls).toEqual([[{ lineIds: ['l1'], as: 'other', note: 'Fuel, by mistake from this account' }]]);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  const csv = () => new File(['Date,Description,Amount\n'], 'december.csv', { type: 'text/csv' });
  const fileInput = () => host!.querySelector('input[data-upload="sheet"]');
  const read: BankFileRead = { kept: false, kind: 'table', from: '2026-12-20', to: '2026-12-26', lines: 3, fresh: 2, known: 1, unread: 0, in: 40, out: -10, first: [line()] };

  it('a file is read and shown before anything is kept, and kept with one tap', async () => {
    const o = office(page({ current: shown }, {}), { bankFile: [{ data: read }, { data: { ...read, kept: true } }] });
    await draw(o.node);
    await choose(fileInput(), csv());
    expect(o.bankFile.mock.calls[0][0]).toMatchObject({ name: 'december.csv' });
    expect((o.bankFile.mock.calls[0][0] as { keep?: boolean }).keep).toBeUndefined();
    expect(sheet()).toContain(t('partner.app.bank.file.says', { n: 3, fresh: 2 }));
    expect(sheet()).toContain(t('partner.app.bank.file.notKept'));
    expect(o.refresh).not.toHaveBeenCalled();
    await tap(button(t('partner.app.bank.file.keep', { n: 2 })));
    await settle();
    expect(o.bankFile.mock.calls[1][0]).toMatchObject({ keep: true });
    expect(o.refresh).toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('nothing new in it: said, with nothing to keep', async () => {
    const o = office(page({ current: shown }, {}), { bankFile: [{ data: { ...read, fresh: 0 } }] });
    await draw(o.node);
    await choose(fileInput(), csv());
    expect(sheet()).toContain(t('partner.app.bank.file.nothingNew'));
    expect(button(t('partner.app.bank.file.keep', { n: 0 }))).toBeUndefined();
  });

  it('a table nobody has seen: each column chosen by its own heading, then the same file with that answer, and kept with it too', async () => {
    const question = { heading: 0, headings: ['Tarehe', 'Maelezo', 'Kiasi'], examples: [['20/12/2026', 'PAYOUT 77', '40.00']] };
    const o = office(page({ current: shown }, {}), { bankFile: [{ data: { kept: false, question } }, { data: read }, { data: { ...read, kept: true } }] });
    await draw(o.node);
    await choose(fileInput(), csv());
    const next = () => button(t('partner.app.bank.column.next'))!;
    expect(next().disabled).toBe(true);
    const pick = async (id: string, heading: string) => {
      await tap(document.getElementById(id));
      await settle(3);
      await tap([...document.querySelectorAll('[role="option"], [role="radio"], [role="dialog"] button')].find((b) => (b.textContent ?? '').includes(heading) && b.id !== id));
      await settle(3);
    };
    await pick('bank-col-day', 'Tarehe');
    await pick('bank-col-amount', 'Kiasi');
    expect(next().disabled).toBe(false);
    await tap(next());
    await settle();
    expect(o.bankFile.mock.calls[1][0]).toMatchObject({ columns: { heading: 0, day: 0, amount: 2 } });
    await tap(button(t('partner.app.bank.file.keep', { n: 2 })));
    await settle();
    expect(o.bankFile.mock.calls[2][0]).toMatchObject({ columns: { heading: 0, day: 0, amount: 2 }, keep: true });
  });

  it('a PDF is refused here, before it is sent, with what to choose instead', async () => {
    const o = office(page({ current: shown }, {}));
    await draw(o.node);
    await choose(fileInput(), new File(['%PDF'], 'statement.pdf', { type: 'application/pdf' }));
    expect(o.bankFile).not.toHaveBeenCalled();
    expect(sheet()).toContain(t('upload.wrongType.bank'));
  });

  it('where the bank hides its file, in four steps', async () => {
    await draw(office(page({ current: shown }, {})).node);
    await tap([...host!.querySelectorAll('button')].find((b) => b.textContent?.includes(t('partner.app.bank.how'))));
    for (const n of [1, 2, 3, 4] as const) expect(sheet()).toContain(t(`partner.app.bank.how.${n}`));
  });
});
