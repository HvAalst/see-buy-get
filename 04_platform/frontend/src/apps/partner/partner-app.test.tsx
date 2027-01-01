import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t, translatedLocales } from '../../shared/i18n';
import { PartnerPeopleBody, type PartnerMemberRow } from '../tower/screens/PartnerPeopleFold';
import type { PartnerMoney, PartnerOwed, PartnerPayouts } from './api';
import { MoneyBody, MoneyScreen } from './screens/MoneyScreen';
import { openOnArrival } from './logic';
import { OwedBody } from './screens/HomeScreen';
import { HandsBody } from './screens/HandsScreen';
import { ChooseScreen, OfficeSettings } from './screens/ChooseScreen';

/*
 * 2026-11-20 — THE PARTNER APP (the payments plan, 3c; the owner: "console for staff and partner app with live view"; a
 * separate Partner app). What is held to here: a partner's own people see what it owes — in all, every step with which work,
 * whose and for which parcel or bag, a step taken back marked as such — and per hand, each by its name; live or not live is
 * always said; somebody in no partner yet is told who adds them and which number to give; our staff add a partner's people
 * by number and name and take them out by name; and the app is wired to its own doors, its live view and every app list.
 */
const tt = t as never;
const owed = (over: Partial<PartnerOwed> = {}): PartnerOwed => ({
  partnerEntityId: 'partner-et',
  partnerName: 'Addis Courier PLC',
  currency: 'ETB',
  owed: 340,
  byPayee: [
    { payeeId: 'did:glos:courier', payeeKind: 'driver', amount: 300, steps: 1 },
    { payeeId: 'did:glos:shop-bole', payeeKind: 'shop', amount: 40, steps: 1 },
  ],
  lines: [
    { lineId: 'po_2', partnerName: 'Addis Courier PLC', payeeId: 'did:glos:courier', payeeKind: 'driver', amount: 300, currency: 'ETB', reference: 'T-0412', step: 'haul', work: 'road', at: '2026-11-20T13:05:00Z' },
    { lineId: 'po_1', partnerName: 'Addis Courier PLC', payeeId: 'did:glos:shop-bole', payeeKind: 'shop', amount: 40, currency: 'ETB', reference: 'PUD-1', step: 'labour', work: 'take_in', at: '2026-11-20T09:14:00Z' },
    { lineId: 'po_3', partnerName: 'Addis Courier PLC', payeeId: 'did:glos:shop-bole', payeeKind: 'shop', amount: -40, currency: 'ETB', reference: 'PUD-9', step: 'labour', work: 'take_in', at: '2026-11-20T09:20:00Z', takenBack: true },
  ],
  names: { 'did:glos:courier': 'Driver A.', 'did:glos:shop-bole': 'Bole Duka' },
  ...over,
});

describe('what we owe', () => {
  it('in all, then every step: which work, whose, for which parcel or bag — a step taken back marked', () => {
    const html = renderToString(<OwedBody owed={owed()} failed={false} live="live" t={tt} />);
    expect(html).toContain('What we owe');
    expect(html).toMatch(/ETB.*340.*owed in all/);
    expect(html).toContain('On the road');
    expect(html).toContain('Driver A. · T-0412');
    expect(html).toContain('Taken in');
    expect(html).toContain('Bole Duka · PUD-1');
    expect(html.match(/>taken back</g)).toHaveLength(1);
    expect(html).toContain('>Live<');
    // 4c — each hand is paid once a day.
    expect(html).toContain('Each hand is paid once a day from your account, to the payout number it set.');
  });

  it('not live, or a read that failed: said, the figures kept', () => {
    const html = renderToString(<OwedBody owed={owed()} failed live="connecting" t={tt} />);
    expect(html).toContain('Not live: read again when the connection is back');
    expect(html).toContain('That could not be read. Try again in a moment.');
    expect(html).toMatch(/owed in all/);
  });

  it('nothing owed yet, said as that; before the first read, nothing claimed', () => {
    expect(renderToString(<OwedBody owed={owed({ owed: 0, byPayee: [], lines: [] })} failed={false} live="live" t={tt} />)).toContain('Nothing owed yet. Each step shows here as it is done.');
    const before = renderToString(<OwedBody owed={null} failed={false} live="off" t={tt} />);
    expect(before).toContain('aria-busy="true"');
    expect(before).not.toContain('Nothing owed yet');
  });
});

