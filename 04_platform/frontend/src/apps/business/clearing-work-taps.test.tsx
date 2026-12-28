// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { intentOf, withoutIntent } from '../../shared/launch';
import { tap } from '../../shared/taps';
import { loadSectionFor } from './logic';
import { jobBody, jobForm, offerBody, workNearAndFar, type ClearingJobFileView, type ClearingWorkRow } from './clearingJobs';
import { ClearingWork } from './screens/ClearingWork';
import { FileClearingJob } from './screens/ClearingJobParts';

// The list of places comes from the server; here, two of its lines.
vi.mock('../../shared/clearancePlaces', async (own) => {
  const real = await own<typeof import('../../shared/clearancePlaces')>();
  return { ...real, loadPlaces: async () => real.readPlaces(['P|KE|Mombasa|-4.053|39.622|KEMBA', 'B|KE,UG|Malaba|0.63|34.27']), loadActivity: async () => new Map() };
});

/*
 * 2026-12-28 — CLEARING WORK PUT OUT AND TAKEN, tapped through as both sides do it (the owner: "shouldn't we advertise it for registered
 * clearance agents to take the clearance job?"): the trader asks, reads the offers in the order they came and chooses with a signed
 * authorisation; the agent finds the work on its desk and says its fee.
 */
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
});
const pause = () => act(async () => void (await new Promise((r) => setTimeout(r, 15))));
const buttons = () => [...document.body.querySelectorAll('button')];
const press = async (words: string) => {
  const b = buttons().filter((x) => (x.textContent ?? '').trim().startsWith(words)).slice(-1)[0];
  if (!b) throw new Error(`no button "${words}" in: ${document.body.textContent}`);
  await tap(b);
  await pause();
};
const write = async (at: string, value: string) => {
  const el = document.body.querySelector(at) as HTMLInputElement;
  el.value = value;
  await act(async () => void el.dispatchEvent(new Event('input', { bubbles: true })));
};
const ok = <T,>(data: T) => ({ data, error: null });

const mombasa = { placeId: 'port-ke-mombasa', kind: 'port', name: 'Mombasa', countries: ['KE'], lat: -4.053, lng: 39.622 };
const FILE = { code: 'IMP-001', country: 'KE', way: 'import', mayPut: true, goods: 'Ceramic tiles', mode: 'sea', place: 'Mombasa', at: mombasa } as unknown as ClearingJobFileView;
const JOB = { jobId: 'cjob_1', code: 'CLR-001', country: 'KE', way: 'import', place: 'Mombasa', at: mombasa, kinds: ['sea_container'], putAt: '2026-12-28T08:00:00Z', until: '2027-01-26', goods: 'Ceramic tiles', state: 'open', told: 2, offers: [] };
const OFFERS = [
  { offerId: 'off_1', entityId: 'nairobi', name: 'Nairobi Customs', amount: 45000, currency: 'KES', words: 'Two days', at: '2026-12-28T09:00:00Z' },
  { offerId: 'off_2', entityId: 'mombasa', name: 'Bandari Clearing', amount: 30000, currency: 'KES', at: '2026-12-28T10:00:00Z', whyNot: 'licence' },
];

