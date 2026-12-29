import { createHmac, timingSafeEqual } from 'crypto';
import PostalMime = require('postal-mime');
import { isSandbox } from '../runtime/sandbox';

/**
 * 2026-12-29 — AN EMAIL THAT ARRIVES AT A COUNTRY'S ADDRESS (mail.desks.ts), as it is read here. Our provider only sends. What comes in is
 * taken by Cloudflare, which keeps our domain, and handed to this server whole by a small program of ours there (04_platform/mail-in/):
 * the message as its bytes, who it was for and who sent it, signed with a key only the two know.
 *
 * Kept apart from everything that acts on it, so that each part can be read and tested by itself: is it really from that program; who
 * wrote, and was that confirmed; what did they write, without the email they answer to under it; and did a person write it at all.
 */

/** A message larger than this is turned away at the door: what matters is the words, and files are not kept. */
export const INCOMING_MOST_BYTES = 10_000_000;
/** Words kept of one message. What is over is cut off, and it says so. */
export const INCOMING_MOST_WORDS = 6000;
/** A signature is good for this long, either way: the two clocks may differ a little, and a copy sent again later is worth nothing. */
const SIGNED_FOR_MS = 10 * 60_000;
const SANDBOX_KEY = 'sandbox-mail-in';

/** The key the two share. None set: nothing is taken in, except on a laptop, where a stand-in plays the other side (mail-in/send.mjs). */
export function incomingKey(env: NodeJS.ProcessEnv = process.env, sandbox: boolean = isSandbox()): string | undefined {
  return env.MAIL_INCOMING_KEY?.trim() || (sandbox ? SANDBOX_KEY : undefined);
}

/** What stands on the envelope, as the program there says it beside the bytes. */
export interface IncomingEnvelope {
  to: string;
  from: string;
  /** When it signed, in milliseconds. */
  at: string;
  signature: string;
}

export function signIncoming(raw: Buffer, e: Omit<IncomingEnvelope, 'signature'>, key: string): string {
  return createHmac('sha256', key).update(`${e.at}\n${e.to}\n${e.from}\n`, 'utf8').update(raw).digest('hex');
}

export function isOurs(raw: Buffer, e: IncomingEnvelope, key: string, now: number): boolean {
  const at = Number(e.at);
  if (!Number.isFinite(at) || Math.abs(now - at) > SIGNED_FOR_MS || !/^[0-9a-f]{64}$/i.test(e.signature)) return false;
  return timingSafeEqual(Buffer.from(e.signature, 'hex'), Buffer.from(signIncoming(raw, e, key), 'hex'));
}

export interface IncomingMail {
  from: string;
  name?: string;
  subject: string;
  /** What they wrote, without what they answer to. */
  text: string;
  /** There was more than is kept. */
  cut: boolean;
  /** The names of what was attached: the files themselves are not kept. */
  files: string[];
  messageId?: string;
  /** The sender's own domain stands behind it. False: anybody may have written this address as the sender. */
  confirmed: boolean;
  /** A machine wrote it: an automatic answer, a notice that something came back, a newsletter. */
  automatic: boolean;
}

type Headers = ReadonlyArray<{ key: string; value: string }>;

export async function readIncoming(raw: Buffer, envelopeFrom: string): Promise<IncomingMail | undefined> {
  const mail = await PostalMime.parse(raw).catch(() => undefined);
  if (!mail) return undefined;
  const from = (mail.from && 'address' in mail.from ? mail.from.address : undefined)?.trim().toLowerCase() || envelopeFrom.trim().toLowerCase();
  const name = mail.from?.name?.replace(/\s+/g, ' ').trim().slice(0, 80);
  const words = ownWords(mail.text || plainOf(mail.html ?? ''));
  return {
    from,
    ...(name && !name.includes('@') ? { name } : {}),
    subject: (mail.subject ?? '').replace(/\s+/g, ' ').trim().slice(0, 200),
    text: words.slice(0, INCOMING_MOST_WORDS),
    cut: words.length > INCOMING_MOST_WORDS,
    // A picture of a signature is no file somebody sent.
    files: (mail.attachments ?? []).filter((a) => a.disposition !== 'inline' && a.filename).map((a) => String(a.filename).slice(0, 120)).slice(0, 10),
    ...(mail.messageId ? { messageId: mail.messageId.slice(0, 300) } : {}),
    confirmed: isConfirmed(mail.headers, from),
    automatic: isAutomatic(mail.headers, envelopeFrom, from),
  };
}

const headerOf = (headers: Headers, key: string): string => headers.find((h) => h.key === key)?.value.toLowerCase() ?? '';

/**
 * Whether the sender's domain stands behind it, as Cloudflare found when it took the message in: that is the FIRST such line — each server
 * writes its own above what was there, and a sender can put any other in themselves.
 */
