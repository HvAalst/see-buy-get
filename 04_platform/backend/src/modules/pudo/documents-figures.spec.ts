import { LOOK_SECONDS } from '../../foundation/auth/looking-along';
import { COPY_DAYS } from '../../foundation/backup/backup-settings';
import { DOCUMENT_SEEDS } from '../../foundation/documents/documents.seed';
import { INACTIVE_MONTHS } from './account-closing.service';
import { ASK_KEPT_DAYS } from './ask.service';
import { BEGUN_KEEP_MS } from './begun-form.service';
import { DEFAULT_RETURN_WINDOW_DAYS, RETURN_ANSWER_DAYS } from './buyer-return.service';
import { LEGAL_ADDRESS_KEPT_DAYS, LEGAL_SESSION_DAYS } from './legal.types';
import { CARRIER_INVITE_KEPT_ENDED_DAYS, CARRIER_INVITE_KEPT_USED_DAYS } from './carrier-invite.service';
import { CARRIER_STOP_AFTER_DAYS } from './carrier-settle.service';
import { PHONE_KEPT_MS } from './counter-pay.service';
import { PAY_WAY_PAUSE_MS } from './carrier.types';
import { CARRIER_SALES_DEFAULT } from './country-checklist';
import { FREIGHT_CLAIM_WINDOW_DAYS } from './dispatch.service';
import { REFUSAL_DECIDE_H } from './dispatch.types';
import { BADGE_HISTORY_KEEP } from './driver.service';
import { DROP_OFF_HOLD_H } from './drop-off-hold.service';
import { RETENTION_DAYS } from './media.types';
import { HOLD_DECIDE_HOURS, HOLD_HELP_PATH, HOLD_HOURS } from './pay-hold.types';
import { PAYOUT_NUMBER_HOLD_MS } from './payout-number.types';
import { COMPUTER_ONCE_MS } from './person-devices';
import { LINES_KEPT_MONTHS } from './partner-bank.service';
import { SUPPORT_CLOSES_AFTER_DAYS, SUPPORT_KEPT_DAYS } from './support.service';
import { MAX_PIN_ATTEMPTS, NUMBER_UNDO_MS, OLD_NUMBER_KEPT_MS } from './person.service';
import {
  CLOSURE_KEPT_DAYS,
  CLOSURE_MAX_DAYS,
  CLOSURE_NOTICE_DAYS,
  CLOSURE_YEAR_DAYS,
  EXTENSION_H,
  FREE_EXTENSIONS,
  HOLDING_FEE_MAX_DAYS,
  MIN_DAY_HOURS,
  MIN_OPEN_DAYS,
  NOT_SEEN_H,
  NO_ANSWER_AFTER_DAYS,
  RETURN_OFFER_TTL_H,
  TRADE_CREDIT_PARCELS,
  UNCOLLECTED_H,
  UNCOLLECTED_REMINDER_H,
  UNPAID_SHOWN_AFTER_D,
} from './pudo.config';
import { ANSWER_DAYS, KEEP_MONTHS, OBJECTION_DAYS, PAUSE_DAYS } from './rating-review.types';
import { MIN_PUBLIC_RATINGS, RATING_FLOOR } from './rating.service';
import { BUYER_MISSED_DAYS, BUYER_MISSED_MOST, BUYER_OPEN_MOST, BUYER_PAUSE_DAYS, FOR_SALE_NEAR_KM, SALE_HAND_IN_DAYS, SALE_KEPT_DAYS, SALE_OPEN_AT_FIRST, SALE_PRINT_DAYS, SALE_PROVEN_AFTER, SALE_SESSION_DAYS, SALE_STAFF_MIN } from './sale.types';
import { SHIFT_KEPT_MONTHS } from './shift-keeping.service';
import { LICENCE_GRACE_DAYS } from './shop-licence';
import { RO_REACH_KM } from './telemetry.types';
import { HAND_KEEP_MONTHS } from './hand-credit.types';
import { MOVE_KEEP_MONTHS } from './account-move.types';
import { OWN_LOOK_DAYS } from './own-receipt.types';
import { JOIN_KEEP_MONTHS } from './join-desk.types';
import { ANSWER_WITHIN, LOOK_AGAIN_MOST, STOP_KEEP_MONTHS } from './stop-desk.types';
import { STORE_SELLING } from './training-content/store-selling.def';
import { USE_KEPT_DAYS } from './use-days.types';

