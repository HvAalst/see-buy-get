import type { MailService } from '../../foundation/mail/mail.service';
import type { PresenceService } from '../../foundation/presence/presence.service';
import { isCatalogued } from '../../foundation/countries/catalogue';
import { EmailCodeService } from './email-code.service';
import { countriesOfNations, coveredBy, legalBook } from './legal-book';
import { LegalService, masked, type LegalStaff } from './legal.service';
import { LEGAL_ADDRESS_KEPT_DAYS, LEGAL_SESSION_DAYS, type LegalShareDto } from './legal.types';

const DAY = 86_400_000;
const START = Date.parse('2026-12-30T10:00:00.000Z');
const FATUMA: LegalStaff = { name: 'Fatuma Ali', admin: true };
/** Works in Kenya alone. */
const DAWIT: LegalStaff = { name: 'Dawit Bekele', held: ['KE'], admin: true };
const PDF = `data:application/pdf;base64,${Buffer.from('%PDF-1.4 a memorandum').toString('base64')}`;

describe('the book of legal questions', () => {
  const { areas, questions } = legalBook();

  it('each question has its own number, an area there is, and countries there are', () => {
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
    expect(questions.map((q) => q.id)).toEqual(questions.map((_, i) => `L${String(i + 1).padStart(2, '0')}`));
    const known = new Set(areas.map((a) => a.key));
    for (const q of questions) {
      expect(`${q.id} ${known.has(q.area)}`).toBe(`${q.id} true`);
      expect(q.nations.length).toBeGreaterThan(0);
      for (const n of q.nations) expect(`${q.id} ${n} ${n === 'all' || n === 'EU' || isCatalogued(n)}`).toBe(`${q.id} ${n} true`);
      expect(q.q.trim()).not.toBe('');
      // What is answered says what. An answer to one that is still open is to some of its points.
      if (q.status === 'answered') expect(`${q.id} ${Boolean(q.answer)}`).toBe(`${q.id} true`);
    }
  });

  it('the Union is each of its members, and every country is all of them', () => {
    expect(countriesOfNations(['KE', 'all'])).toEqual(['*']);
    expect(countriesOfNations(['EU', 'KE'])).toEqual(expect.arrayContaining(['NL', 'BG', 'KE']));
    expect(coveredBy(['NL', 'BG', 'KE'], [['EU']])).toEqual(['NL', 'BG']);
    expect(coveredBy(['NL', 'KE'], [['all']])).toEqual(['NL', 'KE']);
    expect(coveredBy(['all'], [['KE'], ['NL']])).toEqual([]);
  });
});

