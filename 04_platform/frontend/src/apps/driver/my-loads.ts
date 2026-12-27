import type { Translate } from '../../shared/i18n';
import { heldByLine } from '../../shared/heldByAuthority';
import type { LoadFound } from '../../shared/loadFinder';
import { labelOf } from '../../shared/packageScan';
import { ssccOfScan } from '../../shared/scan';
import { utcMoment } from '../../shared/refusal';
import type { PillTone } from '../../shared/ui';
import { claimControl } from './logic';
import { heldNow, heldSince } from './screens/HeldStrip';
import { lateOf } from './screens/LateStrip';
import type { Claimable } from './types';
import type { DriverState } from './useDriverApp';

/*
 * 2026-12-27 — MY LOADS, A LIST (the owner: "In the driver app, the info of a freight is to much to list them on the tab. Make it rather a
 * list with a search filter and open the details in a slide up."). What one line of the list says of a load, what it is found by, and
 * which loads a filter shows. What is said here is said once: the line says the first thing that waits, the load's own sheet all of them.
 */

/** Where a load is for its driver: still to collect, with them, or waiting for somebody else. */
export type LoadGroup = 'collect' | 'aboard' | 'other';
export function loadGroup(c: Claimable): LoadGroup {
  const control = claimControl(c);
  if (control === 'load' || control === 'pickup') return 'collect';
  return control === 'deliver' || control === 'onboard' ? 'aboard' : 'other';
}

/** What comes next with it, in a word or two: the mark on its line and on its sheet. */
export function loadStep(c: Claimable, t: Translate): { say: string; tone: PillTone } {
  const control = claimControl(c);
  if (control === 'load') return { say: t('driver.loads.loadOn'), tone: 'info' };
  if (control === 'pickup') return { say: t('driver.loads.pickup'), tone: 'info' };
  if (control === 'deliver') return { say: t('driver.loads.deliver'), tone: 'ok' };
  if (control === 'onboard') return { say: t('driver.loads.onBoard'), tone: 'ok' };
  // Delivered, a part refused (2026-10-27): what the driver waits on is the sender's word.
  if (c.kind === 'freight' && c.status === 'delivered') return { say: t('driver.loads.awaitingSender'), tone: 'warn' };
  return { say: t('driver.loads.inProgress'), tone: 'idle' };
}

/** One thing that waits, or stands in the way. `own`: the load's sheet says it in a part of its own, with what to do about it. */
export interface LoadWait {
  key: string;
  say: string;
  own?: true;
}

