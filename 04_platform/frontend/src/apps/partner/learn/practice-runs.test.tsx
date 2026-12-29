// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { resetLaunchForTests } from '../../../shared/launch';
import { stepAfter, type PracticeStep } from '../../../shared/learn/PracticeCoach';
import { practiceFetch, practiceRun, type PracticeLesson, type PracticeRun } from '../../../shared/learn/practice-boot';
import { cash } from '../../../shared/money';
import { keepNoReads } from '../../../shared/readcache';
import { tap } from '../../../shared/taps';
import '../english';
import { createPersonClient } from '../api';
import { App } from '../app';
import { PARTNER_LESSONS, PERSON_TOKEN_KEPT_AS, seedPartner } from './boot';
import { carrierSteps, partnerSteps } from './coach';
import { examplePrices, exampleUnit, partnerLesson } from './world';

/*
 * 2026-12-29 — THE PARTNER APP ITSELF, RUN ON THE EXAMPLE COMPANIES (the owner: "as developer I can't see how it behaves because I
 * don't have the right papers"). The whole app is drawn and tapped through, as in a practice round: every call answered by the
 * lesson's world, none sent on, and none it has no answer for. A change to the app that the example no longer answers, or that takes a
 * button away a step names, fails here, and not in front of the staff who practise.
 */
// The page is a round, as its boot makes it.
vi.mock('../../../shared/learn/practice-boot', async (original) => ({ ...(await original<typeof import('../../../shared/learn/practice-boot')>()), practiceRun: vi.fn(() => null) }));

let host: HTMLElement;
const settle = async (times = 12) => {
  for (let i = 0; i < times; i++) await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};

