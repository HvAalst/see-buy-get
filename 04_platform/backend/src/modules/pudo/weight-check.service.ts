import { Injectable, Optional } from '@nestjs/common';
import { MdpService } from './mdp.service';
import { NotificationService } from './notification.service';
import { ParcelService } from './parcel.service';
import type { ParcelWeightFound } from './pudo.types';
import { scaleCounts, weightDiffers } from './site-tools';
import { VendorService } from './vendor.service';
import { noticeOf, said } from './notice-words/say';
import { refused } from './notice-words/refuse';

/** The difference that is a difference: more than 200 g, and more than a twentieth of what was said. */
export { weightDiffers } from './site-tools';

export interface WeightCheckView {
  parcelId: string;
  foundKg: number;
  saidKg: number;
  /** More than a difference of scales: recorded against the parcel, and its sender told. */
  differs: boolean;
}

/**
 * 2026-11-13 — A WEIGHT FOUND LATER (the owner: "shop and hub tools", plan T2: "a difference found later at a hub is recorded with
 * both sides heard, and the sender is told"). A hub whose scale counts weighs a parcel on its floor: the same as was said, and
 * nothing is kept; a difference, and it is recorded against the parcel — the weight, where, and what the sender said — and the
 * sender is told on the bell, a person or a store. The sender answers once, and the answer is shown beside it (rule: both sides
 * heard). Nothing is re-priced after the fact: the price was settled at the counter.
 */
@Injectable()
export class WeightCheckService {
  constructor(
    private readonly parcels: ParcelService,
    private readonly mdps: MdpService,
    private readonly vendors: VendorService,
    @Optional() private readonly notifications?: NotificationService,
  ) {
    // 2026-12-13 — a store's order weighed at the counter it is handed in at, unlike what the store said: the store told, as from a hub.
    this.parcels.onWeightFoundAtCounter((parcelId, found) => this.tellSender(parcelId, found));
  }

  atHub(mdpId: string, parcelId: string, kg: number, now: number = Date.now()): WeightCheckView {
    const hub = this.mdps.require(mdpId);
    if (!scaleCounts(hub.tools, this.mdps.countryOf(hub), now)) {
      throw refused('INVALID_STATE', said('refuse.weightCheck.yourScaleIsAGuide'));
    }
    const parcel = this.parcels.get(parcelId);
    if (parcel.status !== 'At_MDP') throw refused('INVALID_STATE', said('refuse.weightCheck.isNotAtAHub', { parcelId }));
    const found = Math.round(kg * 100) / 100;
    const declaredKg = parcel.weightKg;
    if (!weightDiffers(declaredKg, found)) return { parcelId, foundKg: found, saidKg: declaredKg, differs: false };
    const record: ParcelWeightFound = { kg: found, at: new Date(now).toISOString(), by: hub.did, siteName: hub.name, saidKg: declaredKg };
    this.parcels.recordWeightFound(parcelId, record);
    this.tellSender(parcelId, record);
    return { parcelId, foundKg: found, saidKg: declaredKg, differs: true };
  }

  /** The sender's answer — once: shown beside what was found. */
  answer(parcelId: string, text: string, now: number = Date.now()): ParcelWeightFound {
    const answer = text.trim().slice(0, 500);
    if (!answer) throw refused('FIELD_REQUIRED', said('refuse.weightCheck.sayYourSide'), { field: 'text' });
    return this.parcels.answerWeightFound(parcelId, answer, now);
  }

  private storeOf(vendorId: string) {
    try {
      return this.vendors.get(vendorId);
    } catch {
      return undefined;
    }
  }

  /** The sender, on the bell: a person by the account the parcel is kept by, a store by its own. */
  private tellSender(parcelId: string, found: ParcelWeightFound): void {
    if (!this.notifications) return;
    const parcel = this.parcels.get(parcelId);
    const heavier = found.kg > found.saidKg;
    const words = noticeOf(
      said(heavier ? 'weightCheck.more.title' : 'weightCheck.less.title'),
      said('weightCheck.body', { site: found.siteName, parcel: parcelId, found: found.kg, said: found.saidKg }),
    );
    const store = parcel.vendorId ? this.storeOf(parcel.vendorId) : undefined;
    const to = store ? store.did : this.parcels.senderOf(parcel).owner;
    if (!to) return; // a person not yet certain of an account: the parcel shows it when they open it
    void this.notifications.notify(to, { kind: 'parcel_weight', ...words, link: store ? '/' : `/?parcel=${parcelId}`, tag: `weight:${parcelId}`, data: { parcelId } }).catch(() => undefined);
  }
}