/** Everything that waits about a load, what cannot wait first. */
export function loadWaits(c: Claimable, state: Pick<DriverState, 'held' | 'coming'>, t: Translate): LoadWait[] {
  const control = claimControl(c);
  const out: LoadWait[] = [];
  const add = (key: string, say: string | 0 | null | undefined | false, own = false) => {
    if (say) out.push(own ? { key, say, own: true } : { key, say });
  };
  // Round 35 — held under the tamper protocol: said before the walk to the gate.
  add('held', c.held && t('driver.loads.heldShort'));
  if (control === 'deliver') {
    // 2026-12-23 — it should have arrived: delivered, or when it comes.
    add('late', lateOf(c, state)?.asks && t('driver.late.title', { code: c.code ?? c.ref }), true);
    const by = heldNow(c, state);
    add('authority', by && heldByLine(by, t, heldSince), true);
    add('temp', c.tempBand && c.tempBreached && t('driver.loads.tempBreachedKeep', { min: c.tempBand.minC, max: c.tempBand.maxC }), true);
  }
  // Refused at the door (the user, 2026-10-27): the goods stay aboard until the sender says where they go — or a part of them, the load delivered.
  add('refused', c.refusedUntil && (c.refusedPart ? t('driver.loads.refusedPartShort', { n: c.refusedPart, by: utcMoment(c.refusedUntil) }) : t('driver.loads.refusedShort', { by: utcMoment(c.refusedUntil) })));
  // A store's parcel called off at a hub, to its door (2026-10-27): collected at the hub's counter, by the pass.
  add('hub', c.collectAtHub && !c.collectAtHub.handed && t('driver.loads.collectAtHub', { parcel: c.collectAtHub.parcelId, hub: c.collectAtHub.hubName }));
  // 2026-12-09 — S7: the sender's word still to come — said before the drive, not at the gate.
  add('word', control === 'pickup' && c.fiscalCodes?.length && c.fiscalWordAwaited && t('driver.loads.senderWordTitle'), true);
  // No papers, no loading: said before the drive to the gate.
  add('invoice', c.invoiceMissing && t('driver.loads.invoiceMissingShort'));
  add('manifest', c.borderManifest?.missing.length && t('driver.manifest.missingShort'));
  add('seal', c.sealMissing && t('driver.loads.sealMissingShort'));
  // 2026-11-11 — its hub is down: where it goes now, and that the extra leg is paid.
  if (c.redirected) {
    const paid = !c.redirected.paidExtra ? '' : ` ${c.redirected.extraKm ? t('driver.loads.redirectedKm', { km: c.redirected.extraKm }) : t('driver.loads.redirectedPaid')}`;
    add('redirected', `${t('driver.loads.redirected', { from: c.redirected.fromName, to: c.redirected.toName })}${paid}`);
  }
  if (control === 'onboard') {
    // Round 37 — loaded onto them by their pass, its seal not read yet: received nowhere until it is.
    add('unread', c.bagSeal && !c.bagSeal.taken && !c.held && t('driver.bag.notRead'));
    add('shop', c.kind === 'tote' && c.destShop?.closed && !c.shopChoice && t('driver.shopClosed.title', { shop: c.destShop.name }), true);
  }
  // What drivers say of this shipper: loads not paid, still unpaid a week after they said so (2026-10-27).
  add('unpaid', c.shipperUnpaid && !c.paidDirect && t('common.paidDirect.shipperUnpaid', { n: c.shipperUnpaid }));
  return out;
}

/** What a load is found by: its code, where it is from and goes, who it is for, whom to ask for there, what the sender wrote, how it stands. */
export function loadWords(c: Claimable, t: Translate): Array<string | null | undefined> {
  const say = c.instructions;
  return [c.code, c.ref, c.pickupLabel, c.destLabel, c.forName, c.assignedBy?.name, c.destShop?.name, c.destHub?.name, c.throughTo, c.collectAtHub?.parcelId, c.returnOf?.code, say?.contactName, say?.contactPhone, say?.text, loadStep(c, t).say];
}

/** The filters over the list: all of them, those still to collect, those with the driver, those that something waits for. */
export type LoadShow = 'all' | 'collect' | 'aboard' | 'waits';

/** The filters worth a tap: one that would show none of the loads, or all of them, is not offered. */
export function loadFilters(claims: readonly Claimable[], waits: (c: Claimable) => boolean): Array<{ show: LoadShow; n: number }> {
  const counted: Array<{ show: LoadShow; n: number }> = [
    { show: 'waits', n: claims.filter(waits).length },
    { show: 'collect', n: claims.filter((c) => loadGroup(c) === 'collect').length },
    { show: 'aboard', n: claims.filter((c) => loadGroup(c) === 'aboard').length },
  ];
  const useful = counted.filter((f) => f.n > 0 && f.n < claims.length);
  return useful.length ? [{ show: 'all', n: claims.length }, ...useful] : [];
}

/**
 * The load a package's label or barcode belongs to, by what this phone already holds: our label's square code, and the shipper's own
 * barcodes (packageScan.ts). So a pallet in a yard with no signal is found too. Null: not known here — the server is asked.
 */
export function loadOfLabel(claims: readonly Claimable[], scanned: string): Claimable | null {
  const sscc = ssccOfScan(scanned);
  if (sscc) return claims.find((c) => c.labels?.ssccs?.includes(sscc)) ?? null;
  const key = labelOf(scanned)?.key;
  return (key && claims.find((c) => c.labels?.key.toUpperCase() === key)) || null;
}

/** …as a finder answers it. */
export function foundOf(c: Claimable): LoadFound {
  return { freightId: c.ref, code: c.code ?? c.ref, description: '', pickupLabel: c.pickupLabel, destLabel: c.destLabel, status: c.status ?? '' };
}