describe('its payouts (4c)', () => {
  const payouts = (over: Partial<PartnerPayouts> = {}): PartnerPayouts => ({ currency: 'ETB', waiting: 2, waitingAmount: 340, shortAmount: 300, paidAmount: 40, rows: [], ...over });

  it('first what is still to pay, then what it came to in all; what waits for the account to hold enough as a warning; what waits in all; a paid step tagged', () => {
    const paidLine = owed({ lines: owed().lines.map((l) => (l.lineId === 'po_1' ? { ...l, paid: true } : l)) });
    const html = renderToString(<OwedBody owed={paidLine} payouts={payouts()} failed={false} live="live" t={tt} />);
    expect(html).toMatch(/class="cerr">[^<]*300[^<]* of payouts wait for your account to hold enough/);
    expect(html).toMatch(/2 payouts wait, [^<]*340[^<]* in all\./);
    // 2026-12-29 — the one figure the screen is for: never the sum with what was paid out, read as a debt.
    expect(html).toMatch(/class="pa-total">Still to pay: [^<]*300/);
    expect(html).toMatch(/340[^<]* in all, with what was paid out/);
    expect(html).not.toContain('owed in all');
    expect(html.match(/class="pa-total"/g)).toHaveLength(1);
    expect(html.match(/>paid</g)).toHaveLength(1);
    expect(html.indexOf('of payouts wait')).toBeLessThan(html.indexOf('payouts wait, '));
  });

  it('nothing waiting, nothing paid yet: nothing said of payouts', () => {
    const html = renderToString(<OwedBody owed={owed()} payouts={payouts({ waiting: 0, waitingAmount: 0, shortAmount: 0, paidAmount: 0 })} failed={false} live="live" t={tt} />);
    expect(html).not.toContain('payouts wait');
    expect(html).not.toContain('with what was paid out');
    expect(html).toMatch(/class="pa-total">[^<]*340[^<]* owed in all/);
  });
});

describe('per hand', () => {
  it('each shop, hub and driver by its name, what it is owed in all, and for how many steps', () => {
    const html = renderToString(<HandsBody owed={owed()} live="live" t={tt} />);
    expect(html).toContain('Per hand');
    expect(html).toContain('Driver A.');
    expect(html).toContain('Courier');
    expect(html).toContain('Bole Duka');
    expect(html).toContain('1 step');
    expect(html.indexOf('Driver A.')).toBeLessThan(html.indexOf('Bole Duka'));
    // A hand whose name is not known is shown by its id, never left out.
    expect(renderToString(<HandsBody owed={owed({ names: {} })} live="live" t={tt} />)).toContain('did:glos:courier');
  });

  it('2026-12-22 — what is still to pay per hand, and in all, once part of it was paid out; nothing extra said before any was', () => {
    const paidPart = owed({
      byPayee: [
        { payeeId: 'did:glos:courier', payeeKind: 'driver', amount: 300, steps: 1, open: 100 },
        { payeeId: 'did:glos:shop-bole', payeeKind: 'shop', amount: 40, steps: 1, open: 40 },
      ],
    });
    const html = renderToString(<HandsBody owed={paidPart} live="live" t={tt} />);
    expect(html).toContain('Still to pay: ');
    expect(html).toMatch(/Still to pay: [^<]*140/);
    // The courier's tail is the 100 still to pay, and its 300 is said as what it came to in all; the shop, all open, says nothing more.
    expect(html).toMatch(/300[^<]* in all, with what was paid out/);
    // …and once at the head, under what is still to pay.
    expect(html).toMatch(/class="pa-total">Still to pay: [^<]*140/);
    expect(html).toMatch(/340[^<]* in all, with what was paid out/);
    expect(html.match(/in all, with what was paid out/g)).toHaveLength(2);
    // Before anything was paid out (no open figures), neither line is there.
    const before = renderToString(<HandsBody owed={owed()} live="live" t={tt} />);
    expect(before).not.toContain('Still to pay');
    expect(before).not.toContain('in all, with what was paid out');
  });
});

