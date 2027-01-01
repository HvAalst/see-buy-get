import { appUrl, type MailTemplates, type MailWords } from './mail.kit';
import type { MailBlock } from './mail.blocks';
import type { SayValue } from '../../modules/pudo/notice-words/say';

/*
 * 2026-11-27 — THE STAFF EMAILS. Our staff and the people who run a company of ours: their accounts, a payout run, the trail and its auditor. Each email's parameters, and its words.
 */

/**
 * 2026-12-09 — THE OFFICE OF THE COUNTRY, as that country published it on its own contact card (rule: a country sets its
 * own). Fetched when the mail is sent, never copied; never a person's name — the card's "ask for" is left out.
 */
export interface MailOffice {
  /** The sister company's name: "SeeBuyGet Kenya". */
  company: string;
  phone?: string;
  email?: string;
  address?: string;
  hours?: string;
  /** 2026-12-09 (S17) — the country's website, where it set one on its card: an https address, shown as a link button. */
  website?: string;
}

/**
 * 2026-12-09 — SEEBUYGET STAFF DID IT (the owner: a mail to a company's administrator says "SeeBuyGet staff" with the
 * office of that country, never a staff member's name). `office` is absent where the country has not said how to reach it:
 * the mail then says to write from the help, and invents nothing.
 */
export interface ByStaff {
  office?: MailOffice;
}

/** Who did it: a company's own administrator by name, or SeeBuyGet staff — never both, and never a name of staff. */
type AddedBy = { addedBy: SayValue; byStaff?: never } | { byStaff: ByStaff; addedBy?: never };
type RemovedBy = { removedBy: SayValue; byStaff?: never } | { byStaff: ByStaff; removedBy?: never };

/** The office lines: only what the country published, and nothing at all where it gave no way to reach it. */
export function officeReachable(office: MailOffice | undefined): MailOffice | undefined {
  return office && (office.phone || office.email || office.address) ? office : undefined;
}

/** The office, as lines of a mail — also under a partner's account-safety mail where SeeBuyGet staff made the change (2026-12-09). */
export function officeBlocks(office: MailOffice | undefined, w: MailWords): MailBlock[] {
  const o = officeReachable(office);
  if (!o) return [];
  const rows: Array<[string, string]> = [[w.say('mail.office.name'), o.company]];
  if (o.phone) rows.push([w.say('mail.office.phone'), o.phone]);
  if (o.email) rows.push([w.say('mail.office.email'), o.email]);
  if (o.address) rows.push([w.say('mail.office.address'), o.address]);
  if (o.hours) rows.push([w.say('mail.office.hours'), o.hours]);
  // 2026-12-09 (S17) — and the country's website, where it set one: a link button, its address as the country wrote it. Only an
  // https address is ever a link here; anything else is left out, never mended.
  const site = o.website && /^https:\/\//i.test(o.website) ? o.website : undefined;
  return [{ kind: 'paragraph', text: w.say('mail.office.intro') }, { kind: 'facts', rows }, ...(site ? [{ kind: 'button' as const, label: w.say('mail.office.website', { company: o.company }), href: site }] : [])];
}

export const SAMPLE_OFFICE: MailOffice = { company: 'SeeBuyGet Kenya', phone: '+254 20 765 4321', email: 'office@sbg-ke.example', address: 'Mombasa Road, Nairobi', hours: 'Mon–Fri 08:00–17:00', website: 'https://ke.seebuyget.example' };

