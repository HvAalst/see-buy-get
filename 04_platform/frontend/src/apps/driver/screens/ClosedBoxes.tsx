import { useEffect, useMemo, useState } from 'preact/hooks';
import { createDriverApi, narrow, type SbgClient } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { Card, Listing } from '../../../shared/ui';

/** A box staff closed, for a hub (the server's DriverClosedBoxView). */
export interface DriverClosedBox {
  parcelId: string;
  hubName: string;
  shopName?: string;
  since: string;
}

/**
 * 2026-12-16 — CLOSED BOXES FOR THE HUB, ON THE DRIVER'S PICKUP (E8, `to_hub`): a box staff closed waits at a shop where this driver
 * collects a bag for its hub — said here as for that hub, so they ask for it at the counter — and the boxes with them, until the hub
 * scans them in. The shop scans the driver's pass to hand it over, as any hand-over; nothing to type here. Shown only while there is one.
 */
export function ClosedBoxes({ sbg }: { sbg: SbgClient | null }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createDriverApi(sbg) : null), [sbg]);
  const [boxes, setBoxes] = useState<{ toCollect: DriverClosedBox[]; withMe: DriverClosedBox[] } | null>(null);

  useEffect(() => {
    if (!api) return;
    void api.closedBoxes().then((r) => {
      if (!r.error) setBoxes(narrow<{ toCollect: DriverClosedBox[]; withMe: DriverClosedBox[] }>(r.data) ?? null);
    });
  }, [api]);

  const rows = [...(boxes?.toCollect ?? []).map((b) => ({ ...b, here: false })), ...(boxes?.withMe ?? []).map((b) => ({ ...b, here: true }))];
  if (!rows.length) return null;
  return (
    <Card title={t('driver.closedBox.title', { count: rows.length })}>
      <p class="card__note">{t('driver.closedBox.lede')}</p>
      <Listing rows={rows} words={(b) => [b.parcelId, b.hubName, b.shopName]}>
        {(shown) => (
          <ul class="rows">
            {shown.map((b) => (
              <li key={b.parcelId}>
                <div class="row row--static">
                  <span class="row__body">
                    <span class="row__t mono">{b.parcelId}</span>
                    <span class="row__s">{b.here ? t('driver.closedBox.withYou', { hub: b.hubName }) : t('driver.closedBox.collect', { shop: b.shopName ?? '', hub: b.hubName })}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Listing>
    </Card>
  );
}