describe('the trader', () => {
  const api = (first: ClearingJobFileView) => {
    let view = first;
    return {
      jobFile: vi.fn(async (_kind: string, _id: string) => ok(view)),
      putJob: vi.fn(async (_body: unknown) => {
        view = { ...FILE, mayPut: false, job: JOB } as never;
        return ok(JOB);
      }),
      withdrawJob: vi.fn(async (_id: string) => {
        view = FILE;
        return ok({ ...JOB, state: 'withdrawn' });
      }),
      chooseOffer: vi.fn(async (_id: string, _body: unknown): Promise<{ data?: unknown; error: unknown }> => ok({ ...JOB, state: 'taken' })),
      mandateAsk: vi.fn(async () => ok({ signers: [], maySign: true, countries: ['KE'] })),
    };
  };
  const draw = async (clearing: ReturnType<typeof api>, may = true) => {
    const onTaken = vi.fn();
    await act(async () => render(<FileClearingJob clearing={clearing as never} fileKind="import" fileId="imp_1" act={may} onTaken={onTaken} />, host));
    await pause();
    return onTaken;
  };

  it('asks the agents with what the file says already: one tap to open, one to send', async () => {
    const clearing = api(FILE);
    await draw(clearing);
    await press(t('business.clearjob.ask'));
    const sheet = document.body.querySelector('[role="dialog"]')!;
    expect(sheet.textContent).toContain('Mombasa');
    // What an agent reads of the trader, said before it is sent.
    expect(sheet.textContent).toContain(t('business.clearjob.f.read'));
    await press(t('business.clearjob.f.send'));
    expect(clearing.putJob).toHaveBeenCalledWith({ fileKind: 'import', fileId: 'imp_1', placeId: 'port-ke-mombasa', kinds: ['sea_container'], goods: 'Ceramic tiles' });
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(host.textContent).toContain(t('business.clearjob.told', { n: 2 }));
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t('business.clearjob.asked'));
  });

  it('picks another place on the map', async () => {
    const clearing = api({ ...FILE, at: undefined, place: undefined } as never);
    await draw(clearing);
    await press(t('business.clearjob.ask'));
    // No place yet: nothing to send.
    expect(buttons().find((b) => b.textContent?.trim() === t('business.clearjob.f.send'))!.disabled).toBe(true);
    await press(t('tower.imports.offerPlacesMap'));
    await write('#clearjob-place-imp_1', 'malaba');
    await tap(document.body.querySelector('.optpick__row'));
    await pause();
    await press(t('business.clearjob.f.send'));
    expect(clearing.putJob).toHaveBeenCalledWith(expect.objectContaining({ placeId: 'border-ke-ug-malaba' }));
  });

  it('says it where no agent works there yet, and that our staff know', async () => {
    await draw(api({ ...FILE, mayPut: false, job: { ...JOB, told: 0 } } as never));
    expect(host.textContent).toContain(t('business.clearjob.toldNone'));
    expect(host.textContent).toContain(t('business.clearjob.offers', { n: 0 }));
  });

  it('reads the offers in the order they came, and chooses one with the authorisation asked under it', async () => {
    const clearing = api({ ...FILE, mayPut: false, job: { ...JOB, offers: OFFERS } } as never);
    const onTaken = await draw(clearing);
    const said = host.textContent!;
    expect(said).toContain(t('business.clearjob.order'));
    expect(said.indexOf('Nairobi Customs')).toBeLessThan(said.indexOf('Bandari Clearing'));
    // One that may no longer be chosen says why, and has no button.
    expect(said).toContain(t('business.clearjob.cannot.licence', { country: 'Kenya' }));
    expect(buttons().filter((b) => b.textContent?.trim() === t('business.clearjob.choose'))).toHaveLength(1);
    await press(t('business.clearjob.choose'));
    await press(t('business.mandate.direct'));
    await act(async () => void (host.querySelector('input[type="checkbox"]') as HTMLInputElement).click());
    await press(t('business.mandate.signAndAppoint'));
    expect(clearing.chooseOffer).toHaveBeenCalledWith('cjob_1', { offerId: 'off_1', authorise: { representation: 'direct', declare: true } });
    expect(onTaken).toHaveBeenCalledTimes(1);
    expect(onTaken.mock.calls[0][0]).toContain('Nairobi Customs');
  });

  it('refused, says why and stays as it was; and takes it off', async () => {
    const clearing = api({ ...FILE, mayPut: false, job: { ...JOB, offers: OFFERS } } as never);
    clearing.chooseOffer.mockResolvedValue({ error: { code: 'INVALID_STATE', status: 409, title: 'No', detail: 'Its licence ran out.', retryable: false } });
    const onTaken = await draw(clearing);
    await press(t('business.clearjob.choose'));
    await press(t('business.mandate.direct'));
    await act(async () => void (host.querySelector('input[type="checkbox"]') as HTMLInputElement).click());
    await press(t('business.mandate.signAndAppoint'));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Its licence ran out.');
    expect(onTaken).not.toHaveBeenCalled();
    await press(t('business.clearjob.off'));
    expect(clearing.withdrawJob).toHaveBeenCalledWith('cjob_1');
    expect(host.textContent).toContain(t('business.clearjob.isOff'));
  });

  it('whoever only reads sees what is out and can do nothing with it; with nothing out there is nothing to see', async () => {
    await draw(api({ ...FILE, mayPut: false, job: { ...JOB, offers: OFFERS } } as never), false);
    expect(host.textContent).toContain('Nairobi Customs');
    expect(host.querySelectorAll('button')).toHaveLength(0);
    await act(async () => render(null, host));
    await draw(api(FILE), false);
    expect(host.textContent).toBe('');
  });
});

