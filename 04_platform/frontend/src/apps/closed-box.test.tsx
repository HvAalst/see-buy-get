import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatDate, t } from '../shared/i18n';
import { staffLine } from './mdp/screens/ClosedBoxesCard';
import { boxWhere } from './tower/screens/QueuesScreen';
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

  it('hands over only with the driver’s pass scanned first, the same pass the bus’s list reads', () => {
    const card = read('src/apps/agent/screens/ClosedBoxesCard.tsx');
    expect(card).toContain('if (!api || !did || !id || !pass || busy) return;');
    expect(card).toContain('disabled={!pass || busy}');
  });
});
