// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { followLink, linkLeadsTo } from '../../shared/launch';
import { runHook } from '../../shared/hookHarness';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import './english';
import { mailStand, partOf, triedKey, waitsForReply, type CountryMailPage, type CountryMailRow } from './countryMail';
import type { SupportInbox, SupportMessage } from './messages';
import { useOpenMessageFromLink } from './openFromLink';
import { CountryMailPanel } from './screens/CountryMailPanel';
import { MessagesScreen } from './screens/MessagesScreen';

/*
 * 2026-12-29 — THE EMAIL OF A COUNTRY, in the console (the owner: "messages from the partner come with the SBG branding and are dedicated via
 * us"). Held to here: an address is never offered to be switched on before its test came back; what a partner answers stands apart from what
 * waits for us, and comes to us when it is late; and a stranger's words are words, never a link.
 */
const plain = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ');
const at = '2026-12-28T08:00:00Z';
const row = (over: Partial<CountryMailRow> = {}): CountryMailRow => ({ country: 'ET', name: 'Ethiopia', state: 'off', support: 'support@ethiopia.example.com', finance: 'finance@ethiopia.example.com', automatic: 0, ...over });
const tries = (support: boolean, finance: boolean, sent = true) => (['support', 'finance'] as const).map((desk, i) => ({ desk, address: `${desk}@ethiopia.example.com`, sent, ...([support, finance][i] ? { cameAt: at } : {}) }));
const page = (items: CountryMailRow[], over: Partial<CountryMailPage> = {}): CountryMailPage => ({ domain: 'example.com', placeholder: false, listening: true, items, ...over });

let host: HTMLElement;
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  vi.useRealTimers();
});
const settle = async () => {
  for (let i = 0; i < 4; i++) await act(async () => void (await Promise.resolve()));
};
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => plain(b.textContent).trim() === text) as HTMLButtonElement | undefined;
const said = () => plain(document.body.textContent);

describe('the addresses of each country', () => {
  it('one word for how it stands, and what each address of the test came to', () => {
    expect([row(), row({ state: 'testing' }), row({ state: 'ready' }), row({ state: 'on' }), row({ state: 'on', notTakenSince: at })].map((r) => mailStand(r).tone)).toEqual(['quiet', 'warn', 'info', 'ok', 'danger']);
    expect([tries(true, false)[0], tries(false, false)[0], tries(false, false, false)[0]].map(triedKey)).toEqual(['tower.cmail.try.back', 'tower.cmail.try.sent', 'tower.cmail.try.notSent']);
    expect(partOf(row())).toBe('ethiopia.example.com');
    expect([waitsForReply(null), waitsForReply(page([row()])), waitsForReply(page([row({ state: 'testing', tries: tries(true, false) })])), waitsForReply(page([row({ state: 'testing', tries: tries(false, false, false) })]))]).toEqual([false, false, true, false]);
  });

  const drawn = async (first: CountryMailPage) => {
    let now = first;
    const answer = () => vi.fn(async (..._: unknown[]) => ({ data: now }));
    const api = { countryMail: answer(), testCountryMail: answer(), switchCountryMail: answer() };
    const client = { api };
    await act(async () => render(<CountryMailPanel actions={{ client: () => client } as never} catalogue={null} />, host));
    await settle();
    return { api, answers: (p: CountryMailPage) => void (now = p) };
  };

  it('the switch comes only once both replies arrived, and the page finds that out by itself', async () => {
    const o = await drawn(page([row()]));
    await tap(button('Ethiopia'));
    expect(said()).toContain(t('tower.cmail.step.setUp', { part: 'ethiopia.example.com' }));
    expect(button(t('tower.cmail.switchOn'))).toBeUndefined();
    vi.useFakeTimers();
    o.answers(page([row({ state: 'testing', testedAt: at, testedBy: 'Ops', tries: tries(true, false) })]));
    await act(async () => button(t('tower.cmail.test'))!.click());
    await settle();
    expect(o.api.testCountryMail.mock.calls).toEqual([['ET']]);
    expect(said()).toContain(t('tower.cmail.try.sent'));
    expect(button(t('tower.cmail.switchOn'))).toBeUndefined();
    o.answers(page([row({ state: 'ready', testedAt: at, testedBy: 'Ops', tries: tries(true, true) })]));
    await act(async () => void (await vi.advanceTimersByTimeAsync(10_100)));
    await settle();
    o.answers(page([row({ state: 'on', onSince: at, onBy: 'Ops' })]));
    await act(async () => button(t('tower.cmail.switchOn'))!.click());
    await settle();
    expect(o.api.switchCountryMail.mock.calls).toEqual([['ET', true]]);
    expect(said()).toContain(t('tower.cmail.offMeans', { messages: t('tower.nav.messages') }));
    const asked = o.api.countryMail.mock.calls.length;
    await act(async () => void (await vi.advanceTimersByTimeAsync(30_000)));
    expect(o.api.countryMail.mock.calls.length).toBe(asked);
  });

  it('nothing is taken in by this server yet: said, and no test can be sent; on and refused by our provider: tried again from here', async () => {
    await drawn(page([row()], { listening: false }));
    expect(said()).toContain('MAIL_INCOMING_KEY');
    await tap(button('Ethiopia'));
    expect(button(t('tower.cmail.test'))!.disabled).toBe(true);
    await act(async () => render(null, host));
    await drawn(page([row({ state: 'on', onSince: at, onBy: 'Ops', notTakenSince: at, tries: tries(true, true), testedAt: at, testedBy: 'Ops' })]));
    await tap(button('Ethiopia'));
    expect(said()).toContain('does not send from ethiopia.example.com');
    expect(button(t('tower.cmail.testAgain'))!.disabled).toBe(false);
    expect(button(t('tower.cmail.switchOff'))).toBeDefined();
  });
});

