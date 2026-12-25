// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import type { BusinessView } from './api';
import { TradeScreen, type TradeAsked } from './screens/TradeScreen';

/*
 * 2026-12-25 — THE IMPORT & EXPORT PAGE, TAPPED THROUGH (the owner: "the page should have pills on top, a search and a plus+ small button
 * that opens a slide up for registration of import/export of sea or air load"): the pills and the search narrow one list; a record
 * opens as a page of its own and the list is there on the way back; the plus records an import or an export, step by step, says what
 * is missing, and keeps what was typed when the sheet is closed by a slip.
 */
vi.mock('../../lib/sbg', async (original) => ({
  ...(await original<typeof import('../../lib/sbg')>()),
  publicRequest: vi.fn(async () => ({ data: { items: [{ code: 'ES', name: 'Spain' }, { code: 'KE', name: 'Kenya' }, { code: 'NL', name: 'Netherlands' }] }, error: null })),
}));
// The two records are screens of their own, tested where they live: here only which one is opened, and what it is told.
vi.mock('./screens/ExportPanel', () => ({ ExportPanel: (p: { exportId: string }) => <div data-export={p.exportId} /> }));
vi.mock('../tower/screens/ImportsScreen', () => ({ ImportsScreen: (p: { only?: { id: string; onChanged: () => void } }) => <button type="button" data-import={p.only?.id} onClick={() => p.only?.onChanged()} /> }));

const out = (over: Record<string, unknown> = {}) => ({ exportId: 'exp_1', code: 'EXP-1001', goodsDescription: 'Avocados', loadingPort: 'Mombasa', bookingReference: 'MSC-1', gateCutoffAt: '2099-11-04T10:00:00Z', modes: ['road', 'sea'], timing: { state: 'on_time' }, missing: 0, box: { kind: 'unknown', overdue: false, dueSoon: false, basis: '' }, you: 'exporter', exporterName: 'Kudu', originCountry: 'KE', destCountry: 'NL', ...over });
const into = (over: Record<string, unknown> = {}) => ({ importId: 'imp_1', code: 'IMP-0044', status: 'open', modes: ['sea', 'road'], goodsDescription: 'Olive oil', originCountry: 'ES', destCountry: 'KE', destPort: 'Embakasi', etaAt: '2099-11-10', youAre: 'importer', asked: 0, accepted: 0, waitingOnYou: 0, ...over });
const business = (over: Record<string, unknown> = {}) => ({ entityId: 'ent_kudu', name: 'Kudu Traders', country: 'KE', activities: ['shipper'], you: { name: 'Amina Odhiambo', role: 'owner' }, ...over }) as unknown as BusinessView;

type Answer = { data?: unknown; error: unknown };
const site = (siteId: string, name: string) => ({ siteId, name, kind: 'x', from: 'pin', location: { lat: 0, lng: 0 } });
const makeClient = (exports: unknown[] = [out(), out({ exportId: 'exp_2', code: 'EXP-2001', mode: 'air', modes: ['road', 'air'], goodsDescription: 'Roses' })], imports: unknown[] = [into()]) => ({
  exports: {
    list: vi.fn(async (): Promise<Answer> => ({ data: { items: exports }, error: null })),
    register: vi.fn(async (_body: unknown): Promise<Answer> => ({ data: { exportId: 'exp_new' }, error: null })),
    registerAir: vi.fn(async (_body: unknown): Promise<Answer> => ({ data: { exportId: 'exp_air' }, error: null })),
  },
  api: {
    imports: vi.fn(async (): Promise<Answer> => ({ data: { items: imports }, error: null })),
    registerImport: vi.fn(async (_body: unknown): Promise<Answer> => ({ data: { importId: 'imp_new', code: 'IMP-0099' }, error: null })),
    containerTypes: vi.fn(async (): Promise<Answer> => ({ data: { items: [{ code: '45G1', label: '40-foot high cube' }] }, error: null })),
    sites: vi.fn(async (_entity: string, kind: string): Promise<Answer> => ({ data: { sites: kind === 'loading' ? [site('s_load', 'Thika warehouse')] : kind === 'port' ? [site('s_port', 'Kipevu terminal')] : [site('s_clear', 'Embakasi depot')] }, error: null })),
  },
});

