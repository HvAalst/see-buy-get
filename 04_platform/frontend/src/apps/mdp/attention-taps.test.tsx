// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { AttentionHomeCard, AttentionScreen, type AttentionActions } from './screens/AttentionScreen';
import { LoadOutsCard, unfinishedLoads, type HubLoadingView } from './screens/LoadOutSheet';
import type { HubAttentionRow, HubAttentionView } from './attention';

/*
 * 2026-12-08 — NEEDS ATTENTION, TAPPED THROUGH (hub plan part 6). Home says how many things wait and opens the list in one tap; a
 * small hub sees nothing new; each row's button does its act — a move said done, a label printed, a short parcel seen to, a
 * parcel opened in Sort, a bag picked in Bags — and a held bag or parcel has no button at all (operations release it), nor a bag
 * waiting for room. And the Load screen offers a vehicle whose list the server kept unfinished, to go on with on this phone.
 */
const SINCE = '2026-12-08T06:00:00.000Z';
const ROWS: HubAttentionRow[] = [
  { kind: 'held', act: 'apart', bag: 'BAG-H', since: SINCE, held: { since: SINCE, finding: 'seal_broken', stage: 'hub', exceptionId: 'ex_1', where: 'at Juja Hub' } },
  { kind: 'move', act: 'done', parcelId: 'P-MOVE', since: SINCE, move: { moveId: 'mv_1', kind: 'move', parcelId: 'P-MOVE', from: 'BAG-A', to: 'BAG-B', at: SINCE } },
  { kind: 'relabel', act: 'print', parcelId: 'P-NEW', oldId: 'P-OLD', since: SINCE },
  { kind: 'short', act: 'seen', parcelId: 'P-SHORT', bag: 'BAG-IN', checkInId: 'ci_1', fromPlace: 'Nakuru Shop', since: SINCE },
  { kind: 'late', act: 'sort', parcelId: 'P-LATE', since: SINCE },
  { kind: 'driver', act: 'load', bag: 'BAG-D', to: 'Eldoret', since: SINCE },
  { kind: 'room', act: 'wait', bag: 'BAG-R', to: 'Kisumu Hub', since: SINCE },
];
const VIEW: HubAttentionView = { mdpId: 'MDP-1', level: 'sort_centre', on: true, count: ROWS.length, items: ROWS };

function standIn(view: unknown, after?: unknown) {
  const sent: Array<{ method: string; path: string; body?: unknown }> = [];
  const ok = (data: unknown) => ({ data, error: undefined, response: new Response(null, { status: 200 }) });
  const client = {
    GET: async (path: string) => (sent.push({ method: 'GET', path }), ok(view)),
    POST: async (path: string, init: { body?: unknown }) => (sent.push({ method: 'POST', path, body: init?.body }), ok(after ?? view)),
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, sent };
}

function acts() {
  const did: unknown[][] = [];
  const actions: AttentionActions = {
    moveDone: (id: string) => void did.push(['moveDone', id]),
    printNewLabel: async (id: string) => void did.push(['printNewLabel', id]),
    pickSortId: (id: string) => void did.push(['pickSortId', id]),
    pickLoadCode: (code: string) => void did.push(['pickLoadCode', code]),
    go: (screen) => void did.push(['go', screen]),
  };
  return { actions, did };
}

const settle = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });

/** The row on the page that names this parcel or bag. */
const rowOf = (host: HTMLElement, id: string) => [...host.querySelectorAll('li.moves__row')].find((li) => (li.textContent ?? '').includes(id)) as HTMLElement | undefined;

