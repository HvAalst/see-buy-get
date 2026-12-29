import { Test } from '@nestjs/testing';
import { EmptyDepotService } from './empty-depot.service';
import { NotificationService } from './notification.service';
import { ContainerBoxService } from './container-box.service';
import { ContactCardService } from './contact-card.service';
import { DispatchService } from './dispatch.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { DidService } from '../../foundation/did/did.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { EventBus } from '../../foundation/events/event-bus.service';

/**
 * Y4 — a yard that wants to be findable, and what is on its way to it.
 *
 * What these tests defend is the seam. The two sources are never added together, the position is the
 * yard's own words and never ours, and the thing we actually contribute to somebody's planning is the
 * INBOUND list — which is the half a gate man with a notebook cannot have. There is no slot, no row and
 * no tier anywhere in here, and that is the design rather than an omission.
 */
describe('a yard that says it holds empties', () => {
  let depots: EmptyDepotService;
  /** What the yard's bell was sent: who to, and the notice. */
  let told: Array<{ to: string; notice: { kind: string; title: string; body: string; link?: string } }>;
  let boxes: ContainerBoxService;
  let cards: ContactCardService;
  let entities: EntityService;
  let yardId: string;
  let otherYardId: string;
  /** The legs that name a depot, and where each has got to. */
  let legs: Record<string, { code: string; emptyRun?: boolean; pickedUpAt?: string; deliveredAt?: string }>;

  beforeEach(async () => {
    legs = {};
    told = [];
    const moduleRef = await Test.createTestingModule({
      providers: [
        EmptyDepotService,
        { provide: NotificationService, useValue: { notify: async (to: string, notice: never) => void told.push({ to, notice }) } },
        ContactCardService,
        ContainerBoxService,
        EntityService,
        DidService,
        LedgerService,
        EventBus,
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        {
          provide: DispatchService,
          useValue: {
            requireFreightPublic: (freightId: string) => {
              if (!legs[freightId]) throw new Error(`no such freight ${freightId}`);
              return { freightId, ...legs[freightId] };
            },
          },
        },
      ],
    }).compile();
    entities = moduleRef.get(EntityService);
    entities.seed();
    depots = moduleRef.get(EmptyDepotService);
    boxes = moduleRef.get(ContainerBoxService);
    cards = moduleRef.get(ContactCardService);
    yardId = entities.createCompany({ kind: 'partner', jurisdiction: 'ke', name: 'Athi River Empties' }, 'Amina').entityId;
    otherYardId = entities.createCompany({ kind: 'partner', jurisdiction: 'ke', name: 'Mombasa Road Yard' }, 'Amina').entityId;
  });

  /** A box whose leg home names this yard, at whatever stage the test wants it. */
  const heading = (containerNo: string, entityId: string, stage: 'posted' | 'moving' | 'arrived', freightId = `frt_${containerNo}`) => {
    legs[freightId] = {
      code: `FRT-${containerNo.slice(-3)}`,
      emptyRun: true,
      ...(stage === 'moving' || stage === 'arrived' ? { pickedUpAt: new Date(Date.now() - 86_400_000).toISOString() } : {}),
      ...(stage === 'arrived' ? { deliveredAt: new Date().toISOString() } : {}),
    };
    boxes.see(containerNo, { returnFreightId: freightId, returnDepot: 'Athi River Empties', returnDepotEntityId: entityId });
  };

  it('is a company that says so, and says it in its own words', () => {
    const depot = depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'ke', note: 'Gate open 6am to 6pm' }, 'Amina');
    expect(depot).toMatchObject({ entityId: yardId, placeLabel: 'Athi River empty yard', country: 'KE', saidBy: 'Amina' });
    // Never checked, because we run no yards and have nothing to check it against — the same as an
    // agent's advertisement, and the same as an importer's free days.
    expect(() => depots.declare(yardId, { placeLabel: '  ', country: 'KE' }, 'Amina')).toThrow(/what the yard is called/);
    expect(() => depots.declare(yardId, { placeLabel: 'X', country: 'Kenya' }, 'Amina')).toThrow(/two-letter/);
  });

  it('records the position the yard writes, and never assigns one', () => {
    depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina');
    const register = depots.say(yardId, 'csqu3054383', { position: 'C-12, third row' }, 'Gate');
    expect(register.said).toHaveLength(1);
    expect(register.said[0]).toMatchObject({ containerNo: 'CSQU3054383', position: 'C-12, third row', by: 'Gate' });
    // Nothing anywhere decides where a box goes. Recording a position and assigning one are different
    // jobs, and only the first is honestly ours: we have never seen this yard.
    expect(JSON.stringify(register)).not.toMatch(/slot|tier|stack|assign/i);
    // The number is checked like any other, because a register keyed to a typo is a box nobody can find.
    expect(() => depots.say(yardId, 'CSQU3054384', {}, 'Gate')).toThrow(/check digit/);
  });

  it('treats saying it twice as a correction, not a second box', () => {
    depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina');
    depots.say(yardId, 'CSQU3054383', { position: 'C-12' }, 'Gate');
    const after = depots.say(yardId, 'CSQU3054383', { position: 'A-01, moved this morning' }, 'Gate');
    expect(after.said).toHaveLength(1);
    expect(after.said[0].position).toBe('A-01, moved this morning');
    expect(depots.gone(yardId, 'csqu3054383').said).toHaveLength(0);
  });

  it('keeps what the yard SAYS apart from what we DERIVED, and never adds them up', () => {
    depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina');
    heading('CSQU3054383', yardId, 'arrived');
    heading('MSCU1234566', yardId, 'arrived');
    depots.say(yardId, 'CSQU3054383', { position: 'C-12' }, 'Gate');
    depots.say(yardId, 'TGHU7654320', {}, 'Gate');

    const register = depots.registerOf(yardId);
    expect(register.said.map((s) => s.containerNo)).toEqual(['CSQU3054383', 'TGHU7654320']);
    expect(register.derived.map((d) => d.containerNo)).toEqual(['CSQU3054383', 'MSCU1234566']);
    // Two of them, one in both, and no total anywhere: the yard's claim can be stale and our derivation
    // is incomplete by construction, so a single number would be a false inventory.
    expect(register.inBoth).toBe(1);
    expect(register).not.toHaveProperty('total');
    expect(register.basis).toContain('never added together');
  });

  /**
   * THE HALF THAT IS ACTUALLY OURS. "Yard management is mainly about smart planning" — and the input that
   * planning needs, which a yard cannot get for itself, is what is coming and when. We have it because
   * the leg home is on the board.
   */
  it('tells the yard what is on its way, which is the planning input it cannot get', () => {
    depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina');
    heading('CSQU3054383', yardId, 'arrived');
    heading('MSCU1234566', yardId, 'moving');
    heading('TGHU7654320', yardId, 'posted');

    const register = depots.registerOf(yardId);
    expect(register.derived.map((d) => d.containerNo)).toEqual(['CSQU3054383']);
    expect(register.inbound.map((i) => `${i.containerNo}:${i.state}`)).toEqual(['MSCU1234566:moving', 'TGHU7654320:posted']);
    // Empty or not is on the row, because a yard plans differently for an empty than for one that still
    // has to be stripped. That is as far as the planning help goes, deliberately.
    expect(register.inbound.every((i) => i.empty)).toBe(true);
  });

  it('puts a box on the yard that was NAMED, never on one that matches a label', () => {
    depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina');
    depots.declare(otherYardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina');
    heading('CSQU3054383', otherYardId, 'arrived');
    // Two yards calling themselves the same thing is ordinary, and a guess would put somebody else's box
    // on somebody else's register.
    expect(depots.registerOf(yardId).derived).toHaveLength(0);
    expect(depots.registerOf(otherYardId).derived).toHaveLength(1);
  });

  it('finds yards alphabetically, never ranked, and counts without numbering', () => {
    depots.declare(otherYardId, { placeLabel: 'Mombasa Road yard', country: 'KE' }, 'Amina');
    depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina');
    heading('CSQU3054383', yardId, 'arrived');
    depots.say(yardId, 'MSCU1234566', {}, 'Gate');

    const found = depots.list({ country: 'ke' });
    expect(found.map((d) => d.placeLabel)).toEqual(['Athi River empty yard', 'Mombasa Road yard']);
    const athi = found[0];
    // Counts travel; the numbers do not. Which boxes stand in a yard is a map of another company's
    // assets, and a haulier deciding where to drive needs the yard, not its inventory.
    expect(athi).toMatchObject({ saidCount: 1, derivedCount: 1, inboundCount: 0 });
    expect(JSON.stringify(found)).not.toContain('CSQU3054383');
    expect(depots.list({ country: 'ET' })).toHaveLength(0);
    expect(depots.list({ text: 'athi' }).map((d) => d.entityId)).toEqual([yardId]);
  });

  it('drops out of the finder when it closes, and keeps what it held', () => {
    depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina');
    depots.say(yardId, 'CSQU3054383', { position: 'C-12' }, 'Gate');
    depots.close(yardId, 'Amina');
    expect(depots.list()).toHaveLength(0);
    // Marked, never deleted: it held those boxes last month, and the register still says so.
    expect(depots.registerOf(yardId)).toMatchObject({ closed: true });
    expect(depots.registerOf(yardId).said).toHaveLength(1);
    // And a yard that comes back is the same yard, with its boxes where it left them.
    depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina');
    expect(depots.registerOf(yardId)).toMatchObject({ closed: false });
    expect(depots.registerOf(yardId).said).toHaveLength(1);
  });

  it('refuses a register for a company that never said it holds empties', () => {
    expect(() => depots.registerOf(otherYardId)).toThrow(/has not said it holds empties/);
    expect(() => depots.say(otherYardId, 'CSQU3054383', {}, 'Gate')).toThrow(/has not said it holds empties/);
  });
  it('places a yard by its NAME when nobody dropped a pin, and says which it did', () => {
    /*
     * A haulier is going to drive there. A pin the yard dropped is them pointing at their own gate; a
     * point worked out from their name is the middle of a town, which is a direction and not an
     * address. The finder carries both and says which, so no screen can show the second as the first.
     */
    const svc = depots;
    svc.declare(yardId, { placeLabel: 'Mombasa yard', country: 'KE' }, 'Hans');
    svc.declare(otherYardId, { placeLabel: 'Our gate', country: 'KE', location: { lat: -4.0619, lng: 39.6417 } }, 'Hans');

    const rows = svc.list();
    const named = rows.find((r) => r.entityId === yardId)!;
    const pinned = rows.find((r) => r.entityId === otherYardId)!;

    expect(named.locationFrom).toBe('name');
    expect(named.location).toBeDefined();
    expect(pinned.locationFrom).toBe('pin');
    expect(pinned.location).toEqual({ lat: -4.0619, lng: 39.6417 });
  });

  it('takes the pin of its own entry where the register has none, and says it is a pin (2026-12-29)', () => {
    depots.declare(yardId, { placeLabel: 'Mombasa yard', country: 'KE' }, 'Hans');
    cards.set(yardId, { location: { lat: -4.0435, lng: 39.6682 } }, 'Grace');
    const row = depots.list().find((r) => r.entityId === yardId)!;
    expect(row).toMatchObject({ location: { lat: -4.0435, lng: 39.6682 }, locationFrom: 'pin' });
    // The pin it put in the register itself comes first: it is the one it gave for this yard.
    depots.declare(yardId, { placeLabel: 'Mombasa yard', country: 'KE', location: { lat: -4.06, lng: 39.64 } }, 'Hans');
    expect(depots.list().find((r) => r.entityId === yardId)!.location).toEqual({ lat: -4.06, lng: 39.64 });
  });

  it('gives a yard whose name means nothing to us no point at all', () => {
    // Rather than a pin on the capital. An absence is a fact a reader can act on; a wrong pin is not.
    const svc = depots;
    svc.declare(yardId, { placeLabel: 'Zzzq depot', country: 'KE' }, 'Hans');
    const [row] = svc.list({ text: 'Zzzq' });
    expect(row.location).toBeUndefined();
    expect(row.locationFrom).toBeUndefined();
  });

  /*
   * 2026-12-02 — WHO MAY CORRECT A YARD'S ENTRY (the owner: "Both can correct it. However the status can be overriden by
   * the Yard"). A haulier who drove there says what they found, beside the yard's words; the yard says again that it
   * holds empties, and that stands. Both stay on the record.
   */
  describe('a visitor says what they found, and the yard has the last word', () => {
    const T0 = Date.parse('2026-12-01T08:00:00Z');
    const haulier = () => ({ id: otherYardId, name: 'Mombasa Road Yard' });

    beforeEach(() => {
      depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina', T0);
    });

    it('an entry nobody has questioned is the yard’s word alone', () => {
      expect(depots.registerOf(yardId)).toMatchObject({ status: 'stated', visits: [] });
      expect(depots.list()[0]).toMatchObject({ status: 'stated', visits: [] });
    });

    it('a visitor’s account stands beside the yard’s entry, named and dated, and questions it', () => {
      const after = depots.visit(yardId, haulier(), { found: 'nothing', note: '  Gate man said none since Friday  ' }, T0 + 3_600_000);
      expect(after.status).toBe('questioned');
      expect(after.visits).toEqual([{ byId: otherYardId, byName: 'Mombasa Road Yard', found: 'nothing', note: 'Gate man said none since Friday', at: '2026-12-01T09:00:00.000Z' }]);
      // Beside, never over: what the yard said is untouched, and the finder carries both.
      expect(after.said).toEqual([]);
      const row = depots.list({}, T0 + 3_600_000).find((d) => d.entityId === yardId)!;
      expect(row).toMatchObject({ status: 'questioned', saidBy: 'Amina' });
      expect(row.visits).toHaveLength(1);
    });

    it('the yard is told, in its own bell, with a link that opens its Yard screen', () => {
      depots.visit(yardId, haulier(), { found: 'nothing' }, T0 + 1000);
      expect(told).toHaveLength(1);
      expect(told[0].to).toBe(entities.get(yardId).did);
      expect(told[0].notice).toMatchObject({
        kind: 'yard_account',
        title: 'Mombasa Road Yard says what they found at your yard',
        body: 'Mombasa Road Yard went to Athi River empty yard and found no empty containers there. It is shown beside your entry. Open your yard to answer.',
        link: '/?go=yard',
      });
      depots.visit(yardId, haulier(), { found: 'closed' }, T0 + 2000);
      expect(told[1].notice.body).toBe('Mombasa Road Yard went to Athi River empty yard and found it closed. It is shown beside your entry. Open your yard to answer.');
      // A refused account tells nobody anything.
      expect(() => depots.visit(yardId, haulier(), { found: 'plenty' })).toThrow();
      expect(told).toHaveLength(2);
    });

    it('whoever gave the account is told when the yard answers — a company in its bell, a fleet in the Fleet app’s — once', () => {
      depots.visit(yardId, haulier(), { found: 'nothing' }, T0 + 1000);
      depots.visit(yardId, { id: 'did:glos:fleet:rift', name: 'Rift Valley Hauliers' }, { found: 'closed' }, T0 + 2000);
      told.length = 0;
      depots.confirm(yardId, 'Gate', T0 + 3000);
      expect(told.map((x) => [x.to, x.notice.kind, x.notice.link])).toEqual([
        [entities.get(otherYardId).did, 'yard_answered', '/?go=yard'],
        ['did:glos:fleet:rift', 'yard_answered', '/?go=sites'],
      ]);
      expect(told[0].notice).toMatchObject({
        title: 'Athi River empty yard answers what you found',
        body: 'Athi River empty yard says again that it holds empty containers. Your words stay on its entry, marked as answered.',
      });
      // Answering again tells nobody twice: there is nothing left unanswered.
      depots.confirm(yardId, 'Gate', T0 + 4000);
      expect(told).toHaveLength(2);
    });

    it('an account stops counting after twenty days: still shown, as old, and the entry is the yard’s word again', () => {
      const DAY = 86_400_000;
      depots.visit(yardId, haulier(), { found: 'nothing' }, T0);
      // On the twentieth day it still counts; the day after, it does not.
      expect(depots.registerOf(yardId, T0 + 20 * DAY).status).toBe('questioned');
      const later = depots.registerOf(yardId, T0 + 20 * DAY + 1);
      expect(later.status).toBe('stated');
      expect(later.visits).toEqual([expect.objectContaining({ byName: 'Mombasa Road Yard', found: 'nothing', old: true })]);
      expect(depots.list({}, T0 + 21 * DAY)[0]).toMatchObject({ status: 'stated' });
      // Nothing was written by the passing of time: read earlier, it is as it was.
      expect(depots.registerOf(yardId, T0 + DAY).visits[0].old).toBeUndefined();
      // A fresh account beside an old one questions the entry again; the old one stays old.
      const third = entities.createCompany({ kind: 'partner', jurisdiction: 'ke', name: 'Kilindini Hauliers' }, 'Amina').entityId;
      const fresh = depots.visit(yardId, { id: third, name: 'Kilindini Hauliers' }, { found: 'closed' }, T0 + 25 * DAY);
      expect(fresh.status).toBe('questioned');
      expect(fresh.visits.map((v) => Boolean(v.old))).toEqual([false, true]);
      // An answered account is never "old": it was answered, which is the stronger fact.
      const answered = depots.confirm(yardId, 'Gate', T0 + 26 * DAY);
      expect(depots.registerOf(yardId, T0 + 90 * DAY).visits.every((v) => v.answeredAt && !v.old)).toBe(true);
      expect(answered.status).toBe('confirmed');
    });

    it('how many accounts the yard answered in the last ninety days is counted, and a replaced account does not shrink it', () => {
      const DAY = 86_400_000;
      const third = entities.createCompany({ kind: 'partner', jurisdiction: 'ke', name: 'Kilindini Hauliers' }, 'Amina').entityId;
      expect(depots.registerOf(yardId, T0).answered90).toBe(0);
      depots.visit(yardId, haulier(), { found: 'nothing' }, T0);
      depots.visit(yardId, { id: third, name: 'Kilindini Hauliers' }, { found: 'closed' }, T0 + 1000);
      // Two accounts answered at once count as two; answering with nothing to answer counts as none.
      expect(depots.confirm(yardId, 'Gate', T0 + DAY).answered90).toBe(2);
      expect(depots.confirm(yardId, 'Gate', T0 + 2 * DAY).answered90).toBe(2);
      // The same company comes again: its newer account replaces its older one, and the count still grows.
      depots.visit(yardId, haulier(), { found: 'closed' }, T0 + 30 * DAY);
      expect(depots.registerOf(yardId, T0 + 30 * DAY).answered90).toBe(2);
      expect(depots.confirm(yardId, 'Gate', T0 + 31 * DAY).answered90).toBe(3);
      expect(depots.list({}, T0 + 31 * DAY)[0].answered90).toBe(3);
      // Ninety days after an answer it still shows; the moment after, it does not. Worked out on the read.
      expect(depots.registerOf(yardId, T0 + 91 * DAY).answered90).toBe(3);
      expect(depots.registerOf(yardId, T0 + 91 * DAY + 1).answered90).toBe(1);
      expect(depots.registerOf(yardId, T0 + 122 * DAY).answered90).toBe(0);
    });

    it('a visitor who found empties says so: beside the entry, questioning nothing, and nothing for the yard to answer', () => {
      const third = entities.createCompany({ kind: 'partner', jurisdiction: 'ke', name: 'Kilindini Hauliers' }, 'Amina').entityId;
      const good = depots.visit(yardId, haulier(), { found: 'empties' }, T0 + 1000);
      expect(good.status).toBe('stated');
      expect(good.visits).toEqual([expect.objectContaining({ byName: 'Mombasa Road Yard', found: 'empties' })]);
      expect(told[told.length - 1].notice).toMatchObject({ kind: 'yard_account', body: 'Mombasa Road Yard went to Athi River empty yard and found empty containers there. It is shown beside your entry.' });
      // Beside an account that does question it, the entry is questioned by that one alone.
      expect(depots.visit(yardId, { id: third, name: 'Kilindini Hauliers' }, { found: 'nothing' }, T0 + 2000).status).toBe('questioned');
      told.length = 0;
      const after = depots.confirm(yardId, 'Gate', T0 + 3000);
      // The yard answers the one that said otherwise: one notice, one counted, and the good word left as it was.
      expect(told.map((x) => x.notice.kind)).toEqual(['yard_answered']);
      expect(after.answered90).toBe(1);
      expect(after.visits.map((v) => [v.found, Boolean(v.answeredAt)])).toEqual([
        ['nothing', true],
        ['empties', false],
      ]);
      // A company that first found none and then found empties replaces its own words: the entry is questioned no more.
      depots.visit(yardId, { id: third, name: 'Kilindini Hauliers' }, { found: 'nothing' }, T0 + 4000);
      expect(depots.visit(yardId, { id: third, name: 'Kilindini Hauliers' }, { found: 'empties' }, T0 + 5000).status).toBe('confirmed');
    });

    it('one account per company: saying it again replaces your own words and nobody else’s', () => {
      const third = entities.createCompany({ kind: 'partner', jurisdiction: 'ke', name: 'Kilindini Hauliers' }, 'Amina').entityId;
      depots.visit(yardId, haulier(), { found: 'nothing' }, T0 + 1000);
      depots.visit(yardId, { id: third, name: 'Kilindini Hauliers' }, { found: 'closed' }, T0 + 2000);
      const after = depots.visit(yardId, haulier(), { found: 'closed' }, T0 + 3000);
      expect(after.visits.map((v) => [v.byName, v.found])).toEqual([
        ['Mombasa Road Yard', 'closed'],
        ['Kilindini Hauliers', 'closed'],
      ]);
    });

    it('the yard says again that it holds empties: the accounts are answered, kept, and the status is the yard’s', () => {
      depots.visit(yardId, haulier(), { found: 'nothing' }, T0 + 1000);
      const after = depots.confirm(yardId, 'Gate', T0 + 5000);
      expect(after.status).toBe('confirmed');
      expect(after).toMatchObject({ confirmedBy: 'Gate', confirmedAt: '2026-12-01T08:00:05.000Z' });
      // Nothing deleted: the visitor's words are still there, with who answered and when.
      expect(after.visits).toEqual([expect.objectContaining({ byName: 'Mombasa Road Yard', found: 'nothing', answeredBy: 'Gate', answeredAt: '2026-12-01T08:00:05.000Z' })]);
      expect(depots.list()[0].status).toBe('confirmed');
    });

    it('and a visitor who comes after that questions it again — the yard’s word is the last one said, not the last one ever', () => {
      depots.visit(yardId, haulier(), { found: 'nothing' }, T0 + 1000);
      depots.confirm(yardId, 'Gate', T0 + 5000);
      const third = entities.createCompany({ kind: 'partner', jurisdiction: 'ke', name: 'Kilindini Hauliers' }, 'Amina').entityId;
      const after = depots.visit(yardId, { id: third, name: 'Kilindini Hauliers' }, { found: 'nothing' }, T0 + 9000);
      expect(after.status).toBe('questioned');
      expect(after.visits.map((v) => Boolean(v.answeredAt))).toEqual([false, true]);
      // The earlier answer is not undone by the yard answering once more.
      const again = depots.confirm(yardId, 'Gate', T0 + 12_000);
      expect(again.visits.map((v) => v.answeredAt)).toEqual(['2026-12-01T08:00:12.000Z', '2026-12-01T08:00:05.000Z']);
    });

    it('the yard does not question itself, an unknown finding is refused, and a yard off the list has no entry to question', () => {
      expect(() => depots.visit(yardId, { id: yardId, name: 'Athi River Empties' }, { found: 'nothing' })).toThrow(/your own yard/);
      expect(() => depots.visit(yardId, haulier(), { found: 'plenty' })).toThrow(/what you found/);
      expect(depots.registerOf(yardId).visits).toEqual([]);
      expect(() => depots.visit(otherYardId, { id: yardId, name: 'Athi River Empties' }, { found: 'nothing' })).toThrow(/has not said it holds empties/);
      depots.close(yardId, 'Amina');
      expect(() => depots.visit(yardId, haulier(), { found: 'nothing' })).toThrow(/no longer holds empties/);
      expect(() => depots.confirm(yardId, 'Gate')).toThrow(/off the list/);
    });
  });

  /**
   * 2026-12-02 — a professional yard, part 1: what stands there is counted by type, line and state, and every box
   * comes and goes through a gate that keeps a book. Still no slot, row or tier anywhere.
   */
  describe('stock by type, and the gate book', () => {
    const T0 = Date.parse('2026-12-01T08:00:00Z');
    const DAY = 86_400_000;
    beforeEach(() => {
      depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina');
    });

    it('a box gated in is standing there with its type, line and state, and the gate book has the move', () => {
      const after = depots.gateIn(
        yardId,
        { containerNo: 'csqu3054383', typeCode: '45g1', line: ' Maersk ', condition: 'sound', position: 'C-12', truckPlate: 'kca 123x', driverName: 'Juma', party: 'Kilindini Hauliers', photoRefs: ['med_1'] },
        'Gate',
        T0,
      );
      expect(after.said).toEqual([
        expect.objectContaining({ containerNo: 'CSQU3054383', typeCode: '45G1', line: 'Maersk', condition: 'sound', position: 'C-12', gatedInAt: '2026-12-01T08:00:00.000Z', by: 'Gate' }),
      ]);
      // The label is read out of the standard's tables, never typed.
      expect(after.said[0].typeLabel).toMatch(/^40ft/);
      expect(after.gate).toEqual([
        expect.objectContaining({ dir: 'in', containerNo: 'CSQU3054383', typeCode: '45G1', line: 'Maersk', condition: 'sound', truckPlate: 'KCA 123X', driverName: 'Juma', party: 'Kilindini Hauliers', photoRefs: ['med_1'], by: 'Gate', at: '2026-12-01T08:00:00.000Z' }),
      ]);
      expect(after.gate[0].id).toMatch(/^gm_/);
    });

    it('gate in is refused whole — nothing listed, nothing in the book — for a bad number, an unknown type, no state, or a box already here', () => {
      expect(() => depots.gateIn(yardId, { containerNo: 'CSQU3054384', condition: 'sound' }, 'Gate')).toThrow(/check digit/);
      expect(() => depots.gateIn(yardId, { containerNo: 'CSQU3054383', typeCode: '45GI', condition: 'sound' }, 'Gate')).toThrow(/container type 45GI/);
      expect(() => depots.gateIn(yardId, { containerNo: 'CSQU3054383', condition: '' }, 'Gate')).toThrow(/what state/);
      expect(() => depots.gateIn(yardId, { containerNo: 'CSQU3054383', condition: 'fine' }, 'Gate')).toThrow(/what state/);
      expect(depots.registerOf(yardId)).toMatchObject({ said: [], gate: [], stock: [] });
      depots.gateIn(yardId, { containerNo: 'CSQU3054383', condition: 'sound' }, 'Gate', T0);
      expect(() => depots.gateIn(yardId, { containerNo: 'CSQU3054383', condition: 'sound' }, 'Gate', T0 + 1000)).toThrow(/already listed as standing/);
      expect(depots.registerOf(yardId).gate).toHaveLength(1);
      // A yard off the list gates nothing in.
      depots.close(yardId, 'Amina');
      expect(() => depots.gateIn(yardId, { containerNo: 'TGHU7654320', condition: 'sound' }, 'Gate')).toThrow(/no longer holds empties/);
    });

    it('gate out takes the box off the list, carries what it was into the book, and is refused for a box not standing here', () => {
      depots.gateIn(yardId, { containerNo: 'CSQU3054383', typeCode: '22G1', line: 'CMA CGM', condition: 'sound' }, 'Gate', T0);
      expect(() => depots.gateOut(yardId, 'TGHU7654320', { condition: 'sound' }, 'Gate')).toThrow(/not listed as standing/);
      expect(() => depots.gateOut(yardId, 'CSQU3054383', { condition: 'gone' }, 'Gate')).toThrow(/what state/);
      expect(depots.registerOf(yardId).said).toHaveLength(1);
      const after = depots.gateOut(yardId, 'csqu3054383', { condition: 'damaged', truckPlate: 'KBZ 9', party: 'Rift Valley Hauliers', note: 'Dent, left door' }, 'Gate', T0 + DAY);
      expect(after.said).toEqual([]);
      // Newest first, and the move out knows the type and line though nobody typed them again.
      expect(after.gate.map((m) => [m.dir, m.typeCode, m.line, m.condition])).toEqual([
        ['out', '22G1', 'CMA CGM', 'damaged'],
        ['in', '22G1', 'CMA CGM', 'sound'],
      ]);
      expect(after.gate[0]).toMatchObject({ truckPlate: 'KBZ 9', party: 'Rift Valley Hauliers', note: 'Dent, left door', photoRefs: [] });
      // Out and back in is two more lines, never an edit of the first.
      expect(depots.gateIn(yardId, { containerNo: 'CSQU3054383', condition: 'repair' }, 'Gate', T0 + 2 * DAY).gate).toHaveLength(3);
    });

    it('stock is counted by type, line and state — never one total — and the finder answers who has which', () => {
      depots.gateIn(yardId, { containerNo: 'CSQU3054383', typeCode: '45G1', line: 'Maersk', condition: 'sound' }, 'Gate', T0);
      depots.gateIn(yardId, { containerNo: 'TGHU7654320', typeCode: '45G1', line: 'maersk', condition: 'damaged' }, 'Gate', T0);
      depots.gateIn(yardId, { containerNo: 'MSCU1234566', typeCode: '22G1', condition: 'repair' }, 'Gate', T0);
      const stock = depots.registerOf(yardId).stock;
      expect(stock.map((s) => [s.typeCode, s.line, s.sound, s.damaged, s.repair, s.unstated])).toEqual([
        ['22G1', undefined, 0, 0, 1, 0],
        ['45G1', 'Maersk', 1, 1, 0, 0],
      ]);
      expect(stock[1].typeLabel).toMatch(/^40ft/);
      // The finder carries the counts and never the container numbers.
      const row = depots.list({ type: '45g1' })[0];
      expect(row.stock).toEqual(stock);
      expect(JSON.stringify(row)).not.toContain('CSQU3054383');
      expect(depots.list({ type: '45G1', line: 'MAERSK' })).toHaveLength(1);
      expect(depots.list({ type: '22G1', line: 'maersk' })).toHaveLength(0);
      expect(depots.list({ type: '42G1' })).toHaveLength(0);
      expect(depots.list({ line: 'cma' })).toHaveLength(0);
      // A box listed the old way, with nothing said about it, is counted as unstated and not as sound.
      depots.declare(otherYardId, { placeLabel: 'Mombasa Road Yard', country: 'KE' }, 'Amina');
      expect(depots.say(otherYardId, 'CSQU3054383', {}, 'Gate').stock).toEqual([{ sound: 0, damaged: 0, repair: 0, unstated: 1 }]);
    });

    it('a correction keeps what it does not mention, and refuses a type or a state it does not know', () => {
      depots.gateIn(yardId, { containerNo: 'CSQU3054383', typeCode: '45G1', line: 'Maersk', condition: 'sound', position: 'C-12' }, 'Gate', T0);
      const moved = depots.say(yardId, 'CSQU3054383', { position: 'A-01' }, 'Gate', T0 + 1000);
      expect(moved.said[0]).toMatchObject({ position: 'A-01', typeCode: '45G1', line: 'Maersk', condition: 'sound', gatedInAt: '2026-12-01T08:00:00.000Z' });
      const worse = depots.say(yardId, 'CSQU3054383', { position: 'A-01', condition: 'repair' }, 'Gate', T0 + 2000);
      expect(worse.said[0]).toMatchObject({ condition: 'repair', typeCode: '45G1' });
      expect(() => depots.say(yardId, 'CSQU3054383', { typeCode: 'ZZZZ' }, 'Gate')).toThrow(/container type ZZZZ/);
      expect(() => depots.say(yardId, 'CSQU3054383', { condition: 'ok' }, 'Gate')).toThrow(/what state/);
      // A correction is not a move through the gate.
      expect(worse.gate).toHaveLength(1);
    });

    it('the gate book is read a month at a time, the register carries only the latest twenty, and a photograph is read only where the book cites it', () => {
      depots.gateIn(yardId, { containerNo: 'CSQU3054383', condition: 'sound', photoRefs: ['med_nov'] }, 'Gate', Date.parse('2026-11-28T10:00:00Z'));
      depots.gateOut(yardId, 'CSQU3054383', { condition: 'sound' }, 'Gate', Date.parse('2026-12-01T09:00:00Z'));
      const now = Date.parse('2026-12-02T08:00:00Z');
      expect(depots.gateBook(yardId, undefined, now)).toMatchObject({ month: '2026-12', months: ['2026-12', '2026-11'], moves: [expect.objectContaining({ dir: 'out' })] });
      expect(depots.gateBook(yardId, '2026-11', now).moves).toEqual([expect.objectContaining({ dir: 'in', photoRefs: ['med_nov'] })]);
      expect(depots.gateBook(yardId, 'last month', now).month).toBe('2026-12');
      expect(depots.gateBook(yardId, '2026-10', now).moves).toEqual([]);
      expect(depots.citesPhoto(yardId, 'med_nov')).toBe(true);
      expect(depots.citesPhoto(yardId, 'med_other')).toBe(false);
      expect(depots.citesPhoto(otherYardId, 'med_nov')).toBe(false);
      // Twenty-four more moves this month: the register shows the newest twenty.
      for (let i = 0; i < 12; i++) {
        depots.gateIn(yardId, { containerNo: 'TGHU7654320', condition: 'sound' }, 'Gate', now + i * 2000);
        depots.gateOut(yardId, 'TGHU7654320', { condition: 'sound' }, 'Gate', now + i * 2000 + 1000);
      }
      const register = depots.registerOf(yardId, now + DAY);
      expect(register.gate).toHaveLength(20);
      expect(register.gate[0]).toMatchObject({ dir: 'out', containerNo: 'TGHU7654320' });
      expect(depots.gateBook(yardId, '2026-12', now + DAY).moves).toHaveLength(25);
    });
  });

  describe('what a yard offers', () => {
    const T0 = Date.parse('2026-12-01T08:00:00Z');
    beforeEach(() => {
      depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina');
    });

    it('the yard says what it offers: lines in its own words, the rest from the lists, in the lists’ order', () => {
      expect(depots.registerOf(yardId).profile).toBeUndefined();
      const after = depots.setProfile(yardId, { lines: [' Maersk ', 'maersk', 'CMA CGM', ''], services: ['repair', 'storage', 'repair'], lifting: ['reach_stacker'], trade: ['sells'] }, 'Amina', T0);
      expect(after.profile).toEqual({ lines: ['Maersk', 'CMA CGM'], services: ['storage', 'repair'], lifting: ['reach_stacker'], trade: ['sells'], saidAt: '2026-12-01T08:00:00.000Z', saidBy: 'Amina' });
      // The whole profile each time: what is left out is no longer offered.
      expect(depots.setProfile(yardId, { services: ['cleaning'] }, 'Amina', T0 + 1000).profile).toMatchObject({ lines: [], services: ['cleaning'], lifting: [], trade: [] });
    });

    it('a word that is on no list is refused and nothing is kept', () => {
      depots.setProfile(yardId, { services: ['repair'] }, 'Amina', T0);
      expect(() => depots.setProfile(yardId, { services: ['repair', 'welding'] }, 'Amina')).toThrow(/do not know welding/);
      expect(() => depots.setProfile(yardId, { lifting: ['helicopter'] }, 'Amina')).toThrow(/do not know helicopter/);
      expect(() => depots.setProfile(yardId, { trade: ['rents'] }, 'Amina')).toThrow(/do not know rents/);
      expect(depots.registerOf(yardId).profile).toMatchObject({ services: ['repair'] });
      expect(() => depots.setProfile(otherYardId, { services: ['repair'] }, 'Amina')).toThrow(/has not said it holds empties/);
      // Refused before anything was written: when that company does list itself, it has offered nothing yet.
      depots.declare(otherYardId, { placeLabel: 'Mombasa Road Yard', country: 'KE' }, 'Amina');
      expect(depots.registerOf(otherYardId).profile).toBeUndefined();
    });

    it('the finder carries the profile and answers who offers a service; listing again keeps what was offered', () => {
      depots.declare(otherYardId, { placeLabel: 'Mombasa Road Yard', country: 'KE' }, 'Amina');
      depots.setProfile(yardId, { lines: ['Maersk'], services: ['repair'] }, 'Amina', T0);
      expect(depots.list({ service: 'repair' }).map((d) => d.placeLabel)).toEqual(['Athi River empty yard']);
      expect(depots.list({ service: 'REPAIR' })[0].profile).toMatchObject({ lines: ['Maersk'], services: ['repair'] });
      expect(depots.list({ service: 'cleaning' })).toEqual([]);
      expect(depots.list().find((d) => d.entityId === otherYardId)).not.toHaveProperty('profile');
      depots.close(yardId, 'Amina');
      depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Amina');
      expect(depots.registerOf(yardId).profile).toMatchObject({ lines: ['Maersk'], services: ['repair'] });
    });
  });

  /*
   * 2026-12-08 — WHOSE SIDE DID IT, KEPT WHEN IT IS WRITTEN (the staff-names sweep, yards): where SeeBuyGet staff act for a yard,
   * every record they write says so, so each door can leave the name out for the yard and for everybody else (yard-shown.ts).
   */
  describe('whose side did it, kept when it is written', () => {
    const T0 = Date.parse('2026-12-08T08:00:00.000Z');
    const staff = { name: 'Amina Staff', byStaff: true };

    it('staff acting for the yard mark every record they write; the name stays on the record, for staff', () => {
      const listed = depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, staff, T0);
      expect(listed).toMatchObject({ saidBy: 'Amina Staff', saidByStaff: true });
      depots.say(yardId, 'CSQU3054383', { position: 'C-12' }, staff, T0);
      depots.gateIn(yardId, { containerNo: 'TGHU7654320', condition: 'sound' }, staff, T0);
      depots.gateOut(yardId, 'TGHU7654320', { condition: 'sound' }, staff, T0);
      depots.setProfile(yardId, { services: ['repair'] }, staff, T0);
      depots.visit(yardId, { id: otherYardId, name: 'Mombasa Road Yard' }, { found: 'nothing' }, T0);
      const r = depots.confirm(yardId, staff, T0 + 1000);
      expect(r.said).toEqual([expect.objectContaining({ containerNo: 'CSQU3054383', by: 'Amina Staff', byStaff: true })]);
      expect(r.gate.map((m) => [m.dir, m.by, m.byStaff])).toEqual([
        ['out', 'Amina Staff', true],
        ['in', 'Amina Staff', true],
      ]);
      expect(r.profile).toMatchObject({ saidBy: 'Amina Staff', saidByStaff: true });
      expect(r).toMatchObject({ confirmedBy: 'Amina Staff', confirmedByStaff: true });
      expect(r.visits).toEqual([expect.objectContaining({ answeredBy: 'Amina Staff', answeredByStaff: true })]);
      expect(depots.close(yardId, staff, T0 + 2000)).toMatchObject({ closedBy: 'Amina Staff', closedByStaff: true });
    });

    it('the yard’s own person marks nothing, and a later word by the yard takes the mark off', () => {
      depots.declare(yardId, { placeLabel: 'Athi River empty yard', country: 'KE' }, 'Gate', T0);
      depots.say(yardId, 'CSQU3054383', {}, staff, T0);
      // The yard corrects the box staff said: the row is the yard's now.
      depots.say(yardId, 'CSQU3054383', { position: 'C-12' }, { name: 'Gate', byStaff: false }, T0);
      depots.visit(yardId, { id: otherYardId, name: 'Mombasa Road Yard' }, { found: 'closed' }, T0);
      depots.confirm(yardId, staff, T0 + 1000);
      depots.visit(yardId, { id: otherYardId, name: 'Mombasa Road Yard' }, { found: 'nothing' }, T0 + 2000);
      const r = depots.confirm(yardId, 'Gate', T0 + 3000);
      expect(depots.of(yardId)).not.toHaveProperty('saidByStaff');
      expect(r.said[0]).toEqual(expect.objectContaining({ by: 'Gate' }));
      expect(r.said[0]).not.toHaveProperty('byStaff');
      expect(r).toMatchObject({ confirmedBy: 'Gate' });
      expect(r).not.toHaveProperty('confirmedByStaff');
      expect(r.visits[0]).toMatchObject({ answeredBy: 'Gate' });
      expect(r.visits[0]).not.toHaveProperty('answeredByStaff');
    });
  });
});
