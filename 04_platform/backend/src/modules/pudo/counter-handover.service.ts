import { Injectable, Optional } from '@nestjs/common';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { DriverService } from './driver.service';
import { ForgetByDay, utcDayOf } from './forget-by-day';
import { NotificationService } from './notification.service';
import type { CounterHandOverView } from './pudo.types';
import { refused } from './notice-words/refuse';
import { noticeOf, said } from './notice-words/say';

/**
 * 2026-12-13 — THE SHEET OF A HAND-OVER AT THE COUNTER (the counter reviewed by common practice, round C, item 8: the carrier
 * signs the shipper's list). Each time a shop hands loose parcels to a driver, the list is kept: the shop, the driver, the
 * parcels, the time. A driver of ours is told on their bell and answers on their phone — all of them are with me, or these are
 * not — and the shop reads its sheets with the answers. A sheet the driver says is short tells the shop on its bell; the shop
 * may give one answer, kept beside the driver's (both sides heard). Nothing is moved, charged or refused by an answer: the
 * hand-over did what it did, and the parcels stay where the scans put them; the answers are what staff and the shop follow up.
 * A bus driver with no app is not asked: their sheet is the shop's record.
 */

/** A sheet kept this long; a driver reads those of the last day, a shop those of the last week. */
export const HANDOVER_SHEET_KEPT_DAYS = 30;
const DAY_MS = 86_400_000;
/** The shop's answer to a short sheet: a few words. */
export const HANDOVER_ANSWER_MAX = 300;

@Injectable()
export class CounterHandOverService {
  private readonly sheets = new PersistentMap<string, CounterHandOverView>('pudo-counter-handovers');
  private readonly sheetsAt = this.sheets.indexBy('shop', (s) => s.agentDid);
  private readonly sheetsOf = this.sheets.indexBy('driver', (s) => s.driverDid ?? '');
  private readonly madeOn = this.sheets.indexBy('day', (s) => utcDayOf(s.at));
  private readonly letGo = new ForgetByDay<CounterHandOverView>(this.madeOn, () => this.sheets.values(), (s) => this.sheets.delete(s.manifestId));

