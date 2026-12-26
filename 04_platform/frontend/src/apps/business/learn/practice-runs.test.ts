// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { runHook } from '../../../shared/hookHarness';
import { practiceFetch, practiceRun, type PracticeLesson, type PracticeRun } from '../../../shared/learn/practice-boot';
import { stepAfter } from '../../../shared/learn/PracticeCoach';
import { tap, withText } from '../../../shared/taps';
import '../english';
import { createBusinessClient, createPersonClient, readLast, type BusinessClient, type BusinessView, type PostedLoad } from '../api';
import { startForm, sendLoad } from '../postLoad';
import { emptyLine } from '../../../shared/packageLines';
import { EMPTY_SEAL, sealBody } from '../seals';
import { LoadDetail, LoadsScreen } from '../screens/LoadsScreen';
import { useBusinessApp } from '../useBusinessApp';
import { BUSINESS_LESSONS, BUSINESS_TOKEN_KEPT_AS, PERSON_TOKEN_KEPT_AS, PRACTICE_BUSINESS_ID, seedBusiness } from './boot';
import { loadsSteps } from './coach';
import { DELIVERED, DELIVERED_CODE, NOTE_ID, REFUSED, REFUSED_CODE, SEAL_NUMBER, SITE_FROM, SITE_TO, businessLesson } from './world';

/*
 * 2026-12-25 — THE BUSINESS APP ITSELF, RUN ON THE EXAMPLE BUSINESS (the owner: "We need training for business like how it is
 * integrated in hubs"). The app's own hook, its own client and its own screens run whole, as in a practice round: the example
 * sign-in under the names the app reads, every call answered by the lesson's world, none sent on. A change to the app that the
 * example business no longer answers fails here, not in front of somebody learning.
 */

// The page is a round, as its boot makes it: what the app leaves out of one (a form kept by our server) is left out here too.
vi.mock('../../../shared/learn/practice-boot', async (original) => ({ ...(await original<typeof import('../../../shared/learn/practice-boot')>()), practiceRun: vi.fn(() => null) }));

const FREIGHT = '/v1/sbg/dispatch/freight';
let host: HTMLElement;
const settle = async (times = 4) => {
  for (let i = 0; i < times; i++) await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};

