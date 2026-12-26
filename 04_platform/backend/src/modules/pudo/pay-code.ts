import { said, type Said, type Shown } from './notice-words/say';

/**
 * 2026-12-26 — A CARRIER'S OWN PAYMENT CODE (the owner: "Mollie would only work for a number of countries … this requires a country by
 * country solution"). Most countries have a square code a business puts on its counter: the payer's own bank or wallet app reads it and the
 * money goes straight to that business. The carrier gives us that code once; the shop's screen draws it again for the sender to scan.
 *
 * We never pay, hold or see the money, so what is checked here is only that the code can do what it is shown for: it is a payment code, it is
 * whole, it is for this country and this money, and it is the one that can be used again and again — not one made for a single payment.
 * What a wallet writes in its own way (many do) is kept as it is: nobody but that wallet can say what it means.
 */
export interface PayCode {
  code: string;
  /** The name the payer's app will show, where the code carries one: what the sender compares before they pay. */
  payee?: string;
}

/** The longest text the apps' own QR drawing carries (version 15, level M): a longer code could be kept but never shown. */
export const PAY_CODE_MAX_BYTES = 412;

/** What an ordinary square code can hold that is no way to pay a business in its own money. */
const NOT_A_PAYMENT = /^(?:https?:\/\/(?:[\w-]+\.)*seebuyget\.com|sbg:|javascript:|data:|file:|http:|tel:|sms:|smsto:|mailto:|geo:|wifi:|mecard:|begin:|market:|intent:|otpauth:|bitcoin:|ethereum:|litecoin:|lightning:|solana:|tron:|ton:)/i;

/** ISO 4217's numbers, which a bank's code carries instead of the letters. A currency not listed is not checked. */
const CURRENCY_NUMBER: Record<string, string> = {
  AED: '784', AMD: '051', AZN: '944', BDT: '050', BIF: '108', BRL: '986', BWP: '072', CDF: '976', CNY: '156', DJF: '262', EGP: '818', ETB: '230', EUR: '978', GBP: '826', GEL: '981',
  GHS: '936', HKD: '344', IDR: '360', INR: '356', KES: '404', KGS: '417', KHR: '116', KZT: '398', LAK: '418', LKR: '144', MAD: '504', MMK: '104', MWK: '454', MYR: '458', MZN: '943',
  NAD: '516', NGN: '566', NPR: '524', PHP: '608', PKR: '586', RUB: '643', RWF: '646', SAR: '682', SGD: '702', SOS: '706', SSP: '728', THB: '764', TRY: '949', TZS: '834', UGX: '800',
  USD: '840', UZS: '860', VND: '704', XAF: '950', XOF: '952', ZAR: '710', ZMW: '967',
};

/** The bank card schemes' own layout (EMVCo, merchant-presented): two digits of what, two of how long, and the value, over and over. */
function fieldsOf(code: string): Map<string, string> | undefined {
  const out = new Map<string, string>();
  for (let i = 0; i < code.length; ) {
    const id = code.slice(i, i + 2);
    const size = Number(code.slice(i + 2, i + 4));
    const value = code.slice(i + 4, i + 4 + size);
    if (!/^\d\d$/.test(id) || !Number.isInteger(size) || value.length !== size) return undefined;
    out.set(id, value);
    i += 4 + size;
  }
  return out;
}

/** CRC-16/CCITT-FALSE, which closes every such code: one letter wrong and it does not fit. */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (const byte of Buffer.from(text, 'utf8')) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

const clean = (name: string | null | undefined): string | undefined => {
  const n = name?.replace(/\s+/g, ' ').trim().slice(0, 80);
  return n || undefined;
};

/** Reads one code for a carrier of this country and money: kept as it is, or why not, in words its own people can act on. */
export function readPayCode(raw: string, at: { country: string; currency: string; countrySaid: Shown }): PayCode | { refusal: Said } {
  const code = raw.trim();
  if (code.length < 6 || NOT_A_PAYMENT.test(code)) return { refusal: said('refuse.payWay.notAPayment') };
  if (Buffer.byteLength(code, 'utf8') > PAY_CODE_MAX_BYTES) return { refusal: said('refuse.payWay.tooLong') };
  if (/^0002\d\d/.test(code)) return bankCode(code, at);
  if (/^upi:/i.test(code)) return upiCode(code, at);
  if (/^BCD\r?\n/.test(code)) return euroCode(code, at);
  if (/^https:\/\//i.test(code)) {
    // A wallet that prints a web address (its app opens it, or the payer's browser does): whose it is, only that wallet can say.
    return /^https:\/\/[^\s/]+\.[^\s/]+/i.test(code) ? { code } : { refusal: said('refuse.payWay.notAPayment') };
  }
  return { code };
}

function bankCode(code: string, at: { country: string; currency: string; countrySaid: Shown }): PayCode | { refusal: Said } {
  const f = fieldsOf(code);
  if (!f?.has('63') || crc16(code.slice(0, -4)) !== f.get('63')?.toUpperCase()) return { refusal: said('refuse.payWay.notWhole') };
  // "12": made for one payment. "11", or nothing said: the one on the counter.
  if (f.get('01') === '12' || Number(f.get('54') ?? 0) > 0) return { refusal: said('refuse.payWay.onePayment') };
  const country = f.get('58')?.toUpperCase();
  if (country && country !== at.country.toUpperCase()) return { refusal: said('refuse.payWay.otherCountry', { country: at.countrySaid }) };
  const number = CURRENCY_NUMBER[at.currency];
  if (number && f.get('53') && f.get('53') !== number) return { refusal: said('refuse.payWay.otherMoney', { currency: at.currency }) };
  const payee = clean(f.get('59'));
  return { code, ...(payee ? { payee } : {}) };
}

/** The euro banks' transfer code (EPC069-12), a line each: who is paid (6), their account (7) and, for one price only, how much (8). */
function euroCode(code: string, at: { currency: string }): PayCode | { refusal: Said } {
  const line = code.split(/\r?\n/);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{8,30}$/i.test((line[6] ?? '').replace(/\s/g, ''))) return { refusal: said('refuse.payWay.notWhole') };
  if (at.currency !== 'EUR') return { refusal: said('refuse.payWay.otherMoney', { currency: at.currency }) };
  if (Number((line[7] ?? '').replace(/^EUR/i, '')) > 0) return { refusal: said('refuse.payWay.onePayment') };
  const payee = clean(line[5]);
  return { code, ...(payee ? { payee } : {}) };
}

/** India's own link (NPCI): who is paid (pa), under which name (pn), and — for one payment only — how much (am). */
function upiCode(code: string, at: { currency: string }): PayCode | { refusal: Said } {
  const q = new URLSearchParams(code.slice(code.indexOf('?') + 1));
  if (!code.includes('?') || !/^[^@\s]+@[^@\s]+$/.test(q.get('pa') ?? '')) return { refusal: said('refuse.payWay.notWhole') };
  if (at.currency !== (q.get('cu')?.toUpperCase() || 'INR')) return { refusal: said('refuse.payWay.otherMoney', { currency: at.currency }) };
  if (Number(q.get('am') ?? 0) > 0) return { refusal: said('refuse.payWay.onePayment') };
  const payee = clean(q.get('pn'));
  return { code, ...(payee ? { payee } : {}) };
}