let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  window.scrollTo = vi.fn() as never;
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
});
const pause = () => act(async () => void (await new Promise((r) => setTimeout(r, 15))));
const draw = async (client: ReturnType<typeof makeClient>, props: { business?: BusinessView; asked?: TradeAsked | null; onAsked?: () => void } = {}) => {
  await act(async () => render(<TradeScreen business={props.business ?? business()} client={client as never} asked={props.asked ?? null} onAsked={props.onAsked ?? (() => undefined)} />, host));
  await pause();
};
const text = () => host.textContent ?? '';
const rows = () => [...host.querySelectorAll('.biz-tradelist .crow__name')].map((n) => n.textContent);
const pill = (word: string) => [...host.querySelectorAll('.biz-pill')].find((b) => b.textContent?.startsWith(word)) as HTMLButtonElement;
const sheets = () => [...host.querySelectorAll('[role="dialog"]')];
const sheet = () => sheets()[0];
const onTop = () => sheets().slice(-1)[0];
/** The button of these words: in the sheet on top, else on the page. */
const press = async (words: string) => {
  const on = onTop() ?? host;
  const b = [...on.querySelectorAll('button')].find((x) => (x.textContent ?? '').trim() === words);
  if (!b) throw new Error(`no button "${words}" in: ${on.textContent}`);
  await tap(b);
  await pause();
};
const field = (label: string) => {
  const f = [...sheet().querySelectorAll('.cfield, .twr-knob')].find((x) => x.querySelector('.cfield__label')?.textContent === label);
  if (!f) throw new Error(`no field "${label}" in: ${sheet().textContent}`);
  return f;
};
const typed = (label: string) => (field(label).querySelector('input') as HTMLInputElement).value;
const fill = async (input: HTMLInputElement, value: string) => {
  input.value = value;
  await act(async () => void input.dispatchEvent(new Event('input', { bubbles: true })));
};
const type = (label: string, value: string) => fill(field(label).querySelector('input') as HTMLInputElement, value);
/** A choice made through its own sheet: the field's button, then the row of that name. */
const choose = async (label: string, option: string) => {
  await tap(field(label).querySelector('.cselect__btn'));
  await pause();
  const row = [...onTop().querySelectorAll('.crow')].find((r) => r.querySelector('.crow__name')?.textContent === option);
  if (!row) throw new Error(`no choice "${option}" under "${label}" in: ${onTop().textContent}`);
  await tap(row);
  await pause();
};
const plus = () => host.querySelector('.biz-plus') as HTMLButtonElement;