function round() {
  seedBusiness(localStorage, sessionStorage);
  const reached: string[] = [];
  /** A call the example world had no answer for: a read is answered with nothing, and the screen that asked may show an error. */
  const unanswered: string[] = [];
  const server = vi.fn(async (input: RequestInfo | URL) => {
    reached.push(input instanceof Request ? input.url : String(input));
    return new Response('null', { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const told = new Set<() => void>();
  const run: PracticeRun = {
    lesson: 'loads',
    asked: new URLSearchParams('country=KE&currency=KES'),
    calls: [],
    listen: (fn) => {
      told.add(fn);
      return () => void told.delete(fn);
    },
    safe: true,
  };
  const lesson = businessLesson('loads', run.asked);
  const watched: PracticeLesson = {
    notPart: lesson.notPart,
    answer: (c) => {
      const a = lesson.answer(c);
      if (!a) unanswered.push(`${c.method} ${decodeURIComponent(c.path)}`);
      return a;
    },
  };
  vi.stubGlobal('fetch', practiceFetch(run, Promise.resolve(watched), server as unknown as typeof fetch, told));
  vi.mocked(practiceRun).mockReturnValue(run);
  return { run, reached, unanswered };
}

beforeEach(() => {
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

const noop = () => undefined;
const rowsOf = async (client: BusinessClient) => (((await client.shipping.postedFreight()).data as unknown as { items: PostedLoad[] }).items ?? []) as PostedLoad[];

describe('the example sign-in', () => {
  it('is kept under the names the Business app itself reads and keeps', async () => {
    seedBusiness(localStorage, sessionStorage);
    // The two sessions the app's own clients carry, and the business it last opened.
    expect(await createBusinessClient().client.session.getToken()).toBe('practice');
    expect(await createPersonClient().client.session.getToken()).toBe('practice');
    expect(readLast()).toBe(PRACTICE_BUSINESS_ID);
    // The names written out in boot.ts are the app's: a client of the app keeps its token under them, and under no other.
    sessionStorage.clear();
    await createBusinessClient().client.seed({ access_token: 'x', expires_in: 60 });
    await createPersonClient().client.seed({ access_token: 'y', expires_in: 60 });
    expect(sessionStorage.getItem(BUSINESS_TOKEN_KEPT_AS)).toBe('x');
    expect(sessionStorage.getItem(PERSON_TOKEN_KEPT_AS)).toBe('y');
    expect(sessionStorage.length).toBe(2);
    expect(BUSINESS_LESSONS).toEqual(['loads']);
  });
});

describe('“Sending a load in the country”, as the app runs it', () => {
  it('signs in as the example business’s owner, lists its two loads, posts a third that appears and opens, writes a seal and the driver’s instructions on it', async () => {
    const { run, reached, unanswered } = round();
    const steps = loadsSteps();
    const app = await runHook(() => useBusinessApp());
    expect(app.current.state.phase).toBe('ready');
    expect(app.current.state.error).toBeNull();
    const business = app.current.state.business as BusinessView;
    expect(business).toMatchObject({ entityId: PRACTICE_BUSINESS_ID, name: t('business.practice.world.business'), country: 'KE', activities: ['shipper'], you: { role: 'owner' } });
    const client = app.current.actions.businessClient()!;
    expect(client).toBeTruthy();

    // Loads: the list the screen reads as it opens.
    await act(async () => render(h(LoadsScreen, { business, actions: app.current.actions, client }), host));
    await settle();
    expect(host.textContent).toContain(DELIVERED_CODE);
    expect(host.textContent).toContain(REFUSED_CODE);
    expect(host.textContent).toContain(t('business.loads.count', { n: 2 }));
    expect(stepAfter(steps, 0, run.calls)).toBe(1);

    // “Post a load”: the parts open on the business’s own places and the countries it may send to.
    await tap(withText(host, 'button', t('business.loads.newCta')));
    await settle();
    expect(host.textContent).toContain(t('business.post.t.route'));
    expect(run.calls.some((c) => c.method === 'GET' && c.path === `/v1/sbg/entities/${PRACTICE_BUSINESS_ID}/sites`)).toBe(true);
    expect(run.calls.some((c) => c.method === 'GET' && c.path === '/v1/sbg/business/me/contracts')).toBe(true);
    expect(run.calls.some((c) => c.method === 'GET' && c.path === '/v1/sbg/country-catalogue')).toBe(true);
    await act(async () => render(null, host));

    // The one place a load leaves the phone, as the last part calls it: its request reaches the example world.
    const form = { ...startForm('KE'), description: 'Example paint, five tins', fromSiteId: SITE_FROM, toSiteId: SITE_TO, lines: [{ ...emptyLine('box', '20'), count: '5' }] };
    const sent = await sendLoad(
      { sites: () => client.api.sites(business.entityId) as never, post: (b) => client.postLoad(b) as never },
      form,
      { country: business.country, ctx: { crossing: false, contract: false, today: '2000-01-01' }, receiving: null, contract: null, forget: () => undefined },
    );
    expect(sent).toMatchObject({ posted: { code: expect.stringMatching(/^FRT-TRY\d+$/), status: 'available' } });
    const made = (sent as { posted: { freightId: string; code: string } }).posted;
    expect(stepAfter(steps, 1, run.calls)).toBe(2);

    // The list, read again: the new load is in it, and opens.
    await act(async () => render(h(LoadsScreen, { business, actions: app.current.actions, client }), host));
    await settle();
    expect(host.textContent).toContain(made.code);
    expect(host.textContent).toContain(t('business.loads.count', { n: 3 }));
    const rows = await rowsOf(client);
    const mine = rows.find((r) => r.freightId === made.freightId)!;
    expect(mine).toMatchObject({ description: 'Example paint, five tins', destLabel: t('business.practice.world.to'), canCancel: true, instructionsMode: 'edit', labelsOpen: true });

    const open = async (row: PostedLoad, start?: string) => {
      await act(async () => render(null, host));
      await act(async () => render(h(LoadDetail, { row, start, business, client, act: true, onClose: noop, onChanged: noop }), host));
      await settle(6);
    };

    // The new load: its seals are the sender's to write before pickup, and what the driver is told is the sender's to change.
    await open(mine, 'papers');
    expect(run.calls.some((c) => c.method === 'GET' && c.path === `${FREIGHT}/${made.freightId}/seals`)).toBe(true);
    expect(document.body.textContent).toContain(t('business.seals.title'));
    await tap(withText(document.body, 'button', t('business.seals.add')));
    expect(document.getElementById('seal-number')).toBeTruthy();
    const seal = await client.writeSeal(made.freightId, sealBody({ ...EMPTY_SEAL, number: SEAL_NUMBER, sealClass: 'S', loadedOpen: 'practice-photo-1', closedWithSeal: 'practice-photo-2', sealCloseUp: 'practice-photo-3' }));
    expect(seal.error).toBeFalsy();
    expect(seal.data).toMatchObject({ number: SEAL_NUMBER, state: 'on' });
    expect(stepAfter(steps, 3, run.calls)).toBe(4);
    await open(mine, 'papers');
    expect(document.body.textContent).toContain(SEAL_NUMBER);

    await open(mine, 'road');
    await tap(withText(document.body, 'button', t('business.door.change')));
    const text = document.querySelector('textarea.cinput') as HTMLTextAreaElement;
    await act(async () => {
      text.value = 'Ring at the gate';
      text.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap(withText(document.body, 'button', t('business.door.save')));
    await settle();
    expect(stepAfter(steps, 4, run.calls)).toBe(5);
    expect((await rowsOf(client)).find((r) => r.freightId === made.freightId)?.instructions).toMatchObject({ text: 'Ring at the gate' });

    // Not one call went to a server, and the screens met no read the example world could not answer.
    expect(reached).toEqual([]);
    expect(unanswered).toEqual([]);
    await app.stop();
  });

  it('reads the delivered load’s consignment note, where it was kept, and reports a problem with its goods', async () => {
    const { run, reached, unanswered } = round();
    const steps = loadsSteps();
    const app = await runHook(() => useBusinessApp());
    const business = app.current.state.business as BusinessView;
    const client = app.current.actions.businessClient()!;
    const delivered = (await rowsOf(client)).find((r) => r.freightId === DELIVERED)!;
    // Reaching the note needs the first steps done: the list read, a load posted.
    await client.postLoad({ description: 'x', pickupLabel: 'a', pickupLocation: { lat: 0, lng: 0 }, destLabel: 'b', destLocation: { lat: 0, lng: 0 }, weightKg: 5, commitMode: 'negotiate' });

    await act(async () => render(h(LoadDetail, { row: delivered, business, client, act: true, onClose: noop, onChanged: noop }), host));
    await settle(6);
    // Its note is kept: the whole file, the links to it, how long it is kept.
    expect(run.calls.some((c) => c.method === 'GET' && c.path === `/v1/sbg/consignment-notes/${NOTE_ID}`)).toBe(true);
    expect(run.calls.some((c) => c.method === 'GET' && c.path === `/v1/sbg/consignment-notes/${NOTE_ID}/links`)).toBe(true);
    await tap(withText(document.body, 'button', t('business.loads.note')));
    await settle();
    expect(run.calls.some((c) => c.method === 'GET' && c.path === `${FREIGHT}/${DELIVERED}/consignment-note.html`)).toBe(true);
    expect(stepAfter(steps, 2, run.calls)).toBe(3);
    const page = await client.shipping.freightNote(DELIVERED);
    expect(String(page.data)).toContain('<svg');
    expect(String(page.data)).toContain(DELIVERED_CODE);

    // The claim panel offers the report; it is sent through the app's own client, once.
    expect(withText(document.body, 'button', t('business.claim.open'))).toBeTruthy();
    const claim = await client.shipping.openFreightClaim(DELIVERED, { kind: 'damaged', description: 'Two sacks torn' });
    expect(claim.error).toBeFalsy();
    expect(stepAfter(steps, 7, run.calls)).toBe(8);
    const again = await client.shipping.openFreightClaim(DELIVERED, { kind: 'short', description: 'One more' });
    expect(again.error).toMatchObject({ status: 409, detail: t('business.practice.world.claimed') });
    expect((await rowsOf(client)).find((r) => r.freightId === DELIVERED)).toMatchObject({ canClaim: false, claim: { kind: 'damaged' } });

    expect(reached).toEqual([]);
    expect(unanswered).toEqual([]);
    await app.stop();
  });

  it('answers for the goods refused at the door as the screen asks it, and keeps the answer', async () => {
    const { run, reached, unanswered } = round();
    const steps = loadsSteps();
    const app = await runHook(() => useBusinessApp());
    const business = app.current.state.business as BusinessView;
    const client = app.current.actions.businessClient()!;
    const refused = (await rowsOf(client)).find((r) => r.freightId === REFUSED)!;
    await act(async () => render(h(LoadDetail, { row: refused, business, client, act: true, onClose: noop, onChanged: noop }), host));
    await settle(6);
    // What the door said, and what the sender may choose; the three choices are the app’s own words.
    expect(document.body.textContent).toContain(t('business.practice.world.refusedWhy'));
    const back = t('refusal.back', { pickup: t('business.practice.world.from') });
    expect(withText(document.body, 'button', back)).toBeTruthy();
    expect(withText(document.body, 'button', t('refusal.elsewhere'))).toBeTruthy();
    expect(withText(document.body, 'button', t('refusal.giveUp'))).toBeTruthy();
    await tap(withText(document.body, 'button', back));
    await tap(withText(document.body, 'button', t('refusal.backYes')));
    await settle();
    expect(run.calls.some((c) => c.method === 'POST' && c.path === `${FREIGHT}/${REFUSED}/refusal`)).toBe(true);
    expect(stepAfter(steps, 5, run.calls)).toBe(6);
    const rows = await rowsOf(client);
    expect(rows.find((r) => r.freightId === REFUSED)?.refusal?.decision).toMatchObject({ choice: 'back', destLabel: t('business.practice.world.from') });
    // Carried on as a load of its own.
    expect(rows.find((r) => r.returnOf?.freightId === REFUSED)).toMatchObject({ status: 'claimed' });

    expect(reached).toEqual([]);
    expect(unanswered).toEqual([]);
    await app.stop();
  });

  it('refuses in words something the lesson is not about, and the business is as it was', async () => {
    round();
    const app = await runHook(() => useBusinessApp());
    const client = app.current.actions.businessClient()!;
    expect((await client.askForCheck()).error).toMatchObject({ status: 409, detail: t('learn.practice.notPart') });
    expect((await client.shipping.cancelFreight(DELIVERED, 'x')).error).toMatchObject({ status: 409, detail: t('learn.practice.notPart') });
    expect((await rowsOf(client)).find((r) => r.freightId === DELIVERED)).toMatchObject({ status: 'delivered' });
    await app.stop();
  });
});

describe('the words of the round', () => {
  it('every step names the app’s buttons by the app’s own words, in the reader’s language', () => {
    for (const s of loadsSteps()) {
      const said = s.say(t);
      expect(said.length).toBeGreaterThan(20);
      expect(said).not.toMatch(/business\.(practice|post|loads|seals|door|claim|nav)\./);
    }
    const say = (id: string) => loadsSteps().find((s) => s.id === id)!.say(t);
    expect(say('post')).toContain(`“${t('business.loads.newCta')}”`);
    expect(say('post')).toContain(`“${t('business.post.postCta')}”`);
    expect(say('seal')).toContain(`“${t('business.seals.add')}”`);
    expect(say('seal')).toContain(SEAL_NUMBER);
    expect(say('instructions')).toContain(`“${t('business.door.change')}”`);
    expect(say('refused')).toContain(`“${t('refusal.giveUp')}”`);
    expect(say('claim')).toContain(`“${t('business.claim.send')}”`);
  });
});
