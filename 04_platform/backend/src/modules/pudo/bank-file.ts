import { cellsOf, delimiterOf } from './order-sheet';
import { readWorkbook } from './workbook';

/**
 * 2026-12-29 — A BANK'S STATEMENT FILE, READ (partner-bank.service.ts; the owner: "We will demand a dedicated bank account so we can track
 * on the payments"). No bank's door is open to us in every country — in Ethiopia none is — and every bank gives its customer a file. So a
 * partner sends the file, and this reads what banks really give: CAMT.053 (the ISO 20022 statement, XML), MT940 (the SWIFT one, text), or a
 * table — a CSV or an Excel workbook with whatever the bank calls its columns.
 *
 * It is pure: bytes in, lines out. It reads; it does not guess. A table whose columns it does not know is given back with its headings and
 * its first rows, and the person says which is which, once for that bank. What is only announced (a pending entry) is not a line yet.
 */

export const MAX_BANK_LINES = 5_000;
export const BANK_FILE_KINDS = ['camt', 'mt940', 'table'] as const;
export type BankFileKind = (typeof BANK_FILE_KINDS)[number];

export interface BankFileLine {
  /** The day the bank booked it, YYYY-MM-DD. */
  day: string;
  /** Above zero: into the account. Below: out of it. */
  amount: number;
  currency?: string;
  /** What the bank wrote beside it: the description, the payment's reference. */
  text: string;
  /** The other side, where the bank names it. */
  who?: string;
}

export interface BankFileReading {
  kind: BankFileKind;
  /** The account the file says it is about, as the bank writes it, without spaces. */
  account?: string;
  currency?: string;
  /** The days it covers. */
  from?: string;
  to?: string;
  /** What the account held before the first line and after the last, where the file says. */
  opening?: number;
  closing?: number;
  lines: BankFileLine[];
  /** Rows of a table that carry an amount and could not be read. */
  unread: number;
}

/** Which column of a table is what, by its place (the first is 0), and the row that names them. */
export interface BankColumns {
  heading: number;
  day: number;
  amount?: number;
  in?: number;
  out?: number;
  text?: number;
}

/** A table this could not read by itself: its headings, and what stands under each. */
export interface BankTableAsked {
  heading: number;
  headings: string[];
  examples: string[][];
}

export type BankFileRefusal = 'empty' | 'pdf' | 'not_a_statement' | 'damaged' | 'too_many' | 'two_accounts' | 'no_lines';
export type BankFileResult = { reading: BankFileReading } | { asked: BankTableAsked } | { refusal: BankFileRefusal };

const cents = (n: number): number => Math.round(n * 100) / 100;
const squeeze = (s: string): string => s.replace(/\s+/g, ' ').trim();
const TEXT_MOST = 300;
const WHO_MOST = 120;

/** Read the file of a bank. `columns`: what the person said about a table this could not read alone. */
export function readBankFile(bytes: Buffer, columns?: BankColumns): BankFileResult {
  if (!bytes.length) return { refusal: 'empty' };
  if (bytes.toString('latin1', 0, 5) === '%PDF-') return { refusal: 'pdf' };
  // An Excel workbook is a ZIP; the older kind, and one locked with a password, begin with d0cf11e0.
  if (bytes.length >= 4 && (bytes.readUInt32LE(0) === 0x04034b50 || bytes.readUInt32BE(0) === 0xd0cf11e0)) {
    const wb = readWorkbook(bytes);
    return 'refusal' in wb ? { refusal: 'damaged' } : readTable(wb.rows, columns, true);
  }
  const text = textOf(bytes);
  const start = text.trimStart();
  if (!start) return { refusal: 'empty' };
  if (start.startsWith('<')) return readCamt(start);
  if (/(^|\n):60[FM]:/.test(text.slice(0, 20_000))) return readMt940(text);
  return readTable(cellsOf(text, delimiterOf(headOf(text))), columns, false);
}

/** The bytes as text: UTF-8, UTF-16 where the file begins with its mark, else the Western set banks still write. */
function textOf(b: Buffer): string {
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return new TextDecoder('windows-1252').decode(b);
  }
}

/** The line that shows how a table is cut: the one with the most separators among the first thirty — a bank writes its name above it. */
function headOf(text: string): string {
  const count = (l: string) => (l.match(/[;,\t]/g) ?? []).length;
  return text.split(/\r?\n/, 30).reduce((best, l) => (count(l) > count(best) ? l : best), '');
}