describe('needs attention at the hub (part 6)', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('on Home: how many wait, and the list one tap away', async () => {
    const went: string[] = [];
    const { sbg, sent } = standIn(VIEW);
    await act(async () => render(<AttentionHomeCard sbg={sbg} mdpId="MDP-1" go={(s) => went.push(s)} />, host));
    await settle();
    expect(sent[0]).toEqual({ method: 'GET', path: '/v1/sbg/mdps/{id}/attention' });
    expect(host.textContent).toContain(t('mdp.attention.homeTitle', { count: 7 }));
    await tap(withText(host, 'button', t('mdp.attention.open')));
    expect(went).toEqual(['attention']);
  });

  it('on Home: nothing waiting is said, with no button; a small hub sees nothing at all', async () => {
    const { sbg } = standIn({ ...VIEW, count: 0, items: [] });
    await act(async () => render(<AttentionHomeCard sbg={sbg} mdpId="MDP-1" go={() => undefined} />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.attention.none'));
    expect(host.querySelector('button')).toBeNull();

    await act(async () => render(null, host));
    const thin = standIn({ mdpId: 'MDP-1', level: 'thin', on: false, count: 0, items: [] });
    await act(async () => render(<AttentionHomeCard sbg={thin.sbg} mdpId="MDP-1" go={() => undefined} />, host));
    await settle();
    expect(host.innerHTML).toBe('');
  });

  it('each row says what, since when and what clears it; a held bag and a bag waiting for room have no button', async () => {
    const { sbg } = standIn(VIEW);
    const { actions } = acts();
    await act(async () => render(<AttentionScreen sbg={sbg} mdpId="MDP-1" actions={actions} />, host));
    await settle();
    expect(host.querySelectorAll('li.moves__row')).toHaveLength(7);
    const held = rowOf(host, 'BAG-H')!;
    expect(held.textContent).toContain(t('mdp.attention.heldBag', { bag: 'BAG-H' }));
    expect(held.textContent).toContain(t('mdp.attention.heldAct'));
    expect(held.querySelector('button')).toBeNull();
    expect(rowOf(host, 'BAG-R')!.querySelector('button')).toBeNull();
    expect(rowOf(host, 'BAG-R')!.textContent).toContain(t('mdp.attention.roomAct'));
    expect(rowOf(host, 'P-SHORT')!.textContent).toContain(t('mdp.attention.closedAt', { place: 'Nakuru Shop' }));
    expect(rowOf(host, 'P-MOVE')!.textContent).toContain(t('mdp.kept.move', { parcel: 'P-MOVE', from: 'BAG-A', to: 'BAG-B' }));
  });

  it('each button does its act: a move done, a label printed, a parcel opened in Sort, a bag picked in Bags', async () => {
    const { sbg } = standIn(VIEW);
    const { actions, did } = acts();
    await act(async () => render(<AttentionScreen sbg={sbg} mdpId="MDP-1" actions={actions} />, host));
    await settle();
    await tap(withText(rowOf(host, 'P-MOVE')!, 'button', t('mdp.kept.done')));
    // Said done, the move is off the list at once.
    expect(rowOf(host, 'P-MOVE')).toBeUndefined();
    await tap(withText(rowOf(host, 'P-NEW')!, 'button', t('mdp.relabel.print')));
    await tap(withText(rowOf(host, 'P-LATE')!, 'button', t('mdp.attention.sortIt')));
    await tap(withText(rowOf(host, 'BAG-D')!, 'button', t('mdp.attention.toBags')));
    expect(did).toEqual([
      ['moveDone', 'mv_1'],
      ['printNewLabel', 'P-NEW'],
      ['pickSortId', 'P-LATE'],
      ['go', 'sort'],
      ['pickLoadCode', 'BAG-D'],
      ['go', 'load'],
    ]);
  });

  it('a short parcel seen to is sent with its check-in, and the list is the one the server sends back', async () => {
    const after: HubAttentionView = { ...VIEW, count: 6, items: ROWS.filter((r) => r.kind !== 'short') };
    const { sbg, sent } = standIn(VIEW, after);
    await act(async () => render(<AttentionScreen sbg={sbg} mdpId="MDP-1" actions={acts().actions} />, host));
    await settle();
    await tap(withText(rowOf(host, 'P-SHORT')!, 'button', t('mdp.attention.seen')));
    expect(sent[sent.length - 1]).toEqual({ method: 'POST', path: '/v1/sbg/mdps/{id}/attention/seen', body: { checkInId: 'ci_1', parcelId: 'P-SHORT' } });
    expect(rowOf(host, 'P-SHORT')).toBeUndefined();
    expect(host.querySelectorAll('li.moves__row')).toHaveLength(6);
  });

  // 2026-12-09 — the owner's answer H5: a return load's parcel and a parcel for abroad.
  it('a return load a driver has taken and a parcel for abroad open Sort; a load no driver has taken yet says who acts, with no button', async () => {
    const more: HubAttentionRow[] = [
      { kind: 'handover', act: 'wait', parcelId: 'P-BACK-WAIT', load: 'LD-W', since: SINCE },
      { kind: 'handover', act: 'hand', parcelId: 'P-BACK-TAKEN', load: 'LD-T', since: SINCE },
      { kind: 'abroad', act: 'carrier', parcelId: 'P-ABROAD', to: 'NL', carrier: 'Kilima Freight', since: SINCE },
    ];
    const { sbg } = standIn({ ...VIEW, count: more.length, items: more });
    const { actions, did } = acts();
    await act(async () => render(<AttentionScreen sbg={sbg} mdpId="MDP-1" actions={actions} />, host));
    await settle();
    const waiting = rowOf(host, 'P-BACK-WAIT')!;
    expect(waiting.textContent).toContain(t('mdp.attention.handover', { parcel: 'P-BACK-WAIT', load: 'LD-W' }));
    expect(waiting.textContent).toContain(t('mdp.attention.handoverWait', { load: 'LD-W' }));
    expect(waiting.querySelector('button')).toBeNull();
    const taken = rowOf(host, 'P-BACK-TAKEN')!;
    expect(taken.textContent).toContain(t('mdp.attention.handoverHand'));
    const abroad = rowOf(host, 'P-ABROAD')!;
    // The country said by name, from its code — never the bare code.
    expect(abroad.textContent).toContain(t('mdp.attention.abroad', { parcel: 'P-ABROAD', country: 'Netherlands', carrier: 'Kilima Freight' }));
    expect(abroad.textContent).toContain(t('mdp.attention.abroadAct'));
    await tap(withText(taken, 'button', t('mdp.handover.hand')));
    await tap(withText(abroad, 'button', t('mdp.attention.toCarrier')));
    expect(did).toEqual([
      ['go', 'sort'],
      ['go', 'sort'],
    ]);
  });
});

describe('a vehicle whose loading was not finished (a part 5 follow-up)', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const loading: HubLoadingView[] = [{ driverDid: 'did:driver:juma', driverName: 'Juma', plate: 'KDA 123A', since: SINCE, bags: [{ code: 'BAG-8', to: 'Nakuru', parcels: 2 }] }];

  it('is offered to go on with on a phone loading nothing, and its bags handed to the phone', async () => {
    const { sbg } = standIn({ mdpId: 'MDP-1', items: [], loading });
    const resumed: unknown[] = [];
    await act(async () => render(<LoadOutsCard sbg={sbg} mdpId="MDP-1" seq={null} onPrint={() => undefined} loadedHere={[]} onResume={(bags) => resumed.push(bags)} />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.load.unfinishedTitle'));
    expect(host.textContent).toContain('KDA 123A · Juma');
    await tap(withText(host, 'button', t('mdp.load.goOn')));
    expect(resumed).toEqual([[{ code: 'BAG-8', to: 'Nakuru', parcels: 2 }]]);
  });

  it('a phone loading a vehicle of its own is shown the other with no button; the one it is loading is not shown', async () => {
    const { sbg } = standIn({ mdpId: 'MDP-1', items: [], loading });
    await act(async () => render(<LoadOutsCard sbg={sbg} mdpId="MDP-1" seq={null} onPrint={() => undefined} loadedHere={['BAG-1']} onResume={() => undefined} />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.load.unfinishedTitle'));
    expect(withText(host, 'button', t('mdp.load.goOn'))).toBeUndefined();
    expect(unfinishedLoads(loading, ['bag-8'])).toEqual([]);
  });
});
