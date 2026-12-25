import { useCountryRuleBook } from './country-checklist';
import { FleetPapersDueService, PAPERS_AFTER_LAST_DAYS, PAPERS_FIRST_DAYS, PAPERS_LAST_DAYS, PAPERS_RELEASE_DAYS, type PapersDue } from './fleet-papers-due.service';
import type { FleetManager } from './fleet.types';

/*
 * 2026-12-25 — A FLEET SIGNED UP WITHOUT ITS PAPERS IS REMINDED, AND IN THE END LET GO. What these hold: an email after 3 days
 * and one after 10, each once; the sign-up removed after 30 days and never without the last reminder a week before; papers
 * that came back start the clock again; a fleet whose papers are in, one staff registered, and one in a country that turned
 * the rule off are left alone; and nothing of the person stays in what is kept.
 */
describe('a fleet signed up without its papers', () => {
  const T0 = Date.parse('2026-12-01T09:00:00Z');
  const DAY = 86_400_000;
  const iso = (ms: number) => new Date(ms).toISOString();
  type Sent = { template: string; to: string; params: Record<string, unknown> };

  const fleet = (over: Partial<FleetManager> = {}): FleetManager =>
    ({ did: 'did:glos:fleet-a', companyName: 'Kilima Logistics', status: 'DRAFT', signedUpAt: iso(T0), createdAt: iso(T0), jurisdiction: 'NL', contactEmail: 'office@kilima.example', ...over }) as FleetManager;

  const build = (fleets: FleetManager[], opts: { mailWorks?: () => boolean; off?: string[] } = {}) => {
    const sent: Sent[] = [];
    const released: string[] = [];
    const dropped: Array<[string, string]> = [];
    const managers = {
      list: () => fleets.filter((m) => !released.includes(m.did)),
      // The record's own check: only a fleet that signed itself up and whose papers are with the fleet.
      releaseSignup: (did: string) => {
        const m = fleets.find((f) => f.did === did && !released.includes(did));
        if (!m || m.status !== 'DRAFT' || !m.signedUpAt) return undefined;
        released.push(did);
        return { company: m.companyName };
      },
    };
    const persons = { dropRole: (role: string, did: string) => void dropped.push([role, did]) };
    const mail = { send: async (template: string, to: { address: string }, params: Record<string, unknown>) => ((opts.mailWorks?.() ?? true) ? (sent.push({ template, to: to.address, params }), true) : false) };
    useCountryRuleBook({ answerOf: (country: string, item: string) => (item === 'signup_papers' && opts.off?.includes(country) ? { on: false } : undefined) } as never);
    const due = new FleetPapersDueService(managers as never, persons as never, mail as never);
    const kept = (due as unknown as { due: Map<string, PapersDue> }).due;
    kept.clear();
    return { due, sent, released, dropped, kept };
  };

  afterEach(() => useCountryRuleBook(undefined));

  it('is reminded after 3 days and after 10, each once, and told the day', async () => {
    const { due, sent } = build([fleet()]);
    expect([PAPERS_FIRST_DAYS, PAPERS_LAST_DAYS, PAPERS_RELEASE_DAYS, PAPERS_AFTER_LAST_DAYS]).toEqual([3, 10, 30, 7]);
    expect(await due.sweep(T0 + 2 * DAY)).toEqual({ reminded: 0, released: 0 });
    expect(await due.sweep(T0 + 3 * DAY)).toEqual({ reminded: 1, released: 0 });
    expect(await due.sweep(T0 + 4 * DAY)).toEqual({ reminded: 0, released: 0 });
    expect(await due.sweep(T0 + 10 * DAY)).toEqual({ reminded: 1, released: 0 });
    expect(await due.sweep(T0 + 20 * DAY)).toEqual({ reminded: 0, released: 0 });
    expect(sent.map((m) => [m.template, m.to, m.params.stage, m.params.by])).toEqual([
      ['fleet-papers-due', 'office@kilima.example', 'first', iso(T0 + 30 * DAY)],
      ['fleet-papers-due', 'office@kilima.example', 'last', iso(T0 + 30 * DAY)],
    ]);
    expect(sent[0].params).toMatchObject({ company: 'Kilima Logistics', since: iso(T0), days: 30 });
  });

  it('is removed after 30 days: the record, its person’s role, and an email that says so — once', async () => {
    const { due, sent, released, dropped, kept } = build([fleet()]);
    await due.sweep(T0 + 3 * DAY);
    await due.sweep(T0 + 10 * DAY);
    expect(await due.sweep(T0 + 30 * DAY - 1)).toEqual({ reminded: 0, released: 0 });
    expect(released).toEqual([]);
    expect(await due.sweep(T0 + 30 * DAY)).toEqual({ reminded: 0, released: 1 });
    expect(released).toEqual(['did:glos:fleet-a']);
    expect(dropped).toEqual([['fleet_manager', 'did:glos:fleet-a']]);
    expect(sent[2]).toMatchObject({ to: 'office@kilima.example', params: { stage: 'released', company: 'Kilima Logistics', days: 30 } });
    expect(await due.sweep(T0 + 31 * DAY)).toEqual({ reminded: 0, released: 0 });
    expect(sent).toHaveLength(3);
    // What is kept of it: its dates and its country. No name, no address, no number.
    expect(kept.get('did:glos:fleet-a')).toEqual({ since: iso(T0), first: iso(T0 + 3 * DAY), last: iso(T0 + 10 * DAY), released: iso(T0 + 30 * DAY), country: 'NL' });
    expect(JSON.stringify([...kept.values()])).not.toMatch(/Kilima|kilima\.example/);
  });

  it('is never removed without the last reminder a week before: found late, it is warned first and the day moves', async () => {
    const { due, sent, released } = build([fleet()]);
    // Nothing swept until day 40 (the rule switched on late, or the server was away).
    expect(await due.sweep(T0 + 40 * DAY)).toEqual({ reminded: 1, released: 0 });
    expect(sent[0].params).toMatchObject({ stage: 'last', by: iso(T0 + 47 * DAY) });
    expect(await due.sweep(T0 + 46 * DAY)).toEqual({ reminded: 0, released: 0 });
    expect(released).toEqual([]);
    expect(await due.sweep(T0 + 47 * DAY)).toEqual({ reminded: 0, released: 1 });
  });

  it('a reminder that could not be sent is not counted as sent: it goes at the next pass, and nothing is removed meanwhile', async () => {
    let works = false;
    const { due, sent, released } = build([fleet()], { mailWorks: () => works });
    expect(await due.sweep(T0 + 3 * DAY)).toEqual({ reminded: 0, released: 0 });
    expect(await due.sweep(T0 + 35 * DAY)).toEqual({ reminded: 0, released: 0 });
    expect(released).toEqual([]);
    works = true;
    expect(await due.sweep(T0 + 36 * DAY)).toEqual({ reminded: 1, released: 0 });
    expect(sent[0].params).toMatchObject({ stage: 'last', by: iso(T0 + 43 * DAY) });
  });

  it('papers that came back start the clock again, from the day they came back', async () => {
    const m = fleet();
    const { due, sent, released } = build([m]);
    await due.sweep(T0 + 3 * DAY);
    await due.sweep(T0 + 10 * DAY);
    // Sent on day 12, sent back by our staff on day 20.
    m.status = 'KYC_PENDING';
    expect(await due.sweep(T0 + 15 * DAY)).toEqual({ reminded: 0, released: 0 });
    m.status = 'DRAFT';
    m.kycRejection = { reason: 'The licence in the photo ran out in March.', at: iso(T0 + 20 * DAY) };
    expect(await due.sweep(T0 + 30 * DAY)).toEqual({ reminded: 1, released: 0 });
    expect(released).toEqual([]);
    expect(sent[2].params).toMatchObject({ stage: 'last', since: iso(T0 + 20 * DAY), by: iso(T0 + 50 * DAY) });
    expect(await due.sweep(T0 + 50 * DAY)).toEqual({ reminded: 0, released: 1 });
  });

  it('leaves alone a fleet whose papers are in or checked, one staff registered, and one in a country that turned this off', async () => {
    const fleets = [
      fleet({ did: 'did:glos:pending', status: 'KYC_PENDING' }),
      fleet({ did: 'did:glos:approved', status: 'APPROVED' }),
      fleet({ did: 'did:glos:active', status: 'ACTIVE' }),
      fleet({ did: 'did:glos:by-staff', signedUpAt: undefined }),
      fleet({ did: 'did:glos:in-ke', jurisdiction: 'KE' }),
    ];
    const { due, sent, released } = build(fleets, { off: ['KE'] });
    for (const day of [3, 10, 30, 60]) expect(await due.sweep(T0 + day * DAY)).toEqual({ reminded: 0, released: 0 });
    expect(sent).toEqual([]);
    expect(released).toEqual([]);
  });

  it('says beside the sign-up the day it is removed — only for a sign-up that waits', async () => {
    const m = fleet();
    const { due } = build([m, fleet({ did: 'did:glos:in-ke', jurisdiction: 'KE' })], { off: ['KE'] });
    expect(due.papersBy(m, T0 + DAY)).toBe(iso(T0 + 30 * DAY));
    await due.sweep(T0 + 3 * DAY);
    await due.sweep(T0 + 10 * DAY);
    expect(due.papersBy(m, T0 + 12 * DAY)).toBe(iso(T0 + 30 * DAY));
    expect(due.papersBy(fleet({ status: 'KYC_PENDING' }), T0 + DAY)).toBeUndefined();
    expect(due.papersBy(fleet({ signedUpAt: undefined }), T0 + DAY)).toBeUndefined();
    expect(due.papersBy(fleet({ did: 'did:glos:in-ke', jurisdiction: 'KE' }), T0 + DAY)).toBeUndefined();
    // Found late and not warned yet: a week from now, never a day already gone.
    expect(due.papersBy(fleet({ did: 'did:glos:late' }), T0 + 40 * DAY)).toBe(iso(T0 + 47 * DAY));
  });

  it('with no mail to send by, nothing is reminded and nothing is removed', async () => {
    const m = fleet();
    const due = new FleetPapersDueService({ list: () => [m], releaseSignup: () => ({ company: m.companyName }) } as never, { dropRole: () => undefined } as never, undefined);
    expect(await due.sweep(T0 + 60 * DAY)).toEqual({ reminded: 0, released: 0 });
  });
});
