// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SbgClient } from '../lib/sbg';
import { t } from '../shared/i18n';
import { BOX_MOST, followLink, intentOf, linkLeadsTo, resetLaunchForTests, withoutIntent } from '../shared/launch';
import { useScreenNav } from '../shared/nav';
import { stageTag, stepSaid } from './business/parcels';
import { ClosedBoxes } from './driver/screens/ClosedBoxes';
import { ClosedBoxesCard } from './mdp/screens/ClosedBoxesCard';
import { ClosedBoxesCard as ShopClosedBoxesCard } from './agent/screens/ClosedBoxesCard';
import { useOpenFromLink } from './tower/openFromLink';
import { DisposalScreen } from './tower/screens/QueuesScreen';
import type { DisposalRow } from './tower/queues';
import type { TowerActions, TowerState } from './tower/useTowerApp';

/*
 * 2026-12-17 (q4) — THE CLOSED BOX, SHOWN WHERE IT IS.
 *  1. The Business app's parcel list tags a parcel whose closed box was dealt with under its country's rule with what was done, from
 *     the same server field its steps read (`dealtWith`) — never "Called off".
 *  2. A box notice points at the box: `?box=` beside the screen's `?go=` (the driver's loads, the hub's "Drop a bag", the console's
 *     Awaiting disposal). One tap on the notice opens the screen AND marks the box there — "This one" in words and the row's edge
 *     (an outline in the console), never a colour alone — and brings it into sight. Tapped here as the bell's "Open" taps it
 *     (followLink), and as a notice tapped on a closed app opens it (the address read before anybody listens).
 */
const read = (path: string) => readFileSync(path, 'utf8');

/** A client whose every request answers with what the card reads. */
const client = (data: unknown) => ({ request: vi.fn(async () => ({ data })) }) as unknown as SbgClient;

const scrolled: Element[] = [];
beforeEach(() => {
  scrolled.length = 0;
  (Element.prototype as unknown as { scrollIntoView: (this: Element) => void }).scrollIntoView = function (this: Element) {
    scrolled.push(this);
  };
});
afterEach(() => resetLaunchForTests());

const settle = async () => {
  for (let i = 0; i < 4; i += 1) await act(async () => undefined);
};

/** A phone app's navigation as it runs (shared/nav.ts), on home, with the screen a link opens drawn under it. */
function Phone({ screen: at, draw }: { screen: string; draw: () => preact.ComponentChildren }) {
  const [screen, setScreen] = useState('home');
  useScreenNav<string>({ screen, home: 'home', tabs: [], ready: true, go: setScreen, launch: ['home', at] });
  return screen === at ? <>{draw()}</> : null;
}

/** The console as it runs: the screen a notice opens (openFromLink.ts), with Awaiting disposal drawn when it is that one. */
function Console({ rows }: { rows: DisposalRow[] }) {
  const [screen, setScreen] = useState('network');
  useOpenFromLink(['network', 'disposal'], setScreen);
  const state = { disposal: rows, catalogue: [], openId: null, busyId: null } as unknown as TowerState;
  const actions = { refresh: async () => undefined, open: () => undefined } as unknown as TowerActions;
  return screen === 'disposal' ? <DisposalScreen state={state} actions={actions} /> : <p>network</p>;
}

const marked = (host: HTMLElement) => [...host.querySelectorAll('[aria-current="true"]')].map((e) => e.id);