export interface StaffMailParams {
  /** 2026-12-29 — a test from a country's own address, answered by the administrator who asked for it (country-mail.service.ts). */
  'country-mail-test': { country: SayValue; address: string; code: string };
  /** 2026-12-25 — with the `link` to choose their own password by, and for how many `hours` it works. */
  'company-admin-added': { name: string; email: string; company: string; link?: string; hours?: number } & AddedBy;
  /** 2026-12-25 — a link to choose a password: a new login's, sent `again`, or the one asked for with "Forgot your password?". */
  'company-password-link': { name: string; email: string; company: string; link: string; why: 'again' | 'forgot'; hours?: number; minutes?: number };
  'staff-account-added': { name: string; email: string; addedBy: string };
  /** A new member of staff chooses their own password by this link. Nobody on staff is ever shown one. */
  'staff-account-welcome': { name: string; email: string; addedBy: string; link: string; hours: number };
  /** 2026-12-25 — a member of staff tapped "Forgot your password?": the link to choose a new one, to their own address. */
  'staff-password-link': { name: string; email: string; link: string; minutes: number };
  'staff-two-step': { name: string; what: SayValue; next: SayValue; when: string };
  /**
   * 2026-12-30 — to a legal adviser (legal.service.ts): the link to the questions shared with them, or that something was written there.
   * Never what: the questions are read behind the code. `questions`: their numbers, where there is something to name.
   */
  'legal-advice': { why: 'invited' | 'wrote' | 'decided' | 'added'; name: string; questions: string; count: number; link: string; until: string };
  /** Who is on staff changed, or somebody asked for it to: said to members of staff. */
  'staff-account-news': { what: SayValue; next: SayValue; when: string };
  /** 2026-11-30 — a national rule of a country changed state, or one of its numbers did: said to that country's administrators. */
  'national-rule-news': { what: SayValue; next: SayValue; when: string };
  /**
   * 2026-12-05 — something urgent waits in the console and nobody opened it within `minutes` of being told (staff
   * notices): to everybody it is for. Counts and the console's own screen names only.
   */
  'staff-waiting': { what: SayValue; next: SayValue; when: string; minutes: number };
  /** The system raised a company's payout run this morning: one member of staff with the money role checks it and approves sending (2026-10-27). */
  'payout-run-waiting': { company: string; day: string; count: number; total: SayValue; skipped: number };
  'access-removed': { email: string; what: SayValue; when: string } & RemovedBy;
  /** Round 40 — the trail's head, once a day, to the auditor SeeBuyGet staff named. */
  'trail-head': { date: string; height: number; txId: string; whole: boolean; brokenAt?: number };
  /** Round 40 — this address now receives the daily head. */
  'trail-auditor-named': { to: string; proposedBy: string; approvedBy: string; at: string; nextAt: string };
  /** Round 40 — the daily head now goes to another address: told to the one it went to. */
  'trail-auditor-changed': { from: string; to: string; proposedBy: string; approvedBy: string; at: string; nextAt: string };
}

