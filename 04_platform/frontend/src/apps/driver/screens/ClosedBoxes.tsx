import { useEffect, useMemo, useState } from 'preact/hooks';
import { createDriverApi, narrow, type SbgClient } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { Card, Listing, LISTING_PAGE } from '../../../shared/ui';
import { boxRowId, isSought, leadOf, SoughtMark, useSoughtBoxes } from '../../../shared/soughtBox';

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
 * 2026-12-17 (q4 2) — the box a notice named (`/?go=loads&box=<parcel>`) is brought into sight here and marked "This one".
 */
export function ClosedBoxes({ sbg }: { sbg: SbgClient | null }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createDriverApi(sbg) : null), [sbg]);
  const [boxes, setBoxes] = useState<{ toCollect: DriverClosedBox[]; withMe: DriverClosedBox[] } | null>(null);
  const sought = useSoughtBoxes();

  // Read again when a notice names a box: one told of a moment ago may not be in what was read before.
  useEffect(() => {
    if (!api) return;
    void api.closedBoxes().then((r) => {
      if (!r.error) setBoxes(narrow<{ toCollect: DriverClosedBox[]; withMe: DriverClosedBox[] }>(r.data) ?? null);
    });
  }, [api, sought?.seq]);

  const rows = [...(boxes?.toCollect ?? []).map((b) => ({ ...b, here: false })), ...(boxes?.withMe ?? []).map((b) => ({ ...b, here: true }))];
  const lead = leadOf(sought, rows);
  // A box named on a later page of a long list: searched for, so it is shown wherever it stood.
  const leadAt = lead ? rows.findIndex((b) => b.parcelId === lead) : -1;
  if (!rows.length) return null;
  return (
    <Card title={t('driver.closedBox.title', { count: rows.length })}>
      <p class="card__note">{t('driver.closedBox.lede')}</p>
      <Listing rows={rows} words={(b) => [b.parcelId, b.hubName, b.shopName]} asked={leadAt >= LISTING_PAGE ? lead : null}>
        {(shown) => (
          <ul class="rows">
            {shown.map((b) => {
              const marked = sought && isSought(sought, b.parcelId) ? sought : null;
              return (
                <li key={b.parcelId}>
                  <div id={boxRowId(b.parcelId)} tabIndex={-1} class={`row row--static${marked ? ' row--sought' : ''}`} aria-current={marked ? 'true' : undefined}>
                    <span class="row__body">
                      <span class="row__t mono">{b.parcelId}</span>
                      <span class="row__s">{b.here ? t('driver.closedBox.withYou', { hub: b.hubName }) : t('driver.closedBox.collect', { shop: b.shopName ?? '', hub: b.hubName })}</span>
                    </span>
                    {marked ? <SoughtMark parcelId={b.parcelId} sought={marked} lead={b.parcelId === lead} /> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Listing>
    </Card>
  );
}
