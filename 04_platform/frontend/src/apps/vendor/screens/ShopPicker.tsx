import { useState } from 'preact/hooks';
import { Button, Card, Icon, Listing, OsmCredit, PlaceMap, Pill, ShopDetailSheet } from '../../../shared/ui';
import { formatDate, useT, type Translate } from '../../../shared/i18n';
import { closureDaysSaid, closuresAhead } from '../../../shared/shopHours';
import { closuresWithin } from '../../../shared/shopWeek';
import { ShopWeek } from '../../../shared/ui/ShopWeek';
import { fromPlaceWords } from '../../../shared/placewords';
import { distanceLabel, haversineKm, type GeoPoint } from '../../../shared/geo';
import { money } from '../logic';
import type { NetworkPoint } from '../types';
import type { VendorActions } from '../useVendorApp';

/**
 * 2026-12-16 — THE STORE'S SHOP PICKER, one for every place the Store app asks for a shop: the shop a buyer collects from (MintScreen's
 * second step) and the shop a buyer's return comes back to where the order was handed in at none (BuyerReturns). A place is found by
 * its address, a shop's three words or a tap on the map, and only orders the shops — it is kept nowhere; a shop on the map is
 * previewed before it is chosen; the list is searched and paged as every list. Only open shops taking new parcels are offered.
 */
export interface ShopPickerProps {
  points: readonly NetworkPoint[];
  findPlace: VendorActions['findPlace'];
  onPick: (did: string) => void;
  /** The place box's label and its placeholder: whose place orders the shops. */
  placeLabel: string;
  placeHolder: string;
  /** The id of the place box (one picker on a screen at a time names its own). */
  placeId: string;
  /** What the preview's button says, and its title where no shop is open. */
  chooseLabel: string;
  sheetTitle: string;
  /** What the map says it shows, for its count of shops. */
  mapLabel: (count: number) => string;
  /** What stands under the place box until a place is found; the store's own words where none is given. */
  placeHint?: string;
  /** 2026-12-30 — for somebody who only hands in there (a seller in a chat): without the zone, and without what the shop earns on a parcel. */
  plain?: boolean;
}

export function ShopPicker({ points: all, findPlace, onPick, placeLabel, placeHolder, placeId, chooseLabel, sheetTitle, mapLabel, placeHint, plain }: ShopPickerProps) {
  const t = useT();
  const [placeText, setPlaceText] = useState('');
  const [here, setHere] = useState<GeoPoint | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const [openShop, setOpenShop] = useState<string | null>(null);
  const near = here;
  const mark = (point: GeoPoint, words: string) => {
    setHere(point);
    setSaid(words);
  };
  const find = async () => {
    const q = placeText.trim();
    if (!q) return;
    const words = fromPlaceWords(q);
    if (words) {
      mark(words, t('vendor.mint.foundWords'));
      return;
    }
    setFinding(true);
    const found = await findPlace(q);
    setFinding(false);
    if (!found) {
      setSaid(t('vendor.mint.notFound'));
      return;
    }
    const where = found.matched ?? q;
    mark(found.location, found.confidence === 'exact' ? t('vendor.mint.foundExact', { where }) : t('vendor.mint.foundApprox', { where }));
  };
  const points = all
    .filter((p) => p.openState === 'open' && p.takesNew !== false)
    .sort((a, b) => {
      if (near) {
        const da = a.location ? haversineKm(near, a.location) : Number.POSITIVE_INFINITY;
        const db = b.location ? haversineKm(near, b.location) : Number.POSITIVE_INFINITY;
        if (da !== db) return da - db;
      }
      return a.shopName.localeCompare(b.shopName);
    });
  const preview = openShop ? points.find((p) => p.did === openShop) ?? null : null;

  return (
    <>
      <Card label={placeLabel}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void find();
          }}
        >
          <div class="findrow">
            <input
              id={placeId}
              class="input"
              aria-label={placeLabel}
              value={placeText}
              onInput={(e) => setPlaceText(e.currentTarget.value)}
              placeholder={placeHolder}
              autocomplete="off"
              enterkeyhint="search"
            />
            <Button type="submit" variant="outline" full={false} chevron={false} busy={finding} disabled={!placeText.trim()}>
              {t('vendor.mint.findPlace')}
            </Button>
          </div>
        </form>
        <p class="card__note" role="status">
          {said ?? placeHint ?? t('vendor.mint.placeHint')}
        </p>
        <OsmCredit />
      </Card>

      {points.length ? (
        <PlaceMap
          label={mapLabel(points.length)}
          pins={points.filter((p) => p.location).map((p) => ({ id: p.did, label: p.shopName, point: p.location! }))}
          selectedId={openShop}
          onPick={setOpenShop}
          reference={near}
          // Once the place is marked, the map frames it and the three shops nearest to it.
          nearest={near ? 3 : undefined}
          // A tap anywhere but a shop marks the place — the way to correct a found address, too.
          onDrop={(p) => mark(p, t('vendor.mint.markedTap'))}
        />
      ) : null}

      <Listing rows={points} words={(p) => [p.shopName, p.zone, p.landmark]}>
        {(shown) => (
          <div class="rows" role="list">
            {shown.map((p) => (
              <PointRow key={p.did} point={p} sub={[near && p.location ? distanceLabel(haversineKm(near, p.location)) : undefined, closedSaid(p, t)].filter(Boolean).join(' · ') || undefined} onPick={() => onPick(p.did)} plain={plain} />
            ))}
          </div>
        )}
      </Listing>

      {/* G4b — tap a shop on the map to preview it (price, distance, rating) before choosing. */}
      <ShopDetailSheet
        open={!!preview}
        title={preview?.shopName ?? sheetTitle}
        subtitle={preview ? [preview.landmark, plain ? undefined : t('vendor.zone', { zone: preview.zone })].filter(Boolean).join(' · ') : undefined}
        lines={preview ? shopFacts(preview, near && preview.location ? distanceLabel(haversineKm(near, preview.location)) : null, t, true, undefined, plain) : []}
        location={preview?.location ?? null}
        // 2026-12-17 — its whole week, today marked, on its own clock; the closures it planned within a fortnight by their dates.
        extra={preview ? <ShopWeek card={{ week: preview.week, clock: preview.clock, closedDays: preview.closures }} /> : null}
        onChoose={
          preview
            ? () => {
                const did = preview.did;
                setOpenShop(null);
                onPick(did);
              }
            : undefined
        }
        chooseLabel={chooseLabel}
        onClose={() => setOpenShop(null)}
      />
    </>
  );
}