describe('the list', () => {
  it('shows a business that only said it sends what it imports too', async () => {
    await draw(makeClient());
    expect(text()).toContain(t('business.trade.title'));
    expect([...rows()].sort()).toEqual(['Avocados', 'Olive oil', 'Roses']);
    expect(text()).toContain(`IMP-0044 · ${t('business.trade.anImport')} · ${t('tower.journey.way', { from: 'Spain', to: 'Kenya' })}`);
  });

  it('is narrowed by the pills, each with its count and a tick when it is on', async () => {
    await draw(makeClient());
    expect(pill(t('business.trade.exports')).textContent).toBe(`${t('business.trade.exports')}2`);
    expect(pill(t('business.trade.imports')).querySelector('svg')).not.toBeNull();
    await tap(pill(t('business.trade.imports')));
    expect(rows()).toEqual(['Olive oil']);
    expect(pill(t('business.trade.imports')).getAttribute('aria-pressed')).toBe('true');
    // On is said by a shape, not by a look alone: the shared tick stands where its picture stood — one tick, not two.
    expect(pill(t('business.trade.imports')).classList.contains('cbtn--on')).toBe(true);
    expect(pill(t('business.trade.imports')).querySelector('svg')).toBeNull();
    expect(readFileSync('src/shared/ui/ui.css', 'utf8')).toMatch(/\.cbtn--on::before[^{]*\{\s*content: '';/);
    // Pressed again it lets go; "All" lets go of everything.
    await tap(pill(t('business.trade.imports')));
    expect(rows()).toHaveLength(3);
    await tap(pill(t('business.trade.byAir')));
    expect(rows()).toEqual(['Roses']);
    await tap(pill(t('business.trade.all')));
    expect(rows()).toHaveLength(3);
    // Nothing waits: no pill for it, and none for a way nothing came by.
    expect(pill(t('business.trade.waiting'))).toBeUndefined();
    expect(pill(t('business.trade.byRoad'))).toBeUndefined();
  });

  it('is searched, and says when what is looked for is outside the pills — shown in one tap', async () => {
    await draw(makeClient());
    await tap(pill(t('business.trade.exports')));
    const box = host.querySelector('input[type="search"]') as HTMLInputElement;
    await fill(box, 'olive');
    expect(rows()).toEqual([]);
    expect(text()).toContain(t('business.trade.elsewhere', { n: 1, q: 'olive' }));
    await press(t('business.trade.showFound'));
    expect(rows()).toEqual(['Olive oil']);
    await fill(box, 'zebra');
    expect(text()).toContain(t('business.trade.noMatch', { q: 'zebra' }));
  });

  it('is paged, and a pill pressed starts it at the first page', async () => {
    const many = Array.from({ length: 23 }, (_, i) => out({ exportId: `e${i}`, code: `EXP-${i}`, goodsDescription: `Goods ${i}`, gateCutoffAt: `2099-11-${String(i + 1).padStart(2, '0')}T10:00:00Z` }));
    await draw(makeClient(many, [into()]));
    expect(rows()).toHaveLength(20);
    await tap(host.querySelector(`button[aria-label="${t('common.pager.next')}"]`));
    expect(rows()).toHaveLength(4);
    await tap(pill(t('business.trade.exports')));
    expect(rows()).toHaveLength(20);
  });

  it('says one that could not be read, and still shows the other', async () => {
    const client = makeClient();
    client.api.imports.mockResolvedValue({ error: { code: 'X', status: 500, title: 'No', detail: 'The imports could not be read.', retryable: true } });
    await draw(client);
    expect(text()).toContain('The imports could not be read.');
    expect(rows()).toEqual(['Avocados', 'Roses']);
  });
});

describe('a record', () => {
  it('opens as a page of its own, and the list is where it was on the way back', async () => {
    const client = makeClient();
    await draw(client);
    await tap(pill(t('business.trade.imports')));
    await tap(host.querySelector('.biz-tradelist .crow'));
    await pause();
    expect(host.querySelector('[data-import="imp_1"]')).not.toBeNull();
    expect(host.querySelector('.biz-tradelist')).toBeNull();
    // A write on it reads the lists again, so its row is right on return.
    const before = client.api.imports.mock.calls.length;
    await tap(host.querySelector('[data-import]'));
    await pause();
    expect(client.api.imports.mock.calls.length).toBe(before + 1);
    await press(t('business.trade.back'));
    expect(rows()).toEqual(['Olive oil']);
    expect(pill(t('business.trade.imports')).getAttribute('aria-pressed')).toBe('true');
  });

  it('named by a notice opens in one tap; one that is not theirs is said in words', async () => {
    const heard = vi.fn();
    await draw(makeClient(), { asked: { way: 'export', id: 'exp_2', seq: 1 }, onAsked: heard });
    expect(host.querySelector('[data-export="exp_2"]')).not.toBeNull();
    expect(heard).toHaveBeenCalledTimes(1);
    await act(async () => render(null, host));
    await draw(makeClient(), { asked: { way: 'import', id: 'imp_other', seq: 2 } });
    expect(host.querySelector('[data-import]')).toBeNull();
    expect(text()).toContain(t('tower.imports.notYours'));
  });

  it('asked for by an old link of one way (`?go=imports`), that way’s list is shown', async () => {
    await draw(makeClient(), { asked: { way: 'import', seq: 1 } });
    expect(rows()).toEqual(['Olive oil']);
    const app = readFileSync('src/apps/business/app.tsx', 'utf8');
    expect(app).toContain("askTrade(key === 'exports' ? 'export' : 'import')");
  });
});

describe('the plus', () => {
  it('is for whoever trades and may act: not a clearing agent, not somebody who only reads', async () => {
    await draw(makeClient());
    expect(plus().getAttribute('aria-label')).toBe(t('business.trade.newTitle'));
    await draw(makeClient(), { business: business({ activities: ['clearing_agent'] }) });
    expect(plus()).toBeNull();
    expect(text()).toContain(t('business.trade.ledeAgent'));
    await draw(makeClient(), { business: business({ you: { name: 'V', role: 'viewer' } }) });
    expect(plus()).toBeNull();
  });

  it('records an import by air: what is missing is named, the country is filled, and the record opens', async () => {
    const client = makeClient();
    await draw(client);
    await tap(pill(t('business.trade.imports')));
    await tap(plus());
    await pause();
    // It starts on what the list shows: an import, into the business's own country.
    expect([...sheet().querySelectorAll('.biz-choice [aria-pressed="true"]')].map((b) => b.textContent)).toEqual([t('business.trade.anImport'), t('tower.journey.mode.sea')]);
    expect(sheet().textContent).toContain(t('common.stepOf', { at: 1, total: 2 }));
    await press(t('tower.journey.mode.air'));
    await press(t('common.next'));
    expect(sheet().querySelector('[role="alert"]')?.textContent).toBe(t('business.trade.need', { what: `${t('business.exports.f.goods')}, ${t('business.exports.f.from')}` }));
    await type(t('business.exports.f.goods'), ' Machine parts ');
    await choose(t('business.exports.f.from'), 'Netherlands');
    await press(t('common.next'));
    // By air there is no box and no port it is put down in.
    expect(sheet().textContent).not.toContain(t('tower.imports.f.container'));
    expect(sheet().textContent).not.toContain(t('tower.imports.f.discharge'));
    await press(t('business.trade.saveImport'));
    expect(sheet().querySelector('[role="alert"]')?.textContent).toBe(t('business.trade.need', { what: t('tower.imports.f.clearedAt') }));
    expect(client.api.registerImport).not.toHaveBeenCalled();
    await choose(t('tower.imports.f.clearedAt'), 'Embakasi depot');
    await press(t('business.trade.saveImport'));
    expect(client.api.registerImport).toHaveBeenCalledTimes(1);
    expect(client.api.registerImport.mock.calls[0][0]).toMatchObject({ mode: 'air', goodsDescription: 'Machine parts', originCountry: 'NL', destCountry: 'KE', clearanceSiteId: 's_clear', by: 'Amina Odhiambo' });
    expect(sheets()).toHaveLength(0);
    expect(host.querySelector('[data-import="imp_new"]')).not.toBeNull();
  });

  it('records an export by sea in three steps, Back keeping what was typed', async () => {
    const client = makeClient();
    await draw(client);
    await tap(plus());
    await pause();
    await type(t('business.exports.f.goods'), 'Green coffee');
    await choose(t('business.exports.f.to'), 'Netherlands');
    await press(t('common.next'));
    expect(sheet().textContent).toContain(t('common.stepOf', { at: 2, total: 3 }));
    await type(t('business.exports.f.reference'), 'MBA4471');
    await press(t('common.back'));
    expect(typed(t('business.exports.f.goods'))).toBe('Green coffee');
    await press(t('common.next'));
    expect(typed(t('business.exports.f.reference'))).toBe('MBA4471');
    await type(t('business.exports.f.party'), 'Pwani Forwarders');
    await type(t('business.exports.f.gateCutoff'), '2099-11-04T18:00');
    await press(t('common.next'));
    await type(t('business.exports.f.port'), 'Mombasa');
    await choose(t('business.exports.f.box'), '45G1');
    await choose(t('business.exports.f.loading'), 'Thika warehouse');
    await choose(t('business.exports.f.terminal'), 'Kipevu terminal');
    await press(t('business.exports.f.save'));
    expect(client.exports.register.mock.calls[0]?.[0]).toMatchObject({
      goodsDescription: 'Green coffee',
      originCountry: 'KE',
      destCountry: 'NL',
      loadingPort: 'Mombasa',
      containerType: '45G1',
      loadingSiteId: 's_load',
      terminalSiteId: 's_port',
      booking: { reference: 'MBA4471', partyName: 'Pwani Forwarders', gateCutoffAt: '2099-11-04T18:00:00.000Z' },
    });
    expect(host.querySelector('[data-export="exp_new"]')).not.toBeNull();
  });

  it('keeps what was typed when the sheet is closed by a slip, and empties it when asked', async () => {
    await draw(makeClient());
    await tap(plus());
    await pause();
    await type(t('business.exports.f.goods'), 'Green coffee');
    await tap(host.querySelector('.sheet__backdrop'));
    await pause();
    expect(sheets()).toHaveLength(0);
    await tap(plus());
    await pause();
    expect(typed(t('business.exports.f.goods'))).toBe('Green coffee');
    await press(t('business.trade.startAgain'));
    expect(typed(t('business.exports.f.goods'))).toBe('');
  });

  it('turned to the other way takes the business’s own country with it; two ends in one country is said, not refused', async () => {
    await draw(makeClient());
    await tap(plus());
    await pause();
    const shown = (label: string) => field(label).querySelector('.cselect__btn')?.textContent;
    expect(shown(t('business.exports.f.from'))).toContain('Kenya');
    await press(t('business.trade.anImport'));
    expect(shown(t('business.exports.f.from'))).not.toContain('Kenya');
    expect(shown(t('business.exports.f.to'))).toContain('Kenya');
    await choose(t('business.exports.f.from'), 'Kenya');
    expect(sheet().textContent).toContain(t('business.trade.sameCountry'));
  });

  it('says why the server refused it, in the sheet, with everything still typed', async () => {
    const client = makeClient();
    client.api.registerImport.mockResolvedValue({ error: { code: 'VALIDATION_FAILED', status: 400, title: 'Refused', detail: 'That place is not one of yours.', retryable: false } });
    await draw(client, { business: business({ activities: ['importer'] }) });
    await tap(plus());
    await pause();
    await type(t('business.exports.f.goods'), 'Tiles');
    await choose(t('business.exports.f.from'), 'Spain');
    await press(t('common.next'));
    await choose(t('tower.imports.f.clearedAt'), 'Embakasi depot');
    await press(t('business.trade.saveImport'));
    expect(sheet().textContent).toContain('That place is not one of yours.');
    await press(t('common.back'));
    expect(typed(t('business.exports.f.goods'))).toBe('Tiles');
  });
});
