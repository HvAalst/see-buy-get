import { EntityService } from '../../foundation/entity/entity.service';
import { DidService } from '../../foundation/did/did.service';
import type { EventBus } from '../../foundation/events/event-bus.service';
import type { LedgerService } from '../../foundation/ledger/ledger.service';
import type { OperatorAccountService } from '../../foundation/entity/operator-account.service';
import type { MailService } from '../../foundation/mail/mail.service';
import { sameSigner } from '../../foundation/entity/same-person';
import type { PayoutService } from '../../foundation/payouts/payout.service';
import { MORNING_RUN_SIGNER, MorningPayoutRun } from './morning-payout.run';
import { ENGLISH_MAIL_WORDS } from '../../foundation/mail/mail.kit';
import type { SayValue } from './notice-words/say';

/**
 * THE MORNING PAYOUT RUN (the user, 2026-10-27: "Morning run, one approves"): raised by the system at 06:00 on each company's
 * own clock, once a day — and the system is not a person, so one member of staff may approve what it raised.
 */
describe('the morning payout run', () => {
  const at = (iso: string) => Date.parse(iso);
  const make = (sisters: Array<{ entityId: string; jurisdiction: string }>) => {
    const runFor = jest.fn(() => ({ day: 'x', raised: [{}], skipped: [] }));
    const run = new MorningPayoutRun({ sisters: () => sisters } as unknown as EntityService, { runFor } as unknown as PayoutService);
    return { run, runFor };
  };

  it('raises each company’s run once its own morning has come — once a day, by the system', () => {
    const { run, runFor } = make([{ entityId: 'ent_ke_mr1', jurisdiction: 'KE' }]);
    // 05:50 in Nairobi (UTC+3): not yet.
    expect(run.tick(at('2026-10-28T02:50:00Z'))).toEqual([]);
    expect(runFor).not.toHaveBeenCalled();
    // 06:05 in Nairobi: raised, by the morning run.
    expect(run.tick(at('2026-10-28T03:05:00Z'))).toEqual([{ entityId: 'ent_ke_mr1', day: '2026-10-28', raised: 1, skipped: 0 }]);
    expect(runFor).toHaveBeenCalledWith('ent_ke_mr1', at('2026-10-28T03:05:00Z'), MORNING_RUN_SIGNER);
    // Later the same day: not again.
    expect(run.tick(at('2026-10-28T09:00:00Z'))).toEqual([]);
    expect(runFor).toHaveBeenCalledTimes(1);
    // The next morning: again.
    expect(run.tick(at('2026-10-29T03:10:00Z'))).toHaveLength(1);
    expect(run.lastRanOn('ent_ke_mr1')).toBe('2026-10-29');
  });

  it('a run that fails is looked at by a person, not raised again every ten minutes', () => {
    const { run, runFor } = make([{ entityId: 'ent_ke_mr2', jurisdiction: 'KE' }]);
    runFor.mockImplementationOnce(() => {
      throw new Error('books unavailable');
    });
    expect(run.tick(at('2026-11-02T04:00:00Z'))).toEqual([]);
    expect(run.tick(at('2026-11-02T04:10:00Z'))).toEqual([]);
    expect(runFor).toHaveBeenCalledTimes(1);
  });

  it('a run with payouts in it is emailed to every member of staff who holds the money role — a run with none, to nobody', () => {
    const sent: Array<{ to: string; params: Record<string, unknown> }> = [];
    const mail = { send: jest.fn(async (_t: string, to: { address: string }, params: Record<string, unknown>) => (sent.push({ to: to.address, params }), true)) } as unknown as MailService;
    const staff = { list: () => [
      { email: 'amina@sbg.example', name: 'Amina', roles: ['money', 'support'] },
      { email: 'otieno@sbg.example', name: 'Otieno', roles: ['support'] },
      { email: 'baraka@sbg.example', name: 'Baraka', roles: ['money'], countries: ['KE', 'UG'] },
      // 2026-12-10 — money staff of another country only: not told of Kenya's run.
      { email: 'abebe@sbg.example', name: 'Abebe', roles: ['money'], countries: ['ET'] },
      { email: 'eden@sbg.example', name: 'Eden', roles: ['money'], countries: ['*'] },
    ] } as unknown as OperatorAccountService;
    const runFor = jest.fn(() => ({ day: 'x', raised: [{ amount: 1200 }, { amount: 350.5 }], skipped: [{}] }));
    const run = new MorningPayoutRun({ sisters: () => [{ entityId: 'ent_ke_mr3', jurisdiction: 'KE', name: 'SeeBuyGet Kenya', currency: 'KES' }] } as unknown as EntityService, { runFor } as unknown as PayoutService, staff, mail);
    run.tick(at('2026-10-28T03:05:00Z'));
    expect(sent.map((s) => s.to)).toEqual(['amina@sbg.example', 'baraka@sbg.example', 'eden@sbg.example']);
    expect(sent[0].params).toMatchObject({ company: 'SeeBuyGet Kenya', day: '2026-10-28', count: 2, skipped: 1 });
    // 2026-11-27 — a sum written the reader's way; its English as before.
    expect(ENGLISH_MAIL_WORDS.text((sent[0].params as { total: SayValue }).total)).toBe('KES 1,550.50');
    expect((mail.send as jest.Mock).mock.calls[0][0]).toBe('payout-run-waiting');
    // The next morning, nothing to pay: nobody is emailed.
    runFor.mockImplementationOnce(() => ({ day: 'y', raised: [], skipped: [] }));
    run.tick(at('2026-10-29T03:05:00Z'));
    expect(sent).toHaveLength(3);
  });

  it('every company switched on has its run raised, each on its own country’s morning — never one in draft, a partner or the group', () => {
    const dids = new DidService({ anchor: () => 'anchor' } as unknown as LedgerService, { publish: async () => undefined } as unknown as EventBus);
    const entities = new EntityService(dids);
    entities.seed();
    const nl = entities.activate(entities.createCompany({ kind: 'sister', jurisdiction: 'NL', name: 'SeeBuyGet Netherlands' }, 'Amina').entityId, 'Brian');
    const draft = entities.createCompany({ kind: 'sister', jurisdiction: 'BG', name: 'SeeBuyGet Bulgaria' }, 'Amina');
    const partner = entities.createCompany({ kind: 'partner', jurisdiction: 'KE', name: 'Kilima Movers' }, 'Amina');
    const runFor = jest.fn((entityId: string, now: number, by: unknown) => ({ day: `${entityId}@${now}`, raised: [] as unknown[], skipped: [] as unknown[], by }));
    const run = new MorningPayoutRun(entities, { runFor } as unknown as PayoutService);
    const switchedOn = entities.sisters().map((e) => e.entityId).sort();
    expect(switchedOn).toEqual(expect.arrayContaining(['sbg-ke', 'sbg-et', nl.entityId]));
    // 04:00 UTC on a December Monday: 07:00 in Nairobi and Addis Ababa, 05:00 in Amsterdam — not yet there.
    expect(run.tick(at('2026-12-14T04:00:00Z')).map((r) => r.entityId).sort()).toEqual(switchedOn.filter((id) => id !== nl.entityId));
    // 05:10 UTC: 06:10 in Amsterdam.
    expect(run.tick(at('2026-12-14T05:10:00Z')).map((r) => r.entityId)).toEqual([nl.entityId]);
    // Every company switched on, once, by the system; none other.
    const raisedFor = runFor.mock.calls.map((c) => c[0]);
    expect([...raisedFor].sort()).toEqual(switchedOn);
    expect(runFor.mock.calls.every((c) => c[2] === MORNING_RUN_SIGNER)).toBe(true);
    for (const never of [draft.entityId, partner.entityId, entities.group().entityId]) expect(raisedFor).not.toContain(never);
    // The draft switched on later that day: its run is raised at the next tick, the same day.
    entities.activate(draft.entityId, 'Brian');
    expect(run.tick(at('2026-12-14T05:20:00Z')).map((r) => r.entityId)).toEqual([draft.entityId]);
  });

  it('the system is not a person: one member of staff may approve what it raised', () => {
    expect(sameSigner(MORNING_RUN_SIGNER, { name: 'Achieng Otieno', key: 'rk_staff_1' })).toBe(false);
    expect(sameSigner(MORNING_RUN_SIGNER, { name: 'Achieng', key: 'typed:Achieng' })).toBe(false);
  });
});