describe('a box notice’s link', () => {
  it('names its boxes beside the screen, each a record’s own id, no more than a card holds — and leaves the address clean', () => {
    expect(intentOf('/?go=loads&box=PUD-1')).toEqual({ go: 'loads', box: ['PUD-1'] });
    expect(intentOf('/?go=drop&box=PUD-1,PUD-2,PUD-1')).toEqual({ go: 'drop', box: ['PUD-1', 'PUD-2'] });
    // Anything that is not an id, or more than a card's worth, is no box: the screen alone opens.
    expect(intentOf('/?go=drop&box=<script>')).toEqual({ go: 'drop' });
    expect(intentOf(`/?go=drop&box=${Array.from({ length: BOX_MOST + 1 }, (_, i) => `P${i}`).join(',')}`)).toEqual({ go: 'drop' });
    expect(withoutIntent('https://app.test/?go=loads&box=PUD-1&keep=1')).toBe('/?keep=1');
    // The server's own links, as it writes them.
    const service = read('../backend/src/modules/pudo/closed-box.service.ts');
    expect(service).toContain("link: boxLink('/?go=loads', [p.parcelId]),");
    expect(service).toContain("link: boxLink('/?go=drop', mine.map((p) => p.parcelId)),");
    // 2026-12-17 (round 5, V2) — and a fleet office's line on Approvals (`record`).
    expect(read('../backend/src/modules/pudo/staff-notice.types.ts')).toContain("{ stopped: 'stop', accountmoves: 'moving', documents: 'doc', staff: 'newcomer', messages: 'message', presence: 'checklist', disposal: 'box', approvals: 'record', money: 'takeouts', fxrates: 'rate', companies: 'company', zoneprices: 'steps' }");
    // 2026-12-31 — and a company's zones and prices, step by step (`steps`): a price card that waits for a second person.
    expect(intentOf('/?go=zoneprices&steps=sbg-ke')).toEqual({ go: 'zoneprices', steps: 'sbg-ke' });
    expect(intentOf('/?go=zoneprices&steps=<script>')).toEqual({ go: 'zoneprices' });
    // 2027-01-01 — and one text under Terms and notices (`doc`): the general one, or a country’s own.
    expect(intentOf('/?go=documents&doc=terms%40KE')).toEqual({ go: 'documents', doc: 'terms@KE' });
    expect(intentOf('/?go=documents&doc=<script>')).toEqual({ go: 'documents' });
    // 2027-01-01 — and one stop under Stopped by us (`stop`): a kind and an id, as the server writes them, and nothing else.
    expect(intentOf('/?go=stopped&stop=driver~did%3Asbg%3Adriver%3A1')).toEqual({ go: 'stopped', stop: 'driver~did:sbg:driver:1' });
    expect(intentOf('/?go=stopped&stop=parcel~1')).toEqual({ go: 'stopped' });
    expect(intentOf('/?go=stopped&stop=<script>')).toEqual({ go: 'stopped' });
    expect(intentOf('/?go=documents&doc=terms@KENYA')).toEqual({ go: 'documents' });
    // 2026-12-29 — and a partner's page, for its contact (`company`).
    expect(intentOf('/?go=companies&company=nile')).toEqual({ go: 'companies', company: 'nile' });
    // 2026-12-29 — and one message, for whoever answers for it (`message`).
    expect(intentOf('/?go=messages&message=SBG-AAA111')).toEqual({ go: 'messages', message: 'SBG-AAA111' });
    // 2026-12-17 (y6) — and a company's take-outs brought in line, on Money (`takeouts`).
    expect(intentOf('/?go=money&takeouts=sbg-ke')).toEqual({ go: 'money', takeouts: 'sbg-ke' });
    // 2026-12-23 — and the invoices we make for whoever we pay (`invoices`): theirs in their own app, a company's list on Money.
    expect(intentOf('/?go=earnings&invoices=details')).toEqual({ go: 'earnings', invoices: 'details' });
    expect(intentOf('/?go=earnings&invoices=<script>')).toEqual({ go: 'earnings' });
    expect(withoutIntent('https://app.test/?go=money&invoices=sbg-nl&keep=1')).toBe('/?keep=1');
    // 2026-12-24 — and one currency on Exchange rates (`rate`), by its code alone.
    expect(intentOf('/?go=fxrates&rate=KES')).toEqual({ go: 'fxrates', rate: 'KES' });
    expect(intentOf('/?go=fxrates&rate=KE')).toEqual({ go: 'fxrates' });
    expect(read('../backend/src/modules/pudo/staff-notice.types.ts')).toMatch(/detailsasked: 'invoices', detailslast: 'invoices'/);
  });

  it('the driver: one tap opens “My loads” with the box marked “This one” and brought into sight', async () => {
    const sbg = client({ toCollect: [{ parcelId: 'PUD-1', hubName: 'Kisumu Sort', shopName: 'Kisumu Corner', since: '2026-12-16T08:00:00Z' }, { parcelId: 'PUD-2', hubName: 'Kisumu Sort', shopName: 'Kisumu Corner', since: '2026-12-16T08:00:00Z' }], withMe: [] });
    const host = document.createElement('div');
    document.body.appendChild(host);
    await act(() => render(<Phone screen="loads" draw={() => <ClosedBoxes sbg={sbg} />} />, host));
    expect(host.textContent).toBe('');
    expect(linkLeadsTo('/?go=loads&box=PUD-2')).toBe('go');
    expect(followLink('/?go=loads&box=PUD-2')).toBe(true);
    await settle();
    expect(marked(host)).toEqual(['box-PUD-2']);
    const row = host.querySelector('#box-PUD-2')!;
    expect(row.className).toContain('row--sought');
    expect(row.textContent).toContain(t('common.thisOne'));
    expect(host.querySelector('#box-PUD-1')!.textContent).not.toContain(t('common.thisOne'));
    expect(scrolled).toContain(row);
    expect(document.activeElement).toBe(row);
    await act(() => render(null, host));
    host.remove();
  });

  it('2026-12-17 — the shop: its notice opens “Hand over” with the box staff closed marked “This one” and brought into sight', async () => {
    const box = (parcelId: string) => ({ parcelId, hubName: 'Kisumu Sort', closedAt: '2026-12-16T08:00:00Z' });
    const sbg = client({ items: [box('PUD-7'), box('PUD-8')] });
    expect(read('../backend/src/modules/pudo/notification-dispatcher.service.ts')).toContain('`/?go=handover&box=${encodeURIComponent(parcelId)}`');
    const host = document.createElement('div');
    document.body.appendChild(host);
    await act(() => render(<Phone screen="handover" draw={() => <ShopClosedBoxesCard sbg={sbg} did="did:agent:9" badge="" />} />, host));
    expect(linkLeadsTo('/?go=handover&box=PUD-8')).toBe('go');
    expect(followLink('/?go=handover&box=PUD-8')).toBe(true);
    await settle();
    expect(marked(host)).toEqual(['box-PUD-8']);
    const row = host.querySelector('#box-PUD-8')!;
    expect(row.className).toContain('row--sought');
    expect(row.textContent).toContain(t('common.thisOne'));
    expect(host.querySelector('#box-PUD-7')!.textContent).not.toContain(t('common.thisOne'));
    expect(scrolled).toContain(row);
    await act(() => render(null, host));
    host.remove();
  });

  it('the hub: a notice tapped on a closed app opens “Drop a bag” with every box it names marked', async () => {
    const box = (parcelId: string) => ({ parcelId, shopName: 'Kisumu Corner', driverName: 'Okoth', since: '2026-12-16T08:00:00Z', closedAt: '2026-12-15T08:00:00Z' });
    const sbg = client({ coming: [box('PUD-1'), box('PUD-2'), box('PUD-3')], kept: [] });
    // The app opened at the notice's link: read before anybody listens, kept for the screen that does.
    window.history.replaceState(null, '', '/?go=drop&box=PUD-3,PUD-1');
    const host = document.createElement('div');
    document.body.appendChild(host);
    await act(() => render(<Phone screen="drop" draw={() => <ClosedBoxesCard sbg={sbg} mdpId="mdp_ke" />} />, host));
    await settle();
    expect(window.location.search).toBe('');
    expect(marked(host).sort()).toEqual(['box-PUD-1', 'box-PUD-3']);
    // The first named is the one brought into sight.
    expect(scrolled).toEqual([host.querySelector('#box-PUD-3')]);
    expect(host.querySelectorAll('.pill').length).toBe(2);
    await act(() => render(null, host));
    host.remove();
  });

  it('the console: a staff notice opens Awaiting disposal at the box, outlined and said “This one” — on a later page too', async () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({ parcelId: `PUD-${i + 1}`, shopName: 'Kisumu Corner', heldDays: 3, owedToShop: 0, currency: 'KES' }) as unknown as DisposalRow);
    const host = document.createElement('div');
    document.body.appendChild(host);
    await act(() => render(<Console rows={rows} />, host));
    expect(host.textContent).toBe('network');
    expect(followLink('/?go=disposal&box=PUD-24')).toBe(true);
    await settle();
    const row = host.querySelector('#box-PUD-24')!;
    expect(row).not.toBeNull();
    expect(row.tagName).toBe('TR');
    expect(row.className).toContain('is-sought');
    expect(row.querySelector('.ctag')?.textContent).toBe(t('common.thisOne'));
    expect(scrolled).toContain(row);
    expect(marked(host)).toEqual(['box-PUD-24']);
    // The outline is drawn by the console's own sheet.
    expect(read('src/apps/tower/tower.css')).toMatch(/\.ctbl tbody tr\.is-sought \{\s*outline: 2px solid var\(--blue\);/);
    await act(() => render(null, host));
    host.remove();
  });
});

