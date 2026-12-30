// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../shared/i18n';
import { clearCreds } from './api';
import { SALE_KIND } from './cases';
import { runTowerApp, standInServer } from './hookHarness';

/*
 * 2026-12-30 — SELLING IN A CHAT, IN THE CONSOLE'S OWN HOOK, RUN: a seller's ID answered, and the money of an order decided from its case.
 * What is sent, what is read again after it, and what the screen is handed. Everybody here is made up.
 */
const seller = { vendorId: 'vnd_1', name: 'Wanjiku’s bags', country: 'KE', since: '2026-12-29T08:00:00.000Z', sentAt: '2026-12-30T08:00:00.000Z', photoRef: 'med_card' };
const live = { caseId: 'case_7', kind: SALE_KIND, subject: 'SBG-TEST7', detail: 'x', severity: 'high', state: 'open', openedAt: '2026-12-30T10:00:00.000Z', openHours: 0, history: [] };
const board = (items: unknown[]) => ({ data: { items, total: items.length, waiting: items.length, kinds: [] } });
const refusal = (detail: string) => ({ error: { code: 'INVALID_STATE', status: 409, title: 'INVALID_STATE', detail, retryable: false } });

describe('selling in a chat, in the console, run', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
  });
  afterEach(() => {
    clearCreds();
    vi.unstubAllGlobals();
  });
  const sent = (server: ReturnType<typeof standInServer>, name: string) => server.calls.filter((c) => c.name === name).map((c) => c.args);

  it('a seller’s ID: read with the queues, answered yes or no with why, and the list read again', async () => {
    const server = standInServer({ sellersToCheck: { data: { items: [seller] } }, decideSellerId: { data: { items: [] } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    expect(app.state.sellerIds).toEqual([seller]);
    server.answers.sellersToCheck = { data: { items: [] } };
    await app.act((a) => a.decideSellerId('vnd_1', 'med_card', true));
    expect(sent(server, 'decideSellerId')).toEqual([['vnd_1', { photoRef: 'med_card', ok: true }]]);
    expect(app.state).toMatchObject({ sellerIds: [], busyId: null, queueError: null, done: t('tower.sellerIds.said') });
    await app.act((a) => a.decideSellerId('vnd_1', 'med_card', false, 'The date cannot be read'));
    expect(sent(server, 'decideSellerId')[1]).toEqual(['vnd_1', { photoRef: 'med_card', ok: false, reason: 'The date cannot be read' }]);
    expect(app.state.done).toBe(t('tower.sellerIds.sentBack'));
    await app.stop();
  });

  it('a colleague was first: why it could not be done is said, and the photo that is gone leaves the list', async () => {
    const server = standInServer({ sellersToCheck: { data: { items: [seller] } }, decideSellerId: refusal('No photo of an ID is waiting here') });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    server.answers.sellersToCheck = { data: { items: [] } };
    await app.act((a) => a.decideSellerId('vnd_1', 'med_card', true));
    expect(app.state).toMatchObject({ sellerIds: [], busyId: null, queueError: 'No photo of an ID is waiting here' });
    await app.stop();
  });

  it('nobody who works the claims alone is shown an ID photo: it is not asked for', async () => {
    const server = standInServer({ sellersToCheck: { data: { items: [seller] } } });
    const app = await runTowerApp(server, { roles: ['support'] });
    expect(sent(server, 'sellersToCheck')).toEqual([]);
    expect(app.state.sellerIds ?? null).toBeNull();
    await app.stop();
  });

  it('the money of an order: sent with the reason; the case, closed by it, comes back for the page it stays open on', async () => {
    const done = { ...live, state: 'cleared', closedAt: '2026-12-30T11:00:00.000Z' };
    let cleared = false;
    const server = standInServer({
      flagCases: (which: unknown) => (which === 'closed' ? board(cleared ? [done] : []) : board(cleared ? [] : [live])),
      decideSale: () => {
        cleared = true;
        return { data: { parcelId: 'SBG-TEST7', paidBy: 'staff' } };
      },
    });
    const app = await runTowerApp(server, { roles: ['support'] });
    const r = await app.act((a) => a.decideSale('case_7', 'SBG-TEST7', true, 'The seller found it'));
    expect(sent(server, 'decideSale')).toEqual([['SBG-TEST7', { paid: true, reason: 'The seller found it' }]]);
    expect(r).toEqual({ sale: { parcelId: 'SBG-TEST7', paidBy: 'staff' }, row: done });
    expect(app.state).toMatchObject({ cases: [], caseBusy: null });
    await app.stop();
  });

  it('refused: the refusal goes to the panel that asked, and nothing is said to have changed', async () => {
    const server = standInServer({ flagCases: board([live]), decideSale: refusal('It is confirmed already') });
    const app = await runTowerApp(server, { roles: ['support'] });
    expect(await app.act((a) => a.decideSale('case_7', 'SBG-TEST7', false, 'Nothing came in'))).toMatchObject({ detail: 'It is confirmed already' });
    expect(app.state).toMatchObject({ caseBusy: null, caseError: null });
    await app.stop();
  });
});
