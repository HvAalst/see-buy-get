import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { COUNTRY_CATALOGUE, catalogueEntry } from '../countries/catalogue';
import { PresenceService } from '../presence/presence.service';
import { isSandbox } from '../runtime/sandbox';
import { said, type Said } from '../../modules/pudo/notice-words/say';
import { CodeRouteService } from './code-route.service';
import type { AppRouteId, CodeWay } from './code-routes.types';
import { OutboxSmsSender } from './outbox-sms.sender';
import { SMS_SENDER, SmsConnection, SmsLast, SmsSendError, SmsSender } from './sms.types';
import { twilioConfig } from './twilio';

type Env = Record<string, string | undefined>;

/** Every dial code there is, the longest first: `+1242` is asked before `+1`. */
const DIAL_CODES = [...new Set(COUNTRY_CATALOGUE.map((c) => c.dialCode))].sort((a, b) => b.length - a.length);

/**
 * IS THIS NUMBER IN ONE OF THESE COUNTRIES — judged by the LONGEST dial code in the catalogue it starts with, so a
 * number in the Bahamas (+1242) is not let through because the United States (+1) is on. Countries that share one
 * dial code and nothing longer (the US and Canada, Russia and Kazakhstan) cannot be told apart by it: one of them
 * being on lets the other's numbers through. `phone` is E.164; `on` is dial codes.
 */
export function smsMayGoTo(phone: string, on: string[], all: string[] = DIAL_CODES): boolean {
  const dial = all.find((d) => phone.startsWith(d));
  return Boolean(dial) && on.includes(dial as string);
}

/**
 * The one-time code as a text. One segment — under 160 characters, all of them in the plain SMS alphabet — with the
 * code first, so that it shows in the notification. Where the site's address is known it ends with the line a
 * phone's browser needs before it offers the code to OUR page and no other: `@host #code` (`readSmsOtp` in the apps).
 */
export function codeText(code: string, minutes: number, env: Env = process.env): string {
  let host = '';
  try {
    host = env.SBG_PUBLIC_URL ? new URL(env.SBG_PUBLIC_URL).host : '';
  } catch {
    host = '';
  }
  const line = `${code} is your SeeBuyGet code. It works for ${minutes} minutes. Nobody from SeeBuyGet will ask you for it.`;
  return host ? `${line}\n\n@${host} #${code}` : line;
}

/**
 * The one text that is not a code (the user, 2026-10-18): to the OLD payout number, when a payee's payout number is
 * changed. The old number is the one person who can tell a change they made from somebody who took their account, so
 * it is told — in fixed words, one segment, with nothing anybody typed in it.
 */
export function payoutNumberChangedText(newMasked: string): string {
  return `SeeBuyGet: your payout number was changed to ${newMasked}. Payouts pause for 24 hours. Not you? Sign in and change it back.`;
}

/**
 * 2026-12-09 — A FLEET'S SIGN-IN CODE, replaced by SeeBuyGet staff before anybody of the fleet ever signed in (the coordinator's
 * gap 1). A text carries only a code (the owner's rule): the code first, fixed words, nothing anybody typed — no reason, no name.
 */
export function fleetCodeText(code: string): string {
  return `${code} is your new SeeBuyGet fleet sign-in code. Nobody from SeeBuyGet will ask you for it.`;
}