  constructor(
    private readonly agents: AgentService,
    @Optional() private readonly drivers?: DriverService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  /** A hand-over done: its sheet kept, and a driver of ours asked on their bell. Nothing handed, nothing kept. */
  keep(agentDid: string, result: { manifestId: string; driverBadgeId: string; driverDid?: string; handed: string[] }, now: number = Date.now()): CounterHandOverView | undefined {
    if (!result.handed.length || this.sheets.get(result.manifestId)) return undefined;
    const shopName = this.agents.find(agentDid)?.shopName ?? agentDid;
    const driverName = result.driverDid ? this.nameOf(result.driverDid) : undefined;
    const sheet: CounterHandOverView = {
      manifestId: result.manifestId,
      agentDid,
      shopName,
      driverBadgeId: result.driverBadgeId,
      ...(result.driverDid ? { driverDid: result.driverDid } : {}),
      ...(driverName ? { driverName } : {}),
      parcels: [...result.handed],
      at: new Date(now).toISOString(),
    };
    this.sheets.set(sheet.manifestId, sheet);
    this.letGo.run(now - HANDOVER_SHEET_KEPT_DAYS * DAY_MS, (s) => !kept(s, now));
    if (result.driverDid) {
      void this.notifications
        ?.notify(result.driverDid, {
          kind: 'handed_loose',
          ...noticeOf(said('dispatch2.handedLoose.title', { shop: shopName }), said('dispatch2.handedLoose.body', { shop: shopName, n: sheet.parcels.length })),
          link: '/?go=handed-loose',
          tag: `handed-loose:${sheet.manifestId}`,
          data: { manifestId: sheet.manifestId },
        })
        .catch(() => undefined);
    }
    return sheet;
  }

  /** A driver's sheets of the last day, the newest first: those to answer, and those answered. */
  mine(driverDid: string, now: number = Date.now()): CounterHandOverView[] {
    const since = new Date(now - DAY_MS).toISOString();
    return this.sheetsOf.of(driverDid).filter((s) => s.driverDid === driverDid && s.at >= since).sort((a, b) => b.at.localeCompare(a.at));
  }

  /** A shop's sheets of the last week, the newest first. */
  ofShop(agentDid: string, now: number = Date.now()): CounterHandOverView[] {
    const since = new Date(now - 7 * DAY_MS).toISOString();
    return this.sheetsAt.of(agentDid).filter((s) => s.agentDid === agentDid && s.at >= since).sort((a, b) => b.at.localeCompare(a.at));
  }

  /**
   * The driver's answer: all of them are with me (`missing` empty), or these are not. Theirs only — another's is not found; a
   * parcel not on the sheet is refused before anything is kept; answered once, said the same after (a second tap, or a phone
   * that sent it twice, changes nothing). A short sheet tells the shop on its bell.
   */
  answer(manifestId: string, driverDid: string, missing: string[] | undefined, now: number = Date.now()): CounterHandOverView {
    const s = this.sheets.get(manifestId);
    if (!s || s.driverDid !== driverDid || !kept(s, now)) throw refused('NOT_FOUND', said('refuse.parcel.handOverSheetNotFound'));
    if (s.answeredAt) return s;
    const said_ = [...new Set((missing ?? []).map((m) => String(m).trim()).filter(Boolean))];
    const stranger = said_.find((id) => !s.parcels.includes(id));
    if (stranger) throw refused('INVALID_INPUT', said('refuse.parcel.handOverSheetNotOnIt', { parcel: stranger }), { field: 'missing' });
    const next: CounterHandOverView = { ...s, answeredAt: new Date(now).toISOString(), ...(said_.length ? { missing: said_ } : {}) };
    this.sheets.set(manifestId, next);
    if (said_.length) {
      const driver = s.driverName ?? s.driverBadgeId;
      void this.notifications
        ?.notify(s.agentDid, {
          kind: 'handover_short',
          ...noticeOf(said('dispatch2.handoverShort.title', { driver }), said('dispatch2.handoverShort.body', { driver, n: said_.length, of: s.parcels.length })),
          link: '/?go=handovers',
          tag: `handover-short:${manifestId}`,
          data: { manifestId },
        })
        .catch(() => undefined);
    }
    return next;
  }

  /** The shop's one answer to a sheet its driver said was short, kept beside the driver's. Its own sheets only. */
  shopAnswer(manifestId: string, agentDid: string, text: string | undefined, by: string | undefined, now: number = Date.now()): CounterHandOverView {
    const s = this.sheets.get(manifestId);
    if (!s || s.agentDid !== agentDid || !kept(s, now)) throw refused('NOT_FOUND', said('refuse.parcel.handOverSheetNotFound'));
    if (!s.missing?.length) throw refused('INVALID_STATE', said('refuse.parcel.handOverSheetNotShort'));
    if (s.shopAnswer) throw refused('INVALID_STATE', said('refuse.parcel.handOverSheetAnswered'));
    const words = text?.trim();
    if (!words) throw refused('REASON_REQUIRED', said('refuse.parcel.handOverSheetAnswerWords'), { field: 'text' });
    const next: CounterHandOverView = { ...s, shopAnswer: { at: new Date(now).toISOString(), text: words.slice(0, HANDOVER_ANSWER_MAX), ...(by?.trim() ? { by: by.trim().slice(0, 80) } : {}) } };
    this.sheets.set(manifestId, next);
    return next;
  }

  private nameOf(driverDid: string): string | undefined {
    try {
      return this.drivers?.get(driverDid).displayName;
    } catch {
      return undefined;
    }
  }
}

/** Still kept: made within HANDOVER_SHEET_KEPT_DAYS, read so to the moment, whether or not it has been let go yet. */
function kept(s: Pick<CounterHandOverView, 'at'>, now: number): boolean {
  return !(s.at < new Date(now - HANDOVER_SHEET_KEPT_DAYS * DAY_MS).toISOString());
}