const message = (over: Partial<SupportMessage> = {}): SupportMessage => ({ reference: 'SBG-AAA111', category: 'other', email: 'amina@example.org', name: 'Amina', message: 'Where is it?', at, status: 'open', urgent: false, answers: [], others: 0, via: 'mail', country: 'ET', desk: 'support', subject: 'My parcel', replies: [], turn: { kind: 'partner', entityId: 'nile', name: 'Nile Couriers' }, dueAt: '2026-12-29T08:00:00Z', ...over });
const inbox = (items: SupportMessage[], status: SupportInbox['status'] = 'open'): SupportInbox => ({ status, keptDays: 180, counts: (['parcel', 'other'] as const).map((category) => ({ category, open: items.filter((m) => m.category === category).length })), items });
const drawMessages = async (items: SupportMessage[], more: { asked?: string; status?: SupportInbox['status'] } = {}) => {
  const onPartner = vi.fn();
  const actions = { onPartner, readSupport: vi.fn(), answerSupport: vi.fn(async () => true), closeSupport: vi.fn(async () => undefined) };
  await act(async () => render(<MessagesScreen state={{ support: inbox(items, more.status), supportStatus: more.status ?? 'open', queueError: null, catalogue: null } as never} actions={actions as never} onPartner={onPartner} asked={more.asked ? { reference: more.asked, seq: 1 } : null} />, host));
  await settle();
  return actions;
};
const own = message({ reference: 'SBG-BBB222', via: 'app', country: undefined, desk: undefined, subject: undefined, name: undefined, dueAt: undefined, email: 'peter@example.org', message: 'I cannot sign in', turn: { kind: 'staff' } });

describe('Messages, with the email of the countries in it', () => {
  it('ours first; what a partner answers is one tap away, and says who and by when', async () => {
    await drawMessages([message(), own]);
    expect(said()).toContain('I cannot sign in');
    expect(said()).not.toContain('Where is it?');
    await tap(button(t('tower.messages.whose.partner', { n: 1 })));
    expect(said()).toContain('Where is it?');
    expect(said()).toContain('Ethiopia · questions');
    expect(said()).not.toContain('I cannot sign in');
    await tap(document.querySelector('tbody tr button'));
    expect(said()).toContain('Nile Couriers answers this one');
    expect(document.querySelector('textarea')).not.toBeNull();
  });

  it('nobody has a partner: no question who answers; late with one: ours, and marked', async () => {
    await drawMessages([own]);
    expect(button(t('tower.messages.whose.us', { n: 1 }))).toBeUndefined();
    const late = await drawMessages([message({ late: true })]);
    expect(document.querySelector('tbody .ctag--danger')?.textContent).toBe(t('tower.messages.late'));
    await tap(document.querySelector('tbody tr button'));
    expect(said()).toContain('Nile Couriers should have answered');
    // Whoever has to be asked why stands on the partner's own page: one tap.
    await tap(button(t('tower.messages.openPartner', { name: 'Nile Couriers' })));
    expect(late.onPartner.mock.calls).toEqual([['nile']]);
  });

  it('a notice opens the one it is about, with why it was passed on; what nobody confirmed says so above its words', async () => {
    const text = 'Pay here https://example.org/pay';
    await drawMessages([message({ turn: { kind: 'staff' }, message: text, unconfirmed: true, files: ['bill.pdf'], passedOn: { at, by: 'Kamau', why: 'Not our lane.' } })], { asked: 'SBG-AAA111' });
    const all = said();
    expect(all).toContain('“Not our lane.”');
    expect(all).toContain('bill.pdf');
    const warned = all.indexOf(t('tower.messages.unconfirmed'));
    expect(warned).toBeGreaterThan(-1);
    expect(all.lastIndexOf(text)).toBeGreaterThan(warned);
    expect(host.querySelector('a')).toBeNull();
  });

  it('answered by a partner: their name stands beside the colleague’s, and ours beside SeeBuyGet', async () => {
    await drawMessages([message({ status: 'answered', answers: [{ by: 'Kamau', partner: 'Nile Couriers', at, text: 'Tomorrow', mailed: true }, { by: 'Ops', at: '2026-12-28T10:00:00Z', text: 'It is there now', mailed: false }] })], { status: 'answered', asked: 'SBG-AAA111' });
    expect(said()).toMatch(/Kamau for Nile Couriers/);
    expect(said()).toContain('Ops (SeeBuyGet)');
    expect(said()).toContain(t('tower.messages.inOutbox'));
  });

  it('the link of a notice opens Messages at it, for somebody who reaches them', async () => {
    const go = vi.fn();
    const open = vi.fn();
    const run = await runHook(() => useOpenMessageFromLink(['messages', 'cases'], go, open));
    expect(linkLeadsTo('/?go=messages&message=SBG-AAA111')).toBe('message');
    followLink('/?go=messages&message=SBG-AAA111');
    expect([go.mock.calls, open.mock.calls]).toEqual([[['messages']], [['SBG-AAA111']]]);
    await run.stop();
  });
});