/**
 * TEXT MESSAGES, AND WHAT THE SENDER THIS SERVER STARTED WITH DOES WITH THEM.
 *
 * `sendCode` resolves only when the provider took the text. The door that asked (`auth/phone/request`) tells the
 * person it could not be sent rather than leave them waiting for a text that is not coming. A count is kept for the
 * console's Connections screen, and a failure is logged by its kind — never the number, never the code.
 *
 * WHICH COUNTRIES A CODE IS TEXTED TO IS NOT A SETTING OF ITS OWN (the user, 2026-10-11: "switching on a country
 * would also mean to switch on the sms geo permission"). It is the countries that are switched on — every one whose
 * standing is above "observed" — read from the same register every other screen asks, at the moment a code is
 * asked for. Switching a country on is what lets its numbers be texted; lowering it to observed stops them. There
 * is no list to keep beside it and forget.
 *
 * It matters because a door that texts any number in the world is paid for by us: codes asked for to numbers that
 * earn their owner money per text received is an old fraud, and "send me a code" is the button it presses.
 *
 * THE PROVIDER KEEPS A LIST OF ITS OWN, and that one cannot follow ours: Twilio's SMS Geo Permissions are changed
 * in its console and "can not be changed programmatically via the API for security reasons" (its documentation,
 * read 2026-10-11). So a country switched on here and not there is refused by Twilio with 21408, which the
 * Connections screen says in those words; and the console says so at the moment a country is switched on.
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  /** Since this server started: kept in memory, and a restart forgets it. */
  private written = 0;
  private failed = 0;
  private fenced = 0;
  private last?: SmsLast;
  /** When each text of the last day was handed over, oldest first: what the overall caps count. In memory, like the rest. */
  private sentAt: number[] = [];
  /** Codes held back by a cap since this server started, and the pause now on, if one is. */
  private held = 0;
  private paused?: { since: string; by: 'hour' | 'day' };
  /** Said once when a cap draws near, until texting falls back below it. */
  private warned = false;

  constructor(
    @Inject(SMS_SENDER) private readonly sender: SmsSender,
    // Optional so that what builds this by hand keeps compiling: with no register of countries to ask, nothing is fenced.
    @Optional() private readonly presence?: PresenceService,
    // 2026-11-16 — the routes a code may go by, in the order staff set per country (the plan, D1). Optional for the specs.
    @Optional() private readonly routes?: CodeRouteService,
  ) {
    this.routes?.useGate((now) => this.allow(now));
    if (isSandbox() || this.sends()) return;
    // Said at start-up, not found out by the first person who cannot sign up.
    const why = twilioConfig().problem;
    this.logger.warn(
      `No text leaves this server${why ? ` (Twilio: ${why})` : ''}, and off a sandbox a code has no other way to a phone: nobody can sign up, confirm a new phone or replace a PIN. ` +
        'Set TWILIO_ACCOUNT_SID, a credential (TWILIO_API_KEY_SID + TWILIO_API_KEY_SECRET, or TWILIO_AUTH_TOKEN) and a sender (TWILIO_MESSAGING_SERVICE_SID or TWILIO_FROM).',
    );
  }

  /** The outbox keeps; anything in its place sends. Read off the sender, never off a setting. */
  sends(): boolean {
    return Boolean(this.routes?.anyReady()) || !(this.sender instanceof OutboxSmsSender);
  }

  /** One text: by the routes where one is set up (CodeRouteService), else by the sender this server started with. */
  private async text(to: string, body: string, now: number, code?: { code: string; minutes: number; via?: CodeWay }): Promise<CodeWay> {
    if (this.routes?.anyReady()) {
      const used = await this.routes.send(to, body, now, code ?? {});
      return used === 'whatsapp' || used === 'telegram' ? used : 'sms';
    }
    await this.sender.send({ to, body });
    return 'sms';
  }

  /** 2026-11-16 — the apps a person with this number may choose for a code: offered in its country and set up. */
  waysFor(phone: string): AppRouteId[] {
    // Only the apps that carry a code: a new phone's or a payout number's code cannot be confirmed by Truecaller instead.
    return (this.routes?.ways(phone) ?? []).filter((w): w is AppRouteId => w === 'whatsapp' || w === 'telegram');
  }

  /** 2026-11-16 — a code that was texted was typed in: its route got it there, and goes first for that number next time. */
  codeEntered(phone: string, now: number = Date.now()): void {
    this.routes?.entered(phone, now);
  }

  /** The countries that are switched on, as the catalogue has them. Read each time: a country may have changed a minute ago. */
  private switchedOn(): Array<{ code: string; dialCode: string }> {
    return (this.presence?.list() ?? [])
      .filter((p) => p.level !== 'observed')
      .map((p) => catalogueEntry(p.jurisdiction))
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
      .map((c) => ({ code: c.code, dialCode: c.dialCode }));
  }

  /** May a code be texted to this number: is its country switched on? Counted when not, for the console. `phone` is E.164. */
  mayGoTo(phone: string): boolean {
    if (!this.presence) return true;
    const on = this.switchedOn().map((c) => c.dialCode);
    if (smsMayGoTo(phone, on)) return true;
    this.fenced += 1;
    return false;
  }

  /** The caps this server keeps: GLOS_SMS_PER_HOUR and GLOS_SMS_PER_DAY, or 100 and 500. */
  caps(env: NodeJS.ProcessEnv = process.env): { perHour: number; perDay: number } {
    const read = (value: string | undefined, fallback: number) => {
      const n = Number(value?.trim());
      return Number.isInteger(n) && n > 0 ? n : fallback;
    };
    return { perHour: read(env.GLOS_SMS_PER_HOUR, SMS_PER_HOUR), perDay: read(env.GLOS_SMS_PER_DAY, SMS_PER_DAY) };
  }

  /** Texts handed over in the last hour and the last day. Forgets anything older than a day as it counts. */
  private counted(now: number): { lastHour: number; lastDay: number } {
    this.sentAt = this.sentAt.filter((t) => t > now - DAY_MS);
    return { lastHour: this.sentAt.filter((t) => t > now - HOUR_MS).length, lastDay: this.sentAt.length };
  }

  /**
   * MAY ANOTHER TEXT LEAVE? Asked before each one, where it costs money: the outbox costs nothing and is not counted.
   * At a cap it throws `paused` — the door gives the person their try back and says codes are paused for a while —
   * and the first refusal of a pause is logged as the alarm it is. Below the cap again, texting resumes by itself.
   */
  private allow(now: number): void {
    if (!this.sends()) return;
    const { perHour, perDay } = this.caps();
    const { lastHour, lastDay } = this.counted(now);
    const by = lastHour >= perHour ? 'hour' : lastDay >= perDay ? 'day' : undefined;
    if (by) {
      this.held += 1;
      if (!this.paused) {
        this.paused = { since: new Date(now).toISOString(), by };
        this.logger.error(
          `Texting is PAUSED: ${lastHour} texts in the last hour and ${lastDay} in the last day reached the cap of ${perHour} an hour and ${perDay} a day. ` +
            'If this is real growth, raise GLOS_SMS_PER_HOUR or GLOS_SMS_PER_DAY and restart; if it is not, somebody may be asking for codes to run up the bill.',
        );
      }
      this.last = { at: new Date(now).toISOString(), ok: false, failed: 'paused' };
      throw new SmsSendError('paused', `the cap of ${by === 'hour' ? `${perHour} texts an hour` : `${perDay} texts a day`} was reached`);
    }
    if (this.paused) {
      this.logger.warn(`Texting resumed: ${lastHour} texts in the last hour, ${lastDay} in the last day — below the cap again.`);
      this.paused = undefined;
    }
    const near = lastHour >= perHour * 0.8 || lastDay >= perDay * 0.8;
    if (near && !this.warned) {
      this.warned = true;
      this.logger.warn(`Texting is near its cap: ${lastHour} of ${perHour} in the last hour, ${lastDay} of ${perDay} in the last day.`);
    } else if (!near) this.warned = false;
    this.sentAt.push(now);
  }

  /** The code, texted. Throws an `SmsSendError` when it was not taken. `phone` is E.164. */
  /** `via` (2026-11-16): the way the person chose — by text, or an app offered in their country (the plan, D2 and D3). */
  async sendCode(phone: string, code: string, minutes: number, now = Date.now(), via?: CodeWay): Promise<CodeWay> {
    this.allow(now);
    this.written += 1;
    try {
      const used = await this.text(phone, codeText(code, minutes), now, { code, minutes, ...(via ? { via } : {}) });
      this.last = { at: new Date().toISOString(), ok: true };
      return used;
    } catch (err) {
      // Whose it is to put right, where the sender said; a fault of nobody's naming otherwise — and none of its words.
      const why = err instanceof SmsSendError ? err : new SmsSendError('failed', 'the SMS provider answered with a fault');
      this.failed += 1;
      this.last = { at: new Date().toISOString(), ok: false, failed: why.kind, ...(why.code ? { code: why.code } : {}) };
      this.logger.error(`A code could not be texted: ${why.message}`);
      throw why;
    }
  }

  /**
   * 2026-12-09 — a fleet's new sign-in code, to the verified phone of its first manager (gap 1). Throws an `SmsSendError` when it was
   * not taken; the caller then emails it instead. Only to a country that is switched on: the caller asks `mayGoTo` first.
   */
  async sendFleetCode(phone: string, code: string, now = Date.now()): Promise<void> {
    this.allow(now);
    this.written += 1;
    try {
      await this.text(phone, fleetCodeText(code), now);
      this.last = { at: new Date().toISOString(), ok: true };
    } catch (err) {
      const why = err instanceof SmsSendError ? err : new SmsSendError('failed', 'the SMS provider answered with a fault');
      this.failed += 1;
      this.last = { at: new Date().toISOString(), ok: false, failed: why.kind, ...(why.code ? { code: why.code } : {}) };
      this.logger.error(`A fleet code could not be texted: ${why.message}`);
      throw why;
    }
  }

  /** Tell the old payout number it was replaced. Throws an `SmsSendError` when it was not taken. `phone` is E.164. */
  async sendPayoutNumberChanged(phone: string, newMasked: string, now = Date.now()): Promise<void> {
    this.allow(now);
    this.written += 1;
    try {
      await this.text(phone, payoutNumberChangedText(newMasked), now);
      this.last = { at: new Date().toISOString(), ok: true };
    } catch (err) {
      const why = err instanceof SmsSendError ? err : new SmsSendError('failed', 'the SMS provider answered with a fault');
      this.failed += 1;
      this.last = { at: new Date().toISOString(), ok: false, failed: why.kind, ...(why.code ? { code: why.code } : {}) };
      this.logger.error(`A payout-number notice could not be texted: ${why.message}`);
      throw why;
    }
  }

  /** Where a text goes, for staff: the same reading of the environment that chose the sender when the server started. */
  connection(now = Date.now()): SmsConnection {
    const given = twilioConfig();
    return {
      sends: this.sends(),
      accountSet: given.accountSet,
      ...(given.credential ? { credential: given.credential } : {}),
      ...(given.sender ? { sender: given.sender } : {}),
      ...(given.problem ? { problem: given.problem } : {}),
      standIn: given.standIn,
      countries: this.switchedOn()
        .map((c) => `${c.code} ${c.dialCode}`)
        .sort(),
      written: this.written,
      failed: this.failed,
      fenced: this.fenced,
      ...(this.last ? { last: { ...this.last } } : {}),
      cap: { ...this.caps(), ...this.counted(now), held: this.held, ...(this.paused ? { pausedSince: this.paused.since, pausedBy: this.paused.by } : {}) },
    };
  }
}

/** What the person who asked is told while texting is paused at a cap: not their fault, and not a minute's wait. */
export const CODES_PAUSED = 'So many codes were asked for in the last while that texting them is paused. Try again later.';

/** The words for a code that could not be texted: the pause's own when it was the cap, else the door's. */
export function notSentWords(err: unknown, otherwise: string): string {
  return err instanceof SmsSendError && err.kind === 'paused' ? CODES_PAUSED : otherwise;
}

/** The same, as a phrase: said in the language the app asks in. */
export function notSentSaid(err: unknown, otherwise: Said): Said {
  return err instanceof SmsSendError && err.kind === 'paused' ? said('refuse.check.codesPaused') : otherwise;
}

/** The overall caps when the server is not told others: enough for a pilot's sign-ups, and a ceiling on a bill run up. */
export const SMS_PER_HOUR = 100;
export const SMS_PER_DAY = 500;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
