import { Button, Icon, Sheet } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';

/**
 * 2026-12-13 — WHAT STAYED AT THE COUNTER, AND WHY (reviewing the counter by common practice: an exception list at every hand-over).
 * The driver's vehicle could not take some of what was scanned (full, a fragile parcel on a vehicle that takes none, too heavy,
 * goods that may not travel with its load), or a parcel was set apart or is in a bag. The shop was told only how many went; now
 * each parcel left is named with the server's reason, said in the shop's language. They wait here, on the next driver's list.
 */
export function leftReasonSaid(reason: string): { key: MessageKey; params?: Record<string, string | number> } {
  const heavy = /^over_(\d+(?:\.\d+)?)kg_for_vehicle$/.exec(reason);
  if (heavy) return { key: 'agent.left.tooHeavy', params: { kg: Number(heavy[1]) } };
  if (reason.startsWith('vehicle_missing_')) return { key: 'agent.left.notThisVehicle' };
  if (reason.startsWith('status_')) return { key: 'agent.left.notWaiting' };
  const known: Record<string, MessageKey> = {
    in_a_bag: 'agent.left.inABag',
    vehicle_full: 'agent.left.vehicleFull',
    fragile_not_allowed_on_vehicle: 'agent.left.fragile',
    incompatible_cargo: 'agent.left.notWithLoad',
    custody_cap: 'agent.left.riderCap',
    held: 'agent.left.held',
    declared_lost: 'agent.left.lost',
    not_at_this_pudo: 'agent.left.notHere',
    unknown: 'agent.left.notHere',
    off_plan: 'agent.left.otherWay',
  };
  return { key: known[reason] ?? 'agent.left.other' };
}

export function LeftAtCounterSheet({ open, items, onDone }: { open: boolean; items: ReadonlyArray<{ parcelId: string; reason: string }>; onDone: () => void }) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onDone} title={items.length === 1 ? t('agent.left.titleOne') : t('agent.left.titleMany', { count: items.length })}>
      <div class="rows" role="list">
        {items.map((i) => {
          const why = leftReasonSaid(i.reason);
          return (
            <div key={i.parcelId} class="row" role="listitem">
              <span class="row__ic">
                <Icon name="box" size={24} />
              </span>
              <span class="row__body">
                <span class="row__t">{i.parcelId}</span>
                <span class="row__s">{t(why.key, why.params)}</span>
              </span>
            </div>
          );
        })}
      </div>
      <p class="hint">{t('agent.left.hint')}</p>
      <Button chevron={false} onClick={onDone}>
        {t('agent.left.done')}
      </Button>
    </Sheet>
  );
}