describe('the legal questions, shared with an adviser', () => {
  let legal: LegalService;
  let mails: Array<{ template: string; to: string; lang?: string; params: Record<string, unknown> }>;
  let ke: string;
  let nl: string;
  let everywhere: string;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(START);
    mails = [];
    const mail = {
      connection: () => ({ sends: true }),
      addressWorks: () => undefined,
      send: (template: string, to: { address: string; lang?: string }, params: Record<string, unknown>) => (mails.push({ template, to: to.address, ...(to.lang ? { lang: to.lang } : {}), params }), Promise.resolve(true)),
    } as unknown as MailService;
    const presence = { list: () => [{ jurisdiction: 'KE', level: 'established' }, { jurisdiction: 'NL', level: 'partnered' }, { jurisdiction: 'DE', level: 'observed' }] } as unknown as PresenceService;
    legal = new LegalService(new EmailCodeService(mail), mail, presence);
    const book = legalBook().questions.filter((q) => q.status === 'open');
    ke = book.find((q) => q.nations.join() === 'KE')!.id;
    nl = book.find((q) => q.nations.join() === 'NL' || (q.nations.includes('NL') && !q.nations.includes('KE') && !q.nations.includes('EU')))!.id;
    everywhere = book.find((q) => q.nations.join() === 'all')!.id;
  });
  afterEach(() => jest.useRealTimers());

  const later = (days: number) => jest.setSystemTime(Date.now() + days * DAY);
  const share = (over: Partial<LegalShareDto> = {}, by = FATUMA) => legal.share({ name: 'Achieng Odhiambo', firm: 'Odhiambo Advocates', email: ' Achieng@Firm.example ', level: 'collaborate', days: 30, questionIds: [ke, everywhere], ...over }, by);
  const codeOf = (link: string | undefined) => link!.split('#')[1];
  /** The adviser opens the link and types the code from their inbox. */
  const enter = (link: string | undefined) => {
    const code = codeOf(link);
    const { code: otp } = legal.sendCode(code, { lang: 'nl' });
    const { session } = legal.enter(code, otp);
    later(1 / 1440); // The next code to this address is a minute away.
    return { code, session };
  };
  const refusal = (fn: () => unknown): string => {
    try {
      fn();
    } catch (e) {
      return (e as { message: string }).message;
    }
    return 'not refused';
  };

  it('a link says who it is for and how many questions, and never a question; the code goes to the address staff wrote down', () => {
    const a = share();
    const seen = legal.look(codeOf(a.link), undefined);
    expect(seen).toEqual({ state: 'open', name: 'Achieng Odhiambo', firm: 'Odhiambo Advocates', level: 'collaborate', questions: 2, until: '2027-01-29T10:00:00.000Z', email: 'a…@firm.example', inside: false });
    // The code of the link is after the #, which no server is sent.
    expect(a.link).toMatch(/\/legal-advice\/#[A-Z0-9]{5}-[A-Z0-9]{5}$/);
    expect(refusal(() => legal.read(codeOf(a.link), 'guessed'))).toBe('Ask for a new code to read on');
    const { code: otp } = legal.sendCode(codeOf(a.link), { lang: 'nl' });
    expect(mails.map((m) => [m.template, m.to, m.lang, m.params.why])).toEqual([['email-code', 'achieng@firm.example', 'nl', 'legal']]);
    expect(refusal(() => legal.enter(codeOf(a.link), otp === '111111' ? '222222' : '111111'))).not.toBe('not refused');
    const { session, until } = legal.enter(codeOf(a.link), otp);
    expect(until).toBe(new Date(START + LEGAL_SESSION_DAYS * DAY).toISOString());
    expect(legal.look(codeOf(a.link), session).inside).toBe(true);
    // A code is good once.
    expect(refusal(() => legal.enter(codeOf(a.link), otp))).not.toBe('not refused');
  });

  it('an adviser reads the questions of their own link: not where one came from, not our notes, not another adviser, not a name of staff', () => {
    const a = share();
    const other = share({ name: 'Jan de Boer', email: 'jan@other.example', questionIds: [everywhere] });
    const jan = enter(other.link);
    legal.advise(jan.code, jan.session, { questionId: everywhere, words: 'Jan thinks so' });
    legal.say(everywhere, 'We are not sure about this one', undefined, FATUMA);
    legal.say(everywhere, 'Thank you Jan', other.adviserId, FATUMA);
    const hers = enter(a.link);
    const view = legal.read(hers.code, hers.session);
    expect(view.questions.map((q) => q.id).sort()).toEqual([ke, everywhere].sort());
    const text = JSON.stringify(view);
    for (const hidden of ['Jan', 'not sure', 'Fatuma', '"source"']) expect(`${hidden}: ${text.includes(hidden)}`).toBe(`${hidden}: false`);
    expect(refusal(() => legal.opened(hers.code, hers.session, nl))).toBe('This question is not here');
  });

  it('who may only read writes nothing; who may comment proposes no answer', () => {
    const reads = enter(share({ level: 'view' }).link);
    expect(refusal(() => legal.advise(reads.code, reads.session, { questionId: ke, words: 'A remark' }))).toContain('you can read');
    const remarks = enter(share({ level: 'comment', email: 'b@firm.example' }).link);
    expect(legal.advise(remarks.code, remarks.session, { questionId: ke, words: 'A remark' }).entries).toHaveLength(1);
    expect(refusal(() => legal.advise(remarks.code, remarks.session, { questionId: ke, words: 'Yes', nations: ['KE'] }))).toContain('you can write remarks');
    expect(refusal(() => legal.advise(remarks.code, remarks.session, { questionId: ke, words: 'See this', file: PDF }))).toContain('you can write remarks');
  });

  it('an answer to some points leaves a question open for the rest, the ones in the book too', () => {
    const partly = legalBook().questions.filter((q) => q.status === 'open' && q.answer);
    expect(partly.length).toBeGreaterThan(0);
    for (const q of partly) expect(legal.question(q.id)).toMatchObject({ state: 'partly', answeredFor: [] });
    expect(legal.answer(ke, { words: 'Point (1): yes.', nations: ['KE'], from: 'The ministry', part: true }, FATUMA)).toMatchObject({ state: 'partly', answeredFor: [] });
    later(1 / 24);
    expect(legal.answer(ke, { words: 'Points (2) and (3): no.', nations: ['KE'], from: 'The ministry' }, FATUMA)).toMatchObject({ state: 'answered', answeredFor: ['KE'] });
  });

  it('a proposed answer changes nothing until staff take it over; then it is what we go by, on their word, and it waits no more', () => {
    const a = share();
    const hers = enter(a.link);
    const said = legal.advise(hers.code, hers.session, { questionId: ke, words: 'Yes, with a licence', nations: ['KE'], file: PDF, fileName: 'Memo Kenya.PDF' });
    expect(said.entries[0]).toMatchObject({ kind: 'proposal', mine: true, nations: ['KE'], file: { name: 'Memo Kenya.pdf', contentType: 'application/pdf' } });
    expect(legal.question(ke)).toMatchObject({ state: 'open', waiting: 1 });
    expect(legal.staffWaiting()).toEqual([{ entryId: said.entries[0].entryId, questionId: ke, countries: ['KE'] }]);

    later(1 / 24);
    const q = legal.answer(ke, { words: 'Yes, with a class B licence.', nations: ['KE'], proposalId: said.entries[0].entryId }, FATUMA);
    expect(q).toMatchObject({ state: 'answered', waiting: 0, answeredFor: ['KE'] });
    expect(q.entries.find((e) => e.kind === 'answer')).toMatchObject({ words: 'Yes, with a class B licence.', from: 'Achieng Odhiambo, Odhiambo Advocates', by: 'Fatuma Ali', file: { name: 'Memo Kenya.pdf' } });
    expect(legal.fileFor(said.entries[0].entryId).bytes.toString()).toContain('a memorandum');
    expect(refusal(() => legal.decline(ke, said.entries[0].entryId, 'No', DAWIT))).toBe('Fatuma Ali already decided about this proposed answer');
    // She reads what became of it, once told by email, and never by whom.
    const back = legal.read(hers.code, hers.session).questions.find((x) => x.id === ke)!;
    expect(back).toMatchObject({ state: 'answered', fresh: true });
    expect(back.entries[0].became).toBe('taken');
    expect(legal.opened(hers.code, hers.session, ke).fresh).toBe(false);
  });

  it('declined with a reason she reads; without one it is not', () => {
    const hers = enter(share().link);
    const { entries } = legal.advise(hers.code, hers.session, { questionId: ke, words: 'No', nations: ['KE'] });
    expect(refusal(() => legal.decline(ke, entries[0].entryId, '  ', FATUMA))).toContain('Say why');
    legal.decline(ke, entries[0].entryId, 'The act changed in June', FATUMA);
    expect(legal.opened(hers.code, hers.session, ke).entries[0]).toMatchObject({ became: 'declined', why: 'The act changed in June' });
    expect(legal.question(ke).state).toBe('open');
  });

  it('a question about every country is answered for one of ours, and stays open for the rest; taken back, it is open again', () => {
    expect(legal.question(everywhere).choices).toEqual(['all', 'KE', 'NL']);
    const q = legal.answer(everywhere, { words: 'In Kenya: yes', nations: ['KE'], from: 'A letter of the ministry' }, FATUMA);
    expect(q.state).toBe('partly');
    const all = legal.answer(everywhere, { words: 'Everywhere: yes', nations: ['KE', 'all'], from: 'Our own decision' }, FATUMA);
    expect(all).toMatchObject({ state: 'answered' });
    const latest = all.entries.filter((e) => e.kind === 'answer').pop()!;
    expect(latest.nations).toEqual(['all']);
    expect(legal.takeBack(everywhere, latest.entryId, 'The law changed', FATUMA).state).toBe('partly');
    expect(refusal(() => legal.answer(everywhere, { words: 'x', nations: ['DE'], from: 'y' }, FATUMA))).toContain('countries');
    expect(refusal(() => legal.answer(everywhere, { words: 'x', nations: ['KE'] }, FATUMA))).toContain('on whose word');
  });

  it('the answer a question came with can be taken back as well', () => {
    const answered = legalBook().questions.find((q) => q.answer)!.id;
    const q = legal.question(answered);
    expect(q.state).toBe('answered');
    expect(legal.takeBack(answered, q.entries[0].entryId, 'Asked again', FATUMA)).toMatchObject({ state: 'open' });
    expect(refusal(() => legal.takeBack(answered, q.entries[0].entryId, 'Again', FATUMA))).toContain('not here');
  });

  it('staff of one country write and share for that country, and read what is about every country', () => {
    expect(refusal(() => legal.answer(everywhere, { words: 'x', nations: ['all'], from: 'y' }, DAWIT))).toContain('do not work in');
    expect(legal.answer(everywhere, { words: 'x', nations: ['KE'], from: 'y' }, DAWIT).state).toBe('partly');
    expect(refusal(() => share({ questionIds: [ke, nl] }, DAWIT))).toContain('do not work in');
    expect(share({ questionIds: [ke, everywhere] }, DAWIT).questionIds).toHaveLength(2);
    expect(refusal(() => legal.add({ q: 'New?', area: 'data', nations: ['NL'] }, DAWIT))).toContain('do not work in');
  });

  it('a withdrawn link closes at once, also where it is open; an ended one can be given more days', () => {
    const a = share();
    const hers = enter(a.link);
    later(31);
    expect(refusal(() => legal.read(hers.code, hers.session))).toContain('has ended');
    expect(legal.look(hers.code, hers.session)).toMatchObject({ state: 'ended', inside: false });
    expect(legal.changeShare(a.adviserId, { days: 14 }, FATUMA)).toMatchObject({ state: 'open' });
    const again = enter(a.link);
    expect(legal.read(again.code, again.session).questions).toHaveLength(2);
    const gone = legal.withdraw(a.adviserId, FATUMA);
    expect(gone.state).toBe('withdrawn');
    expect(gone.link).toBeUndefined();
    expect(refusal(() => legal.read(again.code, again.session))).toContain('has ended');
    expect(gone.changes.map((c) => c.act)).toEqual(['made', 'opened', 'until', 'withdrawn']);
  });

  it('the address is deleted some months after the link ended; the name stays beside the advice', () => {
    const a = share({ days: 14 });
    later(14 + LEGAL_ADDRESS_KEPT_DAYS - 1);
    legal.settle();
    expect(legal.board(FATUMA).advisers[0].email).toBe('achieng@firm.example');
    later(2);
    legal.settle();
    expect(legal.board(FATUMA).advisers[0]).toMatchObject({ name: 'Achieng Odhiambo', state: 'ended' });
    expect(legal.board(FATUMA).advisers[0].email).toBeUndefined();
    expect(refusal(() => legal.changeShare(a.adviserId, { days: 30 }, FATUMA))).toContain('was deleted');
  });

  it('one email until they come back, not one for each thing written; none before they opened the link', () => {
    const a = share({ mail: true });
    expect(mails.map((m) => m.params.why)).toEqual(['invited']);
    legal.say(ke, 'Before she was here', a.adviserId, FATUMA);
    const hers = enter(a.link);
    mails.length = 0;
    legal.say(ke, 'One', a.adviserId, FATUMA);
    legal.say(ke, 'Two', a.adviserId, FATUMA);
    legal.changeShare(a.adviserId, { questionIds: [ke, everywhere, nl] }, FATUMA);
    expect(mails.map((m) => [m.template, m.params.why, m.lang])).toEqual([['legal-advice', 'wrote', 'nl']]);
    later(1);
    expect(legal.read(hers.code, hers.session).questions).toHaveLength(3);
    later(1);
    legal.say(nl, 'Three', a.adviserId, FATUMA);
    expect(mails).toHaveLength(2);
  });

  it('writing to an adviser deals with their remarks, and never with a proposal', () => {
    const a = share();
    const hers = enter(a.link);
    legal.advise(hers.code, hers.session, { questionId: ke, words: 'Which licence do you hold?' });
    legal.advise(hers.code, hers.session, { questionId: ke, words: 'Yes', nations: ['KE'] });
    expect(legal.question(ke).waiting).toBe(2);
    expect(legal.say(ke, 'Class B', a.adviserId, FATUMA).waiting).toBe(1);
    expect(refusal(() => legal.say(nl, 'x', a.adviserId, FATUMA))).toContain('does not have this question');
  });

  it('a document is its writer’s and ours: another adviser gets nothing, and only a PDF or a picture is taken', () => {
    const hers = enter(share().link);
    const his = enter(share({ name: 'Jan', email: 'jan@other.example' }).link);
    const { entries } = legal.advise(hers.code, hers.session, { questionId: ke, words: 'See the memo', nations: ['KE'], file: PDF });
    expect(legal.adviceFile(hers.code, hers.session, entries[0].entryId).file.name).toBe('document.pdf');
    expect(refusal(() => legal.adviceFile(his.code, his.session, entries[0].entryId))).toBe('This document is not here');
    expect(refusal(() => legal.advise(hers.code, hers.session, { questionId: ke, words: 'x', nations: ['KE'], file: `data:text/html;base64,${Buffer.from('<script>').toString('base64')}` }))).not.toBe('not refused');
  });

  it('staff change a question and add their own; what they wrote stays when the book is read again', () => {
    const added = legal.add({ q: 'May a hub sell stamps?', area: 'licences', nations: ['ke', 'NL'], moment: 'A hub asks' }, FATUMA);
    expect(added).toMatchObject({ id: 'S01', state: 'open', nations: ['KE', 'NL'], own: true });
    expect(legal.add({ q: 'Another?', area: 'licences', nations: ['all'] }, FATUMA).id).toBe('S02');
    expect(legal.change(ke, { meanwhile: 'We wait', mark: 'watch' }, FATUMA)).toMatchObject({ meanwhile: 'We wait', state: 'watch', changedBy: 'Fatuma Ali' });
    // No longer asked: an adviser who had it does not read it any more.
    const hers = enter(share({ questionIds: ['S01', ke] }).link);
    legal.change('S01', { mark: 'dropped' }, FATUMA);
    expect(legal.read(hers.code, hers.session).questions.map((q) => q.id)).toEqual([ke]);
    const row = legal.board(FATUMA).questions.find((q) => q.id === 'S01')!;
    expect(row.state).toBe('dropped');
  });

  it('only administration is handed the link itself', () => {
    share();
    expect(legal.board({ name: 'x', admin: false }).advisers[0].link).toBeUndefined();
    expect(legal.board(FATUMA).advisers[0].link).toContain('/legal-advice/#');
    expect(masked('achieng@firm.example')).toBe('a…@firm.example');
  });
});