/**
 * 2026-12-15 (E6) — the next days a shop planned to be closed, as the store reads them: whole days, never why. Nothing where none is
 * planned. 2026-12-16 (round 3, N3) — said in the picker too, beside a shop about to close, which stays choosable: a shop closed within
 * the day is not offered at all (the server's `takesNew`); one closing later is, with its days, for the store to choose another.
 */
export function closedSaid(point: Pick<NetworkPoint, 'closures' | 'clock'>, t: Translate, now: number = Date.now()): string | null {
  // 2026-12-17 — its days on its own clock, as the server reads them.
  const next = closuresAhead(point.closures, now, point.clock)[0];
  return next ? t('vendor.mint.originClosed', closureDaysSaid(next, (iso) => formatDate(iso, { day: 'numeric', month: 'short' }), point.clock)) : null;
}

/** The detail lines a shop preview shows: price to handle, distance, open state, the days it will be closed, free slots, rating. */
export function shopFacts(shop: NetworkPoint, away: string | null, t: Translate, weekShown = false, now: number = Date.now(), plain = false): string[] {
  // 2026-12-17 — where its week is shown beside these (ShopWeek), a closure within a fortnight is said there by its dates: here only
  // when it is further off.
  const closed = weekShown && closuresWithin(shop.closures ?? [], shop.clock, now).length ? null : closedSaid(shop, t, now);
  return [
    ...(plain ? [] : [t('vendor.shop.handleTheParcel', { price: money(shop.pricePerParcel, shop.currency) })]),
    ...(away ? [t('vendor.shop.away', { dist: away })] : plain ? [] : [t('vendor.zone', { zone: shop.zone })]),
    shop.openState === 'open' ? t('vendor.shop.openNow') : t('vendor.shop.closedNow'),
    ...(closed ? [closed] : []),
    ...(shop.freeSlots != null ? [shop.freeSlots === 1 ? t('vendor.shop.slotOne', { count: shop.freeSlots }) : t('vendor.shop.slotMany', { count: shop.freeSlots })] : []),
    ...(shop.rating?.count ? [t('vendor.shop.rated', { avg: shop.rating.average.toFixed(1), count: shop.rating.count })] : []),
  ];
}

export function PointRow({ point, onPick, price, sub, full, plain }: { point: NetworkPoint; onPick: () => void; price?: string | null; sub?: string; full?: boolean; plain?: boolean }) {
  const t = useT();
  return (
    <button type="button" class="row" onClick={onPick} disabled={full}>
      <span class="row__ic">
        <Icon name="home" size={24} />
      </span>
      <span class="row__body">
        <span class="row__t">{point.shopName}</span>
        <span class="row__s">{[sub, plain ? undefined : t('vendor.zone', { zone: point.zone }), point.landmark].filter(Boolean).join(' · ')}</span>
      </span>
      <span class="row__end">
        {full ? <Pill tone="idle">{t('vendor.mint.originFull')}</Pill> : price !== undefined ? price === null ? <Pill tone="idle">{t('vendor.mint.noRoute')}</Pill> : <b class="mono-t">{price}</b> : null}
        {full ? null : <Icon name="chevronRight" size={22} />}
      </span>
    </button>
  );
}
