// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { later, runHomeApp, settle, standInFetch, type FetchReply } from './hookHarness';

/*
 * 2026-12-10 — THE FRONT DOOR'S HOOK, RUN (the coordinator, after the clearing-agent finder began to search as each choice is made):
 * with a stand-in server (hookHarness.ts), an older answer that arrives after a newer one never overwrites it — not with its list,
 * not with its refusal — and where agents are registered is read once.
 */
type App = Awaited<ReturnType<typeof runHomeApp>>;
let app: App | null = null;

const agent = (name: string, country: string) => ({ entityId: `ent_${name}`, name, country, appointed: 0, cleared: 0, thin: true });
const found = (...items: ReturnType<typeof agent>[]): FetchReply => ({ body: { items, total: items.length, basis: 'seen' } });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(async () => {
  await app?.stop();
  app = null;
  vi.unstubAllGlobals();
});

describe('the clearing-agent finder, searching as each choice is made', () => {
  it('an older answer that comes after a newer one is let go: the newer list, and the newer question, stay', async () => {
    const slow = later<FetchReply>();
    const server = standInFetch([['/agents/find', slow.promise], ['/agents/find', found(agent('Kampala Clearing', 'UG'))]]);
    vi.stubGlobal('fetch', server.fetch);
    app = await runHomeApp();
    // Kenya first — its answer is slow — then Uganda, answered at once. Neither is waited on: a visitor does not wait to choose again.
    await app.act((a) => void a.findAgentsBy({ country: 'KE' }));
    expect(app.state.agentsState).toBe('loading');
    await app.act((a) => void a.findAgentsBy({ country: 'UG' }));
    expect(server.asked('/agents/find')).toEqual([{ country: 'KE' }, { country: 'UG' }]);
    expect([app.state.agentsState, app.state.agents?.map((x) => x.name), app.state.agentQuery.country]).toEqual(['ready', ['Kampala Clearing'], 'UG']);
    // Kenya's answer comes now: it is let go.
    slow.resolve(found(agent('Mombasa Clearing', 'KE')));
    await settle();
    expect([app.state.agentsState, app.state.agents?.map((x) => x.name), app.state.agentQuery.country]).toEqual(['ready', ['Kampala Clearing'], 'UG']);
  });

  it('a late refusal of an older question says nothing over the newer answer', async () => {
    const slow = later<FetchReply>();
    const server = standInFetch([['/agents/find', slow.promise], ['/agents/find', found(agent('Kampala Clearing', 'UG'))]]);
    vi.stubGlobal('fetch', server.fetch);
    app = await runHomeApp();
    await app.act((a) => void a.findAgentsBy({ specialism: 'vehicles' }));
    await app.act((a) => void a.findAgentsBy({ specialism: 'vehicles', country: 'UG' }));
    slow.resolve({ status: 503, body: { code: 'UNAVAILABLE', title: 'UNAVAILABLE', detail: 'Try again shortly' } });
    await settle();
    expect([app.state.agentsState, app.state.agentsError, app.state.agents?.map((x) => x.name)]).toEqual(['ready', null, ['Kampala Clearing']]);
  });

  it('the newest question refused is said; an unfiltered answer fills where agents are registered, read once', async () => {
    const server = standInFetch([
      ['/agents/find', found(agent('Kampala Clearing', 'UG'), agent('Mombasa Clearing', 'KE'), agent('Mombasa Two', 'ke'))],
      ['/agents/find', { status: 503, body: { code: 'UNAVAILABLE', title: 'UNAVAILABLE', detail: 'Try again shortly' } }],
    ]);
    vi.stubGlobal('fetch', server.fetch);
    app = await runHomeApp();
    await app.act((a) => a.loadAgentCountries());
    expect(app.state.agentCountries).toEqual(['UG', 'KE']);
    // Read once: asked again, nothing goes to the server.
    await app.act((a) => a.loadAgentCountries());
    expect(server.asked('/agents/find')).toEqual([{}]);
    await app.act((a) => a.findAgentsBy({ country: 'NL' }));
    expect(app.state.agentsState).toBe('error');
    expect(app.state.agentsError).toBeTruthy();
    // A filtered question never changes where agents are registered.
    expect(app.state.agentCountries).toEqual(['UG', 'KE']);
  });
});
