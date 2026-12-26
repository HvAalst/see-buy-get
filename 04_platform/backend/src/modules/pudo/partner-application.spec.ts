import { APPLICATION_KEPT_DAYS, APPLICATIONS_OPEN, PartnerApplicationService } from './partner-application.service';

/**
 * 2026-12-26 — A COMPANY APPLIES TO BECOME A PARTNER (the owner: the page at seebuyget.com/partner). The doors, the emails and the draft
 * company are tested over the wire (test/carriers-sell.e2e-spec.ts). Here, what time and numbers do: what the data page promises — an
 * answered one goes after 180 days, whether anybody looks or not — and what one address may have waiting.
 */
const DAY = 86_400_000;
const NOW = Date.parse('2026-12-26T10:00:00Z');
const BODY = { company: 'Lake Couriers', country: 'UG', contact: 'Sarah', email: 'office@lake.example', phone: '+256 772 123 456', about: 'We bring parcels from Kampala to Jinja with six vans.' };

function aDesk() {
  const invited: string[] = [];
  const entities = { createCompany: ({ name }: { name: string }) => ({ entityId: `partner-${name.toLowerCase().replace(/\s/g, '-')}` }) };
  const members = { invite: (entityId: string) => void invited.push(entityId) };
  return { desk: new PartnerApplicationService(entities as never, members as never), invited };
}

describe('applications to become a partner', () => {
  it('an answered one is deleted 180 days after the answer by the hourly look, though nobody opens the list; one that waits stays', async () => {
    const { desk } = aDesk();
    const answered = (await desk.apply(BODY, NOW)).reference;
    const waits = (await desk.apply({ ...BODY, company: 'Hill Riders' }, NOW)).reference;
    await desk.decide(answered, false, 'We have a carrier there now', 'Ada', NOW + DAY);
    const last = NOW + DAY + APPLICATION_KEPT_DAYS * DAY;
    desk.staffWaiting(last);
    expect(desk.countriesOf(answered)).toEqual(['UG']);
    expect(desk.staffWaiting(last + 1)).toEqual([{ reference: waits, country: 'UG' }]);
    expect(desk.countriesOf(answered)).toBeNull();
    expect(desk.countriesOf(waits)).toEqual(['UG']);
  });

  it('one address or number has a few waiting at most; once one is answered it may send another', async () => {
    const { desk } = aDesk();
    const sent: string[] = [];
    for (let i = 0; i < APPLICATIONS_OPEN; i += 1) sent.push((await desk.apply({ ...BODY, company: `Company ${i}` }, NOW)).reference);
    await expect(desk.apply({ ...BODY, email: 'another@lake.example' }, NOW)).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    // Somebody else, from another address and number, is not held up by it.
    await expect(desk.apply({ ...BODY, email: 'other@hill.example', phone: '+256772000001' }, NOW)).resolves.toBeDefined();
    await desk.decide(sent[0], false, 'Not in this district', 'Ada', NOW);
    await expect(desk.apply(BODY, NOW)).resolves.toBeDefined();
  });

  it('gone on with once: its company is made and its person invited one time, and never after a no', async () => {
    const { desk, invited } = aDesk();
    const yes = (await desk.apply(BODY, NOW)).reference;
    await desk.decide(yes.toLowerCase(), true, undefined, 'Ada', NOW);
    await expect(desk.decide(yes, true, undefined, 'Ben', NOW)).rejects.toMatchObject({ code: 'INVALID_STATE' });
    const no = (await desk.apply({ ...BODY, company: 'Hill Riders' }, NOW)).reference;
    await expect(desk.decide(no, false, '  ', 'Ada', NOW)).rejects.toMatchObject({ code: 'FIELD_REQUIRED' });
    await desk.decide(no, false, 'Not in this district', 'Ada', NOW);
    await expect(desk.decide(no, true, undefined, 'Ben', NOW)).rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect(invited).toEqual(['partner-lake-couriers']);
  });
});