describe('the Business app’s parcel row', () => {
  it('tags a closed box dealt with under its country’s rule with what was done — the same words its steps use for it', () => {
    for (const after of ['kept', 'charity', 'destroyed', 'sold'] as const) {
      const tag = stageTag({ status: 'Voided', paid: true, dealtWith: after }, t);
      expect(tag.words).toBe(t('business.parcels.stage.dealtWith', { after: t(`business.parcels.step.after.${after}`) }));
      expect(tag.words).not.toBe(t('business.parcels.stage.calledOff'));
      expect(stepSaid({ status: 'Voided', dealtWith: after }, t)).toContain(t(`business.parcels.step.after.${after}`));
    }
    // Called off is still called off; a value the rule does not have is no "dealt with".
    expect(stageTag({ status: 'Voided', paid: true }, t).words).toBe(t('business.parcels.stage.calledOff'));
    expect(stageTag({ status: 'Voided', paid: true, dealtWith: 'toString' }, t).words).toBe(t('business.parcels.stage.calledOff'));
    expect(stageTag({ status: 'Delivered', paid: true, dealtWith: 'charity' }, t).words).toBe(t('business.parcels.stage.collected'));
  });

  it('reads it from the list’s own field, on the row and on the parcel opened', () => {
    const screen = read('src/apps/business/screens/ParcelsScreen.tsx');
    expect(screen).toContain('const tag = stageTag(r, t);');
    expect(screen).toContain('<span class={ctag(tag.tone)}>{tag.words}</span>');
    expect(screen).toContain('<span class={ctag(stageTag(row, t).tone)}>{stageTag(row, t).words}</span>');
    expect(read('../backend/src/modules/pudo/business-parcel.service.ts')).toContain('...(dealtWithOf(p) ? { dealtWith: dealtWithOf(p) } : {}),');
  });
});