describe('the partners a person is in', () => {
  const state = (memberships: unknown[], phone = '+251911000111') => ({ memberships, busy: false, error: null, phone }) as never;
  const actions = { accept: () => undefined, decline: () => undefined, open: () => undefined, signOut: () => undefined } as never;

  it('an invitation to answer, a company to open', () => {
    const html = renderToString(<ChooseScreen state={state([{ memberId: 'pm_1', entityId: 'p1', name: 'Addis Courier PLC', country: 'ET', state: 'invited' }, { memberId: 'pm_2', entityId: 'p2', name: 'Hawassa Express', country: 'ET', state: 'joined' }])} actions={actions} />);
    expect(html).toContain('You are asked to join');
    // 2026-12-29 — the country by its name, on both.
    expect(html).toContain('SeeBuyGet staff added you · Ethiopia');
    expect(html).toContain('>Ethiopia<');
    expect(html).toContain('>Join<');
    expect(html).toContain('Hawassa Express');
    // The country gave no way to reach its office: no office line, nothing made up.
    expect(html).not.toContain('Your SeeBuyGet office');
  });

  it('an invitation says “SeeBuyGet staff” and the office of the country — its number and address one tap away, never a staff name', () => {
    // 2026-12-09 (the owner): who of our staff added them is never said; the office the country published is.
    const office = { company: 'SeeBuyGet Ethiopia', phone: '+251 11 555 0100', email: 'office@sbg-et.example', address: 'Bole Road, Addis Ababa', hours: 'Mon–Fri 08:30–17:00' };
    const html = renderToString(<ChooseScreen state={state([{ memberId: 'pm_1', entityId: 'p1', name: 'Addis Courier PLC', country: 'ET', state: 'invited', office }])} actions={actions} />);
    expect(html).toContain('SeeBuyGet staff added you · Ethiopia');
    expect(html).toContain('Your SeeBuyGet office: SeeBuyGet Ethiopia');
    // The answer first, and whom to ask under it.
    expect(html.indexOf('>Join<')).toBeLessThan(html.indexOf('Your SeeBuyGet office'));
    expect(html).toContain('href="tel:+251115550100"');
    expect(html).toContain('href="mailto:office@sbg-et.example"');
    expect(html).toContain('Bole Road, Addis Ababa');
    expect(html).toContain('Mon–Fri 08:30–17:00');
    // 2026-12-09 (the owner: an office's number is a call button) — the number is under "Call …", never printed.
    expect(html).toContain('Call SeeBuyGet Ethiopia');
    expect(html).not.toContain('+251 11 555 0100');
    expect(html).not.toContain('>+251115550100<');
  });

  it('Settings carries the office too, once joined — a button to call it and one to write, the number never printed (2026-12-09)', () => {
    const office = { company: 'SeeBuyGet Ethiopia', phone: '+251 11 555 0100', email: 'office@sbg-et.example', address: 'Bole Road, Addis Ababa', hours: 'Mon–Fri 08:30–17:00' };
    const html = renderToString(<OfficeSettings office={office} />);
    expect(html).toContain(t('partner.app.office.title'));
    expect(html).toContain('SeeBuyGet Ethiopia · Bole Road, Addis Ababa · Mon–Fri 08:30–17:00');
    expect(html).toContain('href="tel:+251115550100"');
    expect(html).toContain('Call SeeBuyGet Ethiopia');
    expect(html).toContain('href="mailto:office@sbg-et.example"');
    expect(html).not.toContain('+251 11 555 0100');
    // Only what the country gave: no number, no call button.
    expect(renderToString(<OfficeSettings office={{ company: 'SeeBuyGet Ethiopia', email: 'office@sbg-et.example' }} />)).not.toContain('tel:');
    // Wired: the Partner app's Settings sheet holds it, from who is signed in.
    const app = readFileSync(join('src', 'apps/partner/app.tsx'), 'utf8');
    expect(app).toMatch(/<SettingsSheet [^\n]*onSignOut=\{actions\.signOut\}>\s*\{partner\.office \? <OfficeSettings office=\{partner\.office\} contact=\{partner\.contact\} \/> : null\}\s*<\/SettingsSheet>/);
  });

  it('the office’s website where the country set one — a button, opened apart; an address that is not https is never made a link (S17)', () => {
    const office = { company: 'SeeBuyGet Ethiopia', email: 'office@sbg-et.example', website: 'https://et.seebuyget.example' };
    for (const html of [
      renderToString(<OfficeSettings office={office} />),
      renderToString(<ChooseScreen state={state([{ memberId: 'pm_1', entityId: 'p1', name: 'Addis Courier PLC', country: 'ET', state: 'invited', office }])} actions={actions} />),
    ]) {
      expect(html).toContain('href="https://et.seebuyget.example"');
      expect(html).toContain('target="_blank"');
      expect(html).toContain(t('partner.app.office.website', { office: 'SeeBuyGet Ethiopia' }));
    }
    // Typed without https, or not a web address at all: no link, no button — nothing made up.
    for (const website of ['http://et.seebuyget.example', 'javascript:alert(1)', 'et.seebuyget.example']) {
      const html = renderToString(<OfficeSettings office={{ ...office, website }} />);
      expect(html).not.toContain(t('partner.app.office.website', { office: 'SeeBuyGet Ethiopia' }));
      expect(html).not.toContain(`href="${website}"`);
    }
    // None set: none shown.
    expect(renderToString(<OfficeSettings office={{ company: 'SeeBuyGet Ethiopia', email: 'office@sbg-et.example' }} />)).not.toContain(t('partner.app.office.website', { office: 'SeeBuyGet Ethiopia' }));
  });

  it('in none yet: who adds them, and the number to give', () => {
    expect(renderToString(<ChooseScreen state={state([])} actions={actions} />)).toContain('SeeBuyGet’s staff add a partner’s people by the phone number they sign in with: ask them to add +251911000111.');
  });

  it('opens by itself only when there is nothing to answer and one company to open', () => {
    const m = (state: 'invited' | 'joined', entityId: string) => ({ memberId: entityId, entityId, name: entityId, country: 'ET', state });
    expect(openOnArrival([m('joined', 'p1')], null)).toBe('p1');
    expect(openOnArrival([m('joined', 'p1'), m('joined', 'p2')], null)).toBeNull();
    expect(openOnArrival([m('joined', 'p1'), m('joined', 'p2')], 'p2')).toBe('p2');
    expect(openOnArrival([m('joined', 'p1'), m('invited', 'p2')], 'p1')).toBeNull();
  });
});