export function isConfirmed(headers: Headers, from: string): boolean {
  const found = headerOf(headers, 'authentication-results');
  if (!/^\s*mx\.cloudflare\.net\b/.test(found)) return false;
  if (/\bdmarc=pass\b/.test(found)) return true;
  if (/\bdmarc=fail\b/.test(found)) return false;
  // A domain that asks for nothing of the kind: signed by itself, or sent from a server it names.
  const domain = from.slice(from.lastIndexOf('@') + 1);
  const its = (d: string | undefined) => Boolean(d) && (d === domain || domain.endsWith(`.${d}`) || d!.endsWith(`.${domain}`));
  const signed = /\bdkim=pass\b[^;]*?header\.(?:d|i)=@?([a-z0-9.-]+)/.exec(found)?.[1];
  const sent = /\bspf=pass\b[^;]*?smtp\.mailfrom=(?:[^\s;@]*@)?([a-z0-9.-]+)/.exec(found)?.[1];
  return its(signed) || its(sent);
}

/** A machine's: answering it would start two machines writing to each other. */
export function isAutomatic(headers: Headers, envelopeFrom: string, from: string): boolean {
  const auto = headerOf(headers, 'auto-submitted');
  if (auto && !auto.startsWith('no')) return true;
  if (/^(bulk|junk|list|auto_reply)\b/.test(headerOf(headers, 'precedence'))) return true;
  if (headers.some((h) => ['list-id', 'list-unsubscribe', 'x-autoreply', 'x-autorespond', 'x-failed-recipients'].includes(h.key))) return true;
  // What comes back has an empty sender on its envelope.
  if (!envelopeFrom.includes('@')) return true;
  return /^(mailer-daemon|postmaster|no-?_?\.?reply|do-?not-?reply|bounces?)([+@]|$)/.test(from);
}

/** Lines our own emails begin with, and the ones mail programs put above what is answered to, where they do not mark it with ">". */
const BELOW_IS_THEIRS = [
  /^SEEBUYGET$/,
  /^-{2,}\s*\p{L}[\p{L}\s’']{3,40}\s*-{2,}$/u, // -----Original Message-----, in any language
  /^_{10,}$/,
];
/** Outlook puts four or five lines like "From: …", "Sent: …", "To: …" above it, in the reader's language: a name, a colon, an address. */
const HEADING = /^\*?\p{L}[\p{L}\s]{0,14}\*?\s?[:፦]\s*\S/u;
const ADDRESS = /[^\s<>@]+@[^\s<>@]+\.[a-z]{2,}/i;

/**
 * WHAT THEY WROTE THEMSELVES. A mail program puts the email they answer to under it: whole, and again in every answer after that. It is
 * taken off, so that a conversation reads as one, and nothing of an earlier email is kept twice: below what they wrote, or above it where
 * they write under it. Somebody who answers question by question wrote between the lines: those stay, for without them the answers say
 * nothing.
 */
export function ownWords(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').split('\n').map((l) => l.trimEnd());
  const marked = (i: number) => /^\s*>/.test(lines[i]);
  const blank = (i: number) => !lines[i].trim();
  let end = lines.length;
  for (let i = 0; i < end; i += 1) {
    const line = lines[i].trim();
    const outlook = HEADING.test(line) && ADDRESS.test(line) && [1, 2, 3].filter((n) => i + n < lines.length && HEADING.test(lines[i + n].trim())).length >= 2;
    const restIsTheirs = marked(i) && lines.slice(i).every((_, n) => marked(i + n) || blank(i + n));
    if (!outlook && !restIsTheirs && !BELOW_IS_THEIRS.some((r) => r.test(line))) continue;
    end = i;
    // "On 29 December 2026 at 10:04, Selam wrote:" stands above the marked lines, and some programs break it over two. It is known by its
    // date: a line of their own that happens to end in a colon stays.
    if (restIsTheirs) {
      let above = end - 1;
      while (above >= 0 && blank(above)) above -= 1;
      const dated = (n: number) => n >= 0 && /\p{Nd}/u.test(lines[n].replace(/[^\s<>@]+@[^\s<>@]+/g, ''));
      if (above >= 0 && /[:：፦]$/.test(lines[above].trim())) {
        if (dated(above)) end = above;
        else if (above > 0 && !blank(above - 1) && dated(above - 1)) end = above - 1;
        else if (ADDRESS.test(lines[above])) end = above;
      }
    }
    break;
  }
  const signature = lines.findIndex((l, i) => i < end && i > 0 && /^--\s?$/.test(l));
  const kept = lines.slice(0, signature > 0 ? signature : end);
  const blocks = kept.filter((_, i) => marked(i) && !(i > 0 && marked(i - 1))).length;
  if (blocks !== 1) return tidy(kept);
  const [first, last] = [kept.findIndex((_, i) => marked(i)), kept.length - 1 - [...kept].reverse().findIndex((_, i) => marked(kept.length - 1 - i))];
  // Above it stands at most the line that says who wrote it, and when.
  const above = kept.slice(0, first).filter((l) => l.trim());
  return above.length <= 2 && above.every((_, i) => i < above.length - 1 || /[:：፦]$/.test(above[i].trim())) ? tidy(kept.slice(last + 1)) || tidy(kept) : tidy(kept);
}

const tidy = (lines: string[]): string => lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

/** An email with only a laid-out version, where the parser left no plain one. */
function plainOf(html: string): string {
  return html
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}
