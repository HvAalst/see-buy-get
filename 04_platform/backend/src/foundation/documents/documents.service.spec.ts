import { DocumentsService, SEED_WRITER, normaliseBody, startsOnAfter, systemFingerprint } from './documents.service';
import { AgreementService, agreementSubjects } from './agreement.service';
import { DOCUMENT_SEEDS } from './documents.seed';
import { DOCUMENT_KINDS, MAX_CHANGE_NOTE, SIGN_UP_KINDS, type DocumentKind, type DocumentVersion } from './documents.types';
import type { IntrospectionResult } from '../auth/auth.types';

/**
 * WHAT A SIGN-UP AGREES TO, KEPT AS VERSIONS STAFF WRITE (the user, 2026-10-25: "every sign up needs an agreement of
 * terms of use, use of data, storage of data, cookie statement" — "need cms from the staff console and it's usual
 * track of changes timestamped").
 */
describe('the documents a sign-up agrees to', () => {
  let documents: DocumentsService;
  const amina = { name: 'Amina Otieno', key: 'operator:amina' };
  const brian = { name: 'Brian Kamau', key: 'operator:brian' };
  const T0 = Date.UTC(2026, 9, 25, 9, 0, 0);

  beforeEach(() => {
    documents = new DocumentsService();
    documents.seed(T0);
  });

  const propose = (over: Partial<{ title: string; body: string; changeNote: string; askAgain: boolean }> = {}, who = amina, at = T0 + 60_000) =>
    documents.propose('terms', { title: 'Terms of use', body: `${documents.current('terms').body}\n\n## Something new\n\n- A new line.`, changeNote: 'A new section', askAgain: true, ...over }, who, at);

  describe('the first versions, inserted with the system', () => {
    it('inserts version 1 of each document, published and said to be inserted rather than written', () => {
      for (const kind of ['terms', 'privacy', 'cookies'] as const) {
        expect(documents.current(kind)).toMatchObject({ kind, number: 1, status: 'published', source: 'seed', writtenBy: SEED_WRITER, askAgain: true });
      }
      expect(documents.current('terms').title).toBe('Terms of use');
      expect(documents.current('privacy').body).toContain('## How long it is kept');
      // The agreement itself is now something that is kept, and the notice says so.
      expect(documents.current('privacy').body).toContain('which versions of its terms of use, of this page and of the cookie statement you agreed to');
      expect(documents.current('cookies').body).toContain('SeeBuyGet sets no cookies');
      // A country's own, and a new version told in the app: what the system does, said where people read it.
      expect(documents.current('terms').body).toContain('## A country’s own terms');
      expect(documents.current('terms').body).toContain('When a new version is published, you are told in your SeeBuyGet app');
      expect(documents.current('privacy').body).toContain('The notices in your SeeBuyGet app');
      for (const kind of ['privacy', 'cookies'] as const) expect(documents.current(kind).body).toContain('## When this page changes');
    });

    it('never inserts over what somebody published, and never twice', () => {
      const published = documents.publish(propose().versionId, brian, T0 + 120_000);
      documents.seed(T0 + 180_000);
      expect(documents.current('terms').versionId).toBe(published.versionId);
      expect(documents.list().filter((v) => v.kind === 'terms' && v.source === 'seed')).toHaveLength(1);
    });
  });

  describe('a new version takes two people', () => {
    it('is written by one, changes nothing until a different one publishes it, and is numbered in order', () => {
      const written = propose();
      expect(written).toMatchObject({ status: 'proposed', writtenBy: 'Amina Otieno', basedOn: documents.current('terms').versionId, mine: true });
      expect(written.number).toBeUndefined();
      expect(documents.current('terms').number).toBe(1);
      expect(() => documents.publish(written.versionId, amina)).toThrow(/a different person must publish it/);
      // Two accounts are two people, whatever they are called.
      const published = documents.publish(written.versionId, { name: 'Amina Otieno', key: 'operator:other-amina' }, T0 + 120_000);
      expect(published).toMatchObject({ status: 'published', number: 2, decidedBy: 'Amina Otieno', publishedAt: new Date(T0 + 120_000).toISOString() });
      expect(documents.current('terms').versionId).toBe(written.versionId);
      // The first stays, word for word: what somebody agreed to can always be read back.
      expect(documents.published('terms', 1).source).toBe('seed');
    });

    it('asks for a note saying what changed, refuses a copy of what is published, and takes one proposal at a time', () => {
      expect(() => propose({ changeNote: '  ' })).toThrow(/Say what changed/);
      expect(() => propose({ body: `${documents.current('terms').body}\n\n` })).toThrow(/Nothing in it differs/);
      propose();
      expect(() => propose({ body: 'Something else entirely' }, brian)).toThrow(/already waiting for a second person/);
    });

    it('is declined with a reason that is kept — by anybody, its writer withdrawing it included', () => {
      const written = propose();
      expect(() => documents.decline(written.versionId, brian, ' ')).toThrow(/Say why/);
      const declined = documents.decline(written.versionId, amina, 'Wrong section', T0 + 120_000);
      expect(declined).toMatchObject({ status: 'declined', decidedBy: 'Amina Otieno', reason: 'Wrong section' });
      expect(() => documents.publish(written.versionId, brian)).toThrow(/already declined/);
      // Declined, it makes room for the next.
      expect(propose({ body: 'Another try' }).status).toBe('proposed');
    });

    it('refuses to publish over a version published since it was written: that would undo what came between', () => {
      const written = propose();
      // One proposal at a time makes this rare; a version put in by any other door since must still not be undone.
      const store = (documents as unknown as { versions: Map<string, unknown> }).versions;
      store.set('dv_since', { ...documents.current('terms'), versionId: 'dv_since', number: 2, source: undefined });
      expect(() => documents.publish(written.versionId, brian)).toThrow(/Version 2 was published after this was written/);
    });

    it('says whether a person may publish a version without publishing it — and passes on why it was published', () => {
      const written = propose();
      expect(() => documents.assertPublishable(written.versionId, amina)).toThrow(/a different person must publish it/);
      expect(documents.assertPublishable(written.versionId, brian).status).toBe('proposed');
      expect(documents.current('terms').number).toBe(1);
      const heard: Array<string | undefined> = [];
      documents.whenPublished((_v, occasion) => heard.push(occasion?.established?.company));
      documents.publish(written.versionId, brian, T0 + 120_000, { established: { company: 'SeeBuyGet Kenya Limited' } });
      expect(heard).toEqual(['SeeBuyGet Kenya Limited']);
    });

    it('tells whoever listens of each version published — and a listener that fails takes nothing back', () => {
      const told: number[] = [];
      documents.whenPublished(() => {
        throw new Error('a bell that is down');
      });
      documents.whenPublished((v) => told.push(v.number!));
      expect(documents.publish(propose().versionId, brian).number).toBe(2);
      expect(told).toEqual([2]);
    });
  });

  /*
   * 2027-01-01 — A VERSION THAT IS TOLD AHEAD. In the European Union somebody who sells to people through a platform is told of changed terms
   * 15 days before they start, at least; until now a version could only start the moment it was published.
   */
  describe('a version told ahead starts on its day', () => {
    const DAY = 86_400_000;
    const ahead = (over: Partial<Parameters<DocumentsService['propose']>[1]> = {}, at = T0 + 60_000) =>
      documents.propose('terms', { title: 'Terms of use', body: 'A later text.', changeNote: 'A later text', askAgain: true, noticeDays: 15, from: 'Our lawyer, by email', link: 'https://law.example/terms', ...over }, amina, at);
    const heard = () => {
      const out: string[] = [];
      documents.whenAnnounced((v) => out.push(`announced ${v.number} ${v.startsOn}`));
      documents.whenPublished((v) => out.push(`published ${v.number}`));
      documents.whenTakenBack((v) => out.push(`taken back ${v.startsOn}`));
      return out;
    };

    it('counts whole days from the moment it is approved, never part of one', () => {
      // Told on 1 January at eleven: 15 whole days are over at the end of the 16th.
      expect(startsOnAfter(15, Date.parse('2027-01-01T11:00:00Z'))).toBe('2027-01-17');
      expect(startsOnAfter(15, Date.parse('2027-01-01T00:00:00Z'))).toBe('2027-01-16');
      for (const at of ['2027-01-01T00:00:01Z', '2027-02-20T23:59:59Z', '2028-02-15T12:00:00Z'].map((d) => Date.parse(d))) expect(Date.parse(startsOnAfter(15, at)) - at).toBeGreaterThanOrEqual(15 * DAY);
    });

    it('is announced by the second person, with its number and its day, and changes nothing until then', () => {
      const out = heard();
      const written = ahead();
      expect(written).toMatchObject({ status: 'proposed', noticeDays: 15, from: 'Our lawyer, by email', link: 'https://law.example/terms' });
      // It waited five days for its second person: the days ahead are counted from the approval.
      const approvedAt = T0 + 5 * DAY;
      const announced = documents.publish(written.versionId, brian, approvedAt);
      expect(announced).toMatchObject({ status: 'announced', number: 2, startsOn: '2026-11-15', decidedBy: 'Brian Kamau' });
      expect(announced.publishedAt).toBeUndefined();
      expect(out).toEqual(['announced 2 2026-11-15']);
      // What is in force, what a sign-up agrees to and the public history stay; the page says what comes, and it can be read.
      expect(documents.current('terms').number).toBe(1);
      expect(documents.agreementSet().find((d) => d.key === 'terms')).toMatchObject({ number: 1, since: 1 });
      expect(documents.publicHistory('terms').map((v) => v.number)).toEqual([1]);
      expect(documents.publicView(documents.current('terms'))).toMatchObject({ number: 1, next: { number: 2, startsOn: '2026-11-15', changeNote: 'A later text', askAgain: true } });
      expect(documents.publicView(documents.published('terms', 2))).toMatchObject({ number: 2, body: 'A later text.', startsOn: '2026-11-15', publishedAt: '2026-11-15T00:00:00.000Z' });
      expect(JSON.stringify(documents.publicView(documents.published('terms', 2)))).not.toMatch(/Amina|Brian|lawyer/);
      // And nobody starts another meanwhile: it would undo what everybody was told.
      expect(() => propose()).toThrow(/Version 2 was announced, and starts on 15 Nov 2026/);
    });

    it('starts by itself on its day, once, and is what everybody agrees to from then on', () => {
      const out = heard();
      documents.publish(ahead().versionId, brian, T0);
      expect(documents.startDue(Date.parse('2026-11-09T23:59:59Z'))).toEqual([]);
      const starts = Date.parse('2026-11-10T00:04:00Z');
      expect(documents.startDue(starts).map((v) => v.number)).toEqual([2]);
      expect(documents.startDue(starts + 600_000)).toEqual([]);
      expect(out).toEqual(['announced 2 2026-11-10', 'published 2']);
      expect(documents.current('terms')).toMatchObject({ number: 2, status: 'published', publishedAt: new Date(starts).toISOString() });
      expect(documents.agreementSet().find((d) => d.key === 'terms')).toMatchObject({ number: 2, since: 2 });
      expect(documents.publicView(documents.current('terms'))).not.toHaveProperty('next');
    });

    it('can be taken back until its day, with a reason: what was in force stays, and the next one gets its number', () => {
      const out = heard();
      const announced = documents.publish(ahead().versionId, brian, T0);
      const back = documents.decline(announced.versionId, brian, 'The lawyer found a mistake', T0 + DAY);
      expect(back).toMatchObject({ status: 'declined', reason: 'The lawyer found a mistake', startsOn: '2026-11-10' });
      expect(back.number).toBeUndefined();
      expect(out).toEqual(['announced 2 2026-11-10', 'taken back 2026-11-10']);
      expect(documents.startDue(Date.parse('2026-12-01T00:00:00Z'))).toEqual([]);
      expect(documents.publish(propose().versionId, brian).number).toBe(2);
      // One nobody was told of yet is only given back.
      const quiet = heard();
      documents.decline(propose({ body: 'Another' }).versionId, brian, 'Not now');
      expect(quiet).toEqual([]);
    });

    it('starts at once all the same where it goes with something bigger, as a company of ours that is switched on', () => {
      const written = documents.propose('terms', { title: 'Terms in Kenya', body: 'Who you agree with', changeNote: 'Who you agree with', askAgain: true, country: 'KE', noticeDays: 30 }, amina, T0);
      expect(documents.publish(written.versionId, brian, T0, { established: { company: 'SeeBuyGet Kenya Limited' } })).toMatchObject({ status: 'published', number: 1 });
    });
  });

  describe('what became of a version, for whoever wrote it', () => {
    const sara = { name: 'Sara Lemma', key: 'operator:sara' };
    it('published, announced or given back — never what they did themselves, and not for ever', () => {
      const answers = (at: number) => documents.answers(at).map((a) => [a.key, a.became, a.staffId]);
      const first = propose({ body: 'One' }, sara);
      expect(answers(T0 + 120_000)).toEqual([]);
      documents.decline(first.versionId, brian, 'The third line is wrong', T0 + 120_000);
      expect(answers(T0 + 130_000)).toEqual([['terms', 'declined', 'sara']]);
      // Taken back by its own writer: they know.
      documents.decline(propose({ body: 'Two' }, sara).versionId, sara, 'Not yet', T0 + 140_000);
      expect(answers(T0 + 150_000)).toHaveLength(1);
      documents.publish(propose({ body: 'Three' }, sara).versionId, brian, T0 + 160_000);
      const own = documents.propose('terms', { title: 'Kenya', body: 'K', changeNote: 'K', askAgain: true, country: 'KE', noticeDays: 15 }, sara, T0);
      documents.publish(own.versionId, brian, T0 + 170_000);
      expect(answers(T0 + 180_000)).toEqual([['terms', 'declined', 'sara'], ['terms', 'published', 'sara'], ['terms@KE', 'announced', 'sara']]);
      // On its day it starts by itself: its writer is not told a second time.
      documents.startDue(T0 + 20 * 86_400_000);
      expect(documents.answers(T0 + 171_000).find((a) => a.key === 'terms@KE')).toMatchObject({ became: 'announced', country: 'KE' });
      expect(answers(T0 + 15 * 86_400_000)).toEqual([]);
    });
  });

  describe('what a sign-up agrees to', () => {
    it('is the current version of each, and asks again only after a version that says so', () => {
      expect(documents.agreementSet().map((d) => [d.key, d.number, d.since])).toEqual([
        ['terms', 1, 1],
        ['privacy', 1, 1],
        ['cookies', 1, 1],
      ]);
      // A change of wording that asks nothing new of anybody: shown, and nobody is asked again.
      documents.publish(propose({ askAgain: false }).versionId, brian);
      expect(documents.agreementSet()[0]).toMatchObject({ number: 2, since: 1 });
      // One that does: everybody who agreed to an earlier one is asked again.
      documents.publish(propose({ body: 'A new obligation', askAgain: true }).versionId, brian);
      expect(documents.agreementSet()[0]).toMatchObject({ number: 3, since: 3 });
    });

    it('reads back publicly without who wrote it, and lists the history newest first', () => {
      documents.publish(propose({ changeNote: 'Clearer words', askAgain: false }).versionId, brian);
      const view = documents.publicView(documents.current('terms'));
      expect(view).toMatchObject({ key: 'terms', kind: 'terms', number: 2, changeNote: 'Clearer words', path: '/terms/' });
      expect(view).not.toHaveProperty('writtenBy');
      expect(view).not.toHaveProperty('decidedBy');
      expect(documents.publicHistory('terms').map((l) => l.number)).toEqual([2, 1]);
    });
  });

  it('compares texts as they read: line ends and trailing spaces are not a change', () => {
    expect(normaliseBody('A  \r\nB\r\n\r\n\r\n\r\nC  ')).toBe('A\nB\n\nC');
  });

  // 2026-12-08 — W2: a release that changed documents.seed.ts changed nothing a running server showed, and nothing said so.
  describe('the system’s own text, against the version in force', () => {
    const store = () => (documents as unknown as { versions: Map<string, DocumentVersion> }).versions;
    const seen = () => (documents as unknown as { systemSeen: Map<string, { fingerprint: string; since: string }> }).systemSeen;
    /** Version 1 as a server that started with an older release keeps it. */
    const older = (kind: DocumentKind, change: (v: DocumentVersion) => Partial<DocumentVersion>) => {
      const v1 = documents.published(kind, 1);
      store().set(v1.versionId, { ...v1, ...change(v1) });
    };
    const systemOf = (kind: DocumentKind) => ({ title: DOCUMENT_SEEDS[kind].title, body: normaliseBody(DOCUMENT_SEEDS[kind].body) });

    it('is nothing on a new server: what it starts with is the system’s text', () => {
      for (const kind of DOCUMENT_KINDS) expect(documents.systemTextIfDifferent(kind)).toBeUndefined();
    });

    it('is the system’s text, and since when this server has had it, where a release changed it after version 1 was kept', () => {
      older('privacy', (v) => ({ body: v.body.replace('## How long it is kept', '## How long') }));
      const { changeNote, askAgain } = DOCUMENT_SEEDS.privacy.news!;
      expect(documents.systemTextIfDifferent('privacy')).toEqual({ ...systemOf('privacy'), since: new Date(T0).toISOString(), reads: systemFingerprint('privacy'), news: { changeNote, askAgain } });
      // Never version 1's note: that note says what version 1 was.
      expect(documents.systemTextIfDifferent('privacy')).not.toHaveProperty('changeNote');
      expect(documents.systemTextIfDifferent('terms')).toBeUndefined();
    });

    it('compares as a proposal is compared: line ends, trailing spaces, blank lines and a padded title are no difference', () => {
      older('terms', (v) => ({ title: `  ${v.title} `, body: `${v.body.replace(/\n/g, '  \r\n')}\r\n\r\n\r\n` }));
      expect(documents.systemTextIfDifferent('terms')).toBeUndefined();
      // The title alone is a difference.
      older('terms', () => ({ title: 'Terms of use (old)' }));
      expect(documents.systemTextIfDifferent('terms')).toMatchObject(systemOf('terms'));
    });

    it('starts a new version like any other: written by one, published by a different one — and version 1 stays as it was', () => {
      older('terms', (v) => ({ body: v.body.replace('## Who you agree with', '## Who you agreed with') }));
      const system = documents.systemTextIfDifferent('terms')!;
      const written = documents.propose('terms', { title: system.title, body: system.body, changeNote: 'What the system does now', askAgain: false }, amina, T0 + 60_000);
      expect(written).toMatchObject({ status: 'proposed', basedOn: documents.published('terms', 1).versionId });
      expect(() => documents.publish(written.versionId, amina)).toThrow(/a different person must publish it/);
      // Said still while it waits: nothing changes until a second person publishes it.
      expect(documents.systemTextIfDifferent('terms')).toBeDefined();
      documents.publish(written.versionId, brian, T0 + 120_000);
      expect(documents.current('terms')).toMatchObject({ number: 2, title: system.title, body: system.body, changeNote: 'What the system does now' });
      expect(documents.systemTextIfDifferent('terms')).toBeUndefined();
      expect(documents.published('terms', 1).body).toContain('## Who you agreed with');
    });

    // 2026-12-28 — the owner: "I actually just want to publish the system version, but don't see that option."
    it('is put forward as it is, with the note it carries, and published by a different person', () => {
      older('terms', (v) => ({ body: 'What the terms said in October.', title: v.title }));
      const { reads } = documents.systemTextIfDifferent('terms')!;
      const sent = documents.proposeSystem('terms', reads, amina, T0 + 60_000);
      expect(sent).toMatchObject({ status: 'proposed', mine: true, writtenBy: amina.name, ...systemOf('terms'), changeNote: DOCUMENT_SEEDS.terms.news!.changeNote, askAgain: true });
      expect(documents.current('terms')).toMatchObject({ number: 1, body: 'What the terms said in October.' });
      expect(() => documents.publish(sent.versionId, amina)).toThrow(/a different person must publish it/);
      // One at a time, as with any other.
      expect(() => documents.proposeSystem('terms', reads, brian)).toThrow(/already waiting for a second person/);
      documents.publish(sent.versionId, brian, T0 + 120_000);
      expect(documents.current('terms')).toMatchObject({ number: 2, ...systemOf('terms') });
      expect(() => documents.proposeSystem('terms', reads, amina)).toThrow(/Nothing in it differs/);
    });

    it('says of one that waits that a release changed the text since: approved, it would be out of date the same day', () => {
      const store = (documents as unknown as { versions: Map<string, DocumentVersion> }).versions;
      const terms = documents.published('terms', 1);
      store.set(terms.versionId, { ...terms, body: 'What it said in October.' });
      const waiting = documents.proposeSystem('terms', systemFingerprint('terms'), amina, T0, 15);
      expect(waiting).toMatchObject({ noticeDays: 15, system: systemFingerprint('terms') });
      expect(documents.history('terms')[0]).not.toHaveProperty('outdated');
      store.set(waiting.versionId, { ...waiting, system: 'the text of a release before this one' });
      expect(documents.history('terms')[0]).toMatchObject({ status: 'proposed', outdated: true });
      // One somebody wrote is nobody's text but theirs: never out of date by a release.
      documents.decline(waiting.versionId, brian, 'The newer one');
      propose();
      expect(documents.history('terms')[0]).not.toHaveProperty('outdated');
    });

    it('is not put forward from a page that showed another text, or where it carries no note of its own', () => {
      older('cookies', () => ({ body: 'What it said in October.' }));
      expect(() => documents.proposeSystem('cookies', 'the text of an older release', amina)).toThrow(/A release changed the system’s text/);
      const was = DOCUMENT_SEEDS.cookies.news;
      try {
        DOCUMENT_SEEDS.cookies.news = undefined;
        expect(documents.systemTextIfDifferent('cookies')).not.toHaveProperty('news');
        expect(() => documents.proposeSystem('cookies', systemFingerprint('cookies'), amina)).toThrow(/no note of its own/);
      } finally {
        DOCUMENT_SEEDS.cookies.news = was;
      }
      expect(documents.pending('cookies')).toBeUndefined();
    });

    /*
     * A TEXT AND ITS NOTE GO TOGETHER. The note is what everybody reads when the text is published as it is: a text changed without a look at
     * it would be published with a note that leaves the newest part out. Changed a text? Read its `news` in documents.seed.ts, write what is
     * new, and put the value this test prints in `of`.
     */
    it('carries a note written for the text as it reads now, short enough to be published with', () => {
      for (const kind of DOCUMENT_KINDS) {
        const news = DOCUMENT_SEEDS[kind].news;
        if (!news) continue;
        expect({ kind, of: news.of }).toEqual({ kind, of: systemFingerprint(kind).slice(0, 12) });
        expect(news.changeNote.trim().length).toBeGreaterThan(0);
        expect(news.changeNote.length).toBeLessThanOrEqual(MAX_CHANGE_NOTE);
      }
      // What a sign-up agrees to always has one: these are the texts people wait for.
      for (const kind of SIGN_UP_KINDS) expect(DOCUMENT_SEEDS[kind].news).toBeDefined();
    });

    it('is nothing of a country’s own line, and a country’s own published leaves the general line as it was', () => {
      const own = documents.propose('terms', { title: 'Terms of use in Kenya', body: 'Kenya’s own.', changeNote: 'The first', askAgain: true, country: 'KE' }, amina, T0 + 60_000);
      documents.publish(own.versionId, brian, T0 + 120_000);
      expect(documents.systemTextIfDifferent('terms')).toBeUndefined();
    });

    it('notes since when at the start that first has the text as it reads now, and keeps that day at later starts', () => {
      const since = new Date(T0).toISOString();
      expect(seen().get('terms')).toMatchObject({ since });
      documents.seed(T0 + 60_000);
      expect(seen().get('terms')).toMatchObject({ since });
      // A release that changed the text: the next start notes its own day.
      seen().set('terms', { fingerprint: 'an older release', since });
      documents.seed(T0 + 120_000);
      expect(seen().get('terms')).toMatchObject({ since: new Date(T0 + 120_000).toISOString() });
      older('terms', () => ({ title: 'Terms of use (old)' }));
      expect(documents.systemTextIfDifferent('terms')?.since).toBe(new Date(T0 + 120_000).toISOString());
      // Noted for a text other than this release's: no day said, rather than a wrong one.
      seen().set('terms', { fingerprint: 'an older release', since });
      expect(documents.systemTextIfDifferent('terms')).not.toHaveProperty('since');
      expect(documents.list().filter((v) => v.kind === 'terms' && v.source === 'seed')).toHaveLength(1);
    });

    it('notes the start after a release that changed the body alone, or the title alone — and says it from then on', () => {
      const was = { ...DOCUMENT_SEEDS.terms };
      try {
        DOCUMENT_SEEDS.terms.body = `${was.body}\n\n## A new section\n\n- What the system does now.`;
        documents.seed(T0 + 60_000);
        expect(seen().get('terms')?.since).toBe(new Date(T0 + 60_000).toISOString());
        DOCUMENT_SEEDS.terms.title = 'Terms of use, again';
        documents.seed(T0 + 120_000);
        expect(seen().get('terms')?.since).toBe(new Date(T0 + 120_000).toISOString());
        // The version in force is left as it was, and reads otherwise now: said, with that day.
        expect(documents.current('terms').number).toBe(1);
        expect(documents.systemTextIfDifferent('terms')).toMatchObject({ title: 'Terms of use, again', since: new Date(T0 + 120_000).toISOString() });
        expect(documents.systemTextIfDifferent('terms')?.body).toContain('## A new section');
      } finally {
        Object.assign(DOCUMENT_SEEDS.terms, was);
      }
    });

    it('keeps a first version as a proposal is kept, even from a system text with stray spaces and blank lines', () => {
      const was = { ...DOCUMENT_SEEDS.cookies };
      try {
        DOCUMENT_SEEDS.cookies.title = ` ${was.title}  `;
        DOCUMENT_SEEDS.cookies.body = `${was.body.replace(/\n/g, '  \n')}\n\n\n`;
        const fresh = new DocumentsService();
        fresh.seed(T0);
        expect(fresh.current('cookies')).toMatchObject({ title: was.title.trim(), body: normaliseBody(was.body) });
        expect(fresh.systemTextIfDifferent('cookies')).toBeUndefined();
      } finally {
        Object.assign(DOCUMENT_SEEDS.cookies, was);
      }
    });

    it('keeps version 1 of a new server as a proposal is kept — and a copy of a version 1 kept as written is still nothing new', () => {
      const v1 = documents.published('privacy', 1);
      expect(v1.title).toBe(v1.title.trim());
      expect(v1.body).toBe(normaliseBody(v1.body));
      older('privacy', (v) => ({ body: `${v.body.replace(/\n/g, '  \n')}\n\n\n` }));
      expect(() => documents.propose('privacy', { ...systemOf('privacy'), changeNote: 'The same again', askAgain: false }, amina)).toThrow(/Nothing in it differs/);
    });
  });
});