describe('a partner’s people, for our staff', () => {
  const row = (over: Partial<PartnerMemberRow> = {}): PartnerMemberRow => ({ memberId: 'pm_1', name: 'Selam Tesfaye', phoneEnds: '111', state: 'joined', invitedBy: 'Amina Otieno', invitedAt: '2026-11-20T10:00:00Z', ...over });

  it('who is in it, invited, said no or taken out — added by number and name, taken out by name', () => {
    const html = renderToString(<PartnerPeopleBody rows={[row(), row({ memberId: 'pm_2', name: 'Dawit', state: 'invited' }), row({ memberId: 'pm_3', name: 'Hana', state: 'removed', removedBy: 'Brian Otieno' })]} t={tt} onAdd={() => undefined} onRemove={() => undefined} />);
    expect(html).toContain('Their phone number');
    expect(html).toContain('>Add<');
    expect(html).toContain('In the app');
    expect(html).toContain('Invited');
    expect(html).toContain('Taken out');
    // Each fact under its own heading now: the number, and what happened to the person.
    expect(html).toContain('Number ending 111');
    expect(html).toContain('Added by Amina Otieno, 2026-11-20 10:00');
    expect(html).toContain('taken out by Brian Otieno');
    // "Take out" for who is in it or invited — never for who already is out.
    expect(html.match(/>Take out</g)).toHaveLength(2);
    expect(renderToString(<PartnerPeopleBody rows={[]} t={tt} />)).toContain('Nobody yet.');
  });

  it('the partner’s own administrators read who is in it and who was taken out, and when — “SeeBuyGet staff”, never a name; they change nothing (w2-fleet 3)', () => {
    // As the server sends it to them: no invitedBy, no removedBy — removedByStaff instead.
    const theirs = (over: Partial<PartnerMemberRow> = {}): PartnerMemberRow => ({ ...row(over), invitedBy: undefined });
    const html = renderToString(
      <PartnerPeopleBody
        staff={false}
        rows={[theirs(), theirs({ memberId: 'pm_3', name: 'Hana', state: 'removed', removedAt: '2026-12-01T09:00:00Z', removedByStaff: true })]}
        t={tt}
        onAdd={() => undefined}
        onRemove={() => undefined}
      />,
    );
    expect(html).toContain(t('tower.partner.people.ledeCompany'));
    expect(html).toMatch(/ · taken out by SeeBuyGet staff on /);
    expect(html).toMatch(/Added by SeeBuyGet staff on /);
    // Nothing to add or take out, whatever the screen hands it.
    expect(html).not.toContain('Their phone number');
    expect(html).not.toContain('>Take out<');
    expect(html).not.toContain('Amina Otieno');
    expect(html).not.toContain('undefined');
  });

  it('read from the server a page at a time and searched there, past the 25 in at once (gap 3)', () => {
    const page = Array.from({ length: 20 }, (_, i) => ({ ...row({ memberId: `pm_${i}`, name: `Person ${i}`, state: 'removed' as const, removedAt: '2026-12-01T09:00:00Z', removedByStaff: true }), invitedBy: undefined }));
    const list = { rows: page, total: 30, whole: 30, typed: '', setTyped: () => undefined, offset: 0, setOffset: () => undefined, pageSize: 20, busy: false, failed: false, reload: () => undefined };
    const html = renderToString(<PartnerPeopleBody staff={false} rows={page} list={list} t={tt} />);
    expect(html).toContain(`placeholder="${t('tower.partner.people.search')}"`);
    expect(html.match(/class="ctbl__lead"/g)).toHaveLength(20);
    // The pages below: thirty in all, twenty shown.
    expect(html).toMatch(/30/);
    // Nothing at all: said as that, never a search box.
    const none = renderToString(<PartnerPeopleBody staff={false} rows={[]} list={{ ...list, rows: [], total: 0, whole: 0 }} t={tt} />);
    expect(none).toContain('Nobody yet.');
    expect(none).not.toContain('placeholder=');
    // The fold asks a page of the server, and the line on top counts who is in it now over the whole list.
    const fold = readFileSync(join('src', 'apps', 'tower', 'screens', 'PartnerPeopleFold.tsx'), 'utf8');
    expect(fold).toContain('const r = await load(entityId, ask);');
    expect(fold).toContain('setInIt(page.joined ?? 0);');
    expect(fold).toMatch(/<PartnerPeopleBody rows=\{list\.rows \?\? \[\]\} list=\{list\}/);
  });
});