/** A round, opened as the console opens it. */
async function round(lesson: (typeof PARTNER_LESSONS)[number], asked: string) {
  seedPartner(localStorage, sessionStorage);
  keepNoReads(); // as main.tsx does before anything is asked
  const reached: string[] = [];
  /** A call the example world had no answer for: a read is answered with nothing, a write refused. */
  const unanswered: string[] = [];
  const server = async (input: RequestInfo | URL) => {
    reached.push(input instanceof Request ? input.url : String(input));
    return new Response('null', { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const told = new Set<() => void>();
  const run: PracticeRun = {
    lesson,
    asked: new URLSearchParams(asked),
    calls: [],
    listen: (fn) => {
      told.add(fn);
      return () => void told.delete(fn);
    },
    safe: true,
  };
  const world = partnerLesson(lesson, run.asked);
  const watched: PracticeLesson = {
    notPart: world.notPart,
    answer: (c) => {
      const a = world.answer(c);
      if (!a) unanswered.push(`${c.method} ${decodeURIComponent(c.path)}`);
      return a;
    },
  };
  vi.stubGlobal('fetch', practiceFetch(run, Promise.resolve(watched), server as unknown as typeof fetch, told));
  vi.mocked(practiceRun).mockReturnValue(run);
  await act(async () => render(<App />, host));
  await settle();
  return { run, reached, unanswered };
}

/** Type into a box of the page, as a person does. */
const type = async (el: Element | null | undefined, text: string) => {
  if (!el) throw new Error('nothing to type in: the box is not on the page');
  await act(async () => {
    (el as HTMLInputElement).value = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const button = (word: string) => [...document.querySelectorAll('button')].find((b) => plain(b.textContent).trim() === plain(word).trim());
/** To a section, by the app's own menu (the rail on a desk, the bar on a phone). */
const go = async (word: string) => {
  const item = [...document.querySelectorAll('nav button')].find((b) => (b.textContent ?? '').trim() === word);
  await tap(item);
  await settle();
};
/** Every space as a plain one: a sum is written with a space that does not break. */
const plain = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ');
const page = () => plain(document.body.textContent);
const rowOf = (name: string) => [...document.querySelectorAll('.pa-hands > .crow')].find((r) => (r.querySelector('.crow__name')?.textContent ?? '') === name) as Element;

beforeEach(() => {
  history.replaceState(null, '', '/partner/');
  resetLaunchForTests();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.mocked(practiceRun).mockReturnValue(null);
  localStorage.clear();
  sessionStorage.clear();
});

describe('the example sign-in', () => {
  it('is kept under the name the Partner app itself reads, and is a person’s only: no partner is open yet', async () => {
    seedPartner(localStorage, sessionStorage);
    expect(await createPersonClient().client.session.getToken()).toBe('practice');
    expect(sessionStorage.length).toBe(1);
    expect(localStorage.length).toBe(0);
    sessionStorage.clear();
    await createPersonClient().client.seed({ access_token: 'x', expires_in: 60 });
    expect(sessionStorage.getItem(PERSON_TOKEN_KEPT_AS)).toBe('x');
  });
});

describe('the strip over the app', () => {
  // Found on the first pictures of it: the strip said the names of its words, and lay over the company's name and every title.
  it('has its words in this app, and the app’s frame stands under it', async () => {
    for (const key of ['learn.practice.tag', 'learn.practice.stop', 'learn.practice.nothingSaved', 'learn.practice.didIt', 'learn.practice.outside', 'learn.practice.closeTab', 'learn.practice.cannot'] as const) expect(t(key)).not.toBe(key);
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/shared/console.css', 'utf8').replace(/\r\n/g, '\n');
    expect(css).toMatch(/\.cons \{[^}]*\n {2}padding-top: var\(--sa-t\);/);
    expect(css).toMatch(/\.cons__mast \{\n {2}position: sticky;\n {2}top: var\(--sa-t\);/);
    expect(css).toMatch(/\.cons__rail \{\n {2}position: sticky;\n {2}top: var\(--c-top\);/);
    expect(readFileSync('src/shared/ui/ui.css', 'utf8')).toMatch(/html\.practice-on \{\s*--sa-t: var\(--practice-h/);
  });
});

describe('a carrier that sells its own trips, as the app runs it', () => {
  it('goes from the invitation to its prices and the permission, and two weeks later pays a hand, one again, and answers a shop', async () => {
    const { run, reached, unanswered } = await round('carrier', 'practice=carrier&from=console&country=UG&currency=UGX');
    const steps = carrierSteps('UGX');
    /** The step the strip stands at; a step done by the reader's own tap is passed here as if they tapped. */
    let at = 0;
    const stands = (id: string, readFirst = false) => {
      at = stepAfter(steps, at, run.calls);
      if (readFirst) at = stepAfter(steps, at + 1, run.calls);
      expect(steps[at].id).toBe(id);
    };
    const u = exampleUnit('UGX');

    // The invitation, as a partner's own people get it: no visitor's page, no sign-in.
    stands('join');
    expect(page()).toContain(t('partner.practice.world.carrier'));
    await tap(button(t('partner.app.choose.join')));
    await settle();

    // The home of a carrier with nothing set: what it needs, and the way to it.
    stands('prices');
    expect(page()).toContain(t('partner.sell.state.none'));
    expect(page()).toContain(t('partner.app.contact.title'));
    expect(page()).not.toContain(t('partner.app.owed.notLive'));
    await tap(button(t('partner.sell.missing.setPrices')));
    await settle();
    // What the shops earn is there already: only prices are typed, and the figures the strip gives can be saved.
    const { near, far } = examplePrices('UGX');
    for (const [zone, figures] of [['near', near], ['far', far]] as const) for (const [i, size] of ['S', 'M', 'L', 'HEAVY'].entries()) await type(document.getElementById(`price-${zone}-${size}`), String(figures[i]));
    await tap(button(t('partner.sell.prices.save')));
    await settle();
    expect(page()).toContain(t('partner.sell.prices.saved'));

    stands('ask');
    await go(t('partner.sell.nav.home'));
    await act(async () => (document.querySelector('.cfield--check input') as HTMLInputElement).click());
    await tap(button(t('partner.sell.takes.ask')));
    await settle();
    stands('asked');
    expect(page()).toContain(t('partner.sell.state.asked'));

    stands('way', true);
    await go(t('partner.sell.nav.prices'));
    await type(document.getElementById('carrier-payto'), t('partner.practice.world.till'));
    await tap(button(t('partner.sell.payWay.save')));
    await settle();

    // Two weeks later, read in the same breath.
    stands('paid');
    await go(t('partner.sell.nav.home'));
    expect(page()).toContain(t('partner.sell.state.sells'));
    await go(t('partner.sell.nav.pay'));
    expect(page()).toContain(plain(t('partner.sell.pay.now', { amount: cash((26 + 20 + 44) * u, 'UGX') })));
    const shop = t('partner.practice.world.shopOne');
    await tap([...rowOf(shop).querySelectorAll('button')].find((b) => b.textContent?.includes(t('partner.sell.pay.iPaid'))));
    // The button waits for the reference, and says so.
    const sheet = () => document.querySelector('[role="dialog"]')?.textContent ?? '';
    expect(sheet()).toContain(t('partner.hand.needReference'));
    await type(document.querySelector('[role="dialog"] .cfield .cinput'), 'EX-1');
    expect(sheet()).not.toContain(t('partner.hand.needReference'));
    await tap(button(t('partner.sell.sheet.confirm', { amount: cash(26 * u, 'UGX') })));
    await settle();
    // Said paid: it waits for the shop's word, and nothing is owed any more.
    expect(plain(rowOf(shop).querySelector('.crow__tail')?.textContent)).toBe(plain(cash(0, 'UGX')));
    expect(rowOf(shop).textContent).not.toContain(t('partner.sell.pay.iPaid'));

    stands('again');
    const driver = rowOf(t('partner.practice.world.driver'));
    expect(driver.textContent).toContain(t('partner.practice.world.notCome'));
    // The hub set no number: it was asked for one, and no day to pay it by is said (E14).
    const hub = rowOf(t('partner.practice.world.hub'));
    expect(hub.textContent).toContain(t('partner.sell.pay.noNumberAsked', { date: '|' }).split('|')[0]);
    expect(hub.textContent).not.toContain(t('partner.sell.pay.by', { date: '|' }).split('|')[0].trim());
    expect(driver.textContent).toContain(t('partner.sell.pay.by', { date: '|' }).split('|')[0].trim());
    await tap([...driver.querySelectorAll('button')].find((b) => b.textContent?.trim() === t('partner.sell.pay.again')));
    await type(document.querySelector('[role="dialog"] .cfield .cinput'), 'EX-2');
    await tap(button(t('partner.sell.sheet.confirm', { amount: cash(30 * u, 'UGX') })));
    await settle();

    stands('handed');
    await tap([...rowOf(t('partner.practice.world.shopTwo')).querySelectorAll('button')].find((b) => b.textContent?.trim() === t('partner.hand.yes')));
    await settle();
    // Still on the list for the cash it took this week, with nothing left to answer.
    expect(rowOf(t('partner.practice.world.shopTwo')).textContent).not.toContain(t('partner.hand.yes'));

    stands('money');
    await go(t('partner.app.nav.money'));
    expect(page()).toContain(t('partner.sell.fee.title'));
    stands('around', true);

    // Not one call went to a server, and nothing the app asked for was left without an answer it can draw.
    expect(reached).toEqual([]);
    expect(unanswered.filter((c) => /partner|notifications/.test(c))).toEqual([]);
    expect(page()).not.toContain(t('partner.app.failed'));
  });

  it('asked before its prices, or paid where before asking: the weeks go by once all three are done, whatever the order', async () => {
    const world = partnerLesson('carrier', new URLSearchParams('country=KE&currency=KES')).answer;
    const call = (method: string, path: string, body?: unknown) => world({ method, path: `/v1/sbg/partner/${path}`, query: new URLSearchParams(), body });
    const state = () => (call('GET', 'me/permit') as { data: { state: string } }).data.state;
    const { near, far } = examplePrices('KES');
    const list = (ns: number[]) => ({ S: ns[0], M: ns[1], L: ns[2], HEAVY: ns[3] });
    const body = { near: list(near), far: list(far), pays: { takeIn: 30, handover: 10, shelving: 10, release: 20, bagLoad: 20 } };
    // Nothing of the company is read before the invitation is answered.
    expect(call('GET', 'me/permit')).toBeNull();
    call('POST', 'invitations/mem_practice/accept');
    call('PUT', 'me/pay-way', { payTo: 'Till 1' });
    call('POST', 'me/permit/ask', { agreed: true });
    expect(state()).toBe('asked');
    call('PUT', 'me/pay-way', { payTo: 'Till 2' });
    expect(state()).toBe('asked');
    call('PUT', 'me/prices', body);
    expect(state()).toBe('given');
    // A figure that is none is refused, and nothing is asked twice or paid twice.
    expect(call('PUT', 'me/prices', { ...body, near: {} })?.refuse?.status).toBe(400);
    expect(call('POST', 'me/permit/ask', { agreed: true })?.refuse?.status).toBe(409);
    expect(call('POST', 'me/accounts/did:practice:hub/paid', { way: 'cash' })?.status).toBe(201);
    expect(call('POST', 'me/accounts/did:practice:hub/paid', { way: 'cash' })?.refuse?.status).toBe(409);
  });

  it('counts the example weeks as the server does, Sunday to Saturday, on every day of the week', () => {
    vi.useFakeTimers();
    try {
      for (let day = 20; day < 27; day++) {
        vi.setSystemTime(new Date(`2026-12-${day}T09:00:00.000Z`)); // a Sunday, to the Saturday after it
        const world = partnerLesson('carrier', new URLSearchParams()).answer;
        const call = (method: string, path: string, body?: unknown) => world({ method, path: `/v1/sbg/partner/${path}`, query: new URLSearchParams(), body });
        call('POST', 'invitations/mem_practice/accept');
        call('POST', 'me/permit/ask', { agreed: true });
        call('PUT', 'me/prices', { near: { S: 1, M: 1, L: 1, HEAVY: 1 }, far: { S: 1, M: 1, L: 1, HEAVY: 1 }, pays: { takeIn: 0, handover: 0, shelving: 0, release: 0, bagLoad: 0 } });
        call('PUT', 'me/pay-way', { payTo: 'Till 1' });
        const { hands, history } = (call('GET', 'me/accounts') as { data: { hands: Array<{ due: { firstDay?: string; lastDay?: string }; payBy?: string; open?: { stopsOn?: string } }>; history: Array<{ saidAt: string }> } }).data;
        expect(hands[0].due).toMatchObject({ firstDay: '2026-12-14', lastDay: '2026-12-19' });
        expect(hands[0].payBy).toBe('2026-12-26');
        // Nothing the example says happened is still to come, and nothing it asks for is already too late.
        expect(history.every((h) => Date.parse(h.saidAt) <= Date.now())).toBe(true);
        expect(hands.every((h) => !h.open?.stopsOn || h.open.stopsOn > `2026-12-${day}`)).toBe(true);
      }
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('a partner that does the work for companies of ours, as the app runs it', () => {
  it('reads what it owes, per hand and its money, answers for a line of its account; where its counters are paid, it connects an example account', async () => {
    const { run, reached, unanswered } = await round('partner', 'practice=partner&from=console&country=NL&currency=EUR');
    const steps = partnerSteps('NL');
    expect(steps.map((s) => s.id)).toEqual(['join', 'owed', 'hands', 'money', 'bank', 'file', 'mail', 'counters', 'around']);
    await tap(button(t('partner.app.choose.join')));
    await settle();
    expect(stepAfter(steps, 0, run.calls)).toBe(1);
    // Its own office: no permission to ask for, no prices.
    const menu = [...document.querySelectorAll('nav button')].map((b) => (b.textContent ?? '').trim());
    expect(menu).toEqual([t('partner.app.nav.owed'), t('partner.app.nav.hands'), t('partner.app.nav.money'), t('partner.app.nav.bank'), t('partner.app.nav.mail')]);
    // Its account has a question waiting, said on Home.
    expect(page()).toContain(t('partner.app.bank.waits.asked'));
    expect(page()).toContain(plain(t('partner.app.pay.waiting', { n: 1, amount: cash(2.75, 'EUR') })));
    await go(t('partner.app.nav.hands'));
    expect(page()).toContain(t('partner.practice.world.driver'));
    await go(t('partner.app.nav.money'));
    expect(page()).toContain(t('partner.app.statements.title'));
    await tap(button(t('partner.app.mollie.connect')));
    await settle();
    expect(page()).toContain(t('partner.app.mollie.connected', { name: t('partner.practice.world.partner') }));
    expect(stepAfter(steps, 7, run.calls)).toBe(8);
    // The email of its country: the one that waits is answered, and nobody waits any more.
    await go(t('partner.app.nav.mail'));
    expect(page()).toContain(t('partner.app.mail.waiting', { n: 1 }));
    await tap([...document.querySelectorAll('.crow')].find((r) => r.textContent?.includes(t('partner.practice.world.mail.one'))));
    const words = document.getElementById('mail-answer') as HTMLTextAreaElement;
    await act(async () => {
      words.value = 'On Friday.';
      words.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap(button(t('partner.app.mail.send')));
    await settle();
    expect(page()).toContain(t('partner.app.mail.nobody'));
    // Its counters are connected already, so the strip goes on to the last step.
    expect(stepAfter(steps, 6, run.calls)).toBe(8);
    // The account: the question answered, both suggestions said yes to, then the week’s file, whatever file it is.
    await go(t('partner.app.nav.bank'));
    expect(page()).toContain(t('partner.practice.world.question'));
    await tap(button(t('partner.app.bank.answer')));
    await act(async () => document.querySelectorAll<HTMLInputElement>('[role="dialog"] input[type="radio"]')[0].click());
    await tap(button(t('partner.app.bank.save')));
    await settle();
    expect(page()).not.toContain(t('partner.practice.world.question'));
    expect(stepAfter(steps, 4, run.calls)).toBe(5);
    await tap(button(t('partner.app.bank.yesAll', { n: 2 })));
    await settle();
    expect(document.querySelector('[data-open-lines]')).toBeNull();
    const input = document.querySelector('input[data-upload="sheet"]')!;
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['a,b'], 'mine.csv', { type: 'text/csv' })] });
    await act(async () => void input.dispatchEvent(new Event('change', { bubbles: true })));
    await settle();
    await tap(button(t('partner.app.bank.file.keep', { n: 4 })));
    await settle();
    expect(page()).toContain(t('partner.app.bank.open', { n: 2 }));
    expect(reached).toEqual([]);
    expect(unanswered.filter((c) => /partner|notifications/.test(c))).toEqual([]);
  });

  it('has no step about its counters where they are not paid that way', () => {
    expect(partnerSteps('UG').map((s) => s.id)).toEqual(['join', 'owed', 'hands', 'money', 'bank', 'file', 'mail', 'around']);
    const world = partnerLesson('partner', new URLSearchParams('country=UG&currency=UGX')).answer;
    const call = (method: string, path: string) => world({ method, path: `/v1/sbg/partner/${path}`, query: new URLSearchParams(), body: {} });
    call('POST', 'invitations/mem_practice/accept');
    expect((call('GET', 'me/mollie') as { data: unknown }).data).toEqual({ available: false, why: 'country' });
    expect(call('POST', 'me/mollie/connect')).toBeNull();
  });
});

describe('the words of the rounds', () => {
  it('name the app’s buttons by the app’s own words, with figures a person can type as they stand', () => {
    const all: PracticeStep[] = [...carrierSteps('EUR'), ...partnerSteps('NL')];
    for (const s of all) {
      const said = s.say(t);
      expect(said.length, s.id).toBeGreaterThan(20);
      expect(said, s.id).not.toMatch(/partner\.(practice|sell|app|hand)\.|\{[a-zA-Z]+\}/);
    }
    const say = (id: string) => all.find((s) => s.id === id)!.say(t);
    expect(say('prices')).toContain(`“${t('partner.sell.missing.setPrices')}”`);
    expect(say('prices')).toContain('5 · 6.5 · 9 · 15');
    expect(carrierSteps('UGX')[1].say(t)).toContain('6000 · 7800 · 10800 · 18000');
    expect(say('paid')).toContain(`“${t('partner.sell.pay.iPaid')}”`);
    expect(say('bank')).toContain(`“${t('partner.app.bank.answer')}”`);
    expect(say('counters')).toContain(`“${t('partner.app.mollie.connect')}”`);
  });
});
