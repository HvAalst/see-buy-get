// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { AddressFields } from '../../shared/account/AddressFields';
import type { AgentCard } from './api';
import { EMPTY_JOIN, ROLES, countriesOf, readDeepLink } from './logic';
import { AgentsScreen } from './screens/AgentsScreen';
import { JoinScreen } from './screens/JoinScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import type { HomeState } from './useHomeApp';

// The list of places comes from the server; here, three of its lines.
vi.mock('../../shared/clearancePlaces', async (own) => {
  const real = await own<typeof import('../../shared/clearancePlaces')>();
  return { ...real, loadPlaces: async () => real.readPlaces(['P|KE|Mombasa|-4.053|39.622|KEMBA', 'A|KE|Moi International Airport|-4.035|39.594|MBA;Mombasa', 'P|KE|Malindi|-3.214|40.123']), loadActivity: async () => new Map([['port-ke-mombasa', { placeId: 'port-ke-mombasa', agents: 1, jobs: 0 }]]) };
});
// 2026-12-28 — the open clearing work, as the server would answer: what each test says is open.
const open = vi.hoisted(() => ({ jobs: [] as unknown[], asked: [] as unknown[] }));
vi.mock('./api', async (own) => ({ ...(await own<typeof import('./api')>()), openClearingJobs: async (at: unknown) => (open.asked.push(at), open.jobs) }));

/*
 * 2026-12-09 (w7-home) — EVERY CHOICE ON THE FRONT DOOR IN THE APP'S OWN SHEET, AND NO COUNTRY TYPED (the owner: "the
 * dropdown selector should open in a slide down sheet. Also the Country should open a selector and not depend on
 * writing"). Tapped through as a finger does it: the control opens the sheet, a row chooses and closes it, a tap beside
 * the sheet closes it with nothing changed — and on the finder, the results follow each choice as it is made.
 */
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  open.jobs = [];
  open.asked = [];
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
});

const body = () => host.ownerDocument.body;
const sheet = () => body().querySelector('[role="dialog"]');
const rows = () => [...body().querySelectorAll('[role="option"]')].map((r) => (r.querySelector('.opthelp__label')?.textContent ?? '').trim());
const away = () => tap(body().querySelector('.sheet__backdrop'));

const AGENTS: AgentCard[] = [
  { entityId: 'a1', handle: 'amani-clearing', name: 'Amani Clearing', country: 'KE', offer: { specialisms: ['vehicles'], places: ['Mombasa'], saidAt: '2026-11-01T00:00:00Z' }, appointed: 4, cleared: 3, thin: false },
  { entityId: 'a2', name: 'Bole Customs', country: 'ET', offer: { specialisms: ['air_freight'], places: ['Addis Ababa'], saidAt: '2026-11-02T00:00:00Z' }, appointed: 0, cleared: 0, thin: true },
];
type Q = HomeState['agentQuery'];
const matching = (q: Partial<Q>) =>
  AGENTS.filter((a) => (!q.specialism || a.offer?.specialisms.includes(q.specialism as never)) && (!q.country || a.country === q.country) && (!q.place || a.offer?.places.some((p) => p.toLowerCase().includes(q.place!.toLowerCase()))));

/** The finder with a state of its own, answering from the two agents above as the server would. */
function Finder({ asked, start }: { asked: Array<Partial<Q>>; start?: Partial<Q> }) {
  const [state, setState] = useState({ agentQuery: { specialism: '', place: '', country: '', ...start }, agents: null, agentsBasis: null, agentsState: 'idle', agentsError: null, agentCountries: null } as unknown as HomeState);
  const actions = {
    findAgentsBy: async (q: Partial<Q>) => {
      asked.push(q);
      // As the hook does: an unfiltered answer also says where agents are registered.
      const everyone = !q.specialism && !q.place && !q.country;
      setState((s) => ({ ...s, agentQuery: { specialism: q.specialism ?? '', place: q.place ?? '', placeId: q.placeId, country: q.country ?? '' }, agents: matching(q), agentsState: 'ready', ...(everyone ? { agentCountries: countriesOf(matching(q)) } : {}) }));
    },
    loadAgentCountries: async () => setState((s) => ({ ...s, agentCountries: ['KE', 'ET'] })),
    go: () => undefined,
    openProfile: async () => undefined,
  };
  return <AgentsScreen state={state} actions={actions as never} />;
}

