import { reviewCodeOn } from '../../foundation/runtime/review-code';
import { isSandbox } from '../../foundation/runtime/sandbox';
import { standInCode } from '../../foundation/runtime/standin-code';
import type { CodeWay } from '../../foundation/sms/code-routes.types';
import { SmsService, notSentSaid } from '../../foundation/sms/sms.service';
import { SmsSendError } from '../../foundation/sms/sms.types';
import type { PresenceService } from '../../foundation/presence/presence.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { OTP_TTL_MINUTES, type OtpService } from './otp.service';
import type { PersonService } from './person.service';

/** What asking for a code answers. `code`: shown in a sandbox, and the review code where nothing can be texted. */
export interface PhoneCodeSent {
  sent: boolean;
  code?: string;
  review?: true;
  via?: CodeWay;
}

/**
 * A CODE TO A PHONE, sent (2026-12-30, out of `auth/phone/request`): the door a person types their own number at, and the one behind a
 * driver's invitation (driver-invite.controller.ts), where the number is the one their fleet registered. One set of rules for both.
 */
export async function sendPhoneCode(by: { otp: OtpService; presence: PresenceService; persons: PersonService; sms?: SmsService }, dto: { phone: string; via?: CodeWay }): Promise<PhoneCodeSent> {
  const { otp, presence, persons, sms } = by;
  const to = otp.phoneFor(dto.phone);
  // 2026-11-13 — TEST MODE: a number of a country being tested, not on its list, is sent no code — not even a stand-in.
  const testing = presence.testingWithout(to);
  if (testing) presence.requireTester(testing, to, said('refuse.presence.what.signingInWithACode'));
  // 2026-12-20 — A TESTER'S CODE MADE IN THE CONSOLE (foundation/presence/tester-code.ts): staff sent it to the tester themselves,
  // so nothing is texted and the answer is the one a delivered text gives. A code made before the number had its account is done
  // with once the account is there; one made for the account (2026-12-23) confirms this phone or browser, and no more.
  const testerCode = presence.testerCodeFor(to);
  if (testerCode) {
    if (!testerCode.forAccount && persons.findByPhone(to)) presence.dropTesterCode(to);
    else {
      otp.request(dto.phone, { tester: testerCode });
      return { sent: true };
    }
  }
  const texts = sms?.sends() ?? false;
  // THE OWNER'S STAND-IN CODE: a number named on the server takes its own code while no text can leave — as if Twilio had
  // delivered it. Nothing is sent, nothing shown: the answer is the one a delivered text gives.
  const standIn = standInCode(to, texts);
  if (standIn) {
    otp.request(dto.phone, { standIn });
    return { sent: true };
  }
  if (!texts && !isSandbox()) {
    // 2026-12-23 — trying again later was the advice, and no text was coming: the ways on that work today are said instead, the
    // same to every number, so nothing here says who has an account.
    if (!reviewCodeOn()) throw refused('SMS_NOT_SENT', said('refuse.controller.codesNotTexted'), { reason: 'no_texts' });
    /*
     * THE REVIEW CODE (foundation/runtime/review-code.ts): nothing can be texted, so a number nobody holds is confirmed
     * with 000000, shown on the screen that asked. A number that already has an account gets none: a code to a number
     * is how its person signs in, and a code everybody knows would sign anybody in as them.
     */
    if (persons.findByPhone(to)) throw refused('SMS_NOT_SENT', said('refuse.controller.reviewCodeHeld'));
    const issued = otp.request(dto.phone, { review: true });
    return { sent: false, review: true, code: issued.code };
  }
  if (texts && !sms?.mayGoTo(to)) throw refused('PHONE_NOT_SERVED', said('refuse.controller.weCannotSendACodeTo'), { field: 'phone' });
  const issued = otp.request(dto.phone);
  // 2026-11-16 — the way it went, said back: a code that went by an app the person chose before is looked for there.
  let via: CodeWay = 'sms';
  try {
    // In a sandbox with nothing wired in this is the outbox, which keeps it: the same steps run either way.
    // 2026-11-16 — by the way the person chose, where it is offered in their country; by text otherwise (the plan, D2 and D3).
    via = (await sms?.sendCode(to, issued.code, OTP_TTL_MINUTES, Date.now(), dto.via)) ?? 'sms';
  } catch (err) {
    otp.notSent(dto.phone);
    // The one failure that is the person's: the provider cannot text that number. Everything else is ours.
    if (err instanceof SmsSendError && err.kind === 'rejected') throw refused('PHONE_INVALID', said('refuse.controller.weCannotSendATextTo'), { field: 'phone' });
    throw refused('SMS_NOT_SENT', notSentSaid(err, said('refuse.check.codeNotSent')), err instanceof SmsSendError && err.kind === 'paused' ? { reason: 'paused' } : undefined);
  }
  return isSandbox() ? { ...issued, via } : { sent: issued.sent, via };
}
