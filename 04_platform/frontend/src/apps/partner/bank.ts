import type { components } from '../../lib/sbg/schema';
import type { MessageKey } from '../../shared/i18n';

/**
 * 2026-12-29 — THE PARTNER'S OWN ACCOUNT FOR SEEBUYGET MONEY (the owner: "a dedicated bank account so we can track on the payments", read
 * only). Given here with a letter of the bank, checked by our staff; then once a week the file of the bank, and what each line is that our
 * books do not know (backend partner-bank.types.ts).
 */
export type PartnerBankPage = components['schemas']['PartnerBankPage'];
export type PartnerAccountView = components['schemas']['PartnerAccountView'];
export type PartnerBankView = components['schemas']['PartnerBankView'];
export type BankLineView = components['schemas']['BankLineView'];
export type BankFileRead = components['schemas']['BankFileRead'];
export type BankColumns = components['schemas']['BankColumnsDto'];
export type BankLineMatch = components['schemas']['BankLineMatch'];
export type LineMeaning = NonNullable<BankLineView['as']>;

export interface GiveAccount {
  bankName: string;
  holder: string;
  number: string;
  letter: string;
}

/**
 * 2027-01-01 — AGREED BY SOMEBODY, NOT BY A TICK (the owner: "the Dutch tax authority is asking to write your name and phone number and
 * that you have truthfully read them and it is timestamped"). Who agrees writes their name and the number they sign in with, and says that
 * they read it; the server keeps both with its own time, and the day of the wording they read.
 */
export interface Signed {
  name: string;
  phone: string;
  read: boolean;
}
/** The day of the wording somebody agrees to (partner.app.bank.agree.1 to .4): another wording is another day, and bank.test.tsx holds the two together. */
export const ACCOUNT_TERMS = '2027-01-01';
export type GiveAccountBody = components['schemas']['GivePartnerAccountDto'];
export const accountBody = (f: GiveAccount, s: Signed): GiveAccountBody => ({ ...f, agreed: s.read, signedName: s.name.trim(), signedPhone: s.phone.trim(), terms: ACCOUNT_TERMS });

/** What a line of the account can be: money that came in, and money that went out. */
export const MEANINGS_IN: readonly LineMeaning[] = ['provider', 'cash', 'seebuyget', 'own', 'wrong', 'other'];
export const MEANINGS_OUT: readonly LineMeaning[] = ['hands', 'costs', 'seebuyget', 'provider', 'own', 'wrong', 'other'];
export const meaningsOf = (l: Pick<BankLineView, 'amount'>): readonly LineMeaning[] => (l.amount > 0 ? MEANINGS_IN : MEANINGS_OUT);
/** The ones that say nothing without a word beside them. */
export const needsNote = (as: LineMeaning): boolean => as === 'wrong' || as === 'other';
export const meaningWord = (as: LineMeaning, amount: number): MessageKey => `partner.app.bank.as.${amount > 0 ? 'in' : 'out'}.${as}` as MessageKey;
export const matchWord = (m: BankLineMatch): MessageKey => `partner.app.bank.match.${m.to}` as MessageKey;

/** Whether this office has the page: not where its country asks no account and none was given. */
export const hasBank = (page: PartnerBankPage | null): boolean => Boolean(page && (page.account.wanted !== 'off' || page.account.current));

/** What on the account waits for the partner: said on Home, the first of them. */
export type BankWaits = 'give' | 'again' | 'asked' | 'file';
export function waitsOf(page: PartnerBankPage | null): BankWaits | null {
  if (!page) return null;
  const { account, bank } = page;
  if (account.turnedDown) return 'again';
  if (account.wanted === 'needed' && !account.current && !account.waiting) return 'give';
  if (bank?.open.some((l) => l.asked)) return 'asked';
  return bank?.fileDueSince ? 'file' : null;
}

/** What our staff ask about stands above what nobody has asked. */
export const askedFirst = (open: readonly BankLineView[]): BankLineView[] => [...open.filter((l) => l.asked), ...open.filter((l) => !l.asked)];

/** The lines somebody can say yes to in one tap, by what they look like: a request for each. */
export function suggested(open: readonly BankLineView[]): Array<{ as: LineMeaning; lineIds: string[] }> {
  const by = new Map<LineMeaning, string[]>();
  for (const l of open) if (l.looksLike && !needsNote(l.looksLike)) by.set(l.looksLike, [...(by.get(l.looksLike) ?? []), l.lineId]);
  return [...by].map(([as, lineIds]) => ({ as, lineIds }));
}

/** What the form of the account still needs, first to last — or null when it can be sent. The server asks the same of it. */
export function giveMissing(f: GiveAccount): MessageKey | null {
  if (f.bankName.trim().length < 2) return 'partner.app.bank.give.needBank';
  if (f.holder.trim().length < 2) return 'partner.app.bank.give.needHolder';
  if (f.number.replace(/[^A-Za-z0-9]/g, '').length < 5) return 'partner.app.bank.give.needNumber';
  return f.letter ? null : 'partner.app.bank.give.needLetter';
}

/** What the agreeing still needs, first to last — or null when "I agree" can be pressed. */
export function signMissing(s: Signed): MessageKey | null {
  if (s.name.trim().length < 2) return 'partner.app.bank.agree.needName';
  if (s.phone.replace(/\D/g, '').length < 8) return 'partner.app.bank.agree.needPhone';
  return s.read ? null : 'partner.app.bank.agree.needRead';
}

/** What people choose by mistake: a PDF, a photograph, a letter. Anything else goes to the server, as banks give their files odd types. */
export const neverABankFile = (type: string): boolean => /^(image|audio|video)\/|pdf|msword|wordprocessing/i.test(type);

/* -------------------------------------------------------------- which column is which -- */

/** A bank's table nobody has seen: one column with the amount, or one for money in and one for money out. */
export interface ColumnForm {
  day: string;
  amount: string;
  in: string;
  out: string;
  text: string;
  two: boolean;
}
export const blankColumns: ColumnForm = { day: '', amount: '', in: '', out: '', text: '', two: false };
export function columnsOf(f: ColumnForm, heading: number): BankColumns | null {
  if (f.day === '' || (f.two ? f.in === '' || f.out === '' : f.amount === '')) return null;
  return { heading, day: Number(f.day), ...(f.two ? { in: Number(f.in), out: Number(f.out) } : { amount: Number(f.amount) }), ...(f.text === '' ? {} : { text: Number(f.text) }) };
}