describe('who agreed to what', () => {
  let documents: DocumentsService;
  let agreements: AgreementService;
  const ALL = { terms: 1, privacy: 1, cookies: 1 };
  const amina = { name: 'A', key: 'operator:a' };
  const brian = { name: 'B', key: 'operator:b' };
  const publish = (kind: 'terms' | 'privacy' | 'cookies', body: string, askAgain: boolean, country?: string) =>
    documents.publish(documents.propose(kind, { title: country ? `Terms of use for ${country}` : 'Terms of use', body, changeNote: 'A change', askAgain, country }, amina).versionId, brian);

  beforeEach(() => {
    documents = new DocumentsService();
    documents.seed();
    agreements = new AgreementService(documents);
  });

  it('refuses a sign-up that did not agree, agreed to a version that does not exist, or to one a later version replaced', () => {
    expect(() => agreements.require(undefined)).toThrow(/Read and agree/);
    expect(() => agreements.require({ versions: { terms: 1, privacy: 1 } })).toThrow(/Read and agree to the cookie statement first/);
    expect(() => agreements.require({ versions: { ...ALL, terms: 2 } })).toThrow(/terms of use/);
    expect(agreements.require({ versions: ALL })).toEqual(ALL);
    publish('privacy', 'Something new is kept', true);
    expect(() => agreements.require({ versions: ALL })).toThrow(/A new version of what happens to your data was published while you were reading/);
    expect(agreements.require({ versions: { ...ALL, privacy: 2 } })).toEqual({ ...ALL, privacy: 2 });
  });

  it('asks again after signing in only when a version since asks everybody to', () => {
    const me = ['person:did:me'];
    const set = () => documents.agreementSet();
    expect(agreements.needed(me, set())).toBe(true);
    agreements.record(me[0], agreements.require({ versions: ALL }), 'identity/enroll');
    expect(agreements.needed(me, set())).toBe(false);
    publish('terms', 'Clearer', false);
    expect(agreements.needed(me, set())).toBe(false);
    publish('terms', 'A new rule', true);
    expect(agreements.needed(me, set())).toBe(true);
    agreements.record(me[0], agreements.require({ versions: { ...ALL, terms: 3 } }), 'app:driver');
    expect(agreements.needed(me, set())).toBe(false);
    // Kept, every one of them: the highest each agreed to, counted.
    expect(agreements.countsFor('terms')).toEqual({ 3: 1 });
  });

  it('keeps one agreement once', () => {
    agreements.recordIfNew(['person:did:me'], ALL, 'identity/enroll');
    agreements.recordIfNew(['person:did:me'], ALL, 'drivers/signups');
    expect(agreements.latest(['person:did:me'])).toMatchObject({ via: 'identity/enroll' });
  });

  it('agrees as the person, or as the account they signed in to — never as the shop a counter colleague works at, and never as staff', () => {
    const actor = (over: Partial<IntrospectionResult>): IntrospectionResult => ({ active: true, ...over });
    expect(agreementSubjects(actor({ role: 'consumer', did: 'did:p', personDid: 'did:p' }))).toEqual(['person:did:p']);
    expect(agreementSubjects(actor({ role: 'agent', did: 'did:shop' }))).toEqual(['account:did:shop']);
    expect(agreementSubjects(actor({ role: 'agent', did: 'did:shop', personDid: 'did:owner' }))).toEqual(['person:did:owner', 'account:did:shop']);
    expect(agreementSubjects(actor({ role: 'genesis', did: 'did:store' }))).toEqual(['account:did:store']);
    expect(agreementSubjects(actor({ role: 'agent', did: 'did:shop', personDid: 'did:colleague', revocationKey: 'shopstaff:m1' }))).toEqual(['person:did:colleague']);
    expect(agreementSubjects(actor({ role: 'operator', revocationKey: 'operator:amina' }))).toEqual([]);
    expect(agreementSubjects(actor({ role: 'entity_admin', did: 'did:sbg-ke' }))).toEqual([]);
    expect(agreementSubjects(undefined)).toEqual([]);
  });

  it('lets a sign-up under somebody signed in go on with their agreement when it is current, and asks for one when it is not', () => {
    const person = { active: true, role: 'consumer' as const, did: 'did:p', personDid: 'did:p' };
    expect(() => agreements.assertFor(person, undefined, 'fleet/signups')).toThrow(/Read and agree/);
    agreements.assertFor(person, { versions: ALL }, 'fleet/signups');
    expect(agreements.needed(['person:did:p'], documents.agreementSet())).toBe(false);
    expect(() => agreements.assertFor(person, undefined, 'drivers/signups')).not.toThrow();
  });

  /**
   * GENERAL, AND EACH COUNTRY'S OWN (the user, 2026-10-25: "every country needs it's specific adjustments, so there will be
   * the general terms of use, global, and specific terms of use"). Somebody in a country agrees to both.
   */
  describe('a country’s own documents, on top of the general ones', () => {
    it('are in the set only for that country, and only once one is published', () => {
      expect(documents.agreementSet('KE').map((d) => d.key)).toEqual(['terms', 'privacy', 'cookies']);
      const first = documents.propose('terms', { title: 'Terms of use for Kenya', body: 'What Kenyan law adds', changeNote: 'First', askAgain: false, country: 'ke' }, amina);
      // A country's first version is agreed to by everybody there, whatever the writer ticked.
      expect(first).toMatchObject({ country: 'KE', askAgain: true });
      expect(first.basedOn).toBeUndefined();
      expect(documents.agreementSet('KE').map((d) => d.key)).toEqual(['terms', 'privacy', 'cookies']);
      documents.publish(first.versionId, brian);
      expect(documents.agreementSet('KE').map((d) => d.key)).toEqual(['terms', 'privacy', 'cookies', 'terms@KE']);
      expect(documents.agreementSet('KE')[3]).toMatchObject({ number: 1, since: 1, path: '/terms/?country=KE', country: 'KE' });
      // Uganda reads the general text alone; the general text is numbered on its own.
      expect(documents.agreementSet('UG').map((d) => d.key)).toEqual(['terms', 'privacy', 'cookies']);
      expect(documents.current('terms').number).toBe(1);
      expect(documents.countries()).toEqual(['KE']);
      expect(() => documents.propose('terms', { title: 'x', body: 'y', changeNote: 'z', askAgain: false, country: 'ZZ' }, amina)).toThrow(/not a country/);
    });

    it('asks everybody there when the country publishes its own — and keeps what they agreed to when they move between countries', () => {
      const me = ['person:did:me'];
      agreements.record(me[0], agreements.require({ versions: ALL }, 'KE'), 'identity/enroll', 'KE');
      expect(agreements.needed(me, documents.agreementSet('KE'))).toBe(false);
      publish('terms', 'What Kenyan law adds', false, 'KE');
      expect(agreements.needed(me, documents.agreementSet('KE'))).toBe(true);
      expect(() => agreements.require({ versions: ALL }, 'KE')).toThrow(/Read and agree to the terms of use for Kenya first/);
      agreements.record(me[0], agreements.require({ versions: { ...ALL, 'terms@KE': 1 } }, 'KE'), 'app:consumer', 'KE');
      expect(agreements.needed(me, documents.agreementSet('KE'))).toBe(false);
      // In Uganda, what they agreed to in general still counts; Kenya's does not come into it.
      expect(agreements.needed(me, documents.agreementSet('UG'))).toBe(false);
      expect(agreements.personsIn('KE')).toEqual(['did:me']);
    });

    it('lets a sign-up in a country go on when they agreed to its documents already, whatever its form sent', () => {
      const person = { active: true, role: 'consumer' as const, did: 'did:p', personDid: 'did:p' };
      publish('terms', 'What Kenyan law adds', false, 'KE');
      agreements.record('person:did:p', agreements.require({ versions: { ...ALL, 'terms@KE': 1 } }, 'KE'), 'identity/enroll', 'KE');
      // A form that showed another country's set: nothing is asked of them in Kenya, so it does not hold them up.
      expect(() => agreements.assertFor(person, { versions: ALL }, 'fleet/signups', 'KE')).not.toThrow();
      // One that is asked of somebody who never read Kenya's is still refused.
      const other = { ...person, did: 'did:o', personDid: 'did:o' };
      agreements.record('person:did:o', ALL, 'identity/enroll', 'UG');
      expect(() => agreements.assertFor(other, { versions: ALL }, 'fleet/signups', 'KE')).toThrow(/terms of use for Kenya/);
      agreements.assertFor(other, { versions: { ...ALL, 'terms@KE': 1 } }, 'fleet/signups', 'KE');
      expect(agreements.needed(['person:did:o'], documents.agreementSet('KE'))).toBe(false);
    });
  });
});
