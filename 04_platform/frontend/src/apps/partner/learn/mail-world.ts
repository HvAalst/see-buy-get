import { t } from '../../../shared/i18n';
import type { PracticeAnswer, PracticeCall } from '../../../shared/learn/practice-boot';
import { exampleAt } from '../../../shared/learn/practice-examples';
import type { MailDesk, PartnerMailPage, PartnerMailView } from '../mail';

/**
 * 2026-12-29 — THE EXAMPLE EMAILS of the practice rounds (world.ts), for the partner that does work for companies of ours: one that waits
 * for an answer and one that was answered. An answer, a conversation that is settled, one passed on and one written first all go the way
 * they do for real, and nothing is ever sent: the addresses are an example's.
 */
const MAIL = '/v1/sbg/partner/me/messages';
const refuse = (status: number, code: string): PracticeAnswer => ({ refuse: { status, code, detail: t('learn.practice.notPart') } });

/** A company that does not answer the email of its country, as the server says so. */
export const noMail: PartnerMailPage = { on: false, answers: false, waiting: 0, items: [], people: [], closesAfterDays: 28, keptDays: 180 };

export function exampleMail(o: { opened: number; people: () => PartnerMailPage['people'] }): (call: PracticeCall, path: string) => PracticeAnswer | null {
  const hours = (n: number) => exampleAt(n * 60, o.opened);
  const address = 'e•••@example.com';
  // Made at the first read, and not with the world: the words of the reader's language are there by then.
  let made: PartnerMailView[] | null = null;
  const all = (): PartnerMailView[] =>
    (made ??= [
      { reference: 'SBG-TRY001', status: 'open', desk: 'finance', subject: t('partner.practice.world.mail.one'), name: o.people()[0]?.name ?? address, address, at: hours(-3), yours: true, dueAt: hours(21), parts: [{ who: 'them', at: hours(-3), text: t('partner.practice.world.mail.one.text') }] },
      {
        reference: 'SBG-TRY002',
        status: 'answered',
        desk: 'support',
        subject: t('partner.practice.world.mail.two'),
        name: t('partner.practice.world.mail.who'),
        address,
        at: hours(-26),
        yours: true,
        parts: [
          { who: 'them', at: hours(-29), text: t('partner.practice.world.mail.two.text'), files: ['example-photo.jpg'] },
          { who: 'you', by: t('partner.practice.world.you'), at: hours(-26), text: t('partner.practice.world.mail.two.answer') },
        ],
      },
    ]);
  const page = (): PartnerMailPage => ({
    on: true,
    support: 'support@example.com',
    finance: 'finance@example.com',
    answers: true,
    waiting: all().filter((m) => m.status === 'open' && m.yours).length,
    items: all(),
    people: o.people(),
    closesAfterDays: 28,
    keptDays: 180,
  });
  const change = (reference: string, to: (m: PartnerMailView) => PartnerMailView): PracticeAnswer => {
    made = all().map((m) => (m.reference === reference ? to(m) : m));
    return { status: 201, data: page() };
  };
  let next = 3;

  return (call, path) => {
    const body = (call.body ?? {}) as Record<string, unknown>;
    if (call.method === 'GET' && path === MAIL) return { data: page() };
    if (call.method !== 'POST') return null;
    const mine = { who: 'you' as const, by: t('partner.practice.world.you'), at: exampleAt(0), text: String(body.text ?? '') };
    if (path === MAIL) {
      const to = o.people().find((p) => p.id === body.to);
      if (!to) return refuse(404, 'NOT_FOUND');
      made = [...all(), { reference: `SBG-TRY00${next++}`, status: 'answered', desk: body.desk as MailDesk, subject: String(body.subject ?? ''), name: to.name, address, at: mine.at, yours: true, parts: [mine] }];
      return { status: 201, data: page() };
    }
    const [reference, act] = path.startsWith(`${MAIL}/`) ? path.slice(MAIL.length + 1).split('/') : [];
    const m = all().find((x) => x.reference === reference);
    if (!m) return null;
    const { dueAt: _due, ...rest } = m;
    if (act === 'answer') return change(m.reference, () => ({ ...rest, status: 'answered', at: mine.at, parts: [...m.parts, mine] }));
    if (act === 'close') return m.status === 'answered' ? change(m.reference, () => ({ ...m, status: 'closed' })) : refuse(400, 'INVALID_STATE');
    if (act === 'pass-on') return change(m.reference, () => ({ ...rest, yours: false, passedOn: { at: exampleAt(0), by: t('partner.practice.world.you'), why: String(body.why ?? '') } }));
    return null;
  };
}
