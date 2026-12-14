// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { drain, enqueue, offlineFetch, outboxActor, outboxItems } from '../../shared/outbox';
import { keepMoves, readMoves, readTable } from './keptSort';
import { errorSentence } from '../../shared/ui/ErrorNote';
import './english';
import { HUB, HUB_ID, hubRecord, later, openHub, runHubApp, settle, standInServer, type Reply } from './hookHarness';
import { sortSummary } from './logic';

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
/** The hub's floor as the server answers it (hub plan part 1). */
const floorOf = (over: { queue?: string[]; parcels?: unknown[]; bags?: unknown[] } = {}) => ({ data: { mdpId: HUB_ID, queue: over.queue ?? [], total: over.parcels?.length ?? 0, parcels: over.parcels ?? [], bags: over.bags ?? [] } });

describe('the hub kept on the phone, opened', () => {
  it('finds its hub by the account, reads the floor — bags, parcels, what comes in, boxes kept aside — and is ready', async () => {
    const server = standInServer(
      openHub({
        mdps: { data: [hubRecord({ mdpId: 'mdp_other', did: 'did:sbg:mdp:other', name: 'Other Hub' }), hubRecord()] },
        floor: floorOf({ queue: ['p_loose'], bags: [{ toteId: 'tote_1', code: 'BAG-1' }], parcels: [parcel('p_loose'), parcel('p_bagged', { toteId: 'tote_1' }), parcel('p_elsewhere', { atMdpId: 'mdp_other' })] }),
      }),
    );
    app = await runHubApp(server);
    expect(app.state.phase).toBe('ready');
    expect(app.state.hub?.mdpId).toBe(HUB_ID);
    // 2026-12-08 — the floor in one read (hub plan part 1), where it read the bags and every parcel at a hub on the network.
    expect(server.called('floor')).toEqual([[HUB_ID, { limit: 1000 }]]);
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
    expect(server.called('floor')).toEqual([[HUB_ID, { limit: 1000 }]]);
  });

  it('an account no hub carries is said, and the sign-in kept: a data problem, not who they are', async () => {
    const server = standInServer(openHub({ mdps: { data: [hubRecord({ did: 'did:sbg:mdp:other' })] } }));
    app = await runHubApp(server);
    expect(app.state.phase).not.toBe('signin');
    // Said as its own sentence, with a way to try again (2026-12-08): before, the line was "We could not find that. Check the code."
    expect(app.state.error).toMatchObject({ code: 'SAID', detail: t('mdp.toast.hubNotFoundDetail'), retryable: true });
    expect(errorSentence(app.state.error!)).toBe(t('mdp.toast.hubNotFoundDetail'));
    expect(server.called('floor')).toEqual([]);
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
    server.answers.floor = floorOf({ bags: [{ toteId: 'tote_new', code: 'BAG-NEW' }] });
    server.clear();
    await app.act((a) => {
      void a.refresh();
      return undefined;
    });
    await app.act((a) => a.refresh());
    expect(app.state.totes).toEqual([{ toteId: 'tote_new', code: 'BAG-NEW' }]);
    expect(server.called('floor')).toHaveLength(1);
    // The first read's answer comes now, naming the hub as it was: nothing of it lands, nothing more is asked.
    slow.resolve({ data: [hubRecord({ name: 'Juja Hub (old)' })] });
    await settle();
    expect(app.state.hub?.name).toBe('Juja Hub');
    expect(server.called('floor')).toHaveLength(1);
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

describe('the sort floor (hub plan part 1, 2026-12-08)', () => {
  const bagged = (parcelId: string) => ({ data: { parcelId, nextDestination: { id: 'KE-MSA', label: 'Mombasa' }, toteCode: 'BAG-9', toteId: 'tote_9', fillPct: 20 } });

  it('a scan while the last is still being sent waits its turn, and is sent after it — never refused as busy', async () => {
    const server = standInServer(openHub({ floor: floorOf({ queue: ['P1', 'P2'], parcels: [parcel('P1'), parcel('P2')], bags: [{ toteId: 'tote_9', code: 'BAG-9', parcels: [] }] }) }));
    app = await runHubApp(server);
    const first = later<Reply>();
    let n = 0;
    server.answers.sort = (...args: unknown[]) => (++n === 1 ? first.promise : bagged(String(args[1])));
    server.clear();
    let one: Promise<void> | undefined;
    await app.act((a) => {
      one = a.submitSort('p1');
      void a.submitSort('P2');
      return undefined;
    });
    expect(app.state.sortWaiting).toBe(1);
    expect(app.state.error).toBeNull();
    expect(server.called('sort')).toEqual([[HUB_ID, 'P1']]);
    first.resolve(bagged('P1'));
    await one;
    await settle();
    expect(server.called('sort')).toEqual([[HUB_ID, 'P1'], [HUB_ID, 'P2']]);
    expect(app.state.sortWaiting).toBe(0);
    expect(app.state.busy).toBeNull();
  });

  it('a sort’s answer lands as it is — the bag, the queue a number shorter, the parcel in its bag — with nothing read again at once', async () => {
    const server = standInServer(openHub({ sort: bagged('P1'), floor: floorOf({ queue: ['P1', 'P2'], parcels: [parcel('P1'), parcel('P2')], bags: [{ toteId: 'tote_9', code: 'BAG-9', parcels: [] }] }) }));
    app = await runHubApp(server);
    server.clear();
    await app.act((a) => a.submitSort('P1'));
    expect(app.state.last).toMatchObject({ parcelId: 'P1', toteCode: 'BAG-9' });
    expect(app.state.queue).toEqual(['P2']);
    expect(app.state.inbound.find((p) => p.parcelId === 'P1')?.toteId).toBe('tote_9');
    expect(app.state.totes[0].parcels).toEqual(['P1']);
    // Not the hub list, not the floor, not what comes in: one read of the floor once the scanning pauses.
    expect(server.called('mdps')).toEqual([]);
    expect(server.called('floor')).toEqual([]);
    expect(server.called('arrivals')).toEqual([]);
  });

  it('the bay the hub named for the bag’s next stop comes with the answer, and is said aloud with it', async () => {
    const server = standInServer(openHub({ sort: { data: { ...bagged('P1').data, bay: 'Bay 4' } }, floor: floorOf({ queue: ['P1', 'P2'], parcels: [parcel('P1'), parcel('P2')], bags: [{ toteId: 'tote_9', code: 'BAG-9', parcels: [], bay: 'Bay 4' }] }) }));
    app = await runHubApp(server);
    expect(app.state.totes[0].bay).toBe('Bay 4');
    await app.act((a) => a.submitSort('P1'));
    expect(app.state.last).toMatchObject({ toteCode: 'BAG-9', bay: 'Bay 4' });
    expect(sortSummary(app.state.queue.length, app.state.last, t)).toBe(t('mdp.logic.sortPlaceBay', { id: 'P1', bag: 'BAG-9', bay: 'Bay 4', count: 1 }));
  });

  it('opening the hub’s settings reads nothing of the floor: its cards read what they show themselves', async () => {
    const server = standInServer(openHub());
    app = await runHubApp(server);
    server.clear();
    await app.act((a) => a.go('settings'));
    expect(app.state.screen).toBe('settings');
    expect(server.called('floor')).toEqual([]);
    expect(server.called('mdps')).toEqual([]);
    expect(server.called('arrivals')).toEqual([]);
  });

  it('a step kept on this phone without signal goes under the hub’s own sign-in, named as such', async () => {
    const server = standInServer(openHub());
    app = await runHubApp(server);
    expect(outboxActor()).toEqual({ key: `hub:${HUB}`, name: t('mdp.outbox.owner') });
  });
});

/*
 * 2026-12-08 — SORTING WITH NO SIGNAL (hub plan part 2; the owner, D2: "Yes, thin + standard"): the sort table read and kept as
 * the hub opens; with no signal a scan answered from it and the sort kept to send; the server's later answer a move to make,
 * listed until done; and a bag not loaded while a kept step for this hub still waits.
 */
describe('the hub’s floor with no signal', () => {
  const OFFLINE: Reply = { error: { code: 'NETWORK', status: 0, title: 'No signal', detail: 'offline', retryable: true } as unknown as Reply['error'] };
  const TABLE = {
    mdpId: HUB_ID,
    at: new Date().toISOString(),
    capacity: 10,
    stops: [{ id: 'SHOP-A', label: 'Duka A', kind: 'pudo', bay: 'Bay 4' }],
    bags: [{ code: 'BAG-1', toteId: 't1', to: 'SHOP-A', units: 2 }],
    parcels: [{ parcelId: 'P1', units: 1, to: 'SHOP-A' }],
    coming: [],
  };

  it('reads the sort table as it opens; with no signal answers a scan from it, and keeps the sort to send — the bag, or set aside', async () => {
    const server = standInServer(openHub({ sortTable: { data: TABLE }, floor: floorOf({ queue: ['P1', 'P9'], parcels: [parcel('P1'), parcel('P9')] }) }));
    app = await runHubApp(server);
    expect(server.called('sortTable')).toEqual([[HUB_ID]]);
    expect(app.state.tableAt).toBe(TABLE.at);
    server.answers.sort = (_id: string, _parcel: string, kept?: { bag?: string }) => (kept ? { status: 202, data: { queued: true } } : OFFLINE);
    server.clear();
    await app.act((a) => a.submitSort('P1'));
    expect(server.called('sort')).toEqual([[HUB_ID, 'P1'], [HUB_ID, 'P1', { bag: 'BAG-1' }]]);
    expect(app.state.last).toMatchObject({ parcelId: 'P1', toteCode: 'BAG-1', bay: 'Bay 4', kept: true });
    expect(app.state.queue).toEqual(['P9']);
    expect(app.state.error).toBeNull();
    // One the table does not have: set aside, kept with no bag, said aloud as set aside.
    await app.act((a) => a.submitSort('P9'));
    expect(server.called('sort').slice(-1)).toEqual([[HUB_ID, 'P9', {}]]);
    expect(app.state.last).toMatchObject({ parcelId: 'P9', aside: true, kept: true });
    expect(sortSummary(app.state.queue.length, app.state.last, t)).toBe(t('mdp.kept.sayAside', { id: 'P9', count: 0 }));
    // Kept on the phone: the next scan counts P1 in its bag.
    expect(readTable(HUB_ID)?.bags[0].units).toBe(3);
  });

  it('at a sort centre’s desk a scan with no signal waits for signal: refused as any, never kept (hub plan part 8, D2)', async () => {
    const server = standInServer(openHub({ sortTable: { data: TABLE }, floor: floorOf({ queue: ['P1'], parcels: [parcel('P1')] }) }));
    app = await runHubApp(server);
    server.answers.sort = (_id: string, _parcel: string, kept?: { bag?: string }) => (kept ? { status: 202, data: { queued: true } } : OFFLINE);
    await app.act((a) => a.sortWaitsForSignal(true));
    server.clear();
    await app.act((a) => a.submitSort('P1'));
    expect(server.called('sort')).toEqual([[HUB_ID, 'P1']]);
    expect(app.state.last).toBeNull();
    expect(app.state.queue).toEqual(['P1']);
    expect(app.state.error?.code).toBe('NETWORK');
    // Off the desk — a phone, or a desk below a sort centre — it is kept as before.
    await app.act((a) => a.sortWaitsForSignal(false));
    await app.act((a) => a.submitSort('P1'));
    expect(server.called('sort').slice(-1)).toEqual([[HUB_ID, 'P1', { bag: 'BAG-1' }]]);
    expect(app.state.last).toMatchObject({ parcelId: 'P1', toteCode: 'BAG-1', kept: true });
  });

  it('…and there a bag’s tag scanned for its parcel with no signal waits too: never kept, the parcel still asks for its bag', async () => {
    const server = standInServer(openHub({ sortTable: { data: TABLE }, floor: floorOf({ queue: ['P1'], parcels: [parcel('P1')] }) }));
    app = await runHubApp(server);
    server.answers.sort = (_id: string, _parcel: string, kept?: { bag?: string }, tote?: string) =>
      kept ? { status: 202, data: { queued: true } } : tote ? OFFLINE : { data: { parcelId: 'P1', confirm: true, toteCode: 'BAG-1', toteId: 't1', fillPct: 10 } };
    await app.act((a) => a.sortWaitsForSignal(true));
    await app.act((a) => a.submitSort('P1'));
    expect(app.state.putAsk).toMatchObject({ parcelId: 'P1', toteCode: 'BAG-1' });
    server.clear();
    await app.act((a) => a.submitSort('BAG-1'));
    expect(server.called('sort')).toEqual([[HUB_ID, 'P1', undefined, 'BAG-1']]);
    expect(app.state.putAsk).toMatchObject({ parcelId: 'P1', toteCode: 'BAG-1' });
    expect(app.state.queue).toEqual(['P1']);
    expect(app.state.error?.code).toBe('NETWORK');
  });

  it('2026-12-09 — …and there a bag taken in with no signal waits too: the phone does not keep it, and says so (the owner’s answer H2)', async () => {
    const server = standInServer(openHub({ sortTable: { data: TABLE } }));
    app = await runHubApp(server);
    server.answers.dropBag = () => OFFLINE;
    // The phone's own fetch with no signal, as the outbox wraps it: what it does with this hub's bag received.
    const noSignal = offlineFetch((async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch, () => 'https://api.test');
    const takeIn = () => noSignal(`https://api.test/v1/sbg/mdps/${HUB_ID}/drop-bag`, { method: 'POST', body: JSON.stringify({ toteCode: 'BAG-IN' }) });

    await app.act((a) => a.sortWaitsForSignal(true));
    await expect(takeIn()).rejects.toThrow('Failed to fetch');
    expect(outboxItems()).toHaveLength(0);
    await app.act((a) => a.setForm({ dropCode: 'BAG-IN' }));
    await app.act((a) => a.submitDrop({ photoRef: 'ph_1', asClosed: true }));
    expect(app.state.toasts.map((x) => x.title)).toContain(t('mdp.desk.takeInWaits'));
    expect(app.state.stale).toBe(true);

    // Off the desk — a phone, or a desk below a sort centre — the bag is kept to send, as before.
    await app.act((a) => a.sortWaitsForSignal(false));
    expect((await takeIn()).status).toBe(202);
    expect(outboxItems()).toHaveLength(1);
  });

  it('turns the server’s answer to a kept sort into a move to make, kept until done', async () => {
    const server = standInServer(openHub({ sortTable: { data: TABLE } }));
    app = await runHubApp(server);
    enqueue({ id: 'ob_1', key: 'k1', method: 'POST', path: `/v1/sbg/mdps/${HUB_ID}/sort`, body: { parcelId: 'P1', kept: { bag: 'BAG-1' } }, label: 'Parcel sorted', at: new Date().toISOString() });
    const answer = { parcelId: 'P1', toteCode: 'BAG-3', toteId: 't3', fillPct: 10, moveFrom: 'BAG-1', nextDestination: { type: 'pudo', id: 'SHOP-A', label: 'Duka A', zone: '' } };
    await app.act(() => drain({ baseUrl: 'https://api.example', token: async () => 'tok', fetch: (async () => new Response(JSON.stringify(answer), { status: 200 })) as unknown as typeof fetch }));
    expect(app.state.moves).toEqual([expect.objectContaining({ kind: 'move', parcelId: 'P1', from: 'BAG-1', to: 'BAG-3' })]);
    expect(readMoves(HUB_ID)).toHaveLength(1);
    await app.act((a) => a.moveDone(app!.state.moves[0].id));
    expect(app.state.moves).toEqual([]);
    expect(readMoves(HUB_ID)).toEqual([]);
  });

  it('does not load a bag while a sort kept on this phone still waits to be sent', async () => {
    const server = standInServer(openHub({ sortTable: { data: TABLE } }));
    app = await runHubApp(server);
    enqueue({ id: 'ob_2', key: 'k2', method: 'POST', path: `/v1/sbg/mdps/${HUB_ID}/sort`, body: { parcelId: 'P1', kept: { bag: 'BAG-1' } }, label: 'Parcel sorted', at: new Date().toISOString() });
    await app.act((a) => a.setForm({ loadCode: 'BAG-1', badge: 'BDG-7' }));
    server.clear();
    await app.act((a) => a.submitLoad());
    expect(server.called('loadBag')).toEqual([]);
    expect(app.state.toasts.map((x) => x.title)).toContain(t('mdp.kept.loadFirst'));
  });

  it('shows the hub’s moves as the server lists them — one made on another phone, one done there gone — and says each done there', async () => {
    keepMoves(HUB_ID, [{ id: 'mv_doneelsewhere', kind: 'put', parcelId: 'P2', to: 'BAG-1' }]);
    const server = standInServer(openHub({ sortTable: { data: TABLE }, moves: { data: { mdpId: HUB_ID, items: [{ moveId: 'mv_other', kind: 'move', parcelId: 'P1', from: 'BAG-1', to: 'BAG-3', at: '2026-12-08T10:00:00Z' }, { moveId: 'mv_odd', kind: 'teleport' }] } } }));
    app = await runHubApp(server);
    expect(server.called('moves')).toEqual([[HUB_ID]]);
    expect(app.state.moves).toEqual([{ id: 'mv_other', kind: 'move', parcelId: 'P1', from: 'BAG-1', to: 'BAG-3' }]);
    expect(readMoves(HUB_ID).map((m) => m.id)).toEqual(['mv_other']);
    await app.act((a) => a.moveDone('mv_other'));
    expect(server.called('moveDone')).toEqual([[HUB_ID, 'mv_other']]);
    expect(app.state.moves).toEqual([]);
    // A move an older app made up on the phone is the phone's alone: never sent.
    await app.act((a) => a.moveDone('move:P9:BAG-1'));
    expect(server.called('moveDone')).toHaveLength(1);
  });

  it('keeps the phone’s own moves where the server’s list could not be read', async () => {
    keepMoves(HUB_ID, [{ id: 'mv_mine', kind: 'put', parcelId: 'P2', to: 'BAG-1' }]);
    const server = standInServer(openHub({ moves: OFFLINE }));
    app = await runHubApp(server);
    expect(app.state.moves.map((m) => m.id)).toEqual(['mv_mine']);
  });

  it('does not load a bag a move is still owed into or out of; once done, it loads', async () => {
    const server = standInServer(openHub({ sortTable: { data: TABLE }, moves: { data: { mdpId: HUB_ID, items: [{ moveId: 'mv_p1', kind: 'move', parcelId: 'P1', from: 'BAG-1', to: 'BAG-3', at: '2026-12-08T10:00:00Z' }] } } }));
    app = await runHubApp(server);
    expect(app.state.moves).toHaveLength(1);
    for (const code of ['bag-3', 'BAG-1']) {
      await app.act((a) => a.setForm({ loadCode: code, badge: 'BDG-7' }));
      server.clear();
      await app.act((a) => a.submitLoad());
      expect(server.called('loadBag')).toEqual([]);
      expect(app.state.toasts.map((x) => x.title)).toContain(t('mdp.kept.loadMoves', { code }));
    }
    await app.act((a) => a.moveDone('mv_p1'));
    await app.act((a) => a.setForm({ loadCode: 'BAG-3', badge: 'BDG-7' }));
    server.clear();
    await app.act((a) => a.submitLoad());
    expect(server.called('loadBag').length).toBe(1);
  });
});

/*
 * 2026-12-08 — LOADING A VEHICLE (hub plan part 5): the driver's badge scanned once and kept; each bag's tag scanned is loaded at
 * once by the same load, and listed; one not closed is picked to be closed first, never sent; Finish sends the list's bags and
 * lets the badge go.
 */
describe('loading a vehicle by one badge, bag after bag', () => {
  const bag = (code: string, more: Record<string, unknown> = {}) => ({ toteId: `t_${code}`, code, status: 'available', parcels: [`${code}-P1`], destinationLabel: 'Nakuru', closedWith: 'photo', ...more });
  const floor = floorOf({ bags: [bag('BAG-1'), bag('BAG-2'), bag('BAG-3', { closedWith: undefined, status: 'filling' })] });
  const loaded = (code: string) => ({ data: { tote: { code, destinationLabel: 'Nakuru' }, moved: [`${code}-P1`] } });

  it('keeps the badge and the screen, loads each closed bag scanned at once, and lists it', async () => {
    const server = standInServer(openHub({ floor, loadBag: loaded('BAG-1') }));
    app = await runHubApp(server);
    await app.act((a) => a.go('load'));
    await app.act((a) => a.setForm({ badge: 'BDG-7' }));
    server.clear();
    await app.act((a) => a.loadScanned('bag-1'));
    expect(server.called('loadBag')).toEqual([['BAG-1', 'BDG-7']]);
    expect(app.state.screen).toBe('load');
    expect(app.state.form.badge).toBe('BDG-7');
    expect(app.state.loaded).toEqual([{ code: 'BAG-1', dest: 'Nakuru', parcels: 1 }]);
    // The next bag onto the same badge; the same bag twice is listed once.
    await app.act((a) => a.loadScanned('BAG-2'));
    await app.act((a) => a.loadScanned('BAG-1'));
    expect(server.called('loadBag').map((c) => c[1])).toEqual(['BDG-7', 'BDG-7', 'BDG-7']);
    expect(app.state.loaded.map((b) => b.code)).toEqual(['BAG-2', 'BAG-1']);
  });

  it('picks a bag still to close, and one not on this floor is said — neither sent', async () => {
    const server = standInServer(openHub({ floor }));
    app = await runHubApp(server);
    await app.act((a) => a.setForm({ badge: 'BDG-7' }));
    server.clear();
    await app.act((a) => a.loadScanned('BAG-3'));
    expect(app.state.form.loadCode).toBe('BAG-3');
    await app.act((a) => a.loadScanned('BAG-404'));
    expect(server.called('loadBag')).toEqual([]);
    expect(app.state.toasts.map((x) => x.title)).toContain(t('mdp.load.notHere', { code: 'BAG-404' }));
    expect(app.state.loaded).toEqual([]);
  });

  it('finishes with the bags loaded: the list kept and shown, the badge let go', async () => {
    const list = { loadOutId: 'lo_1', mdpId: HUB_ID, hubName: 'Juja Hub', driverDid: 'did:driver:juma', bags: [], parcels: 2, at: '2026-12-08T10:00:00Z', by: 'Juja Hub' };
    const server = standInServer(openHub({ floor, loadBag: loaded('BAG-1'), finishLoadOut: { data: list } }));
    app = await runHubApp(server);
    await app.act((a) => a.setForm({ badge: 'BDG-7' }));
    await app.act((a) => a.loadScanned('BAG-1'));
    await app.act((a) => a.otherDriver());
    // A bag is on the vehicle: the badge stays until its list is finished.
    expect(app.state.form.badge).toBe('BDG-7');
    await app.act((a) => a.finishLoadOut());
    expect(server.called('finishLoadOut')).toEqual([[HUB_ID, ['BAG-1']]]);
    expect(app.state.loadOut).toEqual(list);
    expect(app.state.loaded).toEqual([]);
    expect(app.state.form.badge).toBe('');
    await app.act((a) => a.closeLoadOut());
    expect(app.state.loadOut).toBeNull();
  });

  it('goes on with a vehicle whose list the server kept unfinished — only on a phone loading nothing — and finishes it (part 6, a part 5 follow-up)', async () => {
    const list = { loadOutId: 'lo_2', mdpId: HUB_ID, hubName: 'Juja Hub', driverDid: 'did:driver:juma', bags: [], parcels: 3, at: '2026-12-08T10:00:00Z', by: 'Juja Hub' };
    const server = standInServer(openHub({ floor, loadBag: loaded('BAG-1'), finishLoadOut: { data: list } }));
    app = await runHubApp(server);
    await app.act((a) => a.setForm({ badge: 'BDG-7' }));
    await app.act((a) => a.resumeLoad([{ code: 'BAG-8', to: 'Nakuru', parcels: 2 }, { code: 'BAG-9', parcels: 1 }]));
    expect(app.state.loaded).toEqual([{ code: 'BAG-8', dest: 'Nakuru', parcels: 2 }, { code: 'BAG-9', parcels: 1 }]);
    // The badge is let go: the driver's badge is scanned again to load more onto that vehicle.
    expect(app.state.form.badge).toBe('');
    // A phone loading a vehicle of its own keeps its own list.
    await app.act((a) => a.resumeLoad([{ code: 'BAG-5', parcels: 4 }]));
    expect(app.state.loaded.map((b) => b.code)).toEqual(['BAG-8', 'BAG-9']);
    await app.act((a) => a.finishLoadOut());
    expect(server.called('finishLoadOut')).toEqual([[HUB_ID, ['BAG-8', 'BAG-9']]]);
  });
});

// 2026-12-14 (found writing the lesson on a hub's fees): a sort fee within the ceiling is the hub's at once even when its
// pass-on fee waits for staff, and the app said only "Sent for approval".
describe('a hub sets its fees', () => {
  const lastToast = () => app!.state.toasts[app!.state.toasts.length - 1];
  it('says what it charges now, what waits for staff, or both', async () => {
    const server = standInServer(openHub());
    app = await runHubApp(server);
    server.answers.setPrice = { data: hubRecord({ pricePerParcel: 40 }) };
    await app.act((a) => a.setPrice(40, 30));
    expect(lastToast()).toMatchObject({ title: t('mdp.toast.feeUpdatedTitle') });
    expect(lastToast()?.detail).not.toContain(t('mdp.toast.feeAskedDetail'));

    server.answers.setPrice = { data: hubRecord({ pricePerParcel: 40, feeAsked: { passOnFee: 90, at: '2026-12-14T10:00:00.000Z' } }) };
    await app.act((a) => a.setPrice(40, 90));
    expect(lastToast()).toMatchObject({ title: t('mdp.toast.feeUpdatedTitle'), tone: 'info' });
    expect(lastToast()?.detail).toContain('40');
    expect(lastToast()?.detail).not.toBe(t('mdp.toast.feeAskedDetail'));

    server.answers.setPrice = { data: hubRecord({ feeAsked: { pricePerParcel: 90, at: '2026-12-14T10:00:00.000Z' } }) };
    await app.act((a) => a.setPrice(90));
    expect(lastToast()).toMatchObject({ title: t('mdp.toast.feeAskedTitle'), detail: t('mdp.toast.feeAskedDetail') });
  });
});
