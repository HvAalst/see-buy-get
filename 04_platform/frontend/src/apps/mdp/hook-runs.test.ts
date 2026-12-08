// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { errorSentence } from '../../shared/ui/ErrorNote';
import './english';
import { HUB, HUB_ID, hubRecord, later, openHub, runHubApp, settle, standInServer, type Reply } from './hookHarness';

/*
 * 2026-12-05 — THE HUB APP, RUN (the owner: "Improve as recommended", after the weakness that the Hub app was the one counter
 * app whose order and timing were still checked by reading its source). Here its own hook runs with a stand-in server
 * (hookHarness.ts): what it asks when it opens, what it leaves unasked, an older answer that comes after a newer one, and the
 * counter's reads of a badge and of a bag's tag.
 */
type App = Awaited<ReturnType<typeof runHubApp>>;
let app: App | null = null;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(async () => {
  await app?.stop();
  app = null;
});

const parcel = (parcelId: string, more: Record<string, unknown> = {}) => ({ parcelId, atMdpId: HUB_ID, ...more });

describe('the hub kept on the phone, opened', () => {
  it('finds its hub by the account, reads the floor — bags, parcels, what comes in, boxes kept aside — and is ready', async () => {
    const server = standInServer(
      openHub({
        mdps: { data: [hubRecord({ mdpId: 'mdp_other', did: 'did:sbg:mdp:other', name: 'Other Hub' }), hubRecord()] },
        totesAt: { data: [{ toteId: 'tote_1', code: 'BAG-1' }] },
        parcelsAtMdp: { data: [parcel('p_loose'), parcel('p_bagged', { toteId: 'tote_1' }), parcel('p_elsewhere', { atMdpId: 'mdp_other' })] },
      }),
    );
    app = await runHubApp(server);
    expect(app.state.phase).toBe('ready');
    expect(app.state.hub?.mdpId).toBe(HUB_ID);
    expect(server.called('totesAt')).toEqual([[HUB_ID]]);
    expect(server.called('arrivals')).toEqual([[HUB_ID]]);
    expect(server.called('handovers')).toEqual([[HUB_ID]]);
    expect(app.state.totes).toEqual([{ toteId: 'tote_1', code: 'BAG-1' }]);
    // Only the parcels at this hub; the loose ones queued to sort.
    expect(app.state.inbound.map((p) => p.parcelId)).toEqual(['p_loose', 'p_bagged']);
    expect(app.state.queue).toEqual(['p_loose']);
  });

  it('a hub not yet approved asks nothing about what stores bring in: its floor takes nothing in', async () => {
    const server = standInServer(openHub({ mdps: { data: [hubRecord({ vetting: { state: 'pending' } })] } }));
    app = await runHubApp(server);
    expect(app.state.phase).toBe('ready');
    expect(server.called('arrivals')).toEqual([]);
    expect(server.called('totesAt')).toEqual([[HUB_ID]]);
  });

  it('an account no hub carries is said, and the sign-in kept: a data problem, not who they are', async () => {
    const server = standInServer(openHub({ mdps: { data: [hubRecord({ did: 'did:sbg:mdp:other' })] } }));
    app = await runHubApp(server);
    expect(app.state.phase).not.toBe('signin');
    // Said as its own sentence, with a way to try again (2026-12-08): before, the line was "We could not find that. Check the code."
    expect(app.state.error).toMatchObject({ code: 'SAID', detail: t('mdp.toast.hubNotFoundDetail'), retryable: true });
    expect(errorSentence(app.state.error!)).toBe(t('mdp.toast.hubNotFoundDetail'));
    expect(server.called('totesAt')).toEqual([]);
    expect(localStorage.getItem('glos-mdp-did')).toBe(HUB);
  });
});