describe('the clearing agent', () => {
  const ROW = { ...JOB, traderCountry: 'KE', traderChecked: true, fits: 'place', currency: 'KES' } as unknown as ClearingWorkRow;
  const FAR = { ...ROW, jobId: 'cjob_2', place: 'Beira', country: 'MZ', at: undefined, fits: 'elsewhere', whyNot: 'licence', currency: 'MZN' } as unknown as ClearingWorkRow;
  const api = (rows: ClearingWorkRow[]) => ({
    clearing: {
      work: vi.fn(async () => ok({ items: rows })),
      offerOnWork: vi.fn(async (_id: string, _body: unknown) => ok(rows[0])),
      takeOfferBack: vi.fn(async (_id: string) => ok(rows[0])),
    },
    api: { countryCatalogue: vi.fn(async () => ok({ items: [{ code: 'KE', name: 'Kenya', currency: 'KES' }] })) },
  });
  const draw = async (client: ReturnType<typeof api>, more: { act?: boolean; asked?: { id: string; seq: number } } = {}) => {
    const onGo = vi.fn();
    await act(async () => render(<ClearingWork client={client as never} act={more.act ?? true} asked={more.asked ?? null} onGo={onGo} />, host));
    await pause();
    return onGo;
  };

  it('finds the work where it works, opens it in one tap and says its fee', async () => {
    const client = api([ROW, FAR]);
    await draw(client);
    expect(host.textContent).toContain('Mombasa, Kenya');
    expect(host.textContent).toContain(t('business.clearwork.traderChecked', { country: 'Kenya' }));
    // What is in another country stands behind its own line.
    expect(host.textContent).not.toContain('Beira');
    await press('Mombasa, Kenya');
    expect(buttons().find((b) => b.textContent?.trim() === t('business.clearwork.send'))!.disabled).toBe(true);
    await write('[role="dialog"] input[inputmode="decimal"]', '32500');
    await press(t('business.clearwork.send'));
    expect(client.clearing.offerOnWork).toHaveBeenCalledWith('cjob_1', { amount: 32500, currency: 'KES' });
    expect(host.querySelector('[role="status"]')?.textContent).toContain(t('business.clearwork.sent'));
  });

  it('a notice opens that work at once; one that is over says so', async () => {
    const client = api([ROW]);
    await draw(client, { asked: { id: 'cjob_1', seq: 1 } });
    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain('Ceramic tiles');
    await act(async () => render(null, host));
    await draw(client, { asked: { id: 'cjob_9', seq: 2 } });
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(host.textContent).toContain(t('business.clearwork.gone'));
  });

  it('changes its offer and takes it back', async () => {
    const mine = { ...ROW, mine: { offerId: 'off_9', amount: 30000, currency: 'KES', words: 'One day', at: '2026-12-28T10:00:00Z' } } as unknown as ClearingWorkRow;
    const client = api([mine]);
    await draw(client);
    await press('Mombasa, Kenya');
    expect((document.body.querySelector('[role="dialog"] input[inputmode="decimal"]') as HTMLInputElement).value).toBe('30000');
    await press(t('business.clearwork.change'));
    expect(client.clearing.offerOnWork).toHaveBeenCalledWith('cjob_1', { amount: 30000, currency: 'KES', words: 'One day' });
    await press('Mombasa, Kenya');
    await press(t('business.clearwork.back'));
    expect(client.clearing.takeOfferBack).toHaveBeenCalledWith('cjob_1');
  });

  it('where it may not offer it is told why, with the way there, and no form', async () => {
    const client = api([ROW, FAR]);
    const onGo = await draw(client);
    await press(t('business.clearwork.far', { n: 1 }));
    await press('Beira');
    const sheet = document.body.querySelector('[role="dialog"]')!;
    expect(sheet.textContent).toContain(t('business.clearwork.why.licence', { country: 'Mozambique' }));
    expect(sheet.querySelector('input')).toBeNull();
    await press(t('business.licence.title'));
    expect(onGo).toHaveBeenCalledWith('licences');
    // The company’s own check is the same for every line: said once, above them.
    await act(async () => render(null, host));
    await draw(api([{ ...ROW, whyNot: 'company' } as never]));
    expect(host.querySelector('.cons__caveat')?.textContent).toContain(t('business.clearwork.why.company'));
  });

  it('with nothing open it says so', async () => {
    await draw(api([]));
    expect(host.textContent).toContain(t('business.clearwork.none'));
  });
});

