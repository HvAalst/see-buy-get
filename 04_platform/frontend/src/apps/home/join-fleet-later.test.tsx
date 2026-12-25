// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { EMPTY_JOIN, fleetSignupBody, roleById, stepBlocker, type JoinForm } from './logic';
import { JoinScreen } from './screens/JoinScreen';

/*
 * 2026-12-25 — A SIGN-UP NOBODY GETS STUCK IN (the owner: "I typed 11 for my national id and I was able to move on. Then I got to
 * 4 papers for the fleet sign up and noticed that I wouldn't get much further, so i need a back button. Also a number like that
 * should be rejected."). An ID number no card carries is said where it is typed; a fleet whose papers are not at hand is signed
 * up without them and sends them later; the papers step has its way back; a country list that could not be read is asked for
 * again with one tap; and the address the map's search found is offered for the depot instead of typed twice.
 */
const fleet = roleById('fleet')!;
const FILLED: Partial<JoinForm> = { country: 'KE', displayName: 'Baadaye Haulage', fullName: 'Otieno Baadaye', businessRegistrationNo: 'BR-1', operatorLicence: 'TOL-1', taxId: 'P051', contactEmail: 'office@baadaye.example', phone: '+254712345678' };
const form = (over: Partial<JoinForm> = {}): JoinForm => ({ ...EMPTY_JOIN, ...FILLED, ...over });

describe('an ID number no card or passport carries is said where it is typed', () => {
  const about = (roleId: string, nationalId: string) => stepBlocker(roleById(roleId)!, 'about', form({ nationalId }), t);
  it('a fleet’s owner: too short, a name typed in the wrong box, one character repeated — each stops the step, with the same sentence', () => {
    for (const no of ['11', 'AB-12', 'Otieno Baadaye', '1111111', '0 0 0 0 0 0']) expect([no, about('fleet', no)]).toEqual([no, t('home.block.idNumberUnlikely')]);
    expect(about('fleet', '')).toBe(t('home.block.idNumber'));
    for (const no of ['27781234', 'NP2222222', '12345', 'AB 123 4']) expect([no, about('fleet', no)]).toEqual([no, null]);
    expect(t('home.block.idNumberUnlikely')).toMatch(/at least 5 letters and digits/);
  });
  it('a shop and a driver are asked the same; a hub is asked no ID number at all', () => {
    for (const id of ['pudo', 'driver']) expect([id, about(id, '11')]).toEqual([id, t('home.block.idNumberUnlikely')]);
    expect(about('mdp', '11')).not.toBe(t('home.block.idNumberUnlikely'));
  });
});

describe('what a fleet’s sign-up sends', () => {
  it('its four papers, or none at all when they are sent later — never an empty set of them', () => {
    const f = form({ nationalId: '27781234', papers: { businessRegCertRef: 'm1', operatorLicenceRef: 'm2', ownerIdRef: 'm3', proofOfAddressRef: 'm4' } });
    expect(fleetSignupBody(f).papers).toEqual(f.papers);
    expect(Object.keys(fleetSignupBody(f, { papers: false }))).not.toContain('papers');
    expect(fleetSignupBody(f, { papers: false })).toMatchObject({ companyName: 'Baadaye Haulage', ownerNationalId: '27781234', jurisdiction: 'KE' });
  });
});

