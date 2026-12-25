import { Injectable } from '@nestjs/common';
import { NotificationService } from './notification.service';
import { refused } from './notice-words/refuse';
import { said, type NoticeLang } from './notice-words/say';
import { SCREEN_NOTICE_KEPT_MS, SHOWN_BY_HAND_MOST, SHOWN_BY_HAND_MS, screenNoticesOf, topicsOn, type ScreenNotice, type ScreenParty, type ShownByHand } from './screen-notices';

/**
 * 2026-12-25 — WHAT A PARTY'S SCREENS SAY NOW (screen-notices.ts), read from its own bell each time a screen reads its board, so the
 * wall and the app never say different things: a notice somebody read in the app is gone from the wall at the next reading.
 *
 * The one thing kept here, and only in memory, is what somebody chose to show from their bell: a title, for ten minutes. It is no
 * step in anything, so no record says it; one writer (store-postgres), and a server started again forgets a few minutes of them.
 */
@Injectable()
export class ScreenNoticeService {
  /** What each party chose to show, by its DID. */
  private readonly shown = new Map<string, ShownByHand[]>();

  constructor(private readonly notifications: NotificationService) {}

  /** The lines for one screen of a party: its ticked topics (`kept`; nothing kept is the everyday ones) and what was chosen to show. */
  noticesFor(party: ScreenParty, ownerDid: string, kept: readonly string[] | undefined, now: number = Date.now()): ScreenNotice[] {
    const ticked = topicsOn(party, kept);
    const unread = ticked.length ? this.notifications.unreadSince(ownerDid, now - SCREEN_NOTICE_KEPT_MS) : [];
    return screenNoticesOf(party, ticked, unread, this.shownOf(ownerDid, now), now);
  }

  /**
   * ONE NOTICE OF THE PARTY'S OWN BELL, SHOWN ON ITS SCREENS: its title as the bell says it to whoever chose it, for ten minutes.
   * Refused for a notice that is not in that bell. Shown again, it is new again; a fourth takes the oldest one's place.
   */
  show(ownerDid: string, notificationId: string, reader: { lang?: NoticeLang; wordsCountry?: string } = {}, now: number = Date.now()): { minutes: number } {
    const notice = this.notifications.oneFor(ownerDid, notificationId, reader.lang, reader.wordsCountry);
    if (!notice) throw refused('NOT_FOUND', said('refuse.screens.noSuchNotice'));
    const others = this.shownOf(ownerDid, now).filter((s) => s.notificationId !== notificationId);
    this.shown.set(ownerDid, [...others, { notificationId, words: notice.title, at: now }].slice(-SHOWN_BY_HAND_MOST));
    return { minutes: SHOWN_BY_HAND_MS / 60_000 };
  }

  /**
   * TAKEN BACK OFF THE SCREENS: a notice shown by mistake need not stand before the room for ten minutes. Says whether it was up;
   * one that was not is no fault (its ten minutes ran out, or another phone took it off first).
   */
  hide(ownerDid: string, notificationId: string, now: number = Date.now()): boolean {
    const up = this.shownOf(ownerDid, now);
    const left = up.filter((s) => s.notificationId !== notificationId);
    if (left.length === up.length) return false;
    if (left.length) this.shown.set(ownerDid, left);
    else this.shown.delete(ownerDid);
    return true;
  }

  /** What a party chose to show and is still up; what ran out is forgotten here. */
  private shownOf(ownerDid: string, now: number): ShownByHand[] {
    const kept = this.shown.get(ownerDid);
    if (!kept) return [];
    const still = kept.filter((s) => now - s.at < SHOWN_BY_HAND_MS);
    if (still.length) this.shown.set(ownerDid, still);
    else this.shown.delete(ownerDid);
    return still;
  }
}