export const STAFF_MAILS: MailTemplates<keyof StaffMailParams> = {
  'legal-advice': {
    title: 'Legal questions, to an adviser',
    sentWhen: 'Staff email an adviser the link to the legal questions shared with them; or, once until they come back, we wrote to them, decided about their proposed answer, or shared more questions.',
    wired: true,
    sendLater: 48,
    sample: { why: 'invited', name: 'Achieng Odhiambo', questions: '', count: 6, link: 'https://www.seebuyget.example/legal-advice/#ABCDE-FGHJK', until: '2027-01-29T10:00:00.000Z' },
    also: [
      { key: 'wrote', label: 'We wrote to them about a question', sample: { why: 'wrote', name: 'Achieng Odhiambo', questions: 'L16', count: 6, link: 'https://www.seebuyget.example/legal-advice/#ABCDE-FGHJK', until: '2027-01-29T10:00:00.000Z' } },
      { key: 'decided', label: 'We decided about an answer they proposed', sample: { why: 'decided', name: 'Achieng Odhiambo', questions: 'L16', count: 6, link: 'https://www.seebuyget.example/legal-advice/#ABCDE-FGHJK', until: '2027-01-29T10:00:00.000Z' } },
      { key: 'added', label: 'More questions were shared with them', sample: { why: 'added', name: 'Achieng Odhiambo', questions: 'L19, L21', count: 8, link: 'https://www.seebuyget.example/legal-advice/#ABCDE-FGHJK', until: '2027-01-29T10:00:00.000Z' } },
    ],
    phrased: true,
    build: (p, w) => {
      const SUBJECT = { invited: 'mail.legal-advice.subject.invited', wrote: 'mail.legal-advice.subject.wrote', decided: 'mail.legal-advice.subject.decided', added: 'mail.legal-advice.subject.added' } as const;
      const LEAD = { invited: 'mail.legal-advice.lead.invited', wrote: 'mail.legal-advice.lead.wrote', decided: 'mail.legal-advice.lead.decided', added: 'mail.legal-advice.lead.added' } as const;
      return {
        subject: w.say(SUBJECT[p.why], { questions: p.questions }),
        preheader: w.say(LEAD[p.why], { name: p.name, questions: p.questions }),
        blocks: [
          { kind: 'heading', text: w.say(SUBJECT[p.why], { questions: p.questions }) },
          { kind: 'paragraph', text: w.say(LEAD[p.why], { name: p.name, questions: p.questions }) },
          { kind: 'facts', rows: [[w.say('mail.legal-advice.count'), String(p.count)], [w.say('mail.legal-advice.until'), w.date(p.until)]] },
          { kind: 'button', label: w.say('mail.legal-advice.button'), href: p.link },
          { kind: 'warning', title: w.say('mail.legal-advice.warnTitle'), text: w.say('mail.legal-advice.warnText') },
        ],
        reason: w.say('mail.legal-advice.reason'),
      };
    },
  },
  'company-admin-added': {
    title: 'Company administrator added',
    sentWhen: 'Somebody creates an administrator login for a company in the operator console.',
    wired: true,
    // The link in it works for two days: handed over a day late, it still has a day left.
    sendLater: 24,
    // SeeBuyGet staff made the login (the console's usual way): said as staff, with the office of the country.
    sample: { name: 'Wanjiru Kamau', email: 'wanjiru@sbg-ke.example', company: 'SeeBuyGet Kenya', link: 'https://console.seebuyget.example/#password=3q2-7wAAAAAAAAAAAAAAAAAAAAAAAAAA', hours: 48, byStaff: { office: SAMPLE_OFFICE } },
    also: [
      { key: 'no-office', label: 'Made by SeeBuyGet staff, the country has not said how to reach its office', sample: { name: 'Wanjiru Kamau', email: 'wanjiru@sbg-ke.example', company: 'SeeBuyGet Kenya', link: 'https://console.seebuyget.example/#password=3q2-7wAAAAAAAAAAAAAAAAAAAAAAAAAA', hours: 48, byStaff: {} } },
      { key: 'by-administrator', label: 'Made by another administrator of the company', sample: { name: 'Wanjiru Kamau', email: 'wanjiru@sbg-ke.example', company: 'Kilima Logistics', link: 'https://console.seebuyget.example/#password=3q2-7wAAAAAAAAAAAAAAAAAAAAAAAAAA', hours: 48, addedBy: 'Joseph Mwangi' } },
    ],
    phrased: true,
    build: (p, w) => {
      const staff = p.byStaff;
      const office = officeReachable(staff?.office);
      return {
        subject: w.say('mail.company-admin-added.subject', { company: p.company }),
        preheader: staff ? w.say('mail.company-admin-added.preheaderStaff', { company: p.company }) : w.say('mail.company-admin-added.preheader', { addedBy: p.addedBy, company: p.company }),
        blocks: [
          { kind: 'heading', text: w.say('mail.company-admin-added.heading') },
          { kind: 'paragraph', text: staff ? w.say('mail.company-admin-added.ledeStaff', { name: p.name, company: p.company }) : w.say('mail.company-admin-added.lede', { addedBy: p.addedBy, name: p.name, company: p.company }) },
          { kind: 'facts', rows: [[w.say('mail.company-admin-added.factCompany'), p.company], [w.say('mail.company-admin-added.factSignIn'), p.email], [w.say('mail.company-admin-added.factScreen'), w.say('mail.company-admin-added.screenValue')]] },
          // 2026-12-25 — the way in is the link: nobody has to have been handed a password (the owner had none).
          { kind: 'paragraph', text: p.link ? w.say('mail.company-admin-added.passwordNoteLink', { hours: p.hours ?? 48 }) : w.say('mail.company-admin-added.passwordNote') },
          p.link ? { kind: 'button', label: w.say('mail.company-admin-added.buttonChoose'), href: p.link } : { kind: 'button', label: w.say('mail.company-admin-added.button'), href: appUrl('console') },
          {
            kind: 'warning',
            title: w.say('mail.company-admin-added.warnTitle'),
            text: !staff
              ? w.say('mail.company-admin-added.warnText', { addedBy: p.addedBy, company: p.company })
              : w.say(office ? 'mail.company-admin-added.warnTextStaff' : 'mail.company-admin-added.warnTextStaffNoOffice', { company: p.company }),
          },
          ...officeBlocks(office, w),
        ],
        reason: w.say('mail.company-admin-added.reason'),
      };
    },
  },
  'company-password-link': {
    title: 'Company login: a link to choose a password',
    sentWhen: 'A company administrator taps “Forgot your password?” on the console’s sign-in screen, or somebody sends a new login its link again.',
    wired: true,
    // Asked for by somebody waiting at a screen, and good for an hour: late, it has run out or been replaced by the next one.
    sendLater: false,
    asked: true,
    sample: { name: 'Wanjiru Kamau', email: 'wanjiru@sbg-ke.example', company: 'SeeBuyGet Kenya', link: 'https://console.seebuyget.example/#password=3q2-7wAAAAAAAAAAAAAAAAAAAAAAAAAA', why: 'forgot', minutes: 60 },
    also: [{ key: 'again', label: 'A new login’s link, sent again', sample: { name: 'Wanjiru Kamau', email: 'wanjiru@sbg-ke.example', company: 'SeeBuyGet Kenya', link: 'https://console.seebuyget.example/#password=3q2-7wAAAAAAAAAAAAAAAAAAAAAAAAAA', why: 'again', hours: 48 } }],
    phrased: true,
    build: (p, w) => {
      const forgot = p.why === 'forgot';
      return {
        subject: w.say('mail.company-password-link.subject'),
        preheader: forgot ? w.say('mail.company-password-link.preheaderForgot', { company: p.company }) : w.say('mail.company-password-link.preheaderAgain', { company: p.company }),
        blocks: [
          { kind: 'heading', text: forgot ? w.say('mail.company-password-link.headingForgot') : w.say('mail.company-password-link.headingAgain') },
          { kind: 'paragraph', text: forgot ? w.say('mail.company-password-link.ledeForgot', { name: p.name, company: p.company }) : w.say('mail.company-password-link.ledeAgain', { name: p.name, company: p.company }) },
          { kind: 'facts', rows: [[w.say('mail.company-password-link.factCompany'), p.company], [w.say('mail.company-password-link.factSignIn'), p.email]] },
          { kind: 'paragraph', text: forgot ? w.say('mail.company-password-link.noteMinutes', { minutes: p.minutes ?? 60 }) : w.say('mail.company-password-link.noteHours', { hours: p.hours ?? 48 }) },
          { kind: 'button', label: w.say('mail.company-password-link.button'), href: p.link },
          { kind: 'warning', title: w.say('mail.company-password-link.warnTitle'), text: w.say('mail.company-password-link.warnText') },
        ],
        reason: w.say('mail.company-password-link.reason'),
      };
    },
  },
  'staff-account-added': {
    title: 'Network staff account added',
    sentWhen: 'The setup key makes a staff account alone: the first on a new installation (to the new address).',
    wired: true,
    sendLater: 48,
    sample: { name: 'Chloe Wanjiru', email: 'chloe@seebuyget.example', addedBy: 'Amina Otieno' },
    phrased: true,
    build: (p, w) => ({
      subject: w.say('mail.staff-account-added.subject'),
      preheader: w.say('mail.staff-account-added.preheader', { addedBy: p.addedBy }),
      blocks: [
        { kind: 'heading', text: w.say('mail.staff-account-added.heading') },
        { kind: 'paragraph', text: w.say('mail.staff-account-added.lede', { addedBy: p.addedBy, name: p.name }) },
        { kind: 'facts', rows: [[w.say('mail.staff-account-added.factSignIn'), p.email], [w.say('mail.staff-account-added.factScreen'), w.say('mail.staff-account-added.screenValue')]] },
        { kind: 'paragraph', text: w.say('mail.staff-account-added.passwordNote') },
        { kind: 'button', label: w.say('mail.staff-account-added.button'), href: appUrl('console') },
        { kind: 'warning', title: w.say('mail.staff-account-added.warnTitle'), text: w.say('mail.staff-account-added.warnText', { addedBy: p.addedBy }) },
      ],
      reason: w.say('mail.staff-account-added.reason'),
    }),
  },
  'staff-account-welcome': {
    title: 'Network staff account: choose your password',
    sentWhen: 'A second person approves a staff account that was asked for, or somebody on staff sends the link again (to the new address, and to nobody else).',
    wired: true,
    // The link in it works for two days: handed over a day late, it still has a day left.
    sendLater: 24,
    sample: { name: 'Chloe Wanjiru', email: 'chloe@seebuyget.example', addedBy: 'Amina Otieno and Brian Kamau', link: 'https://console.seebuyget.example/#welcome=3q2-7wAAAAAAAAAAAAAAAAAAAAAAAAAA', hours: 48 },
    phrased: true,
    build: (p, w) => ({
      subject: w.say('mail.staff-account-welcome.subject'),
      preheader: w.say('mail.staff-account-welcome.preheader', { addedBy: p.addedBy }),
      blocks: [
        { kind: 'heading', text: w.say('mail.staff-account-welcome.heading') },
        { kind: 'paragraph', text: w.say('mail.staff-account-welcome.lede', { addedBy: p.addedBy, name: p.name }) },
        { kind: 'facts', rows: [[w.say('mail.staff-account-welcome.factSignIn'), p.email], [w.say('mail.staff-account-welcome.factScreen'), w.say('mail.staff-account-welcome.screenValue')]] },
        { kind: 'paragraph', text: w.say('mail.staff-account-welcome.passwordNote', { hours: p.hours }) },
        // 2027-01-01 — the code comes from a colleague, never from here; and the phone is needed at the first sign-in.
        { kind: 'paragraph', text: w.say('mail.staff-account-welcome.codeNote') },
        { kind: 'button', label: w.say('mail.staff-account-welcome.button'), href: p.link },
        { kind: 'paragraph', text: w.say('mail.staff-account-welcome.appNote') },
        { kind: 'warning', title: w.say('mail.staff-account-welcome.warnTitle'), text: w.say('mail.staff-account-welcome.warnText', { addedBy: p.addedBy }) },
      ],
      reason: w.say('mail.staff-account-welcome.reason'),
    }),
  },
  'staff-password-link': {
    title: 'Network staff: a link to choose a new password',
    sentWhen: 'A member of staff taps “Forgot your password?” on the console’s sign-in screen (to the account’s own address, and to nobody else).',
    wired: true,
    // Asked for by somebody waiting at a screen, and good for an hour: late, it has run out or been replaced by the next one.
    sendLater: false,
    asked: true,
    sample: { name: 'Chloe Wanjiru', email: 'chloe@seebuyget.example', link: 'https://console.seebuyget.example/#welcome=3q2-7wAAAAAAAAAAAAAAAAAAAAAAAAAA', minutes: 60 },
    phrased: true,
    // What a company's own link says too is said in the same words; what is different is that staff also have an authenticator.
    build: (p, w) => ({
      subject: w.say('mail.company-password-link.subject'),
      preheader: w.say('mail.staff-password-link.preheader'),
      blocks: [
        { kind: 'heading', text: w.say('mail.company-password-link.headingForgot') },
        { kind: 'paragraph', text: w.say('mail.staff-password-link.lede', { name: p.name }) },
        { kind: 'facts', rows: [[w.say('mail.company-password-link.factSignIn'), p.email]] },
        { kind: 'paragraph', text: w.say('mail.company-password-link.noteMinutes', { minutes: p.minutes }) },
        { kind: 'button', label: w.say('mail.company-password-link.button'), href: p.link },
        { kind: 'paragraph', text: w.say('mail.staff-password-link.twoStep') },
        { kind: 'warning', title: w.say('mail.company-password-link.warnTitle'), text: w.say('mail.staff-password-link.warnText') },
      ],
      reason: w.say('mail.company-password-link.reason'),
    }),
  },
  'country-mail-test': {
    title: 'A test of a country’s own address',
    sentWhen: 'An administrator presses “Send the test” for a country on the console’s Connections: one from each of its two addresses, to that administrator. Their answer proves that what is sent there reaches us.',
    wired: true,
    // Somebody waits for it: they press again.
    sendLater: false,
    asked: true,
    sample: { country: 'Ethiopia', address: 'support@ethiopia.seebuyget.example', code: 'TEST-7KQ2MX' },
    phrased: true,
    build: (p, w) => ({
      subject: w.say('mail.country-mail-test.subject', { address: p.address, code: p.code }),
      preheader: w.say('mail.country-mail-test.preheader'),
      blocks: [
        { kind: 'heading', text: w.say('mail.country-mail-test.heading') },
        { kind: 'paragraph', text: w.say('mail.country-mail-test.lede', { address: p.address, country: p.country }) },
        { kind: 'paragraph', text: w.say('mail.country-mail-test.next') },
      ],
      reason: w.say('mail.country-mail-test.reason'),
    }),
  },
  'staff-two-step': {
    title: 'Staff two-step sign-in reset',
    sentWhen: 'Two other members of staff reset somebody’s two-step sign-in, because they lost their authenticator.',
    wired: true,
    // An alarm.
    sendLater: 48,
    sample: { name: 'Chloe Wanjiru', what: 'Your two-step sign-in was reset by Amina Otieno and Brian Kamau.', next: 'You were signed out. The next time you sign in, scan the new QR code with your authenticator app. If you did not ask for this, tell them at once.', when: '2026-10-03T09:12:00Z' },
    phrased: true,
    build: (p, w) => {
      const what = w.text(p.what);
      return {
        subject: w.say('mail.staff-two-step.subject'),
        preheader: what,
        blocks: [
          { kind: 'heading', text: w.say('mail.staff-two-step.heading') },
          // English makes the first letter of what happened small after the name; another language says it as it is.
          { kind: 'paragraph', text: w.lang === 'en' ? `${p.name}, ${what.charAt(0).toLowerCase()}${what.slice(1)}` : w.say('mail.staff-two-step.lede', { name: p.name, what: p.what }) },
          { kind: 'facts', rows: [[w.say('mail.staff-two-step.factWhen'), w.when(p.when)]] },
          { kind: 'warning', title: w.say('mail.staff-two-step.warnTitle'), text: w.text(p.next) },
          { kind: 'button', label: w.say('mail.staff-two-step.button'), href: appUrl('console') },
        ],
        reason: w.say('mail.staff-two-step.reason'),
      };
    },
  },
  'staff-account-news': {
    title: 'Staff account asked for, approved or declined',
    sentWhen: 'A member of staff asks for a new staff account (to every other member of staff); a second approves or declines it (to the one who asked); or the setup key makes one alone (to everybody already on staff).',
    wired: true,
    // An alarm.
    sendLater: 48,
    sample: {
      what: 'Amina Otieno asked for a network staff account for Chloe Wanjiru (chloe@seebuyget.example).',
      next: 'Nothing was made, and nobody can sign in with it until a second member of staff approves it: Staff tools, then Network staff. Approve it only if you know this person and this is their address. If Amina Otieno did not ask for it, decline it and take their sign-in away: it may be in somebody else’s hands.',
      when: '2026-10-11T09:12:00Z',
    },
    phrased: true,
    build: (p, w) => ({
      subject: w.say('mail.staff-account-news.subject'),
      preheader: w.text(p.what),
      blocks: [
        { kind: 'heading', text: w.say('mail.staff-account-news.heading') },
        { kind: 'paragraph', text: w.text(p.what) },
        { kind: 'facts', rows: [[w.say('mail.staff-account-news.factWhen'), w.when(p.when)]] },
        { kind: 'warning', title: w.say('mail.staff-account-news.warnTitle'), text: w.text(p.next) },
        { kind: 'button', label: w.say('mail.staff-account-news.button'), href: appUrl('console') },
      ],
      reason: w.say('mail.staff-account-news.reason'),
    }),
  },
  'staff-waiting': {
    title: 'Something urgent waits in the console, and nobody has opened it',
    sentWhen:
      'A critical case nobody has taken, a case of high priority nobody took in 4 hours, a message about somebody’s safety, or a decision waiting for a second member of staff has waited 30 minutes after it was told and nobody opened it in the console: to every member of staff it is for (on duty, or all of them when nobody is); where no member of staff can open it at all, to the administrators.',
    wired: true,
    // An alarm: two hours late, the console has said it many times over.
    sendLater: 2,
    sample: {
      what: 'Cases: 1, Damage claims: 1, in Kenya. Everybody it is for is told now: open the console and take it.',
      next: 'Open the operator console and take it. You are emailed once about each; it waits in the console until somebody decides it.',
      when: '2026-12-05T09:12:00Z',
      minutes: 30,
    },
    phrased: true,
    build: (p, w) => ({
      subject: w.say('mail.staff-waiting.subject'),
      preheader: w.text(p.what),
      blocks: [
        { kind: 'heading', text: w.say('mail.staff-waiting.heading') },
        { kind: 'paragraph', text: w.text(p.what) },
        { kind: 'facts', rows: [[w.say('mail.staff-waiting.factWhen'), w.when(p.when)]] },
        { kind: 'warning', title: w.say('mail.staff-waiting.warnTitle'), text: w.text(p.next) },
        { kind: 'button', label: w.say('mail.staff-waiting.button'), href: appUrl('console') },
      ],
      reason: w.say('mail.staff-waiting.reason', { minutes: p.minutes }),
    }),
  },
  'national-rule-news': {
    title: 'A national rule set aside, confirmed, enforced again, or a number of it changed',
    sentWhen: 'An administrator sets a country’s national rule to warn only or on hold, a second confirms it, somebody enforces it again, a hold ends by itself, or one of the rule’s numbers is changed: to every administrator who works in that country.',
    wired: true,
    // An alarm.
    sendLater: 48,
    sample: {
      what: 'Amina Otieno put the rule “Bulgaria’s UTN number for goods with high fiscal risk” (Bulgaria) on hold: it is not asked. Reason: “The Minister’s list was withdrawn this morning.” Source: State Gazette 99/2026.',
      next: 'It is enforced again on 3 December 2026, 09:12, unless a second administrator confirms it: Setup, then Regulations. Confirmed, it stays until its review day, 20 December 2026. If the law did not change, enforce it again there.',
      when: '2026-11-30T09:12:00Z',
    },
    phrased: true,
    build: (p, w) => ({
      subject: w.say('mail.national-rule-news.subject'),
      preheader: w.text(p.what),
      blocks: [
        { kind: 'heading', text: w.say('mail.national-rule-news.heading') },
        { kind: 'paragraph', text: w.text(p.what) },
        { kind: 'facts', rows: [[w.say('mail.staff-account-news.factWhen'), w.when(p.when)]] },
        { kind: 'warning', title: w.say('mail.national-rule-news.warnTitle'), text: w.text(p.next) },
        { kind: 'button', label: w.say('mail.national-rule-news.button'), href: appUrl('console') },
      ],
      reason: w.say('mail.national-rule-news.reason'),
    }),
  },
  'payout-run-waiting': {
    title: 'The morning payout run waits for approval',
    sentWhen: 'The system raised a company’s payout run at 06:00 on that company’s own clock, with at least one payout in it — to every member of staff who holds the money role.',
    wired: true,
    // A notice: a run nobody approved is still waiting a day later.
    sendLater: 24,
    sample: { company: 'SeeBuyGet Kenya', day: '2026-10-28', count: 7, total: 'KES 18,420.00', skipped: 1 },
    phrased: true,
    build: (p, w) => ({
      subject: w.say('mail.payout-run-waiting.subject', { count: p.count, company: p.company }),
      preheader: w.say('mail.payout-run-waiting.preheader', { day: p.day, total: p.total }),
      blocks: [
        { kind: 'heading', text: w.say('mail.payout-run-waiting.heading') },
        { kind: 'paragraph', text: w.say('mail.payout-run-waiting.lede', { count: p.count, company: p.company, day: p.day }) },
        {
          kind: 'facts',
          rows: [
            [w.say('mail.payout-run-waiting.factCompany'), p.company],
            [w.say('mail.payout-run-waiting.factFor'), p.day],
            [w.say('mail.payout-run-waiting.factPayouts'), String(p.count)],
            [w.say('mail.payout-run-waiting.factTotal'), w.text(p.total)],
            ...(p.skipped ? [[w.say('mail.payout-run-waiting.factSkipped'), w.say('mail.payout-run-waiting.skipped', { count: String(p.skipped) })] as [string, string]] : []),
          ],
        },
        { kind: 'button', label: w.say('mail.payout-run-waiting.button'), href: appUrl('console') },
      ],
      reason: w.say('mail.payout-run-waiting.reason'),
    }),
  },
  'access-removed': {
    stillToRest: true,
    title: 'Sign-in removed',
    sentWhen: 'A company administrator or a staff account is taken away.',
    wired: true,
    // An alarm.
    sendLater: 48,
    // A company's administrator login, taken away by SeeBuyGet staff: said as staff, with the office of the country.
    sample: { email: 'wanjiru@sbg-ke.example', what: 'administrator login for SeeBuyGet Kenya', byStaff: { office: SAMPLE_OFFICE }, when: '2026-09-13T17:42:00Z' },
    also: [
      { key: 'by-administrator', label: 'Taken away by another administrator of the company', sample: { email: 'wanjiru@kilima.example', what: 'administrator login for Kilima Logistics', removedBy: 'Joseph Mwangi', when: '2026-09-13T17:42:00Z' } },
      { key: 'staff-account', label: 'A network staff account, taken away by a colleague on staff', sample: { email: 'brian@sbg.example', what: 'network staff account', removedBy: 'Amina Otieno', when: '2026-09-13T17:42:00Z' } },
    ],
    phrased: true,
    build: (p, w) => {
      const staff = p.byStaff;
      const office = officeReachable(staff?.office);
      return {
        subject: w.say('mail.access-removed.subject'),
        preheader: staff ? w.say('mail.access-removed.preheaderStaff', { what: p.what }) : w.say('mail.access-removed.preheader', { removedBy: p.removedBy, what: p.what }),
        blocks: [
          { kind: 'heading', text: w.say('mail.access-removed.heading') },
          {
            kind: 'paragraph',
            text: staff
              ? w.say('mail.access-removed.ledeStaff', { what: p.what, when: w.when(p.when), email: p.email })
              : w.say('mail.access-removed.lede', { removedBy: p.removedBy, what: p.what, when: w.when(p.when), email: p.email }),
          },
          { kind: 'paragraph', text: w.say('mail.access-removed.record') },
          {
            kind: 'warning',
            title: w.say('mail.access-removed.warnTitle'),
            text: !staff ? w.say('mail.access-removed.warnText', { removedBy: p.removedBy }) : w.say(office ? 'mail.access-removed.warnTextStaff' : 'mail.access-removed.warnTextStaffNoOffice'),
          },
          ...officeBlocks(office, w),
        ],
        reason: w.say('mail.access-removed.reason'),
      };
    },
  },
  /*
   * Round 40 — THE TRAIL'S HEAD, TO AN AUDITOR (the user: "Daily to an auditor"). The one thing this email is for is being
   * kept somewhere SeeBuyGet cannot reach: the height and the id, exactly as the chain had them that day. Plain text, no
   * link to follow and nothing to do — the auditor's copy is read out later and checked against the chain.
   */
  'trail-head': {
    title: 'The trail’s daily fingerprint (to the auditor)',
    sentWhen: 'Once a day, a few minutes after midnight UTC, to the auditor’s address two members of staff named.',
    wired: true,
    // A day's fingerprint is still the day's fingerprint two days on; a later one does not replace it.
    sendLater: 48,
    sample: { date: '2026-10-22', height: 18342, txId: '4b8e0f6c2d1a9e7b3c5f8a0d6e2b4c9f1a7d3e5b8c0f2a4d6e8b1c3f5a7d9e0b', whole: true },
    phrased: true,
    build: (p, w) => ({
      subject: w.say('mail.trail-head.subject', { date: p.date, height: String(p.height) }),
      preheader: w.say('mail.trail-head.preheader'),
      blocks: [
        { kind: 'heading', text: w.say('mail.trail-head.heading', { date: p.date }) },
        { kind: 'paragraph', text: w.say('mail.trail-head.lede') },
        {
          kind: 'facts',
          rows: [
            [w.say('mail.trail-head.factDay'), p.date],
            [w.say('mail.trail-head.factLinks'), String(p.height)],
            [w.say('mail.trail-head.factNewest'), p.txId || w.say('mail.trail-head.noneYet')],
            [w.say('mail.trail-head.factWhole'), p.whole ? w.say('mail.trail-head.wholeYes') : w.say('mail.trail-head.wholeNo', { brokenAt: String(p.brokenAt) })],
          ],
        },
        { kind: 'note', text: w.say('mail.trail-head.note') },
      ],
      reason: w.say('mail.trail-head.reason'),
    }),
  },
  'trail-auditor-named': {
    title: 'An address is named the trail’s auditor',
    sentWhen: 'A second member of staff approves this address for the trail’s daily fingerprint.',
    wired: true,
    sendLater: 48,
    sample: { to: 'audit@example.com', proposedBy: 'Amina Otieno', approvedBy: 'Brian Kamau', at: '2026-10-22T15:40:00.000Z', nextAt: '2026-10-23T00:05:00.000Z' },
    phrased: true,
    build: (p, w) => ({
      subject: w.say('mail.trail-auditor-named.subject'),
      preheader: w.say('mail.trail-auditor-named.preheader', { nextAt: w.when(p.nextAt) }),
      blocks: [
        { kind: 'heading', text: w.say('mail.trail-auditor-named.heading') },
        { kind: 'paragraph', text: w.say('mail.trail-auditor-named.lede', { nextAt: w.when(p.nextAt) }) },
        { kind: 'facts', rows: [[w.say('mail.trail-auditor-named.factAskedBy'), p.proposedBy], [w.say('mail.trail-auditor-named.factApprovedBy'), p.approvedBy], [w.say('mail.trail-auditor-named.factWhen'), w.when(p.at)]] },
        { kind: 'warning', title: w.say('mail.trail-auditor-named.warnTitle'), text: w.say('mail.trail-auditor-named.warnText') },
      ],
      reason: w.say('mail.trail-auditor-named.reason'),
    }),
  },
  'trail-auditor-changed': {
    title: 'The trail’s daily fingerprint goes elsewhere (to the address it went to)',
    sentWhen: 'A second member of staff approves another address for the trail’s daily fingerprint.',
    wired: true,
    sendLater: 48,
    sample: { from: 'audit@example.com', to: 'audit@another.example', proposedBy: 'Amina Otieno', approvedBy: 'Brian Kamau', at: '2026-10-22T15:40:00.000Z', nextAt: '2026-10-23T00:05:00.000Z' },
    phrased: true,
    build: (p, w) => ({
      subject: w.say('mail.trail-auditor-changed.subject'),
      preheader: w.say('mail.trail-auditor-changed.preheader', { to: p.to, nextAt: w.when(p.nextAt) }),
      blocks: [
        { kind: 'heading', text: w.say('mail.trail-auditor-changed.heading') },
        { kind: 'paragraph', text: w.say('mail.trail-auditor-changed.lede', { nextAt: w.when(p.nextAt), to: p.to }) },
        { kind: 'facts', rows: [[w.say('mail.trail-auditor-changed.factNowTo'), p.to], [w.say('mail.trail-auditor-changed.factAskedBy'), p.proposedBy], [w.say('mail.trail-auditor-changed.factApprovedBy'), p.approvedBy], [w.say('mail.trail-auditor-changed.factWhen'), w.when(p.at)]] },
        { kind: 'warning', title: w.say('mail.trail-auditor-changed.warnTitle'), text: w.say('mail.trail-auditor-changed.warnText') },
      ],
      reason: w.say('mail.trail-auditor-changed.reason'),
    }),
  },
};
