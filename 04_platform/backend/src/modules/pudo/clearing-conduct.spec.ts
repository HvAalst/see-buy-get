import { AgreementService } from '../../foundation/documents/agreement.service';
import { DocumentsService } from '../../foundation/documents/documents.service';
import { ClearingConductService } from './clearing-conduct.service';

/**
 * 2026-12-11 — THE CODE OF CONDUCT A CLEARING AGENT AGREES TO, FOR ITS COMPANY, WHEN IT PUBLISHES WHAT IT CLEARS (the
 * clearing-agent plan, part 6). A document line like the terms of use; asked of a clearing agent alone, never of a sign-up.
 */
describe('the code of conduct for clearing agents', () => {
  const amina = { name: 'Amina', key: 'operator:amina' };
  const brian = { name: 'Brian', key: 'operator:brian' };
  const companies: Record<string, { entityId: string; jurisdiction: string }> = {
    ent_ke: { entityId: 'ent_ke', jurisdiction: 'KE' },
    ent_nl: { entityId: 'ent_nl', jurisdiction: 'NL' },
  };
  const build = () => {
    const documents = new DocumentsService();
    documents.seed();
    const agreements = new AgreementService(documents);
    const conduct = new ClearingConductService(documents, agreements, { find: (id: string) => companies[id] } as never);
    const publish = (input: { body: string; askAgain: boolean; country?: string }) =>
      documents.publish(documents.propose('conduct', { title: 'Code of conduct for clearing agents', changeNote: 'A change', ...input }, amina).versionId, brian);
    return { documents, agreements, conduct, publish };
  };

  it('is inserted with the system, and is not among what a sign-up agrees to', () => {
    const { documents } = build();
    expect(documents.current('conduct')).toMatchObject({ number: 1, status: 'published', title: 'Code of conduct for clearing agents' });
    expect(documents.current('conduct').body).toContain('Never ask for, offer or pay money without an official receipt');
    expect(documents.agreementSet().map((d) => d.key)).toEqual(['terms', 'privacy', 'cookies']);
    expect(documents.agreementSet('KE', ['conduct']).map((d) => d.key)).toEqual(['conduct']);
  });

  it('is asked of a company before it publishes what it clears, and kept against the company with who agreed', () => {
    const { conduct, agreements } = build();
    expect(conduct.standing('ent_ke')).toMatchObject({ needed: true });
    expect(conduct.kept('ent_ke')).toBe(false);
    expect(() => conduct.requireFor('ent_ke', undefined)).toThrow(/code of conduct for clearing agents/);
    try {
      conduct.requireFor('ent_ke', {});
    } catch (e) {
      expect((e as { params?: { field?: string } }).params?.field).toBe('conduct');
    }
    const numbers = conduct.requireFor('ent_ke', { versions: { conduct: 1 } })!;
    expect(numbers).toEqual({ conduct: 1 });
    conduct.record('ent_ke', numbers, 'Wanjiru Clearing (Wanjiru)', Date.UTC(2026, 11, 11));
    expect(conduct.standing('ent_ke')).toMatchObject({ needed: false, agreed: { conduct: 1 }, agreedBy: 'Wanjiru Clearing (Wanjiru)', agreedAt: '2026-12-11T00:00:00.000Z' });
    expect(conduct.kept('ent_ke')).toBe(true);
    // Nothing more asked once agreed: the door returns nothing to keep.
    expect(conduct.requireFor('ent_ke', undefined)).toBeUndefined();
    // A company's agreement is not a person's: the people who agreed to the terms are untouched.
    expect(agreements.companiesThatAgreed('conduct')).toEqual(['ent_ke']);
    expect(agreements.personsIn('KE')).toEqual([]);
  });

  it('says the day it agreed only while that is the code in force, and refuses a new appointment until then (W1, W2)', () => {
    const { conduct, publish } = build();
    expect(conduct.agreedOn('ent_ke')).toBeUndefined();
    expect(() => conduct.assertKept('ent_ke')).toThrow(/has not agreed to the code of conduct/);
    try {
      conduct.assertKept('ent_ke');
    } catch (e) {
      expect(e).toMatchObject({ code: 'INVALID_STATE', params: { field: 'agentEntityId' } });
    }
    conduct.record('ent_ke', conduct.requireFor('ent_ke', { versions: { conduct: 1 } })!, 'Owner', Date.UTC(2026, 11, 11));
    expect(conduct.agreedOn('ent_ke')).toBe('2026-12-11T00:00:00.000Z');
    expect(() => conduct.assertKept('ent_ke')).not.toThrow();
    // A version that asks again: the day is no longer said, and a new appointment waits for the new agreement.
    publish({ body: 'A new duty.', askAgain: true });
    expect(conduct.agreedOn('ent_ke')).toBeUndefined();
    expect(() => conduct.assertKept('ent_ke')).toThrow(/has not agreed/);
    // Another company is untouched by this one's agreement.
    expect(conduct.agreedOn('ent_nl')).toBeUndefined();
  });

  it('asks again where a version since asks it, and where the agent’s country publishes a text of its own — no other country', () => {
    const { conduct, publish } = build();
    for (const id of ['ent_ke', 'ent_nl']) conduct.record(id, conduct.requireFor(id, { versions: { conduct: 1 } })!, 'Owner');
    publish({ body: 'Clearer words, nothing new asked.', askAgain: false });
    expect([conduct.kept('ent_ke'), conduct.kept('ent_nl')]).toEqual([true, true]);
    publish({ body: 'Kenya: the FEAFFA code of conduct applies as well.', askAgain: true, country: 'KE' });
    expect([conduct.kept('ent_ke'), conduct.kept('ent_nl')]).toEqual([false, true]);
    expect(() => conduct.requireFor('ent_ke', { versions: { conduct: 2 } })).toThrow(/for Kenya/);
    conduct.record('ent_ke', conduct.requireFor('ent_ke', { versions: { conduct: 2, 'conduct@KE': 1 } })!, 'Owner');
    expect(conduct.kept('ent_ke')).toBe(true);
    publish({ body: 'Something new asked of every agent.', askAgain: true });
    expect([conduct.kept('ent_ke'), conduct.kept('ent_nl')]).toEqual([false, false]);
    // A version older than the one that asks again is not enough.
    expect(() => conduct.requireFor('ent_nl', { versions: { conduct: 2 } })).toThrow(/new version/);
  });
});