describe('its money (4e)', () => {
  const money = (over: Partial<PartnerMoney> = {}): PartnerMoney => ({
    currency: 'ETB',
    balance: 935,
    test: true,
    paidIn: 1250,
    givenBack: 250,
    paidOut: 65,
    waiting: 1,
    waitingAmount: 300,
    shortAmount: 300,
    feeOwed: 30,
    ins: [
      { reference: 'PUD-2', amount: 1000, currency: 'ETB', state: 'paid', at: '2026-11-21T09:00:00Z' },
      { reference: 'PUD-1', amount: 250, currency: 'ETB', state: 'paid', at: '2026-11-21T08:00:00Z', givenBack: true },
      { reference: 'PUD-3', amount: 250, currency: 'ETB', state: 'asked', at: '2026-11-21T09:30:00Z' },
    ],
    payouts: [
      { payoutId: 'pp_1', payeeId: 'did:glos:shop-bole', payeeKind: 'shop', amount: 65, currency: 'ETB', steps: 2, state: 'paid', day: '2026-11-21' },
      { payoutId: 'pp_2', payeeId: 'did:glos:courier', payeeKind: 'driver', amount: 300, currency: 'ETB', steps: 1, state: 'waiting', why: 'balance', day: '2026-11-21' },
    ],
    names: { 'did:glos:shop-bole': 'Bole Duka', 'did:glos:courier': 'Driver A.' },
    ...over,
  });

  it('paid in, given back, paid out and waiting — what the account holds, test money said, a short account warned, our fee it owes', () => {
    const html = renderToString(<MoneyBody money={money()} failed={false} live="live" t={tt} />);
    expect(html).toMatch(/Your account holds [^<]*935/);
    expect(html).toContain('>Test money<');
    expect(html).toMatch(/Paid in<\/span>[\s\S]*?1,250/);
    expect(html).toMatch(/[^<]*250[^<]* given back/);
    expect(html).toMatch(/Paid out<\/span>[\s\S]*?65/);
    expect(html).toMatch(/1 payout waits, [^<]*300[^<]* in all\./);
    expect(html).toMatch(/class="cerr">[^<]*300[^<]* of payouts wait for your account to hold enough/);
    expect(html).toMatch(/Our fee you owe so far: [^<]*30[^<]*\. It is a loan until a company of ours can invoice it\./);
    expect(html).toContain('>Live<');
  });

  it('each sender’s payment by its parcel — paid, waiting on the phone, given back — never a phone; each payout by the hand’s name, and why it waits', () => {
    const html = renderToString(<MoneyBody money={money()} failed={false} live="live" t={tt} />);
    expect(html).toContain('Waiting on the phone');
    // 2026-12-27 — what was paid is over: one line each, with how many (opened in apps/over-behind-a-link.test.tsx).
    expect(html).not.toContain('PUD-2');
    expect(html).toMatch(/Payments that are done \(\d+\)/);
    expect(html).not.toContain('Bole Duka');
    expect(html).toContain('Payouts already paid (1)');
    expect(html).toContain('Driver A.');
    expect(html).toContain('Waits: your account does not hold enough');
    expect(html).not.toMatch(/did:glos:/);
  });

  it('nothing yet, said as that; before the first read, nothing claimed', () => {
    const none = renderToString(<MoneyBody money={money({ ins: [], payouts: [], paidIn: 0, givenBack: 0, paidOut: 0, waiting: 0, waitingAmount: 0, shortAmount: 0, balance: undefined, test: false })} failed={false} live="off" t={tt} />);
    expect(none).toContain('No payments yet.');
    expect(none).toContain('No payouts yet.');
    expect(none).not.toContain('Your account holds');
    expect(none).not.toContain('class="cerr"');
    expect(renderToString(<MoneyBody money={null} failed={false} live="off" t={tt} />)).toContain('aria-busy="true"');
  });

  it('the payment key stands above every figure while none is in, and in its own place once one is', () => {
    const at = (state: 'none' | 'test' | 'waits' | 'live') => {
      const html = renderToString(<MoneyScreen state={{ money: money(), live: 'live', owedFailed: false, mollie: null, statements: null, partner: null, payoutKey: { asked: true, provider: 'revolut', state, ends: '0001' } } as never} actions={{ partnerClient: () => null } as never} />);
      expect(html.match(/data-payout-key/g)).toHaveLength(1);
      return html.indexOf('data-payout-key') < html.indexOf(t('partner.app.money.paidIn'));
    };
    expect([at('none'), at('test'), at('waits'), at('live')]).toEqual([true, true, false, false]);
  });
});

