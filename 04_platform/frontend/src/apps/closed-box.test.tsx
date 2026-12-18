import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatDate, t } from '../shared/i18n';
import { staffLine } from './mdp/screens/ClosedBoxesCard';
import { boxWaitingLong, boxWhere } from './tower/screens/QueuesScreen';
import { statusPresentation } from './genesis/logic';
import { parcelStatusWord as shopWord } from './agent/logic';
import { parcelStatusWord as towerWord } from './tower/network';
import { stepSaid } from './business/parcels';
import type { DisposalRow } from './tower/queues';

/*
 * 2026-12-16 — A BOX STAFF CLOSED GOES TO THE HUB (E8, `shopDoes: 'to_hub'`): the shop scans it out to the driver taking a bag to
 * its hub, on "Hand to the bus" — where its notice opens it; the driver sees it under "My loads"; the hub scans it in on "Drop a
 * bag" and keeps it; staff see where it is on Awaiting disposal, and record what was done only once the hub has it.
 */
const read = (path: string) => readFileSync(path, 'utf8');

describe('a closed box going to the hub, on each screen', () => {
  const row = (box: NonNullable<DisposalRow['box']>): DisposalRow =>
    ({ parcelId: 'PUD-1', shopName: 'Kisumu Corner', box }) as unknown as DisposalRow;
  const base = { hubName: 'Kisumu Sort', since: '2026-12-16T08:00:00Z', closedAt: '2026-12-15T08:00:00Z', after: 'charity' };

  it('says on the console where the box is: at its shop, with its driver by name, or kept at its hub', () => {
    expect(boxWhere(row({ ...base, where: 'shop' }), t)).toBe(t('tower.disposal.box.atShop', { shop: 'Kisumu Corner', hub: 'Kisumu Sort' }));
    expect(boxWhere(row({ ...base, where: 'driver', driverName: 'Okoth' }), t)).toBe(t('tower.disposal.box.withDriver', { driver: 'Okoth', hub: 'Kisumu Sort' }));
    expect(boxWhere(row({ ...base, where: 'driver' }), t)).toContain(t('tower.disposal.box.aDriver'));
    expect(boxWhere(row({ ...base, where: 'hub' }), t)).toContain('Kisumu Sort');
  });

  it('offers staff to record the end only once the hub has the box', () => {
    const src = read('src/apps/tower/screens/QueuesScreen.tsx');
    expect(src).toMatch(/disabled=\{busy \|\| !atHub\} onClick=\{\(\) => void actions\.recordDisposed\(row\.parcelId, note\)\}/);
  });

  it('is on the shop’s hand-over, which its notice opens; on the driver’s loads; on the hub’s drop screen', () => {
    expect(read('src/apps/agent/screens/HandoverScreen.tsx')).toContain('<ClosedBoxesCard sbg={sbg} did={did ?? state.agent?.did ?? null} badge={f.badge} />');
    expect(read('src/apps/agent/app.tsx')).toMatch(/handover: true/);
    expect(read('src/apps/driver/screens/LoadsScreen.tsx')).toContain('<ClosedBoxes sbg={sbg} />');
    expect(read('src/apps/mdp/screens/DropScreen.tsx')).toContain('<ClosedBoxesCard sbg={sbg ?? null} mdpId={state.hub?.mdpId ?? null} />');
  });

  it('E10: the hub is told when staff are asked to deal with a kept box — the day before it, that they are asked from it', () => {
    const day = Date.parse('2026-12-20T09:00:00Z');
    const readyFrom = '2026-12-21T08:00:00Z';
    expect(staffLine({ readyFrom }, day, t)).toBe(t('mdp.closedBox.readyOn', { date: formatDate(readyFrom, { dateStyle: 'medium' }) }));
    expect(staffLine({ readyFrom }, Date.parse(readyFrom), t)).toBe(t('mdp.closedBox.staffAsked'));
    expect(staffLine({}, day, t)).toBeNull();
    expect(read('src/apps/mdp/screens/ClosedBoxesCard.tsx')).toContain('{staffLine(b, Date.now(), t) ? <span class="row__s">{staffLine(b, Date.now(), t)}</span> : null}');
  });

  it('2026-12-16: a box at its shop a week with no driver for its hub says so on the console, with its days', () => {
    const now = Date.parse('2026-12-23T09:00:00Z');
    const r = row({ ...base, where: 'shop', closedAt: '2026-12-15T08:00:00Z', waitingLong: true });
    expect(boxWaitingLong(r, t, now)).toBe(t('tower.disposal.box.noDriver', { days: 8, hub: 'Kisumu Sort' }));
    expect(read('src/apps/tower/screens/QueuesScreen.tsx')).toContain('{row.box?.waitingLong ? <div><span class="ctag ctag--warn">{boxWaitingLong(row, t)}</span></div> : null}');
  });

  it('2026-12-16: the end under the rule reads as what was done — never “Cancelled” — in the Send app, the shop and the console', () => {
    for (const after of ['kept', 'charity', 'destroyed', 'sold'] as const) {
      const send = statusPresentation('Voided', t, after).word;
      expect(send).toBe(t('send.status.dealtWith', { after: t(`send.status.after.${after}`) }));
      expect(send).not.toBe(statusPresentation('Voided', t).word);
      expect(shopWord('Voided', t, after)).toBe(t('agent.status.dealtWith', { after: t(`agent.status.after.${after}`) }));
      expect(towerWord('Voided', t, after)).toBe(t('tower.parcelStatus.dealtWith', { after: t(`tower.parcelStatus.after.${after}`) }));
    }
    // A parcel called off by its sender still reads as before.
    expect(shopWord('Voided', t)).toBe(t('agent.status.voided'));
  });

  it('2026-12-16: the Business app’s steps say the same, carried from the server’s last scan', () => {
    for (const after of ['kept', 'charity', 'destroyed', 'sold'] as const) {
      expect(stepSaid({ status: 'Voided', dealtWith: after }, t)).toBe(t('business.parcels.step.dealtWith', { after: t(`business.parcels.step.after.${after}`) }));
    }
    expect(stepSaid({ status: 'Voided' }, t)).toBe(t('business.parcels.step.calledOff'));
    expect(stepSaid({ status: 'Voided', dealtWith: 'toString' }, t)).toBe(t('business.parcels.step.calledOff'));
    expect(stepSaid({ status: 'Delivered' }, t)).toBe(t('business.parcels.step.collected'));
    expect(read('../backend/src/modules/pudo/business-parcel.service.ts')).toContain('...(s.dealtWith ? { dealtWith: s.dealtWith } : {}) })),');
    expect(read('src/apps/business/screens/ParcelsScreen.tsx')).toContain('<span class="crow__name">{stepSaid(s, t)}</span>');
  });

  it('2026-12-16: a box two days with its driver and not at its hub says so on the console, with the driver and its days', () => {
    const now = Date.parse('2026-12-18T09:00:00Z');
    const r = row({ ...base, where: 'driver', driverName: 'Okoth', since: '2026-12-16T08:00:00Z', waitingLong: true });
    expect(boxWaitingLong(r, t, now)).toBe(t('tower.disposal.box.driverLong', { days: 2, driver: 'Okoth', hub: 'Kisumu Sort' }));
    const nameless = row({ ...base, where: 'driver', since: '2026-12-16T08:00:00Z', waitingLong: true });
    expect(boxWaitingLong(nameless, t, now)).toContain(t('tower.disposal.box.aDriver'));
  });

  it('2026-12-16: the driver’s “End shift” is shut while a closed box is aboard, and says why', () => {
    const sheet = read('src/apps/driver/screens/EndShiftSheet.tsx');
    // 2026-12-17 — and, with bags of parcels aboard, until why is tapped (E13): a closed box still shuts it whatever the reason.
    expect(sheet).toContain('disabled={aboard.length > 0 || whyMissing || notAllowed}');
    expect(sheet).toContain("t('driver.home.endBoxAboard'");
    expect(read('src/apps/driver/app.tsx')).toContain('actions={actions} sbg={sbg} />');
  });

  it('hands over only with the driver’s pass scanned first, the same pass the bus’s list reads', () => {
    const card = read('src/apps/agent/screens/ClosedBoxesCard.tsx');
    expect(card).toContain('if (!api || !did || !id || !pass || busy) return;');
    expect(card).toContain('disabled={!pass || busy}');
  });
});