const shown = () => [...body().querySelectorAll('.agents__card .agents__name')].map((n) => n.textContent);

describe('finding a clearing agent on a phone', () => {
  it('opens on every agent, each a card of its own in alphabetical order, the ordering said', async () => {
    const asked: Array<Partial<Q>> = [];
    await act(async () => render(<Finder asked={asked} />, host));
    await act(async () => undefined);
    expect(asked).toHaveLength(1);
    expect(shown()).toEqual(['Amani Clearing', 'Bole Customs']);
    expect(body().querySelector('ul.bullets')).toBeNull();
    expect(body().textContent).toContain(t('home.agents.basis', { n: 2 }));
    // An empty record says which kind of empty it is; what they say stays beside it.
    expect(body().textContent).toContain(t('home.agents.seenNothing'));
    expect(body().textContent).toContain(t('home.agents.foot'));
    // The screen frame every screen stands in.
    expect(body().querySelector('.scr > h1.scr__title')?.textContent).toBe(t('home.agents.title'));
  });

  it('what needs clearing: a sheet that a tap beside closes with nothing changed, and a row that chooses — the results follow', async () => {
    const asked: Array<Partial<Q>> = [];
    await act(async () => render(<Finder asked={asked} />, host));
    expect(body().querySelector('select')).toBeNull();
    await tap(body().querySelector('#agent-specialism'));
    expect(sheet()).not.toBeNull();
    expect(rows()[0]).toBe(t('home.agents.anything'));
    await away();
    expect(sheet()).toBeNull();
    expect(asked).toHaveLength(1);

    await tap(body().querySelector('#agent-specialism'));
    await tap(withText(body(), '.opthelp__label', t('home.agents.spec.vehicles')));
    expect(sheet()).toBeNull();
    expect(asked[asked.length - 1]).toMatchObject({ specialism: 'vehicles' });
    expect(shown()).toEqual(['Amani Clearing']);
    expect(body().querySelector('#agent-specialism')?.textContent).toContain(t('home.agents.spec.vehicles'));
  });

  it('the country: chosen by name, any country first, then where agents are registered, then every other — searchable, never typed', async () => {
    const asked: Array<Partial<Q>> = [];
    await act(async () => render(<Finder asked={asked} />, host));
    expect(body().querySelector('#agent-country')?.textContent).toContain(t('home.agents.anyCountry'));
    expect(body().querySelector('input#agent-country')).toBeNull();
    await tap(body().querySelector('#agent-country'));
    const list = rows();
    expect(list.slice(0, 3)).toEqual([t('home.agents.anyCountry'), 'Ethiopia', 'Kenya']);
    expect(list.length).toBeGreaterThan(200);
    // Where agents are registered is said in words on the row — never a flag or a colour alone.
    const kenya = withText(body(), '.opthelp__label', 'Kenya')!.closest('[role="option"]')!;
    expect(kenya.textContent).toContain(t('home.agents.registeredHere'));
    // A search at the top of the sheet.
    const search = sheet()!.querySelector('input') as HTMLInputElement;
    await act(async () => {
      search.value = 'Ugan';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(rows()).toEqual(['Uganda']);
    await away();
    expect(sheet()).toBeNull();

    await tap(body().querySelector('#agent-country'));
    await tap(withText(body(), '.opthelp__label', 'Ethiopia'));
    expect(sheet()).toBeNull();
    expect(asked[asked.length - 1]).toMatchObject({ country: 'ET' });
    expect(shown()).toEqual(['Bole Customs']);
  });

  it('the place: a map with a search on it; a line of what is found is the choice, asked by the place’s own number', async () => {
    const asked: Array<Partial<Q>> = [];
    await act(async () => render(<Finder asked={asked} />, host));
    expect(body().querySelector('input#agent-place')).toBeNull();
    expect(body().querySelector('#agent-place')?.textContent).toContain(t('clearplace.any'));
    await tap(body().querySelector('#agent-place'));
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    const search = body().querySelector('#agent-place-search') as HTMLInputElement;
    await act(async () => {
      search.value = 'momb';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap(withText(sheet()!, '.opthelp__label', 'Mombasa'));
    expect(sheet()).toBeNull();
    expect(asked[asked.length - 1]).toMatchObject({ place: 'Mombasa', placeId: 'port-ke-mombasa' });
    expect(body().querySelector('#agent-place')?.textContent).toContain('Mombasa');
    expect(shown()).toEqual(['Amani Clearing']);
    // Any place again, from the same sheet.
    await tap(body().querySelector('#agent-place'));
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    await tap(withText(sheet()!, 'button', t('clearplace.any')));
    expect(asked[asked.length - 1]).toMatchObject({ place: '', placeId: undefined });
    expect(shown()).toEqual(['Amani Clearing', 'Bole Customs']);
  });

  it('where nobody works at the place: said by its name, and who works elsewhere in the country under it, apart', async () => {
    const state = { agentQuery: { specialism: '', place: 'Malindi', placeId: 'port-ke-malindi', country: '' }, agents: [], agentsElsewhere: [AGENTS[0]], agentsBasis: null, agentsState: 'ready', agentsError: null, agentCountries: null } as unknown as HomeState;
    await act(async () => render(<AgentsScreen state={state} actions={{ findAgentsBy: async () => undefined, loadAgentCountries: async () => undefined } as never} />, host));
    expect(body().textContent).toContain(t('home.agents.noneAt', { place: 'Malindi' }));
    expect(body().textContent).toContain(t('home.agents.elsewhere'));
    // And it does not end there: the way to let the agents come stands before the list of those elsewhere.
    const said = body().textContent!;
    expect(said.indexOf(t('home.agents.jobs.askNobody'))).toBeGreaterThan(-1);
    expect(said.indexOf(t('home.agents.jobs.askNobody'))).toBeLessThan(said.indexOf(t('home.agents.elsewhere')));
    expect(body().querySelector('a[href="/business/?go=trade"]')?.textContent).toContain(t('home.agents.jobs.askGo'));
    expect(shown()).toEqual(['Amani Clearing']);
  });

  it('shows a clearing agent the work that is open at the place asked about, and the way to say a fee', async () => {
    const at = { agentQuery: { specialism: '', place: 'Mombasa', placeId: 'port-ke-mombasa', country: 'KE' }, agents: AGENTS, agentsBasis: null, agentsState: 'ready', agentsError: null, agentCountries: null } as unknown as HomeState;
    const actions = { findAgentsBy: async () => undefined, loadAgentCountries: async () => undefined, go: () => undefined, openProfile: async () => undefined } as never;
    open.jobs = Array.from({ length: 7 }, (_, i) => ({ jobId: `j${i}`, place: 'Mombasa', country: 'KE', way: 'import', kinds: i ? [] : ['vehicles'], ...(i ? {} : { wantedBy: '2027-01-05' }) }));
    await act(async () => render(<AgentsScreen state={at} actions={actions} />, host));
    await act(async () => void (await new Promise((r) => setTimeout(r, 5))));
    // The place alone is asked: a border post has two countries.
    expect(open.asked).toEqual([{ placeId: 'port-ke-mombasa', country: '' }]);
    expect(body().textContent).toContain(t('home.agents.jobs.openAt', { n: 7, place: 'Mombasa' }));
    expect(body().querySelectorAll('.agents__work li')).toHaveLength(5);
    expect(body().querySelector('.agents__work li')?.textContent).toContain(t('home.agents.spec.vehicles'));
    expect(body().querySelectorAll('.agents__work li')[1].textContent).toContain(t('home.agents.jobs.ordinary'));
    expect(body().textContent).toContain(t('home.agents.jobs.more', { n: 2 }));
    expect(body().querySelector('a[href="/business/?go=desk"]')?.textContent).toContain(t('home.agents.jobs.agentGo'));
  });

  it('with no work open it says so, and offers a clearing agent to sign up', async () => {
    const at = { agentQuery: { specialism: '', place: '', country: 'ET' }, agents: AGENTS, agentsBasis: null, agentsState: 'ready', agentsError: null, agentCountries: null } as unknown as HomeState;
    const actions = { findAgentsBy: async () => undefined, loadAgentCountries: async () => undefined, go: () => undefined, openProfile: async () => undefined } as never;
    await act(async () => render(<AgentsScreen state={at} actions={actions} />, host));
    await act(async () => void (await new Promise((r) => setTimeout(r, 5))));
    expect(open.asked).toEqual([{ placeId: undefined, country: 'ET' }]);
    expect(body().textContent).toContain(t('home.agents.jobs.none'));
    expect(body().querySelector('a[href="/business/?go=desk"]')?.textContent).toContain(t('home.agents.jobs.agentJoin'));
  });

  it('opened on a country (?go=agents&country=KE) starts there; any other value in the link is ignored', async () => {
    expect(readDeepLink('?go=agents&country=ke')).toEqual({ go: 'agents', country: 'KE' });
    expect(readDeepLink('?go=agents&country=Kenya')).toEqual({ go: 'agents' });
    expect(readDeepLink('?go=agents')).toEqual({ go: 'agents' });
    const asked: Array<Partial<Q>> = [];
    await act(async () => render(<Finder asked={asked} start={{ country: 'KE' }} />, host));
    expect(asked[0]).toMatchObject({ country: 'KE' });
    expect(body().querySelector('#agent-country')?.textContent).toContain('Kenya');
    expect(shown()).toEqual(['Amani Clearing']);
  });
});

describe('signing up: no phone list either', () => {
  const role = (id: string) => ROLES.find((r) => r.id === id)!;

  it('a shop says its phone from a sheet; a tap beside closes it with nothing chosen', async () => {
    const setForm = vi.fn();
    const state = { role: role('pudo'), step: 'about', form: { ...EMPTY_JOIN, country: 'KE' }, busy: null, countries: [], countriesState: 'idle', issuedCode: null, points: [] } as never;
    await act(async () => render(<JoinScreen state={state} actions={{ setForm } as never} />, host));
    expect(body().querySelector('select#shop-android')).toBeNull();
    await tap(body().querySelector('#shop-android'));
    expect(sheet()).not.toBeNull();
    await away();
    expect(sheet()).toBeNull();
    expect(setForm).not.toHaveBeenCalledWith(expect.objectContaining({ androidVersion: expect.anything() }));
    await tap(body().querySelector('#shop-android'));
    await tap(withText(body(), '.opthelp__label', t('home.join.shop.androidVersion', { version: '13' })));
    expect(setForm).toHaveBeenCalledWith({ androidVersion: '13' });
    expect(sheet()).toBeNull();
  });
});

describe('an address: its country from a sheet', () => {
  it('opens, closes on a tap beside it, and chooses', async () => {
    const onChange = vi.fn();
    const countries = async () => ({ data: [{ country: 'KE', name: 'Kenya' }, { country: 'NL', name: 'Netherlands' }], error: null, status: 200 });
    const format = async () => ({ data: { fields: [] }, error: null, status: 200 });
    await act(async () => render(<AddressFields id="a" value={{ country: '' }} onChange={onChange} loadCountries={countries as never} loadFormat={format as never} />, host));
    await act(async () => undefined);
    expect(body().querySelector('select')).toBeNull();
    expect(body().querySelector('#a-country')?.textContent).toContain(t('account.address.chooseCountry'));
    await tap(body().querySelector('#a-country'));
    expect(rows()).toEqual(['Kenya', 'Netherlands']);
    await away();
    expect(sheet()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    await tap(body().querySelector('#a-country'));
    await tap(withText(body(), '.opthelp__label', 'Netherlands'));
    expect(onChange).toHaveBeenCalledWith({ country: 'NL' });
  });
});

describe('the front page on a phone: the tiles', () => {
  it('a tile for the finder or the document check stays in the app; the track tile opens the keyboard on the tracking field', async () => {
    const go = vi.fn();
    await act(async () => render(<WelcomeScreen actions={{ go } as never} />, host));
    await tap(withText(body(), '.fr__tile span', t('front.tile.agents')));
    expect(go).toHaveBeenCalledWith('agents');
    await tap(withText(body(), '.fr__tile span', t('front.tile.verify')));
    expect(go).toHaveBeenCalledWith('verify');
    await tap(withText(body(), '.fr__tile span', t('front.tile.track')));
    expect(document.activeElement?.id).toBe('land-track');
  });
});
