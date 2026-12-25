// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import { DepotsScreen, type DepotRegister, type DepotRow, type DepotVisit } from './DepotsScreen';

/*
 * 2026-12-02 — A YARD'S ENTRY, QUESTIONED AND ANSWERED, TAPPED THROUGH (the owner: "Both can correct it. However the
 * status can be overriden by the Yard"). A company that is not the yard opens the yard and says what it found; the yard
 * sees it on its own register and says again that it holds empties. Staff, who hold no company, are shown no form.
 */
const YARD = 'ent_yard';
const row = (visits: DepotVisit[] = []): DepotRow => ({
  entityId: YARD,
  placeLabel: 'Athi River empty yard',
  country: 'KE',
  saidAt: '2026-11-20T08:00:00.000Z',
  saidBy: 'Amina',
  saidCount: 4,
  derivedCount: 1,
  inboundCount: 0,
  basis: 'Two sources, kept apart.',
  status: visits.some((v) => !v.answeredAt) ? 'questioned' : 'stated',
  visits,
});
const register = (visits: DepotVisit[]): DepotRegister => ({
  entityId: YARD,
  placeLabel: 'Athi River empty yard',
  country: 'KE',
  closed: false,
  said: [],
  derived: [],
  inbound: [],
  inBoth: 0,
  basis: 'Two sources, kept apart.',
  status: visits.some((v) => !v.answeredAt) ? 'questioned' : 'stated',
  visits,
});
const NOTHING: DepotVisit = { byId: 'ent_haulier', byName: 'Kilindini Hauliers', found: 'nothing', note: 'Gate man said none since Friday', at: '2026-12-01T09:00:00.000Z' };

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

function standIn(over: Record<string, unknown>) {
  const api = {
    countryCatalogue: async () => ({ data: { items: [{ code: 'KE', name: 'Kenya' }] } }),
    findDepots: async () => ({ data: { items: [row()] } }),
    depotRegister: async () => ({ error: { title: 'Not found' } }),
    contactCard: async () => ({ error: { title: 'Not found' } }),
    containerTypes: async () => ({ data: { items: [] } }),
    yardArrivals: async () => ({ data: { items: [] } }),
    myArrivals: async () => ({ data: { items: [] } }),
    depotGateBook: async () => ({ data: { month: '2026-12', months: [], moves: [] } }),
    ...over,
  };
  return { api, client: () => ({ api }) };
}

