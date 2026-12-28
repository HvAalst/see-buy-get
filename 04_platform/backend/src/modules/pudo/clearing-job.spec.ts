import type { EntityService } from '../../foundation/entity/entity.service';
import { GlosError } from '../../foundation/http/glos-error';
import { ClearingJobService, JOB_DAYS } from './clearing-job.service';
import type { ClearingJobFile } from './clearing-job.types';
import type { ClearanceOffer } from './import.types';

/*
 * 2026-12-28 — CLEARING WORK, PUT OUT FOR AGENTS TO TAKE (the owner: "shouldn't we advertise it for registered clearance agents to take the
 * clearance job? now we post loads but we neglect clearance as an opportunity to take"). Always on the trader's own file; offers in the
 * order they came; chosen by the trader alone, at the file's own door; over by itself when the file has an agent or is closed.
 */
describe('clearing work put out for agents to take', () => {
  const NOW = Date.parse('2026-12-28T09:00:00Z');
  const DAY = 86_400_000;
  const company = (entityId: string, jurisdiction: string, o: { agent?: boolean; checked?: boolean } = {}) => ({
    entityId,
    did: `did:biz:${entityId}`,
    name: `${entityId[0].toUpperCase()}${entityId.slice(1)} Ltd`,
    kind: 'business',
    jurisdiction,
    business: { activities: o.agent ? ['clearing_agent'] : ['shipper'], verification: { state: o.checked === false ? 'none' : 'verified' } },
  });

  const setup = () => {
    const companies = [
      company('trader', 'KE'),
      company('stranger', 'KE'),
      company('mombasa', 'KE', { agent: true }),
      company('nairobi', 'KE', { agent: true }),
      company('kampala', 'UG', { agent: true }),
      company('livestock', 'KE', { agent: true }),
      company('unchecked', 'KE', { agent: true, checked: false }),
      company('unagreed', 'KE', { agent: true }),
      company('unlicensed', 'KE', { agent: true }),
    ];
    const files: Record<string, ClearingJobFile> = {
      imp_1: { code: 'IMP-001', country: 'KE', traderEntityId: 'trader', link: '/?import=imp_1', way: 'import', goods: 'Ceramic tiles, 2 containers', place: 'Mombasa', mode: 'sea', open: true },
    };
    const offers: Record<string, Pick<ClearanceOffer, 'specialisms' | 'places'>> = {
      mombasa: { specialisms: ['sea_container'], places: ['Mombasa'] },
      livestock: { specialisms: ['livestock'], places: ['Mombasa'] },
    };
    const told: Array<{ to: string; title: string; body: string; link: string }> = [];
    const done: string[] = [];
    let refuse: string | undefined;
    const imports = {
      jobFileOf: (id: string) => files[id],
      offerOf: (id: string) => offers[id],
      placesOfAgent: (id: string) => new Set(id === 'mombasa' || id === 'livestock' ? ['port-ke-mombasa'] : id === 'kampala' ? ['border-ke-ug-malaba'] : []),
      appoint: (id: string, agent: string, trader: string, by: string, _now: number, authorise?: { terms?: { representation: string } }) => {
        if (refuse) throw new GlosError('INVALID_STATE', refuse);
        done.push(`appoint ${id} ${agent} by ${trader}/${by} ${authorise?.terms?.representation ?? 'unsigned'}`);
        files[id] = { ...files[id], agentEntityId: agent };
      },
      quoteFee: (id: string, agent: string, amount: number, note: string | undefined, by: string, _now: number, opts: { currency?: string; quiet?: boolean }) => void done.push(`quote ${id} ${agent}/${by} ${amount} ${opts.currency} ${note ?? '-'} ${opts.quiet ? 'quiet' : 'loud'}`),
      acceptFee: (id: string, trader: string, by: string) => void done.push(`agree ${id} ${trader}/${by}`),
    };
    const svc = new ClearingJobService(
      { find: (id: string) => companies.find((c) => c.entityId === id), list: () => companies } as unknown as EntityService,
      imports as never,
      { jobFileOf: () => undefined } as never,
      { jobFileOf: () => undefined } as never,
      {
        kindsOfCompany: (e: { business: { activities: string[] } }) => (e.business.activities.includes('clearing_agent') ? ['clearing_agent'] : []),
        choose: () => ({ items: [{ id: 'mombasa', name: 'Mombasa Ltd', handle: '@mombasa' }] }),
      } as never,
      { assertMayClear: (id: string, country: string) => { if (id === 'unlicensed' || (id === 'kampala' && country === 'KE')) throw new GlosError('INVALID_STATE', `no licence in ${country}`); } } as never,
      { kept: (id: string) => id !== 'unagreed' } as never,
      { notify: async (did: string, n: { title: string; body: string; link: string }) => void told.push({ to: did.replace('did:biz:', ''), title: n.title, body: n.body, link: n.link }) } as never,
    );
    return { svc, files, told, done, refuseWith: (why?: string) => void (refuse = why) };
  };
  const trader = { entityId: 'trader', name: 'Amani' };
  const agent = (entityId: string) => ({ entityId, name: 'Wanjiru' });
  const work = { fileKind: 'import' as const, fileId: 'imp_1', placeId: 'port-ke-mombasa', kinds: ['sea_container'], goods: 'Ceramic tiles, 2 containers' };

  it('starts from the file, and goes to the agents who work there and clear such goods — and to nobody else', () => {
    const { svc, told } = setup();
    expect(svc.fileView('import', 'imp_1', 'trader', NOW)).toMatchObject({ code: 'IMP-001', country: 'KE', way: 'import', mayPut: true, goods: 'Ceramic tiles, 2 containers', at: { placeId: 'port-ke-mombasa' } });
    const job = svc.put({ ...work, wantedBy: '2027-01-05', words: 'Free days end on the 6th' }, trader, NOW);
    expect(job).toMatchObject({ code: 'CLR-001', state: 'open', place: 'Mombasa', country: 'KE', told: 2, offers: [], until: '2027-01-27' });
    // One who works there, and one of the country who has not said what it clears. Not the livestock agent, nor one who may not offer.
    expect(told.map((t) => t.to)).toEqual(['mombasa', 'nairobi']);
    expect(told[0]).toMatchObject({ title: 'Clearing work at Mombasa', body: 'Ceramic tiles, 2 containers, to be cleared at Mombasa, Kenya, by 5 January 2027. Say your fee on your Clearing desk.', link: `/?clearjob=${job.jobId}` });
    expect(svc.fileView('import', 'imp_1', 'trader', NOW)).toMatchObject({ mayPut: false, job: { jobId: job.jobId } });
  });

  it('says to an agent what the goods are and how near it is, and whether it may offer — never who the trader is', () => {
    const { svc } = setup();
    svc.put(work, trader, NOW);
    const row = (id: string) => svc.workFor(id, NOW).items[0];
    expect(row('mombasa')).toMatchObject({ fits: 'place', goods: 'Ceramic tiles, 2 containers', traderCountry: 'KE', traderChecked: true, currency: 'KES' });
    expect(JSON.stringify(row('mombasa'))).not.toMatch(/Trader|trader"|IMP-001|Amani/);
    expect([row('nairobi').fits, row('nairobi').whyNot]).toEqual(['country', undefined]);
    expect([row('kampala').fits, row('kampala').whyNot]).toEqual(['country', 'licence']);
    expect([row('unchecked').whyNot, row('unagreed').whyNot, row('unlicensed').whyNot]).toEqual(['company', 'conduct', 'licence']);
    // A company that clears nothing is shown none of it, and nor is the trader.
    expect(svc.workFor('stranger', NOW).items).toEqual([]);
    expect(svc.workFor('trader', NOW).items).toEqual([]);
    // A stranger reads where and what kind, never the goods.
    const open = svc.openList({ placeId: 'port-ke-mombasa' }, NOW);
    expect(open).toHaveLength(1);
    expect(JSON.stringify(open)).not.toMatch(/tiles|trader/i);
    expect(svc.openList({ country: 'UG' }, NOW)).toEqual([]);
    expect([...svc.jobsByPlace(NOW)]).toEqual([['port-ke-mombasa', 1]]);
  });

  it('takes an agent’s fee, lets it change it and take it back, and tells the trader of each — an agent reads its own alone', () => {
    const { svc, told } = setup();
    const { jobId } = svc.put(work, trader, NOW);
    told.length = 0;
    expect(svc.offer(jobId, { amount: 45000, currency: 'kes', words: 'Two days' }, agent('nairobi'), NOW + 1).mine).toMatchObject({ amount: 45000, currency: 'KES', words: 'Two days' });
    svc.offer(jobId, { amount: 30000, currency: 'KES' }, agent('mombasa'), NOW + 2);
    // The same figure said again changes nothing and tells nobody.
    svc.offer(jobId, { amount: 30000, currency: 'KES' }, agent('mombasa'), NOW + 3);
    svc.offer(jobId, { amount: 28000, currency: 'KES' }, agent('mombasa'), NOW + 4);
    expect(told.map((t) => [t.to, t.title])).toEqual([['trader', 'IMP-001: a clearing agent offers'], ['trader', 'IMP-001: a clearing agent offers'], ['trader', 'IMP-001: an offer changed']]);
    expect(told[2]).toMatchObject({ body: 'Mombasa Ltd now offers to clear IMP-001 at Mombasa for KES 28,000.', link: '/?import=imp_1' });
    // In the order they came: the dearer one first, because it was first.
    const seen = svc.fileView('import', 'imp_1', 'trader', NOW).job!.offers;
    expect(seen.map((o) => [o.name, o.amount])).toEqual([['Nairobi Ltd', 45000], ['Mombasa Ltd', 28000]]);
    expect(seen[1].firm).toMatchObject({ id: 'mombasa' });
    expect(JSON.stringify(svc.workFor('mombasa', NOW))).not.toMatch(/45000|Nairobi/);
    svc.withdrawOffer(jobId, agent('nairobi'), NOW + 5);
    expect(told[3]).toMatchObject({ title: 'IMP-001: an offer was taken back' });
    expect(svc.fileView('import', 'imp_1', 'trader', NOW).job!.offers.map((o) => o.entityId)).toEqual(['mombasa']);
    expect(() => svc.withdrawOffer(jobId, agent('nairobi'), NOW + 6)).toThrow(/no offer on this work/);
  });

  it('refuses at the door, by name: who may not offer, no fee, a money that is none, and the trader’s own', () => {
    const { svc } = setup();
    const { jobId } = svc.put(work, trader, NOW);
    const fee = { amount: 100, currency: 'KES' };
    expect(() => svc.offer(jobId, fee, agent('unchecked'), NOW)).toThrow(/must check your business/);
    expect(() => svc.offer(jobId, fee, agent('unagreed'), NOW)).toThrow(/code of conduct first/);
    expect(() => svc.offer(jobId, fee, agent('unlicensed'), NOW)).toThrow(/no licence in KE/);
    expect(() => svc.offer(jobId, fee, agent('stranger'), NOW)).toThrow(/Only a clearing agent offers/);
    expect(() => svc.offer(jobId, fee, trader, NOW)).toThrow(/your own work/);
    expect(() => svc.offer(jobId, { amount: 0, currency: 'KES' }, agent('mombasa'), NOW)).toThrow(/above zero/);
    expect(() => svc.offer(jobId, { amount: 5, currency: 'KSH' }, agent('mombasa'), NOW)).toThrow(/KSH/);
    expect(() => svc.offer('cjob_none', fee, agent('mombasa'), NOW)).toThrow(/no such clearing work/);
  });

  it('refuses to put out what is not the trader’s, is out already, has an agent, or says too little', () => {
    const { svc, files } = setup();
    expect(() => svc.put(work, { entityId: 'stranger', name: 'X' }, NOW)).toThrow(/no such import, export or load/);
    expect(() => svc.put({ ...work, placeId: undefined, place: ' ' }, trader, NOW)).toThrow(/Choose the port/);
    expect(() => svc.put({ ...work, goods: ' ' }, trader, NOW)).toThrow(/what the goods are/);
    expect(() => svc.put({ ...work, wantedBy: '2026-12-20' }, trader, NOW)).toThrow(/is over/);
    expect(() => svc.put({ ...work, wantedBy: '2028-12-20' }, trader, NOW)).toThrow(/more than a year/);
    // A place that is not on the map is said in words; and ordinary goods need no kind: every agent of the country hears of them.
    expect(svc.put({ ...work, placeId: undefined, place: 'Kilindini gate 18', kinds: [] }, trader, NOW)).toMatchObject({ place: 'Kilindini gate 18', kinds: [], told: 3 });
    expect(() => svc.put(work, trader, NOW)).toThrow(/asked the agents about IMP-001 already/);
    files.imp_1 = { ...files.imp_1, agentEntityId: 'mombasa' };
    expect(() => svc.put(work, trader, NOW)).toThrow(/Mombasa Ltd clears IMP-001 already/);
    files.imp_1 = { ...files.imp_1, agentEntityId: undefined, open: false };
    expect(() => svc.put(work, trader, NOW)).toThrow(/needs no clearing agent any more/);
  });

  it('chosen: the agent is appointed at the file’s own door, its offer is its agreed fee, and the others hear that it is over', () => {
    const { svc, told, done } = setup();
    const { jobId } = svc.put(work, trader, NOW);
    const a = svc.offer(jobId, { amount: 45000, currency: 'KES', words: 'Two days' }, agent('nairobi'), NOW + 1).mine!;
    svc.offer(jobId, { amount: 30000, currency: 'KES' }, agent('mombasa'), NOW + 2);
    told.length = 0;
    const job = svc.choose(jobId, a.offerId, { ...trader, did: 'did:p:amani' }, { terms: { representation: 'direct' } as never }, NOW + 3);
    expect(done).toEqual(['appoint imp_1 nairobi by trader/Amani direct', 'quote imp_1 nairobi/Wanjiru 45000 KES Two days quiet', 'agree imp_1 trader/Amani']);
    expect(job).toMatchObject({ state: 'taken' });
    expect(told).toEqual([expect.objectContaining({ to: 'mombasa', title: 'Clearing work at Mombasa: another agent was chosen', body: 'The trader chose another agent for Ceramic tiles, 2 containers. You have nothing to do.' })]);
    expect(svc.workFor('mombasa', NOW + 4).items).toEqual([]);
    expect(() => svc.offer(jobId, { amount: 1, currency: 'KES' }, agent('mombasa'), NOW + 4)).toThrow(/no longer open/);
    expect(svc.staffList(NOW + 4)[0]).toMatchObject({ state: 'taken', takenBy: 'Nairobi Ltd', traderName: 'Trader Ltd', fileCode: 'IMP-001' });
  });

  it('an appointment refused at the file’s door changes nothing: the work stays open, the offers stand', () => {
    const { svc, told, done, refuseWith } = setup();
    const { jobId } = svc.put(work, trader, NOW);
    const a = svc.offer(jobId, { amount: 45000, currency: 'KES' }, agent('nairobi'), NOW + 1).mine!;
    told.length = 0;
    refuseWith('Sign the authorisation');
    expect(() => svc.choose(jobId, a.offerId, trader, undefined, NOW + 2)).toThrow(/Sign the authorisation/);
    expect([done, told]).toEqual([[], []]);
    expect(svc.fileView('import', 'imp_1', 'trader', NOW).job).toMatchObject({ state: 'open', offers: [{ entityId: 'nairobi' }] });
    expect(() => svc.choose(jobId, a.offerId, { entityId: 'stranger', name: 'X' }, undefined, NOW + 2)).toThrow(/no such clearing work/);
    expect(() => svc.choose(jobId, 'off_none', trader, undefined, NOW + 2)).toThrow(/no longer there/);
  });

  it('is over by itself: an agent appointed another way, the goods released, or its days up — and says so once to whom it matters', () => {
    const { svc, told, files } = setup();
    const { jobId } = svc.put(work, trader, NOW);
    svc.offer(jobId, { amount: 45000, currency: 'KES' }, agent('nairobi'), NOW + 1);
    svc.offer(jobId, { amount: 30000, currency: 'KES' }, agent('mombasa'), NOW + 2);
    told.length = 0;
    // The trader appointed one of the two from the list: the other hears it, the one appointed heard it at the file.
    files.imp_1 = { ...files.imp_1, agentEntityId: 'mombasa' };
    expect(svc.settle(NOW + 3)).toBe(1);
    expect(told.map((t) => [t.to, t.title])).toEqual([['nairobi', 'Clearing work at Mombasa: another agent was chosen']]);
    expect(svc.settle(NOW + 4)).toBe(0);
    // The appointment ended, and it is put out again: a new job with its own number, and this one runs out.
    files.imp_1 = { ...files.imp_1, agentEntityId: undefined };
    told.length = 0;
    const again = svc.put({ ...work, kinds: ['vehicles'] }, trader, NOW + 5);
    expect(again).toMatchObject({ code: 'CLR-002', told: 1 });
    svc.offer(again.jobId, { amount: 9, currency: 'KES' }, agent('nairobi'), NOW + 6);
    told.length = 0;
    expect(svc.settle(NOW + JOB_DAYS * DAY)).toBe(0);
    expect(svc.settle(NOW + JOB_DAYS * DAY + 5)).toBe(1);
    expect(told.map((t) => [t.to, t.title])).toEqual([['nairobi', 'Clearing work at Mombasa has ended'], ['trader', 'IMP-001: your request to the clearing agents has ended']]);
    // Wanted later than thirty days from now, it stands until the day after.
    const later = NOW + 31 * DAY;
    expect(svc.put({ ...work, wantedBy: '2027-04-01' }, trader, later)).toMatchObject({ until: '2027-04-02' });
    files.imp_1 = { ...files.imp_1, open: false };
    expect(svc.settle(later)).toBe(1);
    expect(svc.staffList(later)[0]).toMatchObject({ code: 'CLR-003', why: 'closed' });
  });

  it('taken off by the trader, and told to our staff where no agent heard of it at all', () => {
    const { svc, told, files } = setup();
    files.imp_2 = { ...files.imp_1, code: 'IMP-002', country: 'RO', place: 'Constanta', link: '/?import=imp_2' };
    const lonely = svc.put({ ...work, fileId: 'imp_2', placeId: 'port-ro-constanta', place: 'Constanta' }, trader, NOW);
    expect(lonely.told).toBe(0);
    expect(svc.staffWaiting(NOW)).toEqual([{ jobId: lonely.jobId, country: 'RO' }]);
    // Somebody of ours found one: it offers, and nobody of ours needs to look any longer.
    svc.offer(lonely.jobId, { amount: 80, currency: 'EUR' }, agent('nairobi'), NOW + 1);
    expect(svc.staffWaiting(NOW)).toEqual([]);
    told.length = 0;
    expect(svc.withdraw(lonely.jobId, trader, NOW + 2)).toMatchObject({ state: 'withdrawn' });
    expect(told).toEqual([expect.objectContaining({ to: 'nairobi', title: 'Clearing work at Constanța is no longer open', body: 'No clearing agent is needed any more for Ceramic tiles, 2 containers. You have nothing to do.' })]);
    expect(() => svc.withdraw(lonely.jobId, trader, NOW + 3)).toThrow(/no longer open/);
  });
});
