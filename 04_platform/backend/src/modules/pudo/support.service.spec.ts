import { renderMail } from '../../foundation/mail/mail.templates';
import { SUPPORT_CLOSES_AFTER_DAYS, SUPPORT_KEPT_DAYS, SupportService } from './support.service';

/*
 * WRITING TO US — what is kept, and for how long. A closed message, and the person's address with it, is deleted once its
 * keeping is over; one that is open is never deleted by time — somebody is still owed. 2026-12-29 — one that was answered, and to which
 * nobody wrote back for four weeks, closes by itself: an address nobody needs any more was kept for as long as nobody pressed Close.
 */
describe('a message to us, kept and then let go', () => {
  const DAY = 86_400_000;
  const t0 = Date.parse('2026-10-22T10:00:00Z');
  const write = (s: SupportService, email: string, now: number) => s.write({ category: 'other', email, message: 'A question about my account, please.' }, now);

  it('deletes a closed message, address and all, once its keeping is over — and not a day before', async () => {
    const s = new SupportService();
    const { reference } = await write(s, 'kept@example.com', t0);
    s.close(reference, 'Amina', t0);
    expect(s.inbox('closed', t0 + SUPPORT_KEPT_DAYS * DAY).items.map((m) => m.reference)).toContain(reference);
    const after = s.inbox('closed', t0 + (SUPPORT_KEPT_DAYS + 1) * DAY);
    expect(after.items.map((m) => m.reference)).not.toContain(reference);
    expect(JSON.stringify(after)).not.toContain('kept@example.com');
  });

  it('never deletes an open message by time; an answered one closes by itself after four weeks, and is kept as any other from then', async () => {
    const s = new SupportService();
    const open = (await write(s, 'open@example.com', t0)).reference;
    const answered = (await write(s, 'answered@example.com', t0)).reference;
    await s.answer(answered, 'Here is the answer.', 'Brian', t0);
    const later = t0 + (SUPPORT_KEPT_DAYS * 3) * DAY;
    expect(s.inbox('open', later).items.map((m) => m.reference)).toContain(open);
    const quiet = t0 + SUPPORT_CLOSES_AFTER_DAYS * DAY;
    const s2 = new SupportService();
    const again = (await write(s2, 'again@example.com', t0)).reference;
    await s2.answer(again, 'Here is the answer.', 'Brian', t0);
    expect(s2.inbox('answered', quiet).items.map((m) => m.reference)).toEqual([again]);
    expect(s2.inbox('closed', quiet + DAY).items[0]).toMatchObject({ reference: again, closedAt: new Date(quiet).toISOString() });
    expect(s2.inbox('closed', quiet + (SUPPORT_KEPT_DAYS + 1) * DAY).items).toEqual([]);
    expect(JSON.stringify(s.inbox('closed', later))).not.toContain(answered);
  });

  it('mails the answer signed "SeeBuyGet support", never with the name of the member of staff who wrote it', async () => {
    // The owner, 2026-12-09: the person who wrote in reads the desk's name; who answered is kept for staff only.
    const all: { template: string; subject: string; text: string; html: string }[] = [];
    const mail = { send: async (template: 'support-answer', _to: unknown, params: never) => (all.push({ template, ...renderMail(template, params) }), true), delivers: () => false, deskFor: () => undefined };
    const s = new SupportService(mail as never);
    const { reference } = await write(s, 'signed@example.com', t0);
    const answered = await s.answer(reference, 'It reached the shop this morning.', 'Brian Otieno', t0);
    expect(answered.answers[0].by).toBe('Brian Otieno');
    const sent = all.filter((m) => m.template === 'support-answer');
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain('SeeBuyGet support');
    expect(sent[0].text).toContain('It reached the shop this morning.');
    expect(`${sent[0].subject}\n${sent[0].text}\n${sent[0].html}`).not.toContain('Brian');
  });

  it('gives references that can be read out: SBG- and six letters and digits, never 0, O, 1 or I', async () => {
    const s = new SupportService();
    for (let i = 0; i < 40; i += 1) expect((await write(s, `r${i}@example.com`, t0)).reference).toMatch(/^SBG-[A-HJ-NP-Z2-9]{6}$/);
  });
});
