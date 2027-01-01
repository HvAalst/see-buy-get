import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { AgreementService } from '../../foundation/documents/agreement.service';
import { DOCUMENT_SEEDS } from '../../foundation/documents/documents.seed';
import { DocumentsService } from '../../foundation/documents/documents.service';
import type { DocumentVersion } from '../../foundation/documents/documents.types';
import type { OperatorAccountService } from '../../foundation/entity/operator-account.service';
import type { CountryTermsService } from './country-terms.service';
import type { DocumentNoticeService } from './document-notice.service';
import { DocumentsController } from './documents.controller';

/*
 * 2026-12-08 — W2, THE SYSTEM'S OWN TEXT BESIDE THE VERSION IN FORCE (the owner: "Still many weaknesses, fix them as
 * well"): staff's read of Terms and notices carries the system's text on a general line whose version in force reads
 * otherwise — so a release that changed it is seen, compared and written as a new version — and on no other line.
 */
describe('Terms and notices as staff read them: the system’s own text beside the version in force', () => {
  const T0 = Date.UTC(2026, 11, 8, 9, 0, 0);
  const amina = { name: 'Amina Otieno', key: 'operator:amina' };
  const brian = { name: 'Brian Kamau', key: 'operator:brian' };
  const operator = { role: 'operator', actorName: 'Amina Otieno', revocationKey: 'operator:amina' } as unknown as IntrospectionResult;
  let documents: DocumentsService;
  let controller: DocumentsController;
  beforeEach(() => {
    documents = new DocumentsService();
    documents.seed(T0);
    controller = new DocumentsController(documents, new AgreementService(documents));
  });
  const lines = () => controller.staffDocuments(operator).items;

  it('carries the system’s text on a general line whose version in force reads otherwise, and on no other', () => {
    // A new server: every line reads as the system's.
    expect(lines().filter((l) => l.system)).toEqual([]);
    // A server that kept an older release's terms and privacy texts.
    const store = (documents as unknown as { versions: Map<string, DocumentVersion> }).versions;
    const privacy = documents.published('privacy', 1);
    store.set(privacy.versionId, { ...privacy, body: privacy.body.replace('## How long it is kept', '## How long') });
    const terms = documents.published('terms', 1);
    store.set(terms.versionId, { ...terms, title: 'Terms of use (an older release)' });
    // A country's own line, published: no text of the system's is written for one, even where the general line has one.
    const own = documents.propose('terms', { title: 'Terms of use in Kenya', body: 'Kenya’s own.', changeNote: 'The first', askAgain: true, country: 'KE' }, amina, T0 + 60_000);
    documents.publish(own.versionId, brian, T0 + 120_000);
    const withSystem = lines().filter((l) => l.system);
    expect(withSystem.map((l) => l.key)).toEqual(['terms', 'privacy']);
    expect(withSystem[0].system).toMatchObject({ title: DOCUMENT_SEEDS.terms.title });
    expect(withSystem[1].system).toMatchObject({ title: DOCUMENT_SEEDS.privacy.title, since: new Date(T0).toISOString() });
    expect(withSystem[1].system!.body).toContain('## How long it is kept');
    expect(withSystem[1].system).not.toHaveProperty('changeNote');
    const kenya = lines().find((l) => l.key === 'terms@KE');
    expect(kenya?.current?.number).toBe(1);
    expect(kenya).not.toHaveProperty('system');
  });

  it('puts the system’s text forward as it is — its own words and its own note, whatever the page holds', () => {
    const store = (documents as unknown as { versions: Map<string, DocumentVersion> }).versions;
    const cookies = documents.published('cookies', 1);
    store.set(cookies.versionId, { ...cookies, body: 'What it said in October.' });
    const system = lines().find((l) => l.key === 'cookies')!.system!;
    expect(system.news).toEqual({ changeNote: DOCUMENT_SEEDS.cookies.news!.changeNote, askAgain: false });
    const sent = controller.proposeSystem('cookies', { reads: system.reads }, operator);
    expect(sent).toMatchObject({ status: 'proposed', writtenBy: 'Amina Otieno', body: system.body, changeNote: system.news!.changeNote });
    const line = lines().find((l) => l.key === 'cookies')!;
    expect(line.pending).toMatchObject({ versionId: sent.versionId, mine: true });
    expect(line.current?.number).toBe(1);
    expect(() => controller.proposeSystem('contract', { reads: system.reads }, operator)).toThrow(/No such document/);
  });

  // 2027-01-01 — what the steps for publishing a text are made of: whom it is told to, whom it stops, who can be the second person, and what comes.
  it('says how many a text is told to, how many agreed to it, who can publish it beside the reader, what comes, and how our companies are called', () => {
    const agreements = new AgreementService(documents);
    agreements.record('person:one', { terms: 1 }, 'test');
    agreements.record('person:two', { terms: 1 }, 'test');
    const sister = { entityId: 'sbg-ke', kind: 'sister', jurisdiction: 'KE', name: 'SeeBuyGet Kenya' };
    const on = (operatorId: string, name: string, roles: string[], countries: string[]) => ({ operatorId, name, roles, countries });
    const full = new DocumentsController(
      documents,
      agreements,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { list: () => [sister, { entityId: 'group', kind: 'mother' }] } as never,
      { heldFor: () => undefined, namesOf: () => ['SeeBuyGet Kenya', 'SeeBuyGet Kenya Limited'] } as unknown as CountryTermsService,
      { concerned: (kind: string, country?: string) => (kind === 'terms' && !country ? ['a', 'b', 'c'] : []) } as unknown as DocumentNoticeService,
      { onStaff: () => [on('amina', 'Amina Otieno', ['admin'], ['*']), on('brian', 'Brian Kamau', ['admin'], ['*']), on('grace', 'Grace', ['admin'], ['KE']), on('sara', 'Sara', ['support'], ['*'])] } as unknown as OperatorAccountService,
    );
    const v = full.propose('terms', { title: 'Terms of use', body: 'New', changeNote: 'New', askAgain: true, noticeDays: 15, from: 'Our lawyer' }, operator);
    expect(v).toMatchObject({ noticeDays: 15, from: 'Our lawyer' });
    documents.publish(v.versionId, brian, T0 + 60_000);
    const { items, companies } = full.staffDocuments(operator);
    // Only administration of every country publishes a text: never the reader, never one of another role or of one country.
    expect(items[0]).toMatchObject({ key: 'terms', people: 3, agreedEver: 2, seconds: ['Brian Kamau'], current: { number: 1 }, next: { number: 2, status: 'announced', startsOn: '2026-12-24' } });
    expect(items[1]).toMatchObject({ key: 'privacy', people: 0, agreedEver: 0 });
    expect(items[1]).not.toHaveProperty('next');
    expect(companies).toEqual([{ country: 'KE', names: ['SeeBuyGet Kenya', 'SeeBuyGet Kenya Limited'] }]);
  });
});