describe('the sign-up’s screens', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const show = async (state: Record<string, unknown>, actions: Record<string, unknown> = {}) => {
    const all = { role: fleet, step: 'papers', form: form({ nationalId: '27781234' }), busy: null, countries: [], countriesState: 'ready', issuedCode: null, points: [], person: null, fleetSignups: null, fleetAnother: false, resendFor: null, fleetSignup: null, error: null, ...state };
    await act(async () => render(<JoinScreen state={all as never} actions={{ setForm: vi.fn(), back: vi.fn(), ...actions } as never} />, host));
  };
  const link = (words: string) => (withText(host, 'button', words) ?? null) as HTMLButtonElement | null;

  it('the papers step: “send them later” signs the fleet up without them, once the terms are settled — and Back is on the step itself', async () => {
    const submitFleetLater = vi.fn();
    const back = vi.fn();
    await show({ form: form({ nationalId: '27781234', agreementHere: 'covered' as never }) }, { submitFleetLater, back });
    const later = link(t('home.fleet.papers.later'))!;
    expect(later.disabled).toBe(false);
    expect(host.querySelector('[data-papers-ways]')?.textContent).toContain(t('home.fleet.papers.laterHint'));
    // The step's own button still waits for all four.
    expect((withText(host, 'button', t('home.fleet.papers.send')) as HTMLButtonElement).disabled).toBe(true);
    await tap(later);
    expect(submitFleetLater).toHaveBeenCalledTimes(1);
    await tap(link(t('home.goBack'))!);
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('the papers step: before the terms are settled “send them later” waits too, and says for what', async () => {
    const submitFleetLater = vi.fn();
    await show({ form: form({ nationalId: '27781234', agreementHere: null as never }) }, { submitFleetLater });
    const later = link(t('home.fleet.papers.later'))!;
    expect(later.disabled).toBe(true);
    expect(host.querySelector('[data-papers-ways]')?.textContent).toContain(t('agreement.needed'));
    await tap(later);
    expect(submitFleetLater).not.toHaveBeenCalled();
  });

  it('papers sent for a fleet already signed up: no “later” there — first papers say “Send the papers”, papers sent back say “again”', async () => {
    const kept = { did: 'did:glos:f1', companyName: 'Baadaye Haulage', status: 'DRAFT' };
    await show({ resendFor: 'did:glos:f1', fleetSignups: [kept] });
    expect(link(t('home.fleet.papers.later'))).toBeNull();
    expect(host.querySelector('.scr__title')?.textContent).toBe(t('home.fleet.papers.title'));
    expect(link(t('home.fleet.mine.send'))).not.toBeNull();
    expect(link(t('home.goBack'))).not.toBeNull();
    await show({ resendFor: 'did:glos:f1', fleetSignups: [{ ...kept, refused: { reason: 'The licence is not readable', at: '2026-12-20T10:00:00.000Z' } }] });
    expect(host.querySelector('.scr__title')?.textContent).toBe(t('home.fleet.papers.againTitle'));
    expect(link(t('home.fleet.papers.sendAgain'))).not.toBeNull();
  });

  it('the list of a person’s fleets: one whose papers were never sent offers “Send the papers”, one sent back offers them “again”', async () => {
    const resendPapers = vi.fn();
    await show(
      {
        step: 'about',
        person: { token: 'x' },
        fleetSignups: [
          { did: 'did:glos:f1', companyName: 'Baadaye Haulage', status: 'DRAFT' },
          { did: 'did:glos:f2', companyName: 'Kilima Logistics', status: 'DRAFT', refused: { reason: 'The licence is not readable', at: '2026-12-20T10:00:00.000Z' } },
        ],
      },
      { resendPapers, signUpAnother: vi.fn() },
    );
    const first = link(t('home.fleet.mine.send'))!;
    expect(link(t('home.fleet.mine.sendAgain'))).not.toBeNull();
    expect(host.textContent).toContain(t('home.fleet.status.draft'));
    await tap(first);
    expect(resendPapers).toHaveBeenCalledWith('did:glos:f1');
  });

  it('done: a fleet signed up without papers reads as saved and waiting — never as being checked', async () => {
    await show({ step: 'done', fleetSignup: { did: 'did:glos:f1', companyName: 'Baadaye Haulage', status: 'DRAFT' } }, { restart: vi.fn() });
    expect(host.querySelector('[data-fleet-done]')?.getAttribute('data-fleet-done')).toBe('later');
    expect(host.querySelector('.scr__title')?.textContent).toBe(t('home.fleet.done.laterTitle'));
    expect(host.textContent).toContain(t('home.fleet.done.laterLede', { name: 'Baadaye Haulage' }));
    for (const key of ['home.fleet.done.laterNext1', 'home.fleet.done.laterNext2', 'home.fleet.done.laterNext3'] as const) expect(host.textContent).toContain(t(key));
    expect(host.textContent).not.toContain(t('home.fleet.done.lede', { name: 'Baadaye Haulage' }));
    // With its papers in, it is as it always was.
    await show({ step: 'done', fleetSignup: { did: 'did:glos:f1', companyName: 'Baadaye Haulage', status: 'KYC_PENDING' } }, { restart: vi.fn() });
    expect(host.querySelector('[data-fleet-done]')?.getAttribute('data-fleet-done')).toBe('sent');
    expect(host.querySelector('.scr__title')?.textContent).toBe(t('home.fleet.done.title'));
    // First papers sent later are the sign-up finished, not papers "sent again".
    await show({ step: 'done', resendFor: 'did:glos:f1', fleetSignups: [{ did: 'did:glos:f1', companyName: 'Baadaye Haulage', status: 'DRAFT' }], fleetSignup: { did: 'did:glos:f1', companyName: 'Baadaye Haulage', status: 'KYC_PENDING' } }, { restart: vi.fn() });
    expect(host.querySelector('.scr__title')?.textContent).toBe(t('home.fleet.done.title'));
  });

  it('a country list that could not be read: the note, and one tap that asks again', async () => {
    const loadCountries = vi.fn();
    await show({ role: roleById('pudo'), step: 'phone', form: { ...EMPTY_JOIN }, countriesState: 'error' }, { loadCountries, sendCode: vi.fn() });
    const failed = host.querySelector('[data-countries-failed]')!;
    expect(failed.textContent).toContain(t('home.join.country.unavailable'));
    await tap(withText(failed, 'button', t('common.retry'))!);
    expect(loadCountries).toHaveBeenCalledTimes(1);
  });

  it('the depot: the address the search just found is offered, one tap — never written by itself, and gone once it is the address', async () => {
    const found = { location: { lat: -1.3, lng: 36.85 }, matched: 'Enterprise Road, Nairobi, Kenya', confidence: 'street' };
    vi.stubGlobal('fetch', vi.fn(async (input: unknown) => (String(input).includes('/v1/sbg/geocode') ? new Response(JSON.stringify(found), { status: 200, headers: { 'content-type': 'application/json' } }) : new Promise<Response>(() => undefined))));
    const setForm = vi.fn();
    const where = (landmark: string) => show({ step: 'where', form: form({ nationalId: '27781234', landmark, location: found.location }) }, { setForm });
    await where('');
    expect(host.querySelector('[data-depot-offer]')).toBeNull();
    const input = host.querySelector('#join-where-search') as HTMLInputElement;
    await act(async () => {
      input.value = 'Enterprise Road';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      host.querySelector('form[data-join-search]')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
    const offer = host.querySelector('[data-depot-offer]')!;
    expect(offer.textContent).toBe(t('home.fleet.where.useFound', { where: found.matched }));
    // Offered, not written: the depot field is still as it was.
    expect(setForm.mock.calls.some((c) => 'landmark' in c[0])).toBe(false);
    await tap(offer.querySelector('button')!);
    expect(setForm).toHaveBeenCalledWith({ landmark: found.matched });
    // Once it is the address, nothing is left to offer.
    await where(found.matched);
    expect(host.querySelector('[data-depot-offer]')).toBeNull();
  });
});