describe('two reads of the floor, the older answering last', () => {
  it('keeps the newer: the older one is dropped before it asks for anything more', async () => {
    const server = standInServer(openHub());
    app = await runHubApp(server);
    const slow = later<Reply>();
    let asked = 0;
    server.answers.mdps = () => (++asked === 1 ? slow.promise : { data: [hubRecord()] });
    server.answers.totesAt = { data: [{ toteId: 'tote_new', code: 'BAG-NEW' }] };
    server.clear();
    await app.act((a) => {
      void a.refresh();
      return undefined;
    });
    await app.act((a) => a.refresh());
    expect(app.state.totes).toEqual([{ toteId: 'tote_new', code: 'BAG-NEW' }]);
    expect(server.called('totesAt')).toHaveLength(1);
    // The first read's answer comes now, naming the hub as it was: nothing of it lands, nothing more is asked.
    slow.resolve({ data: [hubRecord({ name: 'Juja Hub (old)' })] });
    await settle();
    expect(app.state.hub?.name).toBe('Juja Hub');
    expect(server.called('totesAt')).toHaveLength(1);
    expect(app.state.refreshing).toBe(false);
  });
});

describe('the counter’s reads', () => {
  it('who a badge is: asks the server with the pass as it was scanned, and gives back its answer as it came', async () => {
    const who = { badgeId: 'DRV-7CFC59B2', name: 'Amos Kiprotich', plate: 'KMEA 123B' };
    const server = standInServer(openHub({ readBadge: { data: who } }));
    app = await runHubApp(server);
    server.clear();
    expect(await app.actions.readBadge('DRV-7CFC59B2-482913')).toEqual({ data: who, error: null });
    expect(server.called('readBadge')).toEqual([['DRV-7CFC59B2-482913']]);
    expect(await app.actions.readBadge('')).toBeNull();
    expect(server.called('readBadge')).toHaveLength(1);
  });

  // 2026-12-06 — the number on the driver's card, where no badge photo is shown.
  it('the number on the driver’s card: checked with the pass in the field, the answer as it came, nothing asked without both', async () => {
    const server = standInServer(openHub({ checkBadgeId: { data: { matches: true } } }));
    app = await runHubApp(server);
    server.clear();
    expect(await app.actions.checkBadgeId('DRV-7CFC59B2-482913', 'NP3333333', false)).toEqual({ data: { matches: true }, error: null });
    expect(server.called('checkBadgeId')).toEqual([['DRV-7CFC59B2-482913', 'NP3333333', false]]);
    server.answers.checkBadgeId = { data: { matches: false } };
    expect(await app.actions.checkBadgeId('DRV-7CFC59B2-482913', '123456782', true)).toEqual({ data: { matches: false }, error: null });
    expect(server.called('checkBadgeId')[1]).toEqual(['DRV-7CFC59B2-482913', '123456782', true]);
    expect(await app.actions.checkBadgeId('', 'NP3333333', false)).toBeNull();
    expect(await app.actions.checkBadgeId('DRV-7CFC59B2-482913', '', false)).toBeNull();
    expect(server.called('checkBadgeId')).toHaveLength(2);
  });

  it('a bag’s tag with its typing closed is said as closed; a refusal or no answer is not', async () => {
    const server = standInServer(openHub({ bagSticker: { data: { typingClosed: true } } }));
    app = await runHubApp(server);
    server.clear();
    expect(await app.actions.bagTypingClosed(' BAG-7 ')).toBe(true);
    expect(server.called('bagSticker')).toEqual([['BAG-7']]);
    server.answers.bagSticker = { data: { typingClosed: false } };
    expect(await app.actions.bagTypingClosed('BAG-7')).toBe(false);
    server.answers.bagSticker = { error: { code: 'NETWORK', status: 0, title: 'No signal', detail: 'offline', retryable: true } as unknown as Reply['error'] };
    expect(await app.actions.bagTypingClosed('BAG-7')).toBe(false);
    expect(await app.actions.bagTypingClosed('  ')).toBe(false);
    expect(server.called('bagSticker')).toHaveLength(3);
  });
});
