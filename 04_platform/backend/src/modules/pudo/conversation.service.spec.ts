import { ConversationService, MESSAGES_PER_HOUR, NEW_THREADS_PER_DAY, writtenEarlier } from './conversation.service';

/**
 * Conversations — two people, about one load.
 *
 * Constructed over stubs on purpose: the lesson that hand-listed providers break whole suites applies to any
 * spec that compiles the module, and this service needs a few facts from its neighbours, not their modules.
 */
describe('conversations about a load', () => {
  const loads: Record<string, Record<string, unknown>> = {};
  const proposals = new Map<string, Record<string, unknown>>();
  const managers: Record<string, string | undefined> = {};
  let notify: jest.Mock;
  let dispatch: Record<string, jest.Mock | ((...a: never[]) => unknown)>;
  let service: ConversationService;

  beforeEach(() => {
    proposals.clear();
    loads.fr_1 = { freightId: 'fr_1', code: 'FR-001', status: 'available', postedByDid: 'did:shop', description: 'Maize', pickupLabel: 'Nakuru', destLabel: 'Nairobi' };
    loads.fr_neg = { freightId: 'fr_neg', code: 'FR-004', status: 'available', commitMode: 'negotiate', postedByDid: 'did:shop', description: 'Cement', pickupLabel: 'A', destLabel: 'B' };
    loads.fr_paid = { freightId: 'fr_paid', code: 'FR-005', status: 'available', commitMode: 'negotiate', shipperDid: 'ven_store', description: 'Order', pickupLabel: 'A', destLabel: 'B' };
    loads.fr_taken = { freightId: 'fr_taken', code: 'FR-002', status: 'claimed', claimedBy: 'did:drv:other', postedByDid: 'did:shop', description: 'Tiles', pickupLabel: 'A', destLabel: 'B' };
    loads.fr_orphan = { freightId: 'fr_orphan', code: 'FR-003', status: 'available', description: 'Sand', pickupLabel: 'A', destLabel: 'B' };
    notify = jest.fn(async () => ({}));
    let n = 0;
    dispatch = {
      requireFreightPublic: (id: string) => {
        if (!loads[id]) throw new Error('not found');
        return loads[id];
      },
      // The money a poster's budget is in: the Kenyan shop's.
      posterCurrencyOf: (did?: string) => (did === 'did:shop' ? 'KES' : undefined),
      propose: jest.fn((input: { freightId: string; driverDid: string; price: number }) => {
        const p = { proposalId: `prp_${++n}`, freightId: input.freightId, driverDid: input.driverDid, price: input.price, status: 'open' };
        proposals.set(p.proposalId, p);
        return p;
      }),
      requireProposalPublic: (id: string) => {
        const p = proposals.get(id);
        if (!p) throw new Error('Proposal not found');
        return p;
      },
      acceptProposal: jest.fn((id: string) => {
        const p = proposals.get(id)!;
        p.status = 'accepted';
        return { proposal: p, freight: {} };
      }),
      declineProposal: jest.fn((id: string) => {
        const p = proposals.get(id)!;
        p.status = 'declined';
        return p;
      }),
    };
    // Amos drives for Kilima Logistics; Grace drives for herself.
    managers['did:drv:amos'] = 'did:fleet:kilima';
    const drivers = { canOperate: (did: string) => did.startsWith('did:drv'), get: (did: string) => ({ displayName: 'Amos K.', managerDid: managers[did] }) };
    const vendors = { has: (id: string) => id === 'ven_store', get: () => ({ did: 'did:store' }) };
    service = new ConversationService(dispatch as never, drivers as never, { notify } as never, vendors as never);
  });

  it('addresses a store’s own diverted load to the DID the store signs in as, not its store id', () => {
    // Found building the vendor screen: the load records `ven_…` as its shipper, the store signs in as a DID,
    // and compared raw the store would never have seen a question about its own freight.
    loads.fr_store = { freightId: 'fr_store', code: 'FR-010', status: 'available', shipperDid: 'ven_store', description: 'Order 88', pickupLabel: 'A', destLabel: 'B' };
    const { conversationId } = service.open('fr_store', 'did:drv:amos');
    service.send(conversationId, 'did:drv:amos', { body: 'Is it ready?' });
    expect(service.listFor('did:store').map((c) => c.conversationId)).toEqual([conversationId]);
    expect(notify).toHaveBeenCalledWith('did:store', expect.objectContaining({ kind: 'message' }));
  });

  it('opens ONE thread per load and asker — asking twice returns to the same place', () => {
    const a = service.open('fr_1', 'did:drv:amos');
    const b = service.open('fr_1', 'did:drv:amos');
    expect(b.conversationId).toBe(a.conversationId);
    expect(a).toMatchObject({ role: 'asker', freightCode: 'FR-001', freightLabel: 'Maize · Nakuru → Nairobi', unread: 0, blocked: false });
  });

  it('refuses the poster asking about their own load, a non-driver, an orphan load and a load already taken', () => {
    expect(() => service.open('fr_1', 'did:shop')).toThrow(/your own load/);
    expect(() => service.open('fr_1', 'did:consumer:x')).toThrow(/Only an active driver/);
    expect(() => service.open('fr_orphan', 'did:drv:amos')).toThrow(/without an owner/);
    expect(() => service.open('fr_taken', 'did:drv:amos')).toThrow(/no longer looking/);
    // …but the driver who took it can still talk to the poster about it.
    expect(service.open('fr_taken', 'did:drv:other').role).toBe('asker');
  });

  // 2026-12-23 — the owner: "the sender can't send a message to the driver, is that correct? How does this work common practice?"
  it('whoever sent a load writes to the driver who has it: one thread, whoever begins it, and no daily cap', () => {
    const thread = service.open('fr_taken', 'did:shop');
    expect(thread).toMatchObject({ role: 'poster', freightCode: 'FR-002' });
    service.send(thread.conversationId, 'did:shop', { body: 'Where are you?' });
    expect(notify).toHaveBeenCalledWith('did:drv:other', expect.objectContaining({ kind: 'message' }));
    // The driver who asks about it lands in the same place, and so does a second tap of the sender's.
    expect(service.open('fr_taken', 'did:drv:other').conversationId).toBe(thread.conversationId);
    expect(service.open('fr_taken', 'did:shop').conversationId).toBe(thread.conversationId);
    // A shop with many loads out reaches each driver: the cap is there for messages to strangers.
    for (let i = 0; i <= NEW_THREADS_PER_DAY; i++) {
      loads[`fr_many_${i}`] = { ...loads.fr_taken, freightId: `fr_many_${i}`, claimedBy: `did:drv:${i}` };
      expect(service.open(`fr_many_${i}`, 'did:shop').role).toBe('poster');
    }
  });

  it('for a week after it is delivered, and then no new one — while the one begun stays', () => {
    const DAY = 86_400_000;
    const now = Date.now();
    loads.fr_done = { ...loads.fr_taken, freightId: 'fr_done', status: 'delivered', deliveredAt: new Date(now - 6 * DAY).toISOString() };
    const begun = service.open('fr_done', 'did:shop', now);
    expect(service.open('fr_done', 'did:shop', now + 30 * DAY).conversationId).toBe(begun.conversationId);
    loads.fr_old = { ...loads.fr_taken, freightId: 'fr_old', status: 'delivered', deliveredAt: new Date(now - 8 * DAY).toISOString() };
    expect(() => service.open('fr_old', 'did:shop', now)).toThrow(/This load is over/);
    // The driver may still begin one: one not yet paid by a sender who pays them directly has to reach them.
    expect(service.open('fr_old', 'did:drv:other', now).role).toBe('asker');
    expect(service.open('fr_old', 'did:shop', now).role).toBe('poster');
    // Nobody has it, or it was called off: nobody to write to.
    loads.fr_gone = { ...loads.fr_taken, freightId: 'fr_gone', status: 'cancelled' };
    expect(() => service.open('fr_gone', 'did:shop', now)).toThrow(/This load is over/);
  });

  it('numbers every message on the server, and catches up after a sequence number rather than a clock', () => {
    const { conversationId } = service.open('fr_1', 'did:drv:amos');
    service.send(conversationId, 'did:drv:amos', { body: 'Is it bagged or loose?' });
    service.send(conversationId, 'did:shop', { body: 'Bagged, 50 kg sacks.' });
    service.send(conversationId, 'did:drv:amos', { quick: 'on_my_way' });

    const all = service.messagesFor(conversationId, 'did:shop').items;
    expect(all.map((m) => m.seq)).toEqual([1, 2, 3]);
    expect(all.map((m) => m.mine)).toEqual([false, true, false]);
    expect(service.messagesFor(conversationId, 'did:shop', 2).items).toEqual([expect.objectContaining({ seq: 3, kind: 'quick', quick: 'on_my_way' })]);
  });

  it('keeps when a message was WRITTEN when it waited on the phone for a signal — and believes no clock in the future or years out', () => {
    const now = Date.parse('2026-11-01T10:40:00Z');
    const { conversationId } = service.open('fr_1', 'did:drv:amos');
    // written at 10:02 with no signal, sent when the signal came back at 10:40
    const late = service.send(conversationId, 'did:drv:amos', { quick: 'on_my_way', writtenAt: '2026-11-01T10:02:00Z' }, now);
    expect(late).toEqual(expect.objectContaining({ at: '2026-11-01T10:40:00.000Z', writtenAt: '2026-11-01T10:02:00.000Z' }));
    // the other side reads both times
    expect(service.messagesFor(conversationId, 'did:shop').items[0]).toEqual(expect.objectContaining({ writtenAt: '2026-11-01T10:02:00.000Z' }));
    // sent as it was written: nothing to say
    expect(service.send(conversationId, 'did:drv:amos', { body: 'here', writtenAt: '2026-11-01T10:39:30Z' }, now).writtenAt).toBeUndefined();
    // a phone clock in the future, years back, or not a time: dated by arrival alone
    expect(writtenEarlier('2026-11-01T11:00:00Z', now)).toBeUndefined();
    expect(writtenEarlier('2020-01-01T00:00:00Z', now)).toBeUndefined();
    expect(writtenEarlier('not a time', now)).toBeUndefined();
    expect(writtenEarlier('2026-10-25T10:40:00Z', now)).toBe('2026-10-25T10:40:00.000Z');
  });

  it('counts what each party has not read, and never moves a read marker backward or past the end', () => {
    const { conversationId } = service.open('fr_1', 'did:drv:amos');
    service.send(conversationId, 'did:drv:amos', { body: 'one' });
    service.send(conversationId, 'did:drv:amos', { body: 'two' });
    expect(service.listFor('did:shop')[0].unread).toBe(2);
    expect(service.listFor('did:drv:amos')[0].unread).toBe(0);
    expect(service.markRead(conversationId, 'did:shop', 99).unread).toBe(0);
    expect(service.markRead(conversationId, 'did:shop', 1).unread).toBe(0);
  });

  it('carries no identity or contact detail in anything a party reads', () => {
    const { conversationId } = service.open('fr_neg', 'did:drv:amos');
    service.send(conversationId, 'did:drv:amos', { body: 'hello' });
    service.proposePrice(conversationId, 'did:drv:amos', { price: 4500, from: { lat: -1.3, lng: 36.8 } });
    const payload = JSON.stringify([service.listFor('did:shop'), service.messagesFor(conversationId, 'did:shop')]);
    expect(payload).not.toMatch(/did:drv|did:shop/);
    expect(service.listFor('did:shop')[0].counterpartName).toBe('Amos K.');
  });

  it('pushes that a message arrived — never what it says', () => {
    const { conversationId } = service.open('fr_1', 'did:drv:amos');
    service.send(conversationId, 'did:drv:amos', { body: 'my number is 0712 000 000' });
    expect(notify).toHaveBeenCalledWith('did:shop', expect.objectContaining({ kind: 'message', title: 'New message about FR-001' }));
    // Read without the long random runs (ids), which may hold any digits by chance.
    expect(JSON.stringify(notify.mock.calls).replace(/[0-9a-f]{12,}/gi, '#')).not.toMatch(/0712/);
  });

  it('points the message notice at its own chat — a query on the app root, as every deep link (2026-11-02: Reply in the bell)', () => {
    const { conversationId } = service.open('fr_1', 'did:drv:amos');
    service.send(conversationId, 'did:drv:amos', { body: 'hello' });
    expect(notify).toHaveBeenCalledWith('did:shop', expect.objectContaining({ kind: 'message', link: `/?chat=${conversationId}` }));
  });

  it('tells a stranger nothing — not even that the conversation exists', () => {
    const { conversationId } = service.open('fr_1', 'did:drv:amos');
    expect(() => service.messagesFor(conversationId, 'did:drv:nosy')).toThrow(/not found/i);
    expect(() => service.send(conversationId, 'did:drv:nosy', { body: 'hi' })).toThrow(/not found/i);
  });

  it('closes the thread both ways when blocked, and only the person who blocked can open it again', () => {
    const { conversationId } = service.open('fr_1', 'did:drv:amos');
    service.send(conversationId, 'did:drv:amos', { body: 'before' });
    expect(service.block(conversationId, 'did:shop')).toMatchObject({ blocked: true, blockedByMe: true });
    expect(() => service.send(conversationId, 'did:drv:amos', { body: 'after' })).toThrow(/closed/);
    expect(() => service.send(conversationId, 'did:shop', { body: 'after' })).toThrow(/unblock it/);
    expect(() => service.unblock(conversationId, 'did:drv:amos')).toThrow(/Only the person/);
    // The messages stay.
    expect(service.messagesFor(conversationId, 'did:drv:amos').items).toHaveLength(1);
    service.unblock(conversationId, 'did:shop');
    expect(service.send(conversationId, 'did:drv:amos', { body: 'after' }).seq).toBe(2);
  });

  it('keeps a report with a copy of the message, and refuses reporting your own', () => {
    const { conversationId } = service.open('fr_1', 'did:drv:amos');
    service.send(conversationId, 'did:drv:amos', { body: 'send money first to this number' });
    expect(() => service.report(conversationId, 'did:drv:amos', 1, 'scam')).toThrow(/your own/);
    expect(() => service.report(conversationId, 'did:shop', 1, 'rude')).toThrow(/reason/);
    const { reportId } = service.report(conversationId, 'did:shop', 1, 'scam');
    expect(service.report(conversationId, 'did:shop', 1, 'scam').reportId).toBe(reportId); // once per message per reporter
    expect(service.listReports()[0]).toMatchObject({ reason: 'scam', reportedDid: 'did:drv:amos', snapshot: { body: 'send money first to this number' } });
  });

  it('refuses empty, overlong and unknown messages', () => {
    const { conversationId } = service.open('fr_1', 'did:drv:amos');
    expect(() => service.send(conversationId, 'did:drv:amos', { body: '   ' })).toThrow(/Write something/);
    expect(() => service.send(conversationId, 'did:drv:amos', { body: 'x'.repeat(1001) })).toThrow(/under 1000/);
    expect(() => service.send(conversationId, 'did:drv:amos', { quick: 'send_money' })).toThrow(/Unknown quick reply/);
  });

  it('limits what one person may send in an hour and start in a day — chat before a match means strangers', () => {
    const { conversationId } = service.open('fr_1', 'did:drv:amos');
    const now = Date.now();
    for (let i = 0; i < MESSAGES_PER_HOUR; i++) service.send(conversationId, 'did:drv:amos', { body: `m${i}` }, now);
    expect(() => service.send(conversationId, 'did:drv:amos', { body: 'one more' }, now)).toThrow(/one hour/);
    expect(service.send(conversationId, 'did:drv:amos', { body: 'later' }, now + 61 * 60 * 1000).seq).toBe(MESSAGES_PER_HOUR + 1);

    for (let i = 0; i < NEW_THREADS_PER_DAY; i++) {
      loads[`fr_x${i}`] = { ...loads.fr_1, freightId: `fr_x${i}` };
      service.open(`fr_x${i}`, 'did:drv:busy');
    }
    loads.fr_last = { ...loads.fr_1, freightId: 'fr_last' };
    expect(() => service.open('fr_last', 'did:drv:busy')).toThrow(/started 20 conversations today/);
  });

  describe('CV2 — the deal, in the thread', () => {
    const FROM = { lat: -1.3, lng: 36.8 };

    it('says what a thread allows: a price where the load is negotiated, a settlement where the network does not pay', () => {
      expect(service.open('fr_neg', 'did:drv:amos')).toMatchObject({ negotiable: true, settlesOffPlatform: true });
      // …and the money its prices are named in, said once on the thread: a price is never a bare figure (2026-10-25).
      expect(service.open('fr_neg', 'did:drv:amos').currency).toBe('KES');
      expect(service.open('fr_paid', 'did:drv:amos')).toMatchObject({ negotiable: true, settlesOffPlatform: false });
      expect(service.open('fr_1', 'did:drv:amos')).toMatchObject({ negotiable: false, settlesOffPlatform: true });
    });

    it('makes a driver’s price through the load’s own negotiation, so the thread and the price screen are one fact', () => {
      const { conversationId } = service.open('fr_neg', 'did:drv:amos');
      const offer = service.proposePrice(conversationId, 'did:drv:amos', { price: 4500, note: 'Empty past your gate on Thursday', from: FROM });
      expect(dispatch.propose).toHaveBeenCalledWith(expect.objectContaining({ freightId: 'fr_neg', driverDid: 'did:drv:amos', price: 4500, from: FROM }), expect.any(Number));
      expect(offer).toMatchObject({ kind: 'proposal', body: 'Empty past your gate on Thursday', proposal: { price: 4500, status: 'open' } });
      expect(notify).toHaveBeenCalledWith('did:shop', expect.objectContaining({ title: 'New price offered on FR-004' }));
      // The push names neither the amount nor the note.
      expect(JSON.stringify(notify.mock.calls)).not.toMatch(/4500|Thursday/);
      expect(() => service.proposePrice(conversationId, 'did:shop', { price: 1, from: FROM })).toThrow(/Only the driver who asked/);
    });

    it('lets only the poster accept — and accepting is the negotiation’s accept, shown on the offer it answers', () => {
      const { conversationId } = service.open('fr_neg', 'did:drv:amos');
      const { proposal } = service.proposePrice(conversationId, 'did:drv:amos', { price: 4500, from: FROM });
      expect(() => service.decideProposal(conversationId, 'did:drv:amos', proposal!.proposalId, 'accept')).toThrow(/Only the poster/);

      const decision = service.decideProposal(conversationId, 'did:shop', proposal!.proposalId, 'accept');
      expect(dispatch.acceptProposal).toHaveBeenCalledWith(proposal!.proposalId, expect.any(Number));
      expect(decision).toMatchObject({ kind: 'decision', decision: { decision: 'accepted', price: 4500 } });
      // The offer itself cannot change, so where it stands is read live.
      expect(service.messagesFor(conversationId, 'did:drv:amos').items[0].proposal?.status).toBe('accepted');
    });

    it('refuses deciding a price from ANOTHER driver on the same load inside this thread', () => {
      const amos = service.open('fr_neg', 'did:drv:amos');
      const grace = service.open('fr_neg', 'did:drv:grace');
      const { proposal } = service.proposePrice(grace.conversationId, 'did:drv:grace', { price: 4000, from: FROM });
      expect(() => service.decideProposal(amos.conversationId, 'did:shop', proposal!.proposalId, 'decline')).toThrow(/No such price/);
      expect(service.decideProposal(grace.conversationId, 'did:shop', proposal!.proposalId, 'decline').decision?.decision).toBe('declined');
    });

    it('writes down an off-platform settlement as a record, agreed once and only by the other side', () => {
      const { conversationId } = service.open('fr_neg', 'did:drv:amos');
      const card = service.recordSettlement(conversationId, 'did:shop', { amount: 4500, method: 'mobile_money', when: 'on_delivery', note: 'to the till number on the receipt' });
      expect(card).toMatchObject({ kind: 'settlement', settlement: { amount: 4500, method: 'mobile_money', when: 'on_delivery', agreed: false } });
      expect(() => service.agreeSettlement(conversationId, 'did:shop', card.seq)).toThrow(/not the one who wrote it/);
      expect(service.agreeSettlement(conversationId, 'did:drv:amos', card.seq)).toMatchObject({ kind: 'settlement_agreed', refSeq: card.seq });
      expect(() => service.agreeSettlement(conversationId, 'did:drv:amos', card.seq)).toThrow(/already agreed/);
      expect(service.messagesFor(conversationId, 'did:shop').items[0].settlement?.agreed).toBe(true);
    });

    it('refuses a private settlement on a load the network pays — that is how a driver gets paid twice', () => {
      const { conversationId } = service.open('fr_paid', 'did:drv:amos');
      expect(() => service.recordSettlement(conversationId, 'did:drv:amos', { amount: 100, method: 'cash', when: 'on_pickup' })).toThrow(/paid through the network/);
    });

    it('refuses a settlement with no amount, or a method and a moment it does not know', () => {
      const { conversationId } = service.open('fr_neg', 'did:drv:amos');
      expect(() => service.recordSettlement(conversationId, 'did:shop', { amount: 0, method: 'cash', when: 'on_pickup' })).toThrow(/above zero/);
      expect(() => service.recordSettlement(conversationId, 'did:shop', { amount: 10, method: 'crypto', when: 'on_pickup' })).toThrow(/How it is paid/);
      expect(() => service.recordSettlement(conversationId, 'did:shop', { amount: 10, method: 'cash', when: 'someday' })).toThrow(/When it is paid/);
    });

    it('keeps a blocked thread closed to prices and settlements too', () => {
      const { conversationId } = service.open('fr_neg', 'did:drv:amos');
      service.block(conversationId, 'did:shop');
      expect(() => service.proposePrice(conversationId, 'did:drv:amos', { price: 1, from: FROM })).toThrow(/closed/);
      expect(() => service.recordSettlement(conversationId, 'did:shop', { amount: 1, method: 'cash', when: 'on_pickup' })).toThrow(/unblock it/);
    });
  });

  describe('CV3 — sharing, by the driver’s choice and the parties’ choice', () => {
    it('lets only the driver share with THEIR fleet manager, who can read and never write', () => {
      const { conversationId } = service.open('fr_1', 'did:drv:amos');
      service.send(conversationId, 'did:drv:amos', { body: 'Is the gate open at 6?' });
      expect(service.listFor('did:drv:amos')[0]).toMatchObject({ shareable: true, sharedWithManager: false });
      expect(() => service.setShared(conversationId, 'did:shop', true)).toThrow(/Only the driver/);
      expect(() => service.messagesFor(conversationId, 'did:fleet:kilima')).toThrow(/not found/i);

      expect(service.setShared(conversationId, 'did:drv:amos', true).sharedWithManager).toBe(true);
      expect(service.listShared('did:fleet:kilima')).toEqual([expect.objectContaining({ conversationId, role: 'manager', unread: 0, counterpartName: 'Amos K.' })]);
      expect(service.messagesFor(conversationId, 'did:fleet:kilima').items.map((m) => m.body)).toEqual(['Is the gate open at 6?']);
      // A shared reader is neither party, so each message says which ROLE it came from.
      expect(service.messagesFor(conversationId, 'did:fleet:kilima').items[0]).toMatchObject({ mine: false, from: 'asker' });
      // Reading, never writing — and never another fleet's.
      expect(() => service.send(conversationId, 'did:fleet:kilima', { body: 'hi' })).toThrow(/not found/i);
      expect(() => service.messagesFor(conversationId, 'did:fleet:other')).toThrow(/not found/i);
      expect(service.listShared('did:fleet:other')).toEqual([]);
    });

    it('ends the share when the driver turns it off — or leaves the fleet', () => {
      const { conversationId } = service.open('fr_1', 'did:drv:amos');
      service.setShared(conversationId, 'did:drv:amos', true);
      service.setShared(conversationId, 'did:drv:amos', false);
      expect(service.listShared('did:fleet:kilima')).toEqual([]);

      service.setShared(conversationId, 'did:drv:amos', true);
      managers['did:drv:amos'] = 'did:fleet:newco'; // Amos moves to another fleet
      expect(() => service.messagesFor(conversationId, 'did:fleet:kilima')).toThrow(/not found/i);
      expect(service.listShared('did:fleet:kilima')).toEqual([]);
    });

    it('refuses a driver who drives for themselves — there is nobody to share with', () => {
      const { conversationId } = service.open('fr_1', 'did:drv:grace');
      expect(service.listFor('did:drv:grace')[0].shareable).toBe(false);
      expect(() => service.setShared(conversationId, 'did:drv:grace', true)).toThrow(/drive for yourself/);
    });

    it('shares a FIXED, fingerprinted copy of the chosen messages — roles, not identities — and tells the other side', () => {
      const { conversationId } = service.open('fr_neg', 'did:drv:amos');
      service.send(conversationId, 'did:drv:amos', { body: 'I will collect at 6' });
      service.send(conversationId, 'did:shop', { body: 'Gate opens at 7, not 6' });
      service.recordSettlement(conversationId, 'did:shop', { amount: 4500, method: 'cash', when: 'on_delivery' });

      const shared = service.shareDisputeReport(conversationId, 'did:drv:amos', [3, 1, 3], 'Paid less than agreed');
      expect(shared.seqCount).toBe(2);
      expect(shared.fingerprint).toMatch(/^[0-9a-f]{64}$/);

      const [report] = service.listDisputeReports();
      // Never a key named `hash`: the global response mask strips that name at every depth, which once delivered
      // the report to the console without its fingerprint and crashed the screen.
      expect(Object.keys(report)).not.toContain('hash');
      expect(Object.keys(shared)).not.toContain('hash');
      expect(report).toMatchObject({ sharedBy: 'asker', note: 'Paid less than agreed', posterDid: 'did:shop', askerDid: 'did:drv:amos' });
      expect(report.messages.map((m) => [m.seq, m.from])).toEqual([[1, 'asker'], [3, 'poster']]);
      expect(JSON.stringify(report.messages)).not.toMatch(/did:/);
      expect(report.messages[1].settlement).toEqual({ amount: 4500, method: 'cash', when: 'on_delivery' });

      // The other side is told, in the thread.
      const told = service.messagesFor(conversationId, 'did:shop').items.at(-1);
      expect(told).toMatchObject({ kind: 'report_shared', mine: false, seqCount: 2 });
    });

    it('allows a report in a blocked thread, and refuses a stranger, nothing chosen, or a message that is not there', () => {
      const { conversationId } = service.open('fr_1', 'did:drv:amos');
      service.send(conversationId, 'did:drv:amos', { body: 'send the money now' });
      service.block(conversationId, 'did:shop');
      expect(service.shareDisputeReport(conversationId, 'did:shop', [1]).seqCount).toBe(1);
      expect(() => service.shareDisputeReport(conversationId, 'did:drv:nosy', [1])).toThrow(/not found/i);
      expect(() => service.shareDisputeReport(conversationId, 'did:shop', [])).toThrow(/Choose the messages/);
      expect(() => service.shareDisputeReport(conversationId, 'did:shop', [99])).toThrow(/not in this conversation/);
    });
  });

  describe('CV4 — voice messages', () => {
    const recording = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(60, 7)]);
    const WEBM = `data:audio/webm;codecs=opus;base64,${recording.toString('base64')}`;

    it('keeps a real recording as a voice message — and the push says only that one arrived', () => {
      const { conversationId } = service.open('fr_1', 'did:drv:amos');
      const sent = service.sendVoice(conversationId, 'did:drv:amos', { dataUrl: WEBM, durationSec: 7 });
      expect(sent).toMatchObject({ kind: 'voice', mine: true, voice: { durationSec: 7 } });

      const played = service.voiceFor(conversationId, sent.voice!.voiceId, 'did:shop');
      expect(played.contentType).toBe('audio/webm');
      expect(played.bytes.equals(recording)).toBe(true);

      expect(notify).toHaveBeenCalledWith('did:shop', expect.objectContaining({ title: 'New voice message about FR-001' }));
      expect(JSON.stringify(notify.mock.calls)).not.toContain(recording.toString('base64').slice(0, 20));
      // Listing the thread never carries audio.
      expect(JSON.stringify(service.messagesFor(conversationId, 'did:shop'))).not.toContain(recording.toString('base64').slice(0, 20));
    });

    it('refuses text dressed up as audio, a message outside 1–120 seconds, and a closed thread', () => {
      const { conversationId } = service.open('fr_1', 'did:drv:amos');
      const fake = `data:audio/webm;base64,${Buffer.from('<script>alert(1)</script>padding').toString('base64')}`;
      expect(() => service.sendVoice(conversationId, 'did:drv:amos', { dataUrl: fake, durationSec: 3 })).toThrow(/not a real recording/);
      expect(() => service.sendVoice(conversationId, 'did:drv:amos', { dataUrl: WEBM, durationSec: 500 })).toThrow(/1 to 120 seconds/);
      service.block(conversationId, 'did:shop');
      expect(() => service.sendVoice(conversationId, 'did:drv:amos', { dataUrl: WEBM, durationSec: 3 })).toThrow(/closed/);
    });

    it('plays only for the thread’s readers — not a stranger, not another conversation; a shared manager may', () => {
      const a = service.open('fr_1', 'did:drv:amos');
      const other = service.open('fr_neg', 'did:drv:amos');
      const { voice } = service.sendVoice(a.conversationId, 'did:drv:amos', { dataUrl: WEBM, durationSec: 4 });
      expect(() => service.voiceFor(a.conversationId, voice!.voiceId, 'did:drv:nosy')).toThrow(/not found/i);
      expect(() => service.voiceFor(other.conversationId, voice!.voiceId, 'did:drv:amos')).toThrow(/not found/i);
      expect(() => service.voiceFor(a.conversationId, voice!.voiceId, 'did:fleet:kilima')).toThrow(/not found/i);
      service.setShared(a.conversationId, 'did:drv:amos', true);
      expect(service.voiceFor(a.conversationId, voice!.voiceId, 'did:fleet:kilima').bytes.length).toBe(recording.length);
    });

    it('carries a voice message into a shared report, and lets the operator play exactly that one', () => {
      const { conversationId } = service.open('fr_1', 'did:drv:amos');
      const { voice } = service.sendVoice(conversationId, 'did:drv:amos', { dataUrl: WEBM, durationSec: 9 });
      const { reportId } = service.shareDisputeReport(conversationId, 'did:shop', [1]);
      expect(service.listDisputeReports()[0].messages[0]).toMatchObject({ kind: 'voice', voiceId: voice!.voiceId, durationSec: 9, from: 'asker' });
      expect(service.voiceForReport(reportId, voice!.voiceId).contentType).toBe('audio/webm');
      expect(() => service.voiceForReport(reportId, 'vn_not_in_it')).toThrow(/not found in that report/);
    });
  });

  /**
   * CV5 — a parcel waiting at a shop: the person collecting it and the shop holding it.
   */
  /**
   * 2026-11-02 — MESSAGES IN THE CAR (the owner: "we start with 2"). A reply spoken in the car goes in by the same send as
   * a typed one — refused the same way — and says so to both sides; a message for a driver wakes their phone with the
   * chat's id and nothing else, and a wake-up that goes wrong never refuses a message.
   */
  describe('messages in the car', () => {
    const drivers = { canOperate: (did: string) => did.startsWith('did:drv'), get: () => ({ displayName: 'Amos K.' }) };
    const vendors = { has: () => false, get: () => ({ did: '' }) };
    const withCar = (wake: jest.Mock, reachesInCar: (did: string) => boolean = () => false) => new ConversationService(dispatch as never, drivers as never, { notify } as never, vendors as never, undefined, undefined, undefined, undefined, { wake, reachesInCar } as never);

    it('a driver the car reaches is not also pushed the notice — it is kept in the bell; everybody else is pushed as before', () => {
      const chats = withCar(jest.fn(async () => 1), (did) => did === 'did:drv:amos');
      const { conversationId } = chats.open('fr_1', 'did:drv:amos');
      chats.send(conversationId, 'did:shop', { body: 'Gate 3' });
      expect(notify).toHaveBeenLastCalledWith('did:drv:amos', expect.objectContaining({ kind: 'message' }), { push: false });
      chats.send(conversationId, 'did:drv:amos', { body: 'OK' });
      expect(notify.mock.calls.at(-1)).toEqual(['did:shop', expect.objectContaining({ kind: 'message' })]);
    });

    it('a reply from the car is marked so, for both sides — and in a report of it', () => {
      const chats = withCar(jest.fn(async () => 1));
      const { conversationId } = chats.open('fr_1', 'did:drv:amos');
      const sent = chats.send(conversationId, 'did:drv:amos', { body: 'Nearly there' }, Date.now(), 'car');
      expect(sent).toMatchObject({ kind: 'text', body: 'Nearly there', mine: true, via: 'car' });
      expect(chats.messagesFor(conversationId, 'did:shop').items[0]).toMatchObject({ mine: false, via: 'car' });
      // A typed one says nothing of the kind.
      chats.send(conversationId, 'did:shop', { body: 'Thanks' });
      expect(chats.messagesFor(conversationId, 'did:drv:amos').items[1].via).toBeUndefined();
      const { reportId } = chats.shareDisputeReport(conversationId, 'did:shop', [1, 2]);
      expect(chats.listDisputeReports().find((r) => r.reportId === reportId)?.messages.map((m) => m.via)).toEqual(['car', undefined]);
    });

    it('…refused exactly as a typed one: a closed chat, nothing said, too long, the hourly cap', () => {
      const chats = withCar(jest.fn(async () => 1));
      const { conversationId } = chats.open('fr_1', 'did:drv:amos');
      expect(() => chats.send(conversationId, 'did:drv:amos', { body: '   ' }, Date.now(), 'car')).toThrow(/Write something first/);
      expect(() => chats.send(conversationId, 'did:drv:amos', { body: 'x'.repeat(1001) }, Date.now(), 'car')).toThrow(/under 1000 characters/);
      const t0 = Date.now();
      for (let i = 0; i < MESSAGES_PER_HOUR; i++) chats.send(conversationId, 'did:drv:amos', { body: `m${i}` }, t0 + i, 'car');
      expect(() => chats.send(conversationId, 'did:drv:amos', { body: 'one more' }, t0 + MESSAGES_PER_HOUR, 'car')).toThrow(/a lot of messages in one hour/);
      chats.block(conversationId, 'did:shop');
      expect(() => chats.send(conversationId, 'did:drv:amos', { body: 'hello?' }, t0 + 2 * 60 * 60 * 1000, 'car')).toThrow(/This conversation is closed/);
      expect(() => chats.send(conversationId, 'did:stranger', { body: 'hi' }, Date.now(), 'car')).toThrow(/Conversation not found/);
    });

    it('a message wakes whoever it is for, with the chat and nothing else; a wake-up that fails refuses nothing', async () => {
      const wake = jest.fn(async () => {
        throw new Error('Firebase is down');
      });
      const chats = withCar(wake);
      const { conversationId } = chats.open('fr_1', 'did:drv:amos');
      expect(() => chats.send(conversationId, 'did:shop', { body: 'Gate 3, not gate 1' })).not.toThrow();
      expect(wake).toHaveBeenCalledWith('did:drv:amos', conversationId);
      expect(wake.mock.calls[0]).toHaveLength(2);
      chats.send(conversationId, 'did:drv:amos', { body: 'OK' });
      expect(wake).toHaveBeenLastCalledWith('did:shop', conversationId);
      await new Promise((r) => setImmediate(r));
    });

    it('what a party has not read: the other side’s messages after their marker — a stranger finds no such chat', () => {
      const chats = withCar(jest.fn(async () => 1));
      const { conversationId } = chats.open('fr_1', 'did:drv:amos');
      chats.send(conversationId, 'did:shop', { body: 'One' });
      chats.send(conversationId, 'did:shop', { quick: 'on_my_way' });
      expect(chats.unreadFor(conversationId, 'did:drv:amos').items.map((m) => m.seq)).toEqual([1, 2]);
      chats.markRead(conversationId, 'did:drv:amos', 1);
      expect(chats.unreadFor(conversationId, 'did:drv:amos').items.map((m) => m.quick)).toEqual(['on_my_way']);
      chats.send(conversationId, 'did:drv:amos', { body: 'Mine' });
      expect(chats.unreadFor(conversationId, 'did:drv:amos').items).toEqual([]);
      expect(() => chats.unreadFor(conversationId, 'did:stranger')).toThrow(/Conversation not found/);
    });
  });

  describe('a conversation about a parcel waiting at a shop', () => {
    const parcelsById: Record<string, Record<string, unknown>> = {};
    const personsByDid: Record<string, { personDid: string; phoneHash: string; displayName?: string }> = {};
    let parcelService: ConversationService;

    beforeEach(() => {
      parcelsById.PUD1 = { parcelId: 'PUD1', status: 'Ready_For_Pickup', destAgentDid: 'did:shop', receiverPhoneHash: 'h-amina' };
      parcelsById.PUD2 = { parcelId: 'PUD2', status: 'Ready_For_Pickup', destAgentDid: 'did:shop', receiverPhoneHash: 'h-nobody' };
      parcelsById.PUDX = { parcelId: 'PUDX', status: 'Voided', destAgentDid: 'did:shop', receiverPhoneHash: 'h-amina' };
      personsByDid['did:person:amina'] = { personDid: 'did:person:amina', phoneHash: 'h-amina', displayName: 'Amina' };
      personsByDid['did:person:other'] = { personDid: 'did:person:other', phoneHash: 'h-other' };
      const parcels = {
        get: (id: string) => {
          if (!parcelsById[id]) throw new Error('Parcel not found');
          return parcelsById[id];
        },
        // No account is named for any parcel here: each is found by the number it was addressed to.
        receiverOf: (p: { receiverPhoneHash?: string }) => ({ hash: p.receiverPhoneHash }),
      };
      const persons = {
        findByDid: (did: string) => personsByDid[did],
        findByHash: (hash: string) => Object.values(personsByDid).find((p) => p.phoneHash === hash),
        profile: (p: { displayName?: string }) => ({ displayName: p.displayName }),
      };
      const agents = { get: (did: string) => ({ shopName: did === 'did:shop' ? 'Mama Sarah Shop' : 'Other Shop' }) };
      const drivers = { canOperate: (did: string) => did.startsWith('did:drv'), get: (did: string) => ({ displayName: 'Amos K.', managerDid: managers[did] }) };
      const vendors = { has: () => false, get: () => ({ did: '' }) };
      parcelService = new ConversationService(dispatch as never, drivers as never, { notify } as never, vendors as never, parcels as never, persons as never, agents as never);
    });

    it('lets the person collecting open it, names the shop to them and them to the shop, and carries no deal', () => {
      const mine = parcelService.openAboutParcel('PUD1', 'did:person:amina');
      expect(mine).toMatchObject({ subject: 'parcel', parcelId: 'PUD1', role: 'asker', freightCode: 'PUD1', freightLabel: 'Collect at Mama Sarah Shop', counterpartName: 'Mama Sarah Shop', negotiable: false, settlesOffPlatform: false, shareable: false });
      expect(mine.freightId).toBeUndefined();
      parcelService.send(mine.conversationId, 'did:person:amina', { quick: 'coming_tomorrow' });
      expect(notify).toHaveBeenCalledWith('did:shop', expect.objectContaining({ kind: 'message', title: 'New message about PUD1', data: expect.objectContaining({ parcelId: 'PUD1' }) }));

      const shops = parcelService.listFor('did:shop');
      expect(shops).toHaveLength(1);
      expect(shops[0]).toMatchObject({ role: 'poster', counterpartName: 'Amina', unread: 1 });
      expect(parcelService.messagesFor(mine.conversationId, 'did:shop').items[0]).toMatchObject({ from: 'asker', quick: 'coming_tomorrow', mine: false });
    });

    it('lets the shop start it too — and lands in the SAME thread', () => {
      const fromShop = parcelService.openAboutParcel('PUD1', 'did:shop');
      const fromPerson = parcelService.openAboutParcel('PUD1', 'did:person:amina');
      expect(fromShop.conversationId).toBe(fromPerson.conversationId);
      expect(fromShop.role).toBe('poster');
    });

    it('tells the shop, in so many words, when the customer has no account yet', () => {
      expect(() => parcelService.openAboutParcel('PUD2', 'did:shop')).toThrow(/no SeeBuyGet account yet/);
    });

    it('tells a stranger the parcel does not exist — on either side', () => {
      expect(() => parcelService.openAboutParcel('PUD1', 'did:person:other')).toThrow('Parcel not found');
      expect(() => parcelService.openAboutParcel('PUD1', 'did:other-shop')).toThrow('Parcel not found');
      expect(() => parcelService.openAboutParcel('PUD-none', 'did:person:amina')).toThrow('Parcel not found');
    });

    it('refuses a parcel that is no longer at a shop, and a price named in a parcel thread', () => {
      expect(() => parcelService.openAboutParcel('PUDX', 'did:person:amina')).toThrow(/no longer waiting/);
      const { conversationId } = parcelService.openAboutParcel('PUD1', 'did:person:amina');
      expect(() => parcelService.proposePrice(conversationId, 'did:person:amina', { price: 100, from: { lat: 0, lng: 0 } })).toThrow(/nothing to price/);
      expect(() => parcelService.recordSettlement(conversationId, 'did:person:amina', { amount: 5, method: 'cash', when: 'on_pickup' })).toThrow(/nothing to settle/);
    });

    it('keeps a shared report honest about what the thread was about', () => {
      const { conversationId } = parcelService.openAboutParcel('PUD1', 'did:person:amina');
      parcelService.send(conversationId, 'did:person:amina', { body: 'I came twice and you were closed' });
      const { reportId } = parcelService.shareDisputeReport(conversationId, 'did:person:amina', [1]);
      const report = parcelService.listDisputeReports().find((r) => r.reportId === reportId)!;
      expect(report).toMatchObject({ subject: 'parcel', parcelId: 'PUD1', freightCode: 'PUD1', sharedBy: 'asker' });
      expect(report.freightId).toBeUndefined();
    });
  });
});