describe('a yard’s entry, questioned by a visitor and answered by the yard', () => {
  let host: HTMLElement;
  const mount = async (who: { name: string; entityId?: string }, api: ReturnType<typeof standIn>) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<DepotsScreen state={{ who: { mode: who.entityId ? 'company' : 'operator', ...who } }} actions={{ client: api.client as never }} />, host);
    });
    await settle();
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const openYard = async () => {
    await tap(withText(document, 'button.ctbl__pick','Athi River empty yard')?.closest('button'));
    await settle();
  };

  it('a company that is not the yard says what it found, and sees it beside the yard’s words', async () => {
    let visits: DepotVisit[] = [];
    const depotVisit = vi.fn(async (_id: string, body: { found: 'nothing' | 'closed'; note?: string }) => {
      visits = [{ ...NOTHING, found: body.found, ...(body.note ? { note: body.note } : {}) }];
      return { data: row(visits) };
    });
    const api = standIn({ findDepots: async () => ({ data: { items: [row(visits)] } }), depotVisit });
    await mount({ name: 'Juma', entityId: 'ent_haulier' }, api);
    await openYard();

    const sheet = document.querySelector('.sheet')!;
    expect(sheet.textContent).toContain(t('tower.depots.visitNone'));
    const save = sheet.querySelector('[data-visit-save]') as HTMLButtonElement;
    // Nothing is put on an entry before the visitor has said what they found.
    expect(save.disabled).toBe(true);
    await tap(save);
    expect(depotVisit).not.toHaveBeenCalled();

    await tap(sheet.querySelector('[data-found="nothing"]'));
    expect(sheet.querySelector('[data-found="nothing"]')?.getAttribute('aria-pressed')).toBe('true');
    await tap(sheet.querySelector('[data-visit-save]'));
    await settle();
    expect(depotVisit).toHaveBeenCalledTimes(1);
    expect(depotVisit).toHaveBeenCalledWith(YARD, { found: 'nothing' });

    // The sheet it was given from now shows it — named, dated — and says the entry is questioned.
    const after = document.querySelector('.sheet')!;
    expect(after.textContent).toContain(t('tower.depots.visit.nothing', { by: 'Kilindini Hauliers', d: '2026-12-01' }));
    expect(after.textContent).toContain(t('tower.depots.status.questioned'));
    expect(after.textContent).toContain(t('tower.depots.visitSaved'));
  });

  it('a visitor who found empties says so: it stands beside the yard’s words and the entry is not questioned', async () => {
    let visits: DepotVisit[] = [];
    const depotVisit = vi.fn(async (_id: string, body: { found: DepotVisit['found']; note?: string }) => {
      visits = [{ ...NOTHING, found: body.found }];
      return { data: { ...row(visits), status: 'stated' } };
    });
    const api = standIn({ findDepots: async () => ({ data: { items: [{ ...row(visits), status: 'stated' }] } }), depotVisit });
    await mount({ name: 'Juma', entityId: 'ent_haulier' }, api);
    await openYard();
    const choice = document.querySelector('.sheet [data-found="empties"]')!;
    expect(choice.textContent).toContain(t('tower.depots.found.empties'));
    await tap(choice);
    await tap(document.querySelector('.sheet [data-visit-save]'));
    await settle();
    expect(depotVisit).toHaveBeenCalledWith(YARD, { found: 'empties' });
    const after = document.querySelector('.sheet')!;
    expect(after.textContent).toContain(t('tower.depots.visit.empties', { by: 'Kilindini Hauliers', d: '2026-12-01' }));
    expect(after.textContent).not.toContain(t('tower.depots.status.questioned'));
  });

  it('the yard is rung by a button that never prints its number, and an old account says it is no longer counted', async () => {
    const old: DepotVisit = { ...NOTHING, old: true };
    const api = standIn({ findDepots: async () => ({ data: { items: [{ ...row([old]), status: 'stated', answered90: 3, contact: { phone: '+254 712 345 678', saidAt: '', saidBy: '', basis: '' } }] } }) });
    await mount({ name: 'Juma', entityId: 'ent_haulier' }, api);
    // Not counted: the list does not mark the entry as questioned.
    expect(document.querySelector('tbody tr')?.textContent).not.toContain(t('tower.depots.status.questioned'));
    await openYard();
    const sheet = document.querySelector('.sheet')!;
    const ring = sheet.querySelector('a[href^="tel:"]')!;
    expect(ring.getAttribute('href')).toBe('tel:+254712345678');
    expect(ring.textContent).toContain(t('tower.depots.call'));
    expect(sheet.textContent).not.toContain('712');
    expect(sheet.textContent).toContain(t('tower.depots.visitOld'));
    // How often the yard answered, as a count: three in the last ninety days.
    expect(sheet.querySelector('[data-yard-answered]')?.textContent).toBe(t('tower.depots.answered90', { n: 3 }));
  });

  it('a refusal is shown in the sheet, and nothing is claimed as recorded', async () => {
    // A refusal as the client gives it: the server's code and status with its sentence (2026-12-08: said through refusalSentence).
    const api = standIn({ depotVisit: async () => ({ error: { code: 'INVALID_STATE', status: 409, title: 'Invalid state', detail: 'That yard has said it no longer holds empties', retryable: false } }) });
    await mount({ name: 'Juma', entityId: 'ent_haulier' }, api);
    await openYard();
    await tap(document.querySelector('.sheet [data-found="closed"]'));
    await tap(document.querySelector('.sheet [data-visit-save]'));
    await settle();
    const sheet = document.querySelector('.sheet')!;
    expect(sheet.textContent).toContain('That yard has said it no longer holds empties');
    expect(sheet.textContent).not.toContain(t('tower.depots.visitSaved'));
  });

  it('the yard sees the account on its own register and has the last word', async () => {
    let visits: DepotVisit[] = [NOTHING];
    const depotConfirm = vi.fn(async () => {
      visits = [{ ...NOTHING, answeredAt: '2026-12-02T07:00:00.000Z', answeredBy: 'Amina' }];
      return { data: register(visits) };
    });
    const api = standIn({
      findDepots: async () => ({ data: { items: [row(visits)] } }),
      depotRegister: async () => ({ data: { ...register(visits), ...(visits[0].answeredAt ? { status: 'confirmed', confirmedAt: visits[0].answeredAt } : {}) } }),
      depotConfirm,
    });
    await mount({ name: 'Amina', entityId: YARD }, api);

    const accounts = document.querySelector('[data-yard-accounts]')!;
    expect(accounts.textContent).toContain(t('tower.depots.visit.nothing', { by: 'Kilindini Hauliers', d: '2026-12-01' }));
    expect(accounts.textContent).toContain('Gate man said none since Friday');
    expect(document.querySelector('.cons__panelhead')?.textContent).toContain(t('tower.depots.status.questioned'));

    await tap(accounts.querySelector('[data-yard-confirm]'));
    await settle();
    expect(depotConfirm).toHaveBeenCalledWith(YARD, 'Amina');
    const after = document.querySelector('[data-yard-accounts]')!;
    // The visitor's words are kept, marked as answered; the button has gone with the question.
    expect(after.textContent).toContain(t('tower.depots.visit.nothing', { by: 'Kilindini Hauliers', d: '2026-12-01' }));
    expect(after.textContent).toContain(t('tower.depots.visitAnswered', { d: '2026-12-02' }));
    expect(after.querySelector('[data-yard-confirm]')).toBeNull();
    expect(document.querySelector('.cons__panelhead')?.textContent).toContain(t('tower.depots.status.confirmed', { d: '2026-12-02' }));
  });

  it('a yard with nothing said against it is offered nothing to answer', async () => {
    const api = standIn({ depotRegister: async () => ({ data: register([]) }) });
    await mount({ name: 'Amina', entityId: YARD }, api);
    expect(document.querySelector('[data-yard-accounts]')?.textContent).toContain(t('tower.depots.visitNone'));
    expect(document.querySelector('[data-yard-confirm]')).toBeNull();
  });

  it('the yard is not a visitor to itself, and staff hold no company: neither is shown the form', async () => {
    await mount({ name: 'Amina', entityId: YARD }, standIn({ depotRegister: async () => ({ data: register([]) }), findDepots: async () => ({ data: { items: [row([NOTHING])] } }) }));
    // Beneath a yard's own register the finder is folded: open it, as the yard would.
    await tap(withText(document, 'button.cfold .cons__panelt', t('tower.depots.findTitle'))?.closest('button'));
    await settle();
    await openYard();
    expect(document.querySelector('.sheet')?.textContent).toContain(t('tower.depots.visits'));
    expect(document.querySelector('.sheet [data-yard-visit]')).toBeNull();
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';

    await mount({ name: 'Staff One' }, standIn({ findDepots: async () => ({ data: { items: [row([NOTHING])] } }) }));
    await openYard();
    // Staff read what was found; they add nothing of their own.
    expect(document.querySelector('.sheet')?.textContent).toContain(t('tower.depots.visit.nothing', { by: 'Kilindini Hauliers', d: '2026-12-01' }));
    expect(document.querySelector('.sheet [data-yard-visit]')).toBeNull();
  });

  /*
   * 2026-12-09 — STAFF ACT FOR NO COMPANY (the owner: "refuse staff acting for a company"). The server refuses staff every write of
   * a yard's and a haulier's; the console shows staff the finder only, reads no register, and says why once, in their words.
   */
  it('staff are told once why they act on no yard, read no register, and are offered no write', async () => {
    const depotRegister = vi.fn(async () => ({ data: register([NOTHING]) }));
    const yardArrivals = vi.fn(async () => ({ data: { items: [] } }));
    await mount({ name: 'Staff One' }, standIn({ findDepots: async () => ({ data: { items: [row([NOTHING])] } }), depotRegister, yardArrivals }));
    expect(document.querySelector('.cons__caveat')?.textContent).toBe(t('tower.depots.staffOnly'));
    expect(t('tower.depots.staffOnly')).toMatch(/nothing here is yours to act on/);
    expect(depotRegister).not.toHaveBeenCalled();
    expect(yardArrivals).not.toHaveBeenCalled();
    // No form to say a yard holds empties, no register, no gate, no button that closes a yard.
    expect(document.body.textContent).not.toContain(t('tower.depots.declareTitle'));
    expect(document.querySelector('[data-yard-accounts]')).toBeNull();
    expect(document.querySelector('[data-yard-confirm]')).toBeNull();
    await openYard();
    expect(document.querySelector('.sheet [data-yard-visit]')).toBeNull();
    expect(document.querySelector('.sheet [data-visit-save]')).toBeNull();
  });

  it('a company is not told it reads over the network’s shoulder', async () => {
    await mount({ name: 'Juma', entityId: 'ent_haulier' }, standIn({}));
    expect(document.body.textContent).not.toContain(t('tower.depots.staffOnly'));
  });
});
