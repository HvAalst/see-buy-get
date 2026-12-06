import { Injectable, Optional } from '@nestjs/common';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { DriverService } from './driver.service';
import { IdDisputeService } from './id-dispute.service';
import { refuseBsn } from './id-numbers';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * One member of staff's reading of a renewed card's number, off the photo of a driver's ID sent with a badge photo. Never the
 * number itself: the key it would be kept under (RegistrationPrints.keyOf), which a second reading must come to as well.
 */
export interface RenewedIdReading {
  did: string;
  key: string;
  /** The badge photo it was read from, by when it was sent: another photo sent, the photo decided or gone, and it lapses. */
  photoSentAt: string;
  at: string;
  /** Who read it first: the second reading is somebody else's. */
  first: Signer;
}

/**
 * 2026-12-05 — A RENEWED CARD'S NUMBER, READ BY TWO MEMBERS OF STAFF (the owner: "build in the order as recommended", the
 * fourth of the five; first asked of a Dutch or Bulgarian card, whose own number changes when it is renewed).
 *
 * Staff accept a badge photo only with the number read off the photo of the ID sent with it, and it must be the number the
 * driver signed up with: a renewed card's is not. So one member of staff reads the new number off that photo, and a second,
 * different one reads it again — typing it themselves, never shown the first's. When the two come to the same number it is on
 * record in place of the old one, which is let go (DriverService.renewNationalId), and the photo can be accepted with it.
 *
 * Nothing is recorded by one person alone, and the number typed is never kept: the reading keeps the key it would be held
 * under, not the number. Anybody may put their own reading in place of a waiting one — it records nothing — and the next
 * check is then somebody else's. A reading lapses with the photo it was read from: another sent, decided, or gone.
 */
@Injectable()
export class RenewedIdService {
  private readonly readings = new PersistentMap<string, RenewedIdReading>('pudo-renewed-id-readings');

  constructor(
    private readonly drivers: DriverService,
    @Optional() private readonly disputes?: IdDisputeService,
    @Optional() private readonly events?: EventBus,
  ) {}

  /** The reading waiting on this driver's badge photo, while it is of the photo still waiting. */
  waitingFor(did: string): RenewedIdReading | undefined {
    const r = this.readings.get(did);
    if (!r) return undefined;
    const sent = this.drivers.find(did)?.portraitSent;
    return sent && sent.sentAt === r.photoSentAt ? r : undefined;
  }

  /** Every reading waiting for a second member of staff (the staff notices). */
  waiting(): RenewedIdReading[] {
    return [...this.readings.keys()].map((did) => this.waitingFor(did)).filter((r): r is RenewedIdReading => Boolean(r));
  }

  /** The first reading — or one in place of the reading waiting, whoever's it was. Records nothing. */
  read(did: string, number: string | undefined, staff: Signer, opts: { foreignDocument?: boolean } = {}, now: number = Date.now()): RenewedIdReading {
    const sent = this.drivers.get(did).portraitSent;
    if (!sent) throw refused('INVALID_STATE', said('refuse.driver.renewedIdNoPhoto'));
    const key = this.check(did, number, opts, now);
    const reading: RenewedIdReading = { did, key, photoSentAt: sent.sentAt, at: new Date(now).toISOString(), first: staff };
    this.readings.set(did, reading);
    // 2026-12-06 — a step in the driver's badge photo history: who read it, never the number.
    this.drivers.noteBadgePhoto(did, { act: 'renewedRead', who: 'staff', by: staff.name }, now);
    return reading;
  }

  /** The second reading, by somebody else: the same number, and it is on record. */
  confirm(did: string, number: string | undefined, staff: Signer, opts: { foreignDocument?: boolean } = {}, now: number = Date.now()): void {
    const driver = this.drivers.get(did);
    const waiting = this.waitingFor(did);
    if (!waiting) {
      this.readings.delete(did);
      throw refused('INVALID_STATE', said('refuse.driver.renewedIdNoneWaiting'));
    }
    if (sameSigner(waiting.first, staff)) throw refused('FORBIDDEN', said('refuse.driver.renewedIdSecond'));
    const key = this.check(did, number, opts, now);
    if (key !== waiting.key) throw refused('INVALID_INPUT', said('refuse.driver.renewedIdDiffers'), { field: 'idNumber', differs: true });
    this.drivers.renewNationalId(did, number!.trim(), opts);
    this.readings.delete(did);
    this.drivers.noteBadgePhoto(did, { act: 'renewedRecorded', who: 'staff', by: staff.name }, now);
    void this.events?.publish(GlosEvent.Pudo.DriverIdRenewed, { did, name: driver.displayName }, { source: 'pudo' }).catch(() => undefined);
  }

  /**
   * What either reading must be: a number, never a BSN where the driver works in the Netherlands, not the number already on
   * record, not a number another registration holds, and no ID dispute open about this driver's number. Its key.
   */
  private check(did: string, number: string | undefined, opts: { foreignDocument?: boolean }, now: number): string {
    const typed = number?.trim() ?? '';
    if (!typed) throw refused('FIELD_REQUIRED', said('refuse.driver.renewedIdNumber'), { field: 'idNumber' });
    if (this.disputes?.aliveAbout(did)) throw refused('INVALID_STATE', said('refuse.driver.renewedIdDispute'));
    refuseBsn(this.drivers.countryOfWork(did), typed, { field: 'idNumber', foreignDocument: opts.foreignDocument, now });
    const key = this.drivers.nationalIdKey(typed);
    const holder = this.drivers.nationalIdHolderOfKey(key);
    if (holder === did) throw refused('INVALID_STATE', said('refuse.driver.renewedIdSame'), { field: 'idNumber' });
    if (holder) throw refused('DUPLICATE', said('refuse.driver.renewedIdHeld'), { field: 'idNumber', register: 'driver' });
    return key;
  }
}