/* --------------------------------------------------------------------------------------- CAMT.053 -- */

interface Xml {
  name: string;
  attrs: string;
  text: string;
  kids: Xml[];
}

/**
 * XML taken apart by looking for the next `<`, never by a pattern over the whole file (data-url.ts says why). A document type is refused:
 * no bank writes one, and it is how a small file is made to grow into a large one.
 */
function xmlOf(s: string): Xml | undefined {
  const root: Xml = { name: '', attrs: '', text: '', kids: [] };
  const open: Xml[] = [root];
  let i = 0;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt < 0) break;
    const top = open[open.length - 1];
    if (lt > i) top.text += s.slice(i, lt);
    if (s.startsWith('<!--', lt)) {
      const end = s.indexOf('-->', lt);
      if (end < 0) return undefined;
      i = end + 3;
      continue;
    }
    if (s.startsWith('<![CDATA[', lt)) {
      const end = s.indexOf(']]>', lt);
      if (end < 0) return undefined;
      top.text += s.slice(lt + 9, end).replace(/&/g, '&amp;');
      i = end + 3;
      continue;
    }
    if (s.startsWith('<!', lt)) return undefined;
    const gt = s.indexOf('>', lt);
    if (gt < 0) return undefined;
    const tag = s.slice(lt + 1, gt);
    i = gt + 1;
    if (tag.startsWith('?')) continue;
    if (tag.startsWith('/')) {
      if (open.length < 2 || open[open.length - 1].name !== bare(tag.slice(1))) return undefined;
      open.pop();
      continue;
    }
    const closed = tag.endsWith('/');
    const inner = closed ? tag.slice(0, -1) : tag;
    const space = inner.search(/\s/);
    const node: Xml = { name: bare(space < 0 ? inner : inner.slice(0, space)), attrs: space < 0 ? '' : inner.slice(space + 1), text: '', kids: [] };
    top.kids.push(node);
    if (!closed) {
      if (open.length > 60) return undefined;
      open.push(node);
    }
  }
  return open.length === 1 ? root : undefined;
}
const bare = (name: string): string => name.trim().replace(/^.*:/, '');
const plain = (s: string): string =>
  squeeze(
    s
      .replace(/&#x([0-9a-fA-F]{1,6});/g, (_, h: string) => charOf(parseInt(h, 16)))
      .replace(/&#(\d{1,7});/g, (_, d: string) => charOf(Number(d)))
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&'),
  );
const charOf = (n: number): string => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
/** The first thing at this path under a node. */
const at = (n: Xml | undefined, path: string): Xml | undefined => path.split('/').reduce<Xml | undefined>((x, name) => x?.kids.find((k) => k.name === name), n);
const wordsAt = (n: Xml | undefined, path: string): string | undefined => {
  const t = plain(at(n, path)?.text ?? '');
  return t || undefined;
};
const all = (n: Xml | undefined, name: string): Xml[] => n?.kids.filter((k) => k.name === name) ?? [];
/** Everything with this name, however deep. */
function every(n: Xml, name: string): Xml[] {
  return n.kids.flatMap((k) => (k.name === name ? [k] : every(k, name)));
}

function readCamt(s: string): BankFileResult {
  const doc = xmlOf(s);
  if (!doc) return { refusal: 'damaged' };
  const statements = every(doc, 'Stmt');
  if (!statements.length) return { refusal: 'not_a_statement' };
  const accounts = new Set<string>();
  const lines: BankFileLine[] = [];
  const balances: Array<{ code: string; day: string; amount: number }> = [];
  const days: string[] = [];
  let currency: string | undefined;
  for (const st of statements) {
    const account = wordsAt(st, 'Acct/Id/IBAN') ?? wordsAt(st, 'Acct/Id/Othr/Id');
    if (account) accounts.add(accountOf(account));
    currency ??= wordsAt(st, 'Acct/Ccy');
    for (const b of all(st, 'Bal')) {
      const amount = moneyAt(b, 'Amt');
      const day = dayOfIso(wordsAt(b, 'Dt/Dt') ?? wordsAt(b, 'Dt/DtTm'));
      const code = wordsAt(b, 'Tp/CdOrPrtry/Cd') ?? '';
      if (amount !== undefined && day) balances.push({ code, day, amount: wordsAt(b, 'CdtDbtInd') === 'DBIT' ? -amount : amount });
      currency ??= currencyAt(b, 'Amt');
    }
    for (const which of ['FrToDt/FrDtTm', 'FrToDt/ToDtTm']) {
      const day = dayOfIso(wordsAt(st, which));
      if (day) days.push(day);
    }
    for (const e of all(st, 'Ntry')) {
      const status = wordsAt(e, 'Sts/Cd') ?? wordsAt(e, 'Sts');
      if (status && status !== 'BOOK') continue;
      const amount = moneyAt(e, 'Amt');
      const day = dayOfIso(wordsAt(e, 'BookgDt/Dt') ?? wordsAt(e, 'BookgDt/DtTm') ?? wordsAt(e, 'ValDt/Dt') ?? wordsAt(e, 'ValDt/DtTm'));
      if (amount === undefined || !day) continue;
      const sign = wordsAt(e, 'CdtDbtInd') === 'DBIT' ? -1 : 1;
      const parts = all(e, 'NtryDtls').flatMap((d) => all(d, 'TxDtls'));
      const own = parts.map((p) => moneyAt(p, 'Amt') ?? moneyAt(at(p, 'AmtDtls/TxAmt'), 'Amt'));
      // One entry for a batch of payments, each with its own amount: a line each, where together they are the entry.
      const split = parts.length > 1 && own.every((x) => x !== undefined) && Math.abs(own.reduce<number>((t, x) => t + (x as number), 0) - amount) < 0.005;
      const more = wordsAt(e, 'AddtlNtryInf');
      const ccy = currencyAt(e, 'Amt');
      if (split) parts.forEach((p, n) => lines.push(lineOf(day, sign * (own[n] as number), ccy, detailOf([p], more), whoOf(p, sign))));
      else lines.push(lineOf(day, sign * amount, ccy, detailOf(parts, more), parts.length === 1 ? whoOf(parts[0], sign) : undefined));
      if (lines.length > MAX_BANK_LINES) return { refusal: 'too_many' };
    }
  }
  if (accounts.size > 1) return { refusal: 'two_accounts' };
  const by = (codes: string[]) => balances.filter((b) => codes.includes(b.code)).sort((a, b) => a.day.localeCompare(b.day));
  const opening = by(['OPBD', 'PRCD'])[0];
  const closing = by(['CLBD']).pop();
  if (closing) days.push(closing.day);
  return finished({ kind: 'camt', account: [...accounts][0], currency, lines, unread: 0, ...(opening ? { opening: cents(opening.amount) } : {}), ...(closing ? { closing: cents(closing.amount) } : {}) }, days);
}

function moneyAt(n: Xml | undefined, path: string): number | undefined {
  const raw = wordsAt(n, path);
  if (!raw || !/^\d+(\.\d+)?$/.test(raw)) return undefined;
  return cents(Number(raw));
}
const currencyAt = (n: Xml | undefined, path: string): string | undefined => /\bCcy\s*=\s*["']([A-Z]{3})["']/.exec(at(n, path)?.attrs ?? '')?.[1];
function detailOf(parts: Xml[], more: string | undefined): string {
  const words: string[] = [];
  for (const p of parts) {
    for (const u of all(at(p, 'RmtInf'), 'Ustrd')) words.push(plain(u.text));
    for (const st of all(at(p, 'RmtInf'), 'Strd')) words.push(wordsAt(st, 'CdtrRefInf/Ref') ?? '');
    const end = wordsAt(p, 'Refs/EndToEndId');
    if (end && !/^not\s?provided$/i.test(end)) words.push(end);
    words.push(wordsAt(p, 'AddtlTxInf') ?? '');
  }
  words.push(more ?? '');
  return [...new Set(words.filter(Boolean))].join(' ');
}
function whoOf(p: Xml, sign: number): string | undefined {
  const side = sign < 0 ? 'Cdtr' : 'Dbtr';
  return wordsAt(p, `RltdPties/${side}/Nm`) ?? wordsAt(p, `RltdPties/${side}/Pty/Nm`);
}

/* ------------------------------------------------------------------------------------------ MT940 -- */

function readMt940(text: string): BankFileResult {
  // Each field runs from its tag (`:61:`) to the next one: put together line by line.
  const fields: Array<{ tag: string; value: string }> = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = /^:(\d{2}[A-Z]?):(.*)$/.exec(raw);
    if (m) fields.push({ tag: m[1], value: m[2] });
    else if (fields.length && !/^(-|-?\}|\{.*)$/.test(raw.trim())) fields[fields.length - 1].value += `\n${raw}`;
  }
  const accounts = new Set<string>();
  const lines: BankFileLine[] = [];
  const days: string[] = [];
  let currency: string | undefined;
  let opening: number | undefined;
  let closing: number | undefined;
  let last: BankFileLine | undefined;
  for (const f of fields) {
    if (f.tag === '25' || f.tag === '25P') accounts.add(accountOf(f.value.split('\n')[0].replace(/\s*[A-Z]{3}$/, '').replace(/^.*\//, '')));
    else if (f.tag.startsWith('60') || f.tag.startsWith('62')) {
      const b = /^([CD])(\d{6})([A-Z]{3})([\d,.]+)/.exec(f.value.trim());
      const amount = b ? commaMoney(b[4]) : undefined;
      if (!b || amount === undefined) return { refusal: 'damaged' };
      const held = b[1] === 'D' ? -amount : amount;
      currency ??= b[3];
      const day = dayOfSix(b[2]);
      if (f.tag.startsWith('60')) opening ??= held;
      else {
        closing = held;
        if (day) days.push(day);
      }
      last = undefined;
    } else if (f.tag === '61') {
      const [first, ...rest] = f.value.split('\n');
      const m = /^(\d{6})(\d{4})?(RC|RD|C|D)([A-Z])?([\d,.]+)([NFS][A-Z0-9]{3})?(.*)$/.exec(first.trim());
      const amount = m ? commaMoney(m[5]) : undefined;
      const value = m ? dayOfSix(m[1]) : undefined;
      if (!m || amount === undefined || !value) return { refusal: 'damaged' };
      // C into the account, D out of it; RC takes a C back, RD a D.
      const sign = m[3] === 'C' || m[3] === 'RD' ? 1 : -1;
      const refs = m[7].split('//').map((x) => x.trim()).filter((x) => x && !/^NONREF$/i.test(x));
      last = lineOf(bookedOn(value, m[2]), sign * amount, currency, [...refs, ...rest].join(' '), undefined);
      lines.push(last);
      if (lines.length > MAX_BANK_LINES) return { refusal: 'too_many' };
    } else if (f.tag === '86' && last) {
      const { text: words, who } = detail86(f.value);
      last.text = squeeze(`${words} ${last.text}`).slice(0, TEXT_MOST);
      if (who) last.who = who.slice(0, WHO_MOST);
      last = undefined;
    }
  }
  if (!fields.some((f) => f.tag.startsWith('60'))) return { refusal: 'not_a_statement' };
  if (accounts.size > 1) return { refusal: 'two_accounts' };
  return finished({ kind: 'mt940', account: [...accounts][0], currency, lines, unread: 0, ...(opening !== undefined ? { opening } : {}), ...(closing !== undefined ? { closing } : {}) }, days);
}
/** "1234,5" — a comma before the cents, always, in this format. */
function commaMoney(raw: string): number | undefined {
  const s = raw.replace(/\./g, '').replace(',', '.').replace(/\.$/, '');
  return /^\d+(\.\d+)?$/.test(s) ? cents(Number(s)) : undefined;
}
const dayOfSix = (s: string): string | undefined => realDay(2000 + Number(s.slice(0, 2)), Number(s.slice(2, 4)), Number(s.slice(4, 6)));
/** The booking day is given without its year: the one nearest the value day. */
function bookedOn(value: string, monthDay: string | undefined): string {
  if (!monthDay) return value;
  const year = Number(value.slice(0, 4));
  const near = [year - 1, year, year + 1].map((y) => realDay(y, Number(monthDay.slice(0, 2)), Number(monthDay.slice(2, 4)))).filter((d): d is string => Boolean(d));
  return near.sort((a, b) => Math.abs(Date.parse(a) - Date.parse(value)) - Math.abs(Date.parse(b) - Date.parse(value)))[0] ?? value;
}
/** What stands beside a line: plain words, the German way (?20…?33) or the Dutch way (/NAME/…/REMI/…). */
function detail86(value: string): { text: string; who?: string } {
  const one = value.replace(/\n/g, '');
  if (/\?\d\d/.test(one)) {
    const parts = one.split(/\?(?=\d\d)/).slice(1).map((p) => ({ n: Number(p.slice(0, 2)), v: p.slice(2) }));
    const text = parts.filter((p) => (p.n >= 20 && p.n <= 29) || (p.n >= 60 && p.n <= 63)).map((p) => p.v).join('');
    const who = squeeze(parts.filter((p) => p.n === 32 || p.n === 33).map((p) => p.v).join(''));
    return { text: squeeze(text), ...(who ? { who } : {}) };
  }
  const name = /\/NAME\/([^/]+)/.exec(one)?.[1];
  const words = squeeze(value.replace(/\n/g, name ? '' : ' ').replace(/\/(TRTP|IBAN|BIC|NAME|REMI|EREF|MARF|CSID|ORDP|BENM|ID|ADDR|ISDT|PURP|SVCL)(?=\/)/g, ' ').replace(/\/+/g, ' '));
  return { text: words, ...(name ? { who: squeeze(name) } : {}) };
}

/* ---------------------------------------------------------------------------------------- a table -- */

/** What banks call their columns, in the languages of the countries we work in. Compared without case, accents, brackets or signs. */
const NAMES = {
  day: ['date completed', 'booking date', 'transaction date', 'posting date', 'post date', 'trans date', 'txn date', 'date', 'boekdatum', 'transactiedatum', 'datum', 'date operation', "date d'operation", 'date comptable', 'tarehe', 'tarehe ya muamala', 'дата', 'дата на транзакция', 'дата на осчетоводяване', 'التاريخ', 'تاريخ العملية', 'تاريخ المعاملة', 'ቀን', 'የግብይት ቀን', 'uitvoeringsdatum', 'date de valeur', 'value date', 'rentedatum', 'вальор', 'completed date', 'started date'],
  amount: ['total amount', 'amount', 'transaction amount', 'bedrag', 'transactiebedrag', 'montant', 'kiasi', 'сума', 'المبلغ', 'مبلغ', 'መጠን', 'የገንዘብ መጠን'],
  in: ['credit', 'credit amount', 'credits', 'money in', 'paid in', 'deposit', 'deposits', 'bij', 'bijschrijving', 'crédit', 'кредит', 'постъпления', 'دائن', 'إيداع', 'ገቢ', 'iliyoingia', 'amana'],
  out: ['debit', 'debit amount', 'debits', 'money out', 'paid out', 'withdrawal', 'withdrawals', 'af', 'afschrijving', 'débit', 'дебит', 'плащания', 'مدين', 'سحب', 'ወጪ', 'iliyotoka'],
  sign: ['af bij', 'dr cr', 'cr dr', 'debit credit', 'credit debit', 'dc', 'sens', 'дт кт', 'debet credit', 'bij af'],
  text: ['description', 'details', 'transaction details', 'narrative', 'narration', 'particulars', 'remarks', 'reference', 'payment reference', 'memo', 'omschrijving', 'omschrijving-1', 'omschrijving-2', 'omschrijving-3', 'mededelingen', 'kenmerk', 'betalingskenmerk', 'transactiereferentie', 'libelle', 'libellé', 'détails', 'communication', 'maelezo', 'kumbukumbu', 'основание', 'описание', 'детайли', 'البيان', 'الوصف', 'المرجع', 'ዝርዝር', 'መግለጫ', 'ማጣቀሻ'],
  who: ['counterparty', 'counterparty name', 'name', 'payee', 'payer', 'beneficiary', 'beneficiary name', 'naam omschrijving', 'naam tegenpartij', 'naam', 'bénéficiaire', 'contrepartie', 'контрагент', 'получател', 'наредител', 'المستفيد', 'الطرف الآخر', 'ተቀባይ', 'jina', 'mpokeaji'],
  held: ['balance', 'running balance', 'closing balance', 'saldo', 'saldo na trn', 'saldo na mutatie', 'solde', 'салдо', 'الرصيد', 'رصيد', 'ቀሪ ሂሳብ', 'ሂሳብ', 'salio'],
  money: ['currency', 'ccy', 'payment currency', 'valuta', 'munt', 'muntsoort', 'devise', 'sarafu', 'валута', 'العملة', 'ምንዛሬ'],
  account: ['account', 'account number', 'iban', 'iban bban', 'rekening', 'rekeningnummer', 'compte', 'numéro de compte', 'сметка', 'رقم الحساب', 'የሂሳብ ቁጥር', 'akaunti'],
  state: ['state', 'status'],
} as const;
type Column = keyof typeof NAMES;
const keyOf = (s: string): string =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
const KNOWN: Record<Column, string[]> = Object.fromEntries(Object.entries(NAMES).map(([k, v]) => [k, v.map(keyOf)])) as Record<Column, string[]>;

interface Found {
  heading: number;
  day?: number;
  amount?: number;
  in?: number;
  out?: number;
  sign?: number;
  text: number[];
  who?: number;
  held?: number;
  money?: number;
  account?: number;
  state?: number;
}
const enough = (f: Found): boolean => f.day !== undefined && (f.amount !== undefined || f.in !== undefined || f.out !== undefined);

/** The row that names the columns, among the first thirty: a bank writes its own name and the account above it. */
function headingOf(rows: string[][]): Found | undefined {
  let best: Found | undefined;
  let most = 0;
  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const keys = rows[r].map(keyOf);
    const first = (c: Column) => {
      // The names are in order of preference: the day it was booked before the day it counts from.
      for (const k of KNOWN[c]) if (k && keys.includes(k)) return keys.indexOf(k);
      return undefined;
    };
    const f: Found = { heading: r, day: first('day'), amount: first('amount'), in: first('in'), out: first('out'), sign: first('sign'), text: keys.flatMap((k, i) => (k && KNOWN.text.includes(k) ? [i] : [])), who: first('who'), held: first('held'), money: first('money'), account: first('account'), state: first('state') };
    const count = [f.day, f.amount, f.in, f.out, f.who, f.held].filter((x) => x !== undefined).length + f.text.length;
    if (enough(f) && count > most) {
      best = f;
      most = count;
    }
  }
  return best;
}

function readTable(rows: string[][], columns: BankColumns | undefined, workbook: boolean): BankFileResult {
  if (!rows.length) return { refusal: 'empty' };
  const width = Math.max(...rows.slice(0, 200).map((r) => r.length));
  if (width < 2) return { refusal: 'not_a_statement' };
  let found = headingOf(rows);
  if (columns) {
    const fits = (n: number | undefined) => n === undefined || (Number.isInteger(n) && n >= 0 && n < width);
    if (![columns.day, columns.amount, columns.in, columns.out, columns.text].every(fits) || !Number.isInteger(columns.heading) || columns.heading < 0 || columns.heading >= rows.length) return { refusal: 'not_a_statement' };
    const same = found?.heading === columns.heading ? found : undefined;
    found = { heading: columns.heading, text: columns.text === undefined ? [] : [columns.text], day: columns.day, amount: columns.amount, in: columns.in, out: columns.out, held: same?.held, money: same?.money, account: same?.account, state: same?.state, who: same?.who };
  }
  if (!found || !enough(found)) return { asked: askedOf(rows) };
  const f = found;
  const body = rows.slice(f.heading + 1).filter((r) => r.length > 1);
  if (!body.length) return { refusal: 'no_lines' };
  if (body.length > MAX_BANK_LINES) return { refusal: 'too_many' };
  const cell = (r: string[], i: number | undefined) => (i === undefined ? '' : (r[i] ?? '').trim());
  const monthFirst = monthComesFirst(body.map((r) => cell(r, f.day)));
  const accounts = new Set<string>();
  const kept: Array<BankFileLine & { held?: number }> = [];
  let noDay = 0;
  let unread = 0;
  let currency: string | undefined;
  for (const r of body) {
    if (/^(pending|declined|failed|reverted|cancelled|canceled|rejected|in behandeling|en attente)$/i.test(cell(r, f.state))) continue;
    const amount = amountOfRow(cell(r, f.amount), cell(r, f.in), cell(r, f.out), cell(r, f.sign), workbook);
    if (amount === undefined) continue; // a total, an empty line, a note at the bottom
    const day = dayOfCell(cell(r, f.day), monthFirst);
    if (!day) {
      if (cell(r, f.day)) noDay += 1;
      // A word where the day should be is the bank's own total; a figure there is a day this could not read.
      if (/\d/.test(cell(r, f.day))) unread += 1;
      continue;
    }
    if (amount === 0) continue;
    const ccy = /^[A-Za-z]{3}$/.test(cell(r, f.money)) ? cell(r, f.money).toUpperCase() : undefined;
    currency ??= ccy;
    const account = accountOf(cell(r, f.account));
    if (account.length >= 5) accounts.add(account);
    const line = lineOf(day, amount, ccy, f.text.map((i) => cell(r, i)).filter(Boolean).join(' '), cell(r, f.who) || undefined);
    const held = f.held === undefined ? undefined : amountOf(cell(r, f.held), workbook);
    kept.push({ ...line, ...(held !== undefined ? { held } : {}) });
  }
  // Nothing under those headings reads as a day with money: they mean something else here. The person says what.
  if (!kept.length) return noDay ? { asked: askedOf(rows, f.heading) } : { refusal: 'no_lines' };
  if (noDay > kept.length) return { asked: askedOf(rows, f.heading) };
  if (accounts.size > 1) return { refusal: 'two_accounts' };
  const { opening, closing, lines } = inOrder(kept);
  return finished({ kind: 'table', account: [...accounts][0], currency, lines, unread, ...(opening !== undefined ? { opening, closing } : {}) }, []);
}

function askedOf(rows: string[][], heading?: number): BankTableAsked {
  const at0 = heading ?? Math.max(0, rows.slice(0, 30).findIndex((r) => r.filter(Boolean).length >= 3));
  const headings = rows[at0].map((c) => c.slice(0, 60));
  return { heading: at0, headings, examples: rows.slice(at0 + 1, at0 + 4).map((r) => headings.map((_, i) => (r[i] ?? '').slice(0, 60))) };
}

/** What the account held, line by line, tells which way round the bank wrote them; and what it held before the first and after the last. */
function inOrder(kept: Array<BankFileLine & { held?: number }>): { opening?: number; closing?: number; lines: BankFileLine[] } {
  const bareLine = ({ held: _held, ...l }: BankFileLine & { held?: number }): BankFileLine => l;
  const adds = (list: typeof kept) => list.every((l, i) => l.held !== undefined && (i === 0 || Math.abs((list[i - 1].held as number) + l.amount - l.held) < 0.011));
  const back = [...kept].reverse();
  const way = kept.every((l) => l.held !== undefined) ? (adds(kept) ? kept : adds(back) ? back : undefined) : undefined;
  if (!way) return { lines: (kept[0].day > kept[kept.length - 1].day ? back : kept).map(bareLine) };
  return { opening: cents((way[0].held as number) - way[0].amount), closing: way[way.length - 1].held, lines: way.map(bareLine) };
}

/** One amount with its sign, or one column for what came in and one for what went out. */
function amountOfRow(amount: string, inn: string, out: string, sign: string, workbook: boolean): number | undefined {
  if (amount) {
    const n = amountOf(amount, workbook);
    if (n === undefined) return undefined;
    const s = keyOf(sign);
    if (/^(af|d|dr|debit|debet|dbit|дт)$/.test(s)) return -Math.abs(n);
    if (/^(bij|c|cr|credit|crdt|кт)$/.test(s)) return Math.abs(n);
    return n;
  }
  const i = amountOf(inn, workbook);
  const o = amountOf(out, workbook);
  if (i === undefined && o === undefined) return undefined;
  return cents(Math.abs(i ?? 0) - Math.abs(o ?? 0));
}

/**
 * An amount as a bank writes it: "1.234,56", "1,234.56", "1 234,56-", "(45.00)", "ETB 1,200.00 CR". The last sign with one or two figures
 * after it sets off the cents; one with three after it groups thousands. Undefined where there is no amount in it.
 */
export function amountOf(raw: string, workbook = false): number | undefined {
  let s = raw.trim();
  if (!s) return undefined;
  if (workbook && /^-?\d+(\.\d+)?$/.test(s)) return cents(Number(s));
  let minus = false;
  if (/^\(.*\)$/.test(s)) {
    minus = true;
    s = s.slice(1, -1);
  }
  const mark = /\s*(CR|DR|C|D)\.?$/i.exec(s);
  if (mark) {
    if (/^d/i.test(mark[1])) minus = true;
    s = s.slice(0, mark.index);
  }
  s = s.replace(/[\s'’  ]/g, '').replace(/^[A-Za-z]{2,3}(?=[-+\d.,])|[A-Za-z]{2,3}$/g, '').replace(/[€$£]/g, '').replace(/[−–]/g, '-');
  if (/^-|-$/.test(s)) {
    minus = true;
    s = s.replace(/^-|-$/g, '');
  }
  s = s.replace(/^\+/, '');
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(s)) return undefined;
  const lastSign = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  const after = lastSign < 0 ? 0 : s.length - lastSign - 1;
  const both = s.includes('.') && s.includes(',');
  const once = lastSign >= 0 && s.split(s[lastSign]).length === 2;
  const isCents = lastSign >= 0 && once && (both || after !== 3);
  const whole = (isCents ? s.slice(0, lastSign) : s).replace(/[.,]/g, '') || '0';
  const n = Number(isCents && after ? `${whole}.${s.slice(lastSign + 1)}` : whole);
  return Number.isFinite(n) ? cents(minus ? -n : n) : undefined;
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, fev: 2, mar: 3, mrt: 3, apr: 4, avr: 4, may: 5, mei: 5, mai: 5, jun: 6, juin: 6, jul: 7, juil: 7, aug: 8, aout: 8, sep: 9, sept: 9, oct: 10, okt: 10, nov: 11, dec: 12 };
/** Days written 12/31/2026: some value has a second number above twelve, and none a first. */
function monthComesFirst(cells: string[]): boolean {
  let second = false;
  for (const c of cells) {
    const m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-]\d{2,4}/.exec(c);
    if (!m) continue;
    if (Number(m[1]) > 12) return false;
    if (Number(m[2]) > 12) second = true;
  }
  return second;
}
/** A day as a bank writes it; a number of its own (06/10/2026) is read day first unless the file itself shows otherwise. */
export function dayOfCell(raw: string, monthFirst = false): string | undefined {
  const s = raw.trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (m) return realDay(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{4})(\d{2})(\d{2})(?!\d)/.exec(s);
  if (m) return realDay(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})(?!\d)/.exec(s);
  if (m) {
    const year = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    return monthFirst ? realDay(year, Number(m[1]), Number(m[2])) : realDay(year, Number(m[2]), Number(m[1]));
  }
  const words = s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  m = /^(\d{1,2})[\s\-/.]*([a-z]{3,9})\.?[\s\-/,.]*(\d{4}|\d{2})(?!\d)/.exec(words);
  const month = (w: string) => MONTHS[w] ?? MONTHS[w.slice(0, 4)] ?? MONTHS[w.slice(0, 3)];
  if (m && month(m[2])) return realDay(Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]), month(m[2]), Number(m[1]));
  m = /^([a-z]{3,9})\.?\s*(\d{1,2}),?\s*(\d{4})/.exec(words);
  if (m && month(m[1])) return realDay(Number(m[3]), month(m[1]), Number(m[2]));
  return undefined;
}

/* ------------------------------------------------------------------------------------------ shared -- */

function realDay(y: number, m: number, d: number): string | undefined {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 ? t.toISOString().slice(0, 10) : undefined;
}
function dayOfIso(s: string | undefined): string | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? '');
  return m ? realDay(Number(m[1]), Number(m[2]), Number(m[3])) : undefined;
}
/** An account number as it is compared: capitals, no spaces or signs. */
export function accountOf(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
/** Is the account a file names the one on record? A bank may leave the country and the bank's code off: the end of it decides. */
export function sameAccount(a: string, b: string): boolean {
  const [x, y] = [accountOf(a).replace(/^0+/, ''), accountOf(b).replace(/^0+/, '')];
  if (!x || !y) return false;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short === long || (short.length >= 6 && long.endsWith(short));
}
function lineOf(day: string, amount: number, currency: string | undefined, text: string, who: string | undefined): BankFileLine {
  const w = who ? squeeze(who).slice(0, WHO_MOST) : '';
  return { day, amount: cents(amount), ...(currency ? { currency } : {}), text: squeeze(text).slice(0, TEXT_MOST), ...(w ? { who: w } : {}) };
}
function finished(r: BankFileReading, alsoDays: string[]): BankFileResult {
  const days = [...r.lines.map((l) => l.day), ...alsoDays].sort();
  // A statement of days on which nothing moved is a statement: it says that nothing did.
  if (!r.lines.length && r.closing === undefined) return { refusal: 'no_lines' };
  const { account, currency, ...rest } = r;
  return { reading: { ...rest, ...(account ? { account } : {}), ...(currency ? { currency } : {}), ...(days.length ? { from: days[0], to: days[days.length - 1] } : {}) } };
}