describe('wired', () => {
  const read = (...p: string[]) => readFileSync(join('src', ...p), 'utf8');

  it('4e — a Money section, read with what it owes, from its own door', () => {
    const app = read('apps', 'partner', 'app.tsx');
    // 2026-12-26 — two offices: one we pay for its lane, and a carrier that sells trips itself (carrier.test.tsx).
    expect(app).toContain('const order = known ? sectionsOf(carrier, bank, mail) : [];');
    expect(read('apps', 'partner', 'carrier.ts')).toContain("(carrier ? (['home', 'pay', 'prices', 'money'] as const) : (['home', 'hands', 'money', ");
    // 2026-11-26 — with the actions, for connecting its own Mollie account (counter-mollie.test.tsx).
    expect(app).toMatch(/section === 'money' \? \(\s*<MoneyScreen state=\{state\} actions=\{actions\} carrier=\{carrier\} \/>/);
    expect(read('apps', 'partner', 'api.ts')).toMatch(/money: \(\) => call\(\(c\) => c\.GET\('\/v1\/sbg\/partner\/me\/money'/);
    expect(read('apps', 'partner', 'usePartnerApp.ts')).toContain('at.money()');
    for (const locale of translatedLocales()) expect(read('shared', 'i18n', 'words', locale, 'partner.ts')).toContain('"partner.app.money.fee"');
  });

  it('to its own doors: a person’s list and invitations, a session for one partner, and what it owes', () => {
    const api = read('apps', 'partner', 'api.ts');
    expect(api).toMatch(/c\.GET\('\/v1\/sbg\/partner\/mine'/);
    expect(api).toMatch(/c\.POST\('\/v1\/sbg\/partner\/invitations\/\{memberId\}\/accept'/);
    expect(api).toMatch(/c\.POST\('\/v1\/sbg\/partner\/\{entityId\}\/session'/);
    expect(api).toMatch(/c\.GET\('\/v1\/sbg\/partner\/me\/owed'/);
    // Both sessions in the tab only; signing out drops both.
    expect(api).toMatch(/const PERSON_TOKEN = 'sbg:partner:person';/);
    expect(api).toMatch(/globalThis\.sessionStorage\?\.removeItem\(PERSON_TOKEN\);\s*globalThis\.sessionStorage\?\.removeItem\(PARTNER_TOKEN\);/);
  });

  it('live: what the partner owes is read again when a step is owed or taken back, and kept no copy of', () => {
    const hook = read('apps', 'partner', 'usePartnerApp.ts');
    expect(hook).toMatch(/openLive\(\{[\s\S]{0,400}if \(topics\.includes\('owed'\)\) reads\.tell\(\);/);
    expect(hook).toMatch(/throttleReads\(refresh, LIVE_READ_GAP_MS\)/);
    expect(read('apps', 'partner', 'main.tsx')).toMatch(/keepNoReads\(\);[\s\S]*render\(<Safe><App \/>/);
  });

  it('on our staff’s page for the partner, and in every list of apps', () => {
    // 2026-12-25 — the partner's people are on the company's "People and sign-ins" page, and no longer in its record.
    const people = read('apps', 'tower', 'screens', 'CompanyPeopleScreen.tsx');
    expect(people).toMatch(/\{company\.kind === 'partner' && client \? \(\s*<PartnerPeopleFold\s+entityId=\{company\.entityId\}\s+load=\{\(id, ask\) => client\.api\.partnerMembers\(id, ask\)\}\s+add=\{\(id, phone, name\) => client\.api\.invitePartnerMember\(id, phone, name\)\}\s+remove=\{\(id, memberId\) => client\.api\.removePartnerMember\(id, memberId\)\}\s+staff=\{staff\}\s+\/>/);
    expect(people).toMatch(/const staff = state\.who\?\.mode === 'operator';/);
    expect(read('apps', 'tower', 'screens', 'CompanyRecordScreen.tsx')).not.toMatch(/<PartnerPeopleFold/);
    expect(read('shared', 'ui', 'AppLauncher.tsx')).toMatch(/\{ id: 'partner', path: 'partner\/', name: 'launcher\.app\.partner' \}/);
    expect(read('apps', 'home', 'logic.ts')).toMatch(/\{ id: 'partner', key: 'glos-partner-did', href: '\/partner\/', icon: 'wallet' \}/);
    expect(readFileSync('Caddyfile', 'utf8')).toMatch(/@app path_regexp app \^\/\(driver\|agent\|send\|fleet\|mdp\|vendor\|business\|partner\|tv\)\//);
    expect(readFileSync('scripts/push-sw.js', 'utf8')).toMatch(/'\/partner\/'/);
  });

  it('said the right way round: the partner owes, in every language', () => {
    const words = (l: string) => read('shared', 'i18n', 'words', l, 'partner.ts');
    expect(words('sw')).toContain('"partner.app.owed.total": "{amount} tunadaiwa kwa jumla"');
    expect(words('am')).toContain('"partner.app.owed.total": "በአጠቃላይ {amount} ዕዳ አለብን"');
    expect(words('nl')).toContain('"partner.app.owed.total": "{amount} verschuldigd in totaal"');
    const en = read('shared', 'i18n', 'catalogs', 'en.partner.ts');
    const keys = [...en.matchAll(/'(partner\.app\.[a-zA-Z_.]+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(50);
    for (const l of translatedLocales()) expect(keys.filter((k) => !words(l).includes(`"${k}":`))).toEqual([]);
  });
});