describe('a notice about it', () => {
  it('opens the agent’s desk at that work; the trader’s opens its own file, a road load on its papers', () => {
    expect(intentOf('/?clearjob=cjob_1')).toEqual({ clearjob: 'cjob_1' });
    expect(intentOf('/?clearjob=../etc')).toBeNull();
    expect(withoutIntent('https://business.example/?clearjob=cjob_1&x=1')).toBe('/?x=1');
    const app = readFileSync('src/apps/business/app.tsx', 'utf8');
    expect(app).toMatch(/onLaunch\('clearjob', \(id\) => setAsked\(\{ section: 'desk'/);
    expect(app).toMatch(/asked=\{asked\?\.section === 'desk' \? asked\.work : null\}/);
    expect(intentOf('/?load=frt_1&about=clearing')).toEqual({ load: { id: 'frt_1', about: 'clearing' } });
    expect(loadSectionFor('clearing')).toBe('papers');
  });
});

describe('what is sent', () => {
  it('starts from the file, or from what was asked the last time', () => {
    expect(jobForm(FILE)).toMatchObject({ at: { placeId: 'port-ke-mombasa' }, goods: 'Ceramic tiles', kinds: ['sea_container'], place: '' });
    expect(jobForm({ ...FILE, mode: 'road', at: undefined, place: 'Gate 18' } as never)).toMatchObject({ at: null, place: 'Gate 18', kinds: [] });
    const again = jobForm({ ...FILE, job: { ...JOB, state: 'ended', why: 'over', at: undefined, place: 'Kilindini', kinds: [], words: 'Free days end', goods: 'Tiles' } } as never);
    expect(again).toMatchObject({ at: null, place: 'Kilindini', kinds: [], words: 'Free days end', goods: 'Tiles', wantedBy: '' });
  });

  it('a place in words goes as words; without goods or a place nothing goes', () => {
    const form = { at: null, place: ' Gate 18 ', goods: ' Tiles ', kinds: [], wantedBy: '2027-01-05', words: ' ' };
    expect(jobBody(form, 'export', 'exp_1')).toEqual({ fileKind: 'export', fileId: 'exp_1', place: 'Gate 18', kinds: [], goods: 'Tiles', wantedBy: '2027-01-05' });
    expect(jobBody({ ...form, place: ' ' }, 'export', 'exp_1')).toBeUndefined();
    expect(jobBody({ ...form, goods: '' }, 'export', 'exp_1')).toBeUndefined();
  });

  it('a fee is an amount above zero in a currency, with a comma or a point', () => {
    expect(offerBody({ amount: '120,50', currency: 'EUR', words: ' Same day ' })).toEqual({ amount: 120.5, currency: 'EUR', words: 'Same day' });
    for (const amount of ['', '0', '-4', 'abc']) expect([amount, offerBody({ amount, currency: 'EUR', words: '' })]).toEqual([amount, undefined]);
    expect(offerBody({ amount: '5', currency: '', words: '' })).toBeUndefined();
  });

  it('work in another country stays near once an offer is on it', () => {
    const far = { jobId: 'b', fits: 'elsewhere' } as never;
    const mine = { jobId: 'c', fits: 'elsewhere', mine: { offerId: 'o' } } as never;
    expect(workNearAndFar([far, mine])).toEqual({ near: [mine], far: [far] });
  });
});