/**
 * 2026-12-28 — THE FIGURES IN THE TERMS AND IN "YOUR DATA" ARE THE SYSTEM'S. People agree to these texts, and the live ones had gone two
 * months without a look: a figure changed in the code and not in the text is a promise broken without anybody noticing. Each sentence below
 * is written with the figure as the code holds it; change one and this fails until the text says the new one — and, on the live site, until
 * staff publish it.
 */
describe('the figures in the terms of use and in "Your data"', () => {
  const HOUR = 3_600_000;
  const DAY = 24 * HOUR;
  const terms = DOCUMENT_SEEDS.terms.body;
  const privacy = DOCUMENT_SEEDS.privacy.body;

  it('the terms: a parcel that waits, and one nobody collects', () => {
    expect(terms).toContain(`waits at the shop for ${UNCOLLECTED_H / 24} days at no charge`);
    expect(UNCOLLECTED_H - UNCOLLECTED_REMINDER_H).toBe(24); // "the day before those days end"
    expect(terms).toContain(`for ${HOLDING_FEE_MAX_DAYS} days at most, and never more than the delivery`);
    expect(terms).toContain(`can ask for ${EXTENSION_H / 24} more days in the app: the first time at no charge`);
    expect(FREE_EXTENSIONS).toBe(1);
    expect(terms).toContain(`gives no answer for ${NO_ANSWER_AFTER_DAYS} days after its free days`);
    expect(terms).toContain(`offered back to its sender, for ${RETURN_OFFER_TTL_H / 24} days`);
    expect(terms).toContain(`nobody has seen for ${NOT_SEEN_H / 24} days can be declared lost`);
  });

  it('the terms: booking, refusing, returning', () => {
    expect(terms).toContain(`holds a place at the shop for ${DROP_OFF_HOLD_H} hours`);
    expect(terms).toContain(`the sender says within ${REFUSAL_DECIDE_H} hours`);
    expect(terms).toContain(`for ${DEFAULT_RETURN_WINDOW_DAYS} days after collecting it`);
    expect(terms).toContain(`The store answers within ${RETURN_ANSWER_DAYS} days`);
  });

  it('an order link in a chat: the terms, "Your data" and Cookies', () => {
    expect(terms).toContain(`has not said so ${SALE_STAFF_MIN} minutes after the buyer said they paid`);
    expect(terms).toContain(`not handed in within ${SALE_HAND_IN_DAYS} days ends by itself`);
    expect(privacy).toContain(`taken off the order ${SALE_KEPT_DAYS} days after it ended`);
    expect(privacy).toContain(`deleted ${SALE_KEPT_DAYS} days after the link and its last order have ended`);
    expect(privacy).toContain(`no open link or order for ${SALE_KEPT_DAYS} days`);
    expect(privacy).toContain(`you hand in within ${FOR_SALE_NEAR_KM} kilometres of them, and not where`);
    // 2026-12-31 — a buyer who does not come, and what is looked at before it stands on our own page.
    expect(terms).toContain(`can have ${BUYER_OPEN_MOST} orders open at the same time`);
    expect(terms).toContain(`does not come for ${BUYER_MISSED_MOST} parcels within ${BUYER_MISSED_DAYS} days cannot order with that number for ${BUYER_PAUSE_DAYS} days`);
    expect(terms).toContain(`Until ${SALE_PROVEN_AFTER} sales of a seller went well`);
    expect(privacy).toContain(`with ${BUYER_MISSED_MOST} of them within ${BUYER_MISSED_DAYS} days your number takes no orders for ${BUYER_PAUSE_DAYS} days`);
    expect(privacy).toContain(`until ${SALE_PROVEN_AFTER} of your sales went well`);
    expect(privacy).toContain(`It is deleted ${SALE_KEPT_DAYS} days after the decision`);
    expect(PAY_WAY_PAUSE_MS).toBe(86_400_000);
    expect(privacy).toContain('for one day after a change the one before it');
    expect(SALE_PRINT_DAYS).toBe(2 * 365);
    expect(privacy).toContain('for two years a coded fingerprint of where your buyers paid you');
    expect(DOCUMENT_SEEDS.cookies.body).toContain(`how the order stood when the page last read it, for ${SALE_SESSION_DAYS} days`);
  });

  it('the lesson about an order link, in every language: how long, how many at first, and after how many no longer', () => {
    for (const [lang, w] of Object.entries(STORE_SELLING.words)) {
      const says = (text: string, n: number) => expect(`${lang} ${n}: ${new RegExp(`(^|\\D)${n}(\\D|$)`).test(text)}`).toBe(`${lang} ${n}: true`);
      says(w.questions.days!.why, SALE_HAND_IN_DAYS);
      says(w.pages.handin!.body, SALE_HAND_IN_DAYS);
      says(w.questions.five!.ask, SALE_OPEN_AT_FIRST);
      says(w.questions.five!.why, SALE_PROVEN_AFTER);
    }
  });

  it('the terms: money', () => {
    expect(terms).toContain(`For ${PAYOUT_NUMBER_HOLD_MS / HOUR} hours after a payout number`);
    expect(terms).toContain(`credit for about ${TRADE_CREDIT_PARCELS} parcels`);
    expect(terms).toContain(`the driver is paid ${HOLD_HOURS} hours after delivery`);
    expect(terms).toContain(`confirmed it within ${HOLD_DECIDE_HOURS} hours`);
    expect(terms).toContain(`](${HOLD_HELP_PATH})`);
    expect(terms).toContain(`within ${FREIGHT_CLAIM_WINDOW_DAYS} days after delivery`);
    expect(terms).toContain(`After ${UNPAID_SHOWN_AFTER_D} days, drivers looking at the next loads`);
    expect(terms).toContain(`pays them within ${CARRIER_SALES_DEFAULT.payDays} days after the week ends`);
    expect(terms).toContain(`A carrier that is ${CARRIER_STOP_AFTER_DAYS} days late`);
  });

  it('the terms: a shop, and a driver', () => {
    expect(terms).toContain(`open on at least ${MIN_OPEN_DAYS} days a week, at least ${MIN_DAY_HOURS} hours on each`);
    expect(terms).toContain(`up to ${CLOSURE_MAX_DAYS} days in a row and ${CLOSURE_YEAR_DAYS} days in a calendar year, and says so ${CLOSURE_NOTICE_DAYS} days before`);
    expect(terms).toContain(`For a shop’s licence it stops ${LICENCE_GRACE_DAYS} days later`);
    expect([RATING_FLOOR, MIN_PUBLIC_RATINGS]).toEqual([2.5, 3]);
    for (const text of [terms, privacy]) expect(text).toMatch(/below 2\.5 out of 5, from three ratings on/);
    expect(terms).toContain(`The driver has ${ANSWER_DAYS} days to say something first`);
    expect(PAUSE_DAYS).toEqual([7, 14, 28]);
    for (const text of [terms, privacy]) expect(text).toContain('one, two or four weeks');
    expect(terms).toContain(`takes longer than ${OBJECTION_DAYS} days, the pause ends`);
    // 2027-01-01 — a stop: its day to look again, and who looks at an answer by when.
    expect(terms).toContain(`has a day, at most ${LOOK_AGAIN_MOST} days ahead, on which SeeBuyGet staff look at it again`);
    expect(terms).toContain(`than whoever stopped you looks at your answer within ${ANSWER_WITHIN} days`);
  });

  it('"Your data": how long things are kept', () => {
    // 2026-12-29 — our staff looking along in a partner's app.
    expect(LOOK_SECONDS).toBe(60 * 60);
    expect(privacy).toContain('only to read and for an hour at a time');
    // 2026-12-29 — the lines of a partner's account for our money.
    expect(privacy).toContain(`**The lines of a partner’s bank account.** ${LINES_KEPT_MONTHS} months after the day of the line.`);
    // 2026-12-29 — the nightly copy in a second place.
    expect(privacy).toContain(`the locked copies of the nights before, which are deleted ${COPY_DAYS} days after they were made`);
    expect([RETENTION_DAYS['shipment-proof'], RETENTION_DAYS['dispute-evidence'], RETENTION_DAYS['identity-check']]).toEqual([90, 180, 30]);
    expect([RETENTION_DAYS['vehicle-record'], RETENTION_DAYS['vehicle-asset'], RETENTION_DAYS['road-report'], RETENTION_DAYS['field-evidence'], RETENTION_DAYS['account-doc']]).toEqual([180, 30, 180, 90, 30]);
    expect(privacy).toContain('90 days after the parcel’s journey ended or the load was delivered');
    expect(privacy).toContain('kept until 180 days after the report');
    expect(privacy).toContain(`**A message to SeeBuyGet.** ${SUPPORT_KEPT_DAYS} days after it is closed, with its email address. One that was answered closes by itself after ${SUPPORT_CLOSES_AFTER_DAYS} days`);
    expect(privacy).toContain('face-and-ID check are deleted 30 days after the decision');
    expect(privacy).toContain('deleted 180 days after the vehicle is retired, its papers 30 days after');
    expect(privacy).toContain(`A shift is deleted ${SHIFT_KEPT_MONTHS} months after it ended`);
    expect(privacy).toContain(`kept for ${KEEP_MONTHS} months after it is over`);
    expect(privacy).toContain(`**When staff stopped a shop, a sort hub, a driver or a fleet.** ${STOP_KEEP_MONTHS} months after the stop is over; photos sent with an answer ${RETENTION_DAYS['dispute-evidence']} days after it.`);
    expect(privacy).toContain(`**When somebody was let in though their papers were not as told.** What it was, why, and who decided: ${JOIN_KEEP_MONTHS} months.`);
    expect(privacy).toContain(`**When somebody asked staff to move your account to another number.** How they were checked, and who decided: ${MOVE_KEEP_MONTHS} months after the request is over`);
    expect(privacy).toContain(`**When staff found out whose a payment was.** What they wrote down about how they knew: ${HAND_KEEP_MONTHS} months.`);
    expect(privacy).toContain(`**The number on your receipt, typed in the Shop app or the Store app, and a picture sent with it.** ${OWN_LOOK_DAYS} days at most, while SeeBuyGet looks for that payment.`);
    expect(privacy).toContain(`within ${RO_REACH_KM} kilometres of it are all kept`);
    expect(privacy).toContain(`A closure is deleted ${CLOSURE_KEPT_DAYS} days after it ended`);
    expect(privacy).toContain(`is kept by SeeBuyGet for ${BEGUN_KEEP_MS / DAY} days after it was last changed`);
    expect(privacy).toContain(`deleted ${LEGAL_ADDRESS_KEPT_DAYS} days after the link has ended`);
    expect(DOCUMENT_SEEDS.cookies.body).toContain(`that you typed the code from your email, for ${LEGAL_SESSION_DAYS} days`);
    expect(privacy).toContain(`${CARRIER_INVITE_KEPT_ENDED_DAYS} days after the link ended, or ${CARRIER_INVITE_KEPT_USED_DAYS} days after a fleet used it`);
    expect(privacy).toContain(`The phone number asked is kept for ${PHONE_KEPT_MS / DAY} days`);
    expect(privacy).toContain(`deleted ${ASK_KEPT_DAYS} days after it was last asked`);
    expect(privacy).toContain(`A day’s counts are deleted after ${USE_KEPT_DAYS} days`);
    expect(privacy).toContain(`the latest ${BADGE_HISTORY_KEEP} steps`);
    expect(privacy).toContain(`is forgotten after ${COMPUTER_ONCE_MS / HOUR} hours`);
    expect(privacy).toContain(`the old one stays yours for ${OLD_NUMBER_KEPT_MS / DAY} days`);
    expect(privacy).toContain(`can be undone for ${NUMBER_UNDO_MS / HOUR} hours`);
    expect(MAX_PIN_ATTEMPTS).toBe(5);
    expect(privacy).toContain('Five wrong PINs lock it');
    expect(INACTIVE_MONTHS).toBe(48);
    expect(privacy).toContain('four years without a sign-in');
  });
});
