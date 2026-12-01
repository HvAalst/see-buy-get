import { Abbreviated } from '../../../shared/ui/Abbr';
import { useState } from 'preact/hooks';
import { Button, Card, Checklist, Choice, CodeCard, ErrorNote, Icon, Info, Listing, Note, OsmCredit, PlaceMap, Pill, ReadAloud, ShopDetailSheet, PhoneField, WeightInput } from '../../../shared/ui';
import { useT, type Translate, readerLocale } from '../../../shared/i18n';
import { fromPlaceWords } from '../../../shared/placewords';
import { distanceLabel, haversineKm, type GeoPoint } from '../../../shared/geo';
import { PhotoField } from './PhotoField';
import { PapersCard } from './PapersCard';
import { GoodsWord } from '../../../shared/ui/GoodsWord';
import { papersGaps } from '../papers';
import { chargeOf, dimsComplete, feeLines, handoffLine, mintDangerous, money, originRows, priceCards } from '../logic';
import type { NetworkPoint } from '../types';
import { HUB_ORIGIN, hoursLine, receivingHours, receivingWords, type HubOptionView } from '../hubs';
import type { VendorActions, VendorState } from '../useVendorApp';
import { SizePriceNote } from '../../../shared/SizePriceNote';
import { labelGot, PaperSheet, usePaper } from '../../../shared/ui/PaperSheet';

export interface MintScreenProps {
  state: VendorState;
  actions: VendorActions;
}

/**
 * The mint — an order becomes a parcel. One decision per step: what is shipping
 * (measure + photo), where the buyer collects, which shop you drop it at (priced
 * cheapest-first against the destination), which price to lock, then the LABEL.
 */
export function MintScreen({ state, actions }: MintScreenProps) {
  switch (state.mintStep) {
    case 'parcel':
      return <ParcelStep state={state} actions={actions} />;
    case 'dest':
      return <DestStep state={state} actions={actions} />;
    case 'origin':
      return <OriginStep state={state} actions={actions} />;
    case 'price':
      return <PriceStep state={state} actions={actions} />;
    case 'label':
      return <LabelStep state={state} actions={actions} />;
    default:
      return <SourceStep state={state} actions={actions} />;
  }
}

function StepDots({ at }: { at: number }) {
  const t = useT();
  return (
    <div class="dots" role="img" aria-label={t('vendor.mint.step', { at })}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} class={`dots__dot${n === at ? ' dots__dot--on' : n < at ? ' dots__dot--done' : ''}`} />
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------- source -- */

function SourceStep({ state, actions }: MintScreenProps) {
  const t = useT();
  return (
    <div class="scr">
      <h1 class="scr__title">{t('vendor.mint.sourceTitle')}</h1>
      <p class="scr__lede">{t('vendor.mint.sourceLede')}</p>

      {state.error ? <ErrorNote error={state.error} /> : null}

      {state.checkouts.length ? (
        <Card title={t('vendor.waitingToShip')}>
          <Listing rows={state.checkouts} words={(c) => [handoffLine(c, t), c.buyerEmail, c.externalOrderId]}>
            {(shown) => (
              <div class="rows" role="list">
                {shown.map((c) => (
                  <button key={c.id} type="button" class="row" onClick={() => actions.startMint(c)}>
                    <span class="row__ic">
                      <Icon name="send" size={24} />
                    </span>
                    <span class="row__body">
                      <span class="row__t">{handoffLine(c, t)}</span>
                      <span class="row__s">{t('vendor.mint.buyerPicked')}</span>
                    </span>
                    <span class="row__end">
                      <Icon name="chevronRight" size={22} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Listing>
        </Card>
      ) : (
        <Card>
          <p class="hint">{t('vendor.mint.noCheckouts')}</p>
        </Card>
      )}

      <div class="scr__cta">
        <Button onClick={() => actions.startMint()}>{t('vendor.mint.byHand')}</Button>
      </div>

      <div class="scr__foot">
        <ReadAloud
          text={() =>
            state.checkouts.length
              ? t('vendor.mint.sourceAloudSome', { count: state.checkouts.length })
              : t('vendor.mint.sourceAloudNone')
          }
          label={t('vendor.readAloud')}
        />
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- parcel -- */

function ParcelStep({ state, actions }: MintScreenProps) {
  const t = useT();
  const f = state.form;
  // 2026-11-03 — an order going as a load of its own, said to be dangerous, waits for its UN number, name and class.
  const dangerous = mintDangerous(f);
  const ready = dimsComplete(f) && Boolean(f.photoRef) && !dangerous.missing;

  return (
    <div class="scr">
      <StepDots at={1} />
      <h1 class="scr__title">{t('vendor.mint.parcelTitle')}</h1>
      <p class="scr__lede">{t('vendor.mint.parcelLede')}</p>

      {state.error ? <ErrorNote error={state.error} /> : null}

      <Card label={t('vendor.mint.measurements')}>
        <div class="dims">
          {(
            [
              ['l', 'vendor.mint.dimL'],
              ['w', 'vendor.mint.dimW'],
              ['h', 'vendor.mint.dimH'],
            ] as const
          ).map(([k, labelKey]) => (
            <div key={k} class="field">
              <label class="field__label" for={`dim-${k}`}>
                {t(labelKey)}
              </label>
              <input
                id={`dim-${k}`}
                class="input"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.1"
                value={f[k]}
                onInput={(e) => actions.setForm({ [k]: e.currentTarget.value } as never)}
                onBlur={() => void actions.classify()}
              />
            </div>
          ))}
          {/* 2026-11-05 — the weight in kilograms or grams; the form still holds kilograms. */}
          <div class="field">
            <label class="field__label" for="dim-kg">
              {t('vendor.mint.dimKg')}
            </label>
            <WeightInput id="dim-kg" value={f.kg} onInput={(kg) => actions.setForm({ kg } as never)} onBlur={() => void actions.classify()} />
          </div>
        </div>
        {f.derivedSize ? <Pill tone="info">{t('vendor.mint.sizeTier', { size: f.derivedSize })}</Pill> : <p class="card__note">{t('vendor.mint.fillAll')}</p>}
        {f.dedicatedCargo ? (
          <div style="margin-top:12px">
            <Note tone="warn" icon="truck" title={t('vendor.mint.tooBigTitle')} detail={<Abbreviated text={t('vendor.mint.tooBigDetail')} />} />
          </div>
        ) : null}
        <label class="checkline" style="margin-top:12px">
          <input type="checkbox" checked={f.fragile} onChange={(e) => actions.setForm({ fragile: e.currentTarget.checked })} />
          <span>{t('vendor.mint.fragile')}</span>
        </label>
      </Card>

      <Card label={t('vendor.mint.contentsPhoto')}>
        <PhotoField id="mint-photo" value={f.photoRef} label={t('vendor.mint.photographContents')} upload={actions.uploadContentPhoto} onCapture={(ref) => actions.setForm({ photoRef: ref })} />
        <p class="card__note">{t('vendor.mint.photoNote')}</p>
      </Card>

      {!f.checkoutId ? (
        <Card label={t('vendor.mint.buyerByHand')}>
          <div class="field">
            <label class="field__label" for="buyer-mobile">
              {t('vendor.mint.buyerPhone')}
            </label>
            <PhoneField id="buyer-mobile" value={f.buyerMobile} onInput={(v) => actions.setForm({ buyerMobile: v })} autoComplete="off" />
          </div>
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="order-ref">
              {t('vendor.mint.orderRef')}
            </label>
            <input id="order-ref" class="input" value={f.externalOrderId} onInput={(e) => actions.setForm({ externalOrderId: e.currentTarget.value })} placeholder="SO-1024" />
          </div>
          {/* 2026-11-15 — the buyer's email and name: with both, the code can be emailed and the shop checks the name (R3). */}
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="buyer-email">
              {t('vendor.mint.buyerEmail')}
            </label>
            <input id="buyer-email" class="input" type="email" inputMode="email" maxLength={120} autoComplete="off" value={f.buyerEmail} onInput={(e) => actions.setForm({ buyerEmail: e.currentTarget.value })} />
          </div>
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="buyer-name">
              {t('vendor.mint.buyerName')}
            </label>
            <input id="buyer-name" class="input" maxLength={80} autoComplete="off" value={f.buyerName} onInput={(e) => actions.setForm({ buyerName: e.currentTarget.value })} />
            <p class="hint">{t('vendor.mint.buyerNameHint')}</p>
          </div>
        </Card>
      ) : state.vendor?.emailCodeToBuyers ? (
        <Card label={t('vendor.mint.buyerName')}>
          <div class="field">
            <input id="buyer-name" class="input" maxLength={80} autoComplete="off" aria-label={t('vendor.mint.buyerName')} value={f.buyerName} onInput={(e) => actions.setForm({ buyerName: e.currentTarget.value })} />
            <p class="hint">{t('vendor.mint.buyerNameHint')}</p>
          </div>
        </Card>
      ) : null}

      {/* FP8 — box 13 of the consignment note, for the order that turns out to be freight. Taken down here because
          the store knows the door and the parcel network never asks; the server ignores it for a parcel. */}
      <Card label={t('vendor.mint.freightTitle')}>
        <div class="field">
          <label class="field__label" for="freight-window">
            {t('vendor.mint.freightWindow')}
          </label>
          <input id="freight-window" class="input" maxLength={80} value={f.deliveryWindow} onInput={(e) => actions.setForm({ deliveryWindow: e.currentTarget.value })} placeholder={t('vendor.mint.freightWindowPlaceholder')} />
        </div>
        <div class="field" style="margin-top:12px">
          <label class="field__label" for="freight-note">
            {t('vendor.mint.freightNote')}
          </label>
          <textarea id="freight-note" class="input" rows={2} maxLength={500} value={f.instructions} onInput={(e) => actions.setForm({ instructions: e.currentTarget.value })} />
        </div>
        <p class="card__note">{t('vendor.mint.freightHint')}</p>
      </Card>

      {/* 2026-11-03 — CMR box 9, for the order that goes as a load of its own: whether its goods are dangerous, and if so
          by their UN number, name and class (the gaps check of 2026-10-29 left this door open until a store needed it). */}
      {f.dedicatedCargo ? (
        <Card label={t('vendor.mint.dangerousTitle')}>
          <p class="card__note" style="margin-top:0">{t('vendor.mint.dangerousLede')}</p>
          <Choice
            id="mint-dg-kind"
            label={t('vendor.mint.dangerousKind')}
            value={f.dgKind}
            options={(
              [
                ['', 'vendor.mint.dangerousNone'],
                ['HAZ-CHEM', 'vendor.mint.dangerousChem'],
                ['HAZ-BIO', 'vendor.mint.dangerousBio'],
                ['HAZ-FLAM', 'vendor.mint.dangerousFlam'],
              ] as const
            ).map(([kind, labelKey]) => ({ value: kind, label: t(labelKey) }))}
            onChange={(kind) => actions.setForm({ dgKind: kind as '' | 'HAZ-CHEM' | 'HAZ-BIO' | 'HAZ-FLAM' })}
          />
          {f.dgKind ? (
            <div style="margin-top:12px">
              <p class="card__note">{t('vendor.mint.dgNote')}</p>
              <div class="dims">
                <div class="field">
                  <label class="field__label" for="mint-dg-un">
                    {t('vendor.mint.dgUn')}
                  </label>
                  <input id="mint-dg-un" class="input" maxLength={8} inputMode="numeric" value={f.dg.dgUn} onInput={(e) => actions.setForm({ dg: { ...f.dg, dgUn: e.currentTarget.value } })} placeholder="1075" autocomplete="off" />
                </div>
                <div class="field">
                  <label class="field__label" for="mint-dg-class">
                    {t('vendor.mint.dgClass')}
                  </label>
                  <input id="mint-dg-class" class="input" maxLength={8} value={f.dg.dgClass} onInput={(e) => actions.setForm({ dg: { ...f.dg, dgClass: e.currentTarget.value } })} placeholder="2.1" autocomplete="off" />
                </div>
              </div>
              <div class="field" style="margin-top:12px">
                <label class="field__label" for="mint-dg-name">
                  {t('vendor.mint.dgName')}
                </label>
                <input id="mint-dg-name" class="input" maxLength={200} value={f.dg.dgName} onInput={(e) => actions.setForm({ dg: { ...f.dg, dgName: e.currentTarget.value } })} autocomplete="off" />
              </div>
              <div class="field" style="margin-top:12px">
                <Choice
                  id="mint-dg-group"
                  label={t('vendor.mint.dgGroup')}
                  value={f.dg.dgGroup}
                  options={[{ value: '', label: t('vendor.mint.dgGroupNone') }, ...(['I', 'II', 'III'] as const).map((g) => ({ value: g, label: g }))]}
                  onChange={(g) => actions.setForm({ dg: { ...f.dg, dgGroup: g as '' | 'I' | 'II' | 'III' } })}
                />
              </div>
            </div>
          ) : null}
        </Card>
      ) : null}

      <div class="scr__cta">
        {/* A handoff already carries the destination — Continue goes straight to pricing the drop-offs. */}
        <Button onClick={() => (f.checkoutId && f.destDid ? void actions.pickDest(f.destDid) : actions.toStep('dest'))} disabled={!ready}>
          {t('vendor.continue')}
        </Button>
        {!ready ? <p class="hint" style="margin-top:8px">{t(dimsComplete(f) && f.photoRef && dangerous.missing ? 'vendor.mint.dangerousFirst' : 'vendor.mint.measurementsFirst')}</p> : null}
      </div>

      {f.checkoutId && f.destDid ? <Note tone="info" icon="pin" title={t('vendor.mint.buyerChose')} /> : null}

      <div class="scr__foot">
        <Button variant="link" full={false} onClick={() => actions.toStep('source')}>
          {t('vendor.goBackStep')}
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- dest -- */

function DestStep({ state, actions }: MintScreenProps) {
  const t = useT();
  /**
   * WHERE THE BUYER IS, SHOWN RATHER THAN GUESSED (2026-10-25, as the Send app: three words were "nearly mission
   * impossible for new comers and they have no way to confirm if their guess is right"). The address on the order —
   * or a place near the buyer — is found and marked on the map, which can be tapped to correct it; a tap alone marks a
   * place too, and a shop's three words still work in the box. The place only orders the shops; it is kept nowhere.
   */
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
    const found = await actions.findPlace(q);
    setFinding(false);
    if (!found) {
      setSaid(t('vendor.mint.notFound'));
      return;
    }
    const where = found.matched ?? q;
    mark(found.location, found.confidence === 'exact' ? t('vendor.mint.foundExact', { where }) : t('vendor.mint.foundApprox', { where }));
  };
  const points = state.points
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
    <div class="scr">
      <StepDots at={2} />
      <h1 class="scr__title">{t('vendor.mint.destTitle')}</h1>
      <p class="scr__lede">{t('vendor.mint.destLede')}</p>

      {state.pointsState === 'loading' ? <p class="hint">{t('vendor.mint.findingShops')}</p> : null}
      {state.pointsState === 'error' && state.error ? <ErrorNote error={state.error} onRetry={() => void actions.loadPoints()} /> : null}

      <Card label={t('vendor.mint.buyerPlace')}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void find();
          }}
        >
          <div class="findrow">
            <input
              id="buyer-place"
              class="input"
              aria-label={t('vendor.mint.buyerPlace')}
              value={placeText}
              onInput={(e) => setPlaceText(e.currentTarget.value)}
              placeholder={t('vendor.mint.buyerPlacePh')}
              autocomplete="off"
              enterkeyhint="search"
            />
            <Button type="submit" variant="outline" full={false} chevron={false} busy={finding} disabled={!placeText.trim()}>
              {t('vendor.mint.findPlace')}
            </Button>
          </div>
        </form>
        <p class="card__note" role="status">
          {said ?? t('vendor.mint.placeHint')}
        </p>
        <OsmCredit />
      </Card>

      {points.length ? (
        <PlaceMap
          label={t('vendor.mint.mapCollection', { count: points.length })}
          pins={points.filter((p) => p.location).map((p) => ({ id: p.did, label: p.shopName, point: p.location! }))}
          selectedId={openShop}
          onPick={setOpenShop}
          reference={near}
          // Once the buyer's place is marked, the map frames it and the three shops nearest to it.
          nearest={near ? 3 : undefined}
          // A tap anywhere but a shop marks the buyer's place — the way to correct a found address, too.
          onDrop={(p) => mark(p, t('vendor.mint.markedTap'))}
        />
      ) : null}

      <Listing rows={points} words={(p) => [p.shopName, p.zone, p.landmark]}>
        {(shown) => (
          <div class="rows" role="list">
            {shown.map((p) => (
              <PointRow
                key={p.did}
                point={p}
                sub={near && p.location ? distanceLabel(haversineKm(near, p.location)) : undefined}
                onPick={() => void actions.pickDest(p.did)}
              />
            ))}
          </div>
        )}
      </Listing>

      <div class="scr__foot">
        <Button variant="link" full={false} onClick={() => actions.toStep('parcel')}>
          {t('vendor.goBackStep')}
        </Button>
      </div>

      {/* G4b — tap a shop on the map to preview it (price, distance, rating) before choosing. */}
      <ShopDetailSheet
        open={!!preview}
        title={preview?.shopName ?? t('vendor.mint.collectionShop')}
        subtitle={preview ? [preview.landmark, t('vendor.zone', { zone: preview.zone })].filter(Boolean).join(' · ') : undefined}
        lines={preview ? shopFacts(preview, near && preview.location ? distanceLabel(haversineKm(near, preview.location)) : null, t) : []}
        location={preview?.location ?? null}
        onChoose={preview ? () => { const did = preview.did; setOpenShop(null); void actions.pickDest(did); } : undefined}
        chooseLabel={t('vendor.mint.collectHere')}
        onClose={() => setOpenShop(null)}
      />
    </div>
  );
}

/** The detail lines a shop preview shows: price to handle, distance, open state, free slots, rating. */
function shopFacts(shop: NetworkPoint, away: string | null, t: Translate): string[] {
  return [
    t('vendor.shop.handleTheParcel', { price: money(shop.pricePerParcel, shop.currency) }),
    away ? t('vendor.shop.away', { dist: away }) : t('vendor.zone', { zone: shop.zone }),
    shop.openState === 'open' ? t('vendor.shop.openNow') : t('vendor.shop.closedNow'),
    ...(shop.freeSlots != null ? [shop.freeSlots === 1 ? t('vendor.shop.slotOne', { count: shop.freeSlots }) : t('vendor.shop.slotMany', { count: shop.freeSlots })] : []),
    ...(shop.rating?.count ? [t('vendor.shop.rated', { avg: shop.rating.average.toFixed(1), count: shop.rating.count })] : []),
  ];
}

function PointRow({ point, onPick, price, sub, full }: { point: NetworkPoint; onPick: () => void; price?: string | null; sub?: string; full?: boolean }) {
  const t = useT();
  return (
    <button type="button" class="row" onClick={onPick} disabled={full}>
      <span class="row__ic">
        <Icon name="home" size={24} />
      </span>
      <span class="row__body">
        <span class="row__t">{point.shopName}</span>
        <span class="row__s">{`${sub ? `${sub} · ` : ''}${t('vendor.zone', { zone: point.zone })}${point.landmark ? ` · ${point.landmark}` : ''}`}</span>
      </span>
      <span class="row__end">
        {full ? <Pill tone="idle">{t('vendor.mint.originFull')}</Pill> : price !== undefined ? price === null ? <Pill tone="idle">{t('vendor.mint.noRoute')}</Pill> : <b class="mono-t">{price}</b> : null}
        {full ? null : <Icon name="chevronRight" size={22} />}
      </span>
    </button>
  );
}

/**
 * Reading B — a hub that takes parcels in bulk, as a place this parcel may start: priced from the hub (no shop, no road
 * before it), with the days and hours it receives on its own clock.
 */
function HubRow({ hub, onPick }: { hub: HubOptionView; onPick: () => void }) {
  const t = useT();
  const hours = hoursLine(receivingHours(hub), t);
  const total = hub.quote?.locked.total;
  return (
    <button type="button" class="row" onClick={onPick} disabled={total == null}>
      <span class="row__ic">
        <Icon name="truck" size={24} />
      </span>
      <span class="row__body">
        <span class="row__t">{hub.name}</span>
        <span class="row__s">{[hours ? t('vendor.mint.hubHours', { hours }) : t('vendor.mint.hubAnyHour'), hub.address].filter(Boolean).join(' · ')}</span>
        {/* What a unit costs to hand in there (D12). */}
        {receivingWords(hub, t) ? <span class="row__s">{t('vendor.hub.fees', { prices: receivingWords(hub, t)! })}</span> : null}
      </span>
      <span class="row__end">
        {total == null ? <Pill tone="idle">{t('vendor.mint.noRoute')}</Pill> : <b class="mono-t">{money(total, hub.quote?.currency)}</b>}
        <Icon name="chevronRight" size={22} />
      </span>
    </button>
  );
}

/* ----------------------------------------------------------------- origin -- */

function OriginStep({ state, actions }: MintScreenProps) {
  const t = useT();
  const rows = originRows(state.points, state.form.destDid, state.originOptions);
  const [openShop, setOpenShop] = useState<string | null>(null);
  const preview = openShop ? rows.find((r) => r.point.did === openShop) ?? null : null;

  return (
    <div class="scr">
      <StepDots at={3} />
      <h1 class="scr__title">{t('vendor.mint.originTitle')}</h1>
      <p class="scr__lede">{t('vendor.mint.originLede')}</p>

      {state.originState === 'loading' ? <p class="hint">{t('vendor.mint.pricingDropoffs')}</p> : null}
      {state.originState === 'error' && state.error ? <ErrorNote error={state.error} onRetry={() => void actions.pickDest(state.form.destDid)} /> : null}

      {rows.length ? (
        <PlaceMap
          label={t('vendor.mint.mapDropoff', { count: rows.length })}
          pins={rows.filter((r) => r.point.location).map((r) => ({ id: r.point.did, label: r.total === null ? r.point.shopName : `${r.point.shopName} · ${money(r.total, r.currency)}`, point: r.point.location! }))}
          selectedId={openShop}
          onPick={setOpenShop}
          reference={state.vendor?.location ?? null}
        />
      ) : null}

      <Listing rows={rows} words={(r) => [r.point.shopName, r.point.zone, r.point.landmark]}>
        {(shown) => (
          <div class="rows" role="list">
            {shown.map((r) => (
              <PointRow
                key={r.point.did}
                point={r.point}
                price={r.total === null ? null : money(r.total, r.currency)}
                sub={r.full ? t('vendor.mint.originFullSub') : r.here ? t('vendor.mint.originHere') : state.vendor?.location && r.point.location ? distanceLabel(haversineKm(state.vendor.location, r.point.location)) : undefined}
                full={r.full}
                onPick={() => void actions.pickOrigin(r.point.did)}
              />
            ))}
          </div>
        )}
      </Listing>

      {/* Reading B — or handed in at a hub that takes parcels in bulk, with the store's other parcels. */}
      {state.hubOptions?.length ? (
        <>
          <h2 class="scr__section">{t('vendor.mint.hubsTitle')}</h2>
          <p class="hint">{t('vendor.mint.hubsLede')}</p>
          <Listing rows={state.hubOptions} words={(hub) => [hub.name, hub.address]}>
            {(shown) => (
              <div class="rows" role="list">
                {shown.map((hub) => (
                  <HubRow key={hub.mdpId} hub={hub} onPick={() => void actions.pickOrigin(`${HUB_ORIGIN}${hub.mdpId}`)} />
                ))}
              </div>
            )}
          </Listing>
        </>
      ) : null}

      <div class="scr__foot">
        <Button variant="link" full={false} onClick={() => actions.toStep(state.form.checkoutId ? 'parcel' : 'dest')}>
          {t('vendor.goBackStep')}
        </Button>
      </div>

      {/* G4b — tap a drop-off shop on the map to preview its all-in shipping price before choosing. */}
      <ShopDetailSheet
        open={!!preview}
        title={preview?.point.shopName ?? t('vendor.mint.dropoffShop')}
        subtitle={preview ? [preview.point.landmark, t('vendor.zone', { zone: preview.point.zone })].filter(Boolean).join(' · ') : undefined}
        lines={
          preview
            ? [
                preview.total === null ? t('vendor.mint.noRouteYet') : t('vendor.mint.toShipAllIn', { price: money(preview.total, preview.currency) }),
                ...shopFacts(
                  preview.point,
                  state.vendor?.location && preview.point.location ? distanceLabel(haversineKm(state.vendor.location, preview.point.location)) : null,
                  t,
                ),
              ]
            : []
        }
        location={preview?.point.location ?? null}
        onChoose={preview && preview.total !== null ? () => { const did = preview.point.did; setOpenShop(null); void actions.pickOrigin(did); } : undefined}
        chooseLabel={t('vendor.mint.dropHere')}
        onClose={() => setOpenShop(null)}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ price -- */

function PriceStep({ state, actions }: MintScreenProps) {
  const t = useT();
  const q = state.quote;
  const f = state.form;

  return (
    <div class="scr">
      <StepDots at={4} />
      <div class="info-row">
        <h1 class="scr__title">{t('vendor.mint.priceTitle')}</h1>
        {/* The two prices are a CEILING and a COMMITMENT, which "Fastest" and "Cheapest" cannot say in
            one word each. The explanation belongs a tap away rather than crammed under the buttons. Not for a price from
            the country's price card (2026-11-08): there is one price, and nothing to explain between two. */}
        {q?.zone ? null : (
        <Info title={t('vendor.price.explainTitle')} aloud={t('vendor.price.explainAloud')}>
          {/* The bubble names the SAME two words the buttons show, so a reader can map one to the other
              without translating between two vocabularies. */}
          <p>
            <b>{t('vendor.price.fastest')}</b> {t('vendor.price.explainFastest')}
          </p>
          <p>
            <b>{t('vendor.price.cheapest')}</b> {t('vendor.price.explainCheapest')}
          </p>
          <p>{t('vendor.price.explainEither')}</p>
        </Info>
        )}
      </div>
      <p class="scr__lede">{t('vendor.mint.priceLede')}</p>
      {/* The size tier is shown three steps back as a Pill, so without this a store reads the price as
          the tier's price. It is not: the tier says what the network will HANDLE the box as, and the
          price follows the centimetres the store typed. Said only when it is true. */}
      {q?.factorBasis === 'measured' ? <p class="card__note">{t('vendor.mint.measuredPrice')}</p> : null}
      {/* …and which of the two set it, size or weight, with the rule a tap away (2026-10-27). */}
      <SizePriceNote chargedBy={q?.chargedBy} />

      {state.quoteState === 'loading' ? <p class="hint">{t('vendor.mint.workingJourney')}</p> : null}
      {state.quoteState === 'error' && state.error ? <ErrorNote error={state.error} onRetry={() => void actions.pickOrigin(f.originDid)} /> : null}

      {q ? (
        <>
          <div class="prices" role="group" aria-label={t('vendor.mint.choosePrice')}>
            {priceCards(q, t).map((c) => {
              // One price from the card is the price: always the one chosen.
              const on = Boolean(q.zone) || f.routeMode === c.key;
              return (
                <button key={c.key} type="button" class={`price price--tap${on ? ' price--on' : ''}`} aria-pressed={on} onClick={() => actions.setForm({ routeMode: c.key })}>
                  <span class="price__title">{c.title}</span>
                  <span class="price__total">{money(c.total, q.currency)}</span>
                  <span class="price__sub">{c.sub}</span>
                </button>
              );
            })}
          </div>

          {/* The one fee line a merchant is owed, under the price it is inside — not on a separate screen
              and not only on the invoice. What it is MADE OF stays ours. */}
          {feeLines(f.routeMode === 'locked' ? q.locked : q.flexible, t).map((line: { label: string; amount: number }) => (
            <p key={line.label} class="kv kv--quiet">
              <span>{line.label}</span>
              <b>{money(line.amount, q.currency)}</b>
            </p>
          ))}

          {/* Round 13 — crossing a border, the shipment goes with its commercial invoice: asked for here, printed with the label. */}
          {q.crossesBorder ? <PapersCard quote={q} papers={f.papers} onChange={(papers) => actions.setForm({ papers })} /> : null}
          {/* 2026-11-22 — to another EU country: no customs, and the store's word on what it holds (BG-2). */}
          {q.withinUnion ? <GoodsWord passage={q.withinUnion} said={f.noGoodsWithOwnRules} onChange={(noGoodsWithOwnRules) => actions.setForm({ noGoodsWithOwnRules })} /> : null}

          <Card title={t('vendor.mint.whatHappensTitle')} tone="soft">
            <Checklist
              items={[
                t('vendor.mint.happen1'),
                t('vendor.mint.happen2', { amount: money(chargeOf(f.routeMode === 'locked' ? q.locked : q.flexible), q.currency) }),
                t('vendor.mint.happen3'),
              ]}
            />
          </Card>

          <div class="scr__cta">
            <Button onClick={() => void actions.submitMint()} busy={state.busy === 'mint'} disabled={(Boolean(q.crossesBorder) && papersGaps(f.papers).length > 0) || (Boolean(q.withinUnion) && !f.noGoodsWithOwnRules)}>
              {t('vendor.mint.mintCta')}
            </Button>
          </div>
        </>
      ) : null}

      <div class="scr__foot">
        <Button variant="link" full={false} onClick={() => actions.toStep('origin')}>
          {t('vendor.mint.changeDropoff')}
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ label -- */

function LabelStep({ state, actions }: MintScreenProps) {
  const t = useT();
  // 2026-11-02 — the label in the slide-up, on its page as it will print (the owner: "the print function in slide up").
  const paper = usePaper();
  const m = state.minted;
  if (!m) return null;
  const svg = m.label?.svg ?? null;

  // Drawn when the parcel was made: in hand, so nothing is fetched.
  const openLabel = () => paper.show(t('common.doc.label'), async () => labelGot(svg, `${t('common.doc.label')} — ${m.parcel.parcelId}`, t('common.doc.labelGone')));

  return (
    <div class="scr">
      <StepDots at={5} />
      <h1 class="scr__title">{m.paid ? t('vendor.mint.labelTitlePaid') : t('vendor.mint.labelTitleUnpaid')}</h1>

      {state.error ? <ErrorNote error={state.error} /> : null}

      {m.paid && svg ? (
        <>
          {/* Trusted markup: the SVG comes from OUR backend's label endpoint, nothing user-authored. */}
          <div class="labelbox" dangerouslySetInnerHTML={{ __html: svg }} />
          <div class="scr__cta">
            <Button onClick={openLabel}>{t('vendor.mint.openPrint')}</Button>
            {/* Round 27 — the same label for a thermal label printer (ZPL), 100 × 150 mm. */}
            <Button variant="link" busy={state.busy === `thermal:${m.parcel.parcelId}`} onClick={() => void actions.thermalOrderLabel(m.parcel.parcelId)}>
              {t('vendor.mint.thermal')}
            </Button>
          </div>
        </>
      ) : null}

      {/* Round 13 — its papers abroad: three copies, printed with the label and put in the pouch. */}
      {m.parcel.customs ? (
        <Card label={t('vendor.papers.title')}>
          <p class="card__note">{t('vendor.papers.printNote')}</p>
          <Button variant="outline" onClick={() => void actions.printPapers(m.parcel.parcelId)}>
            {t('vendor.papers.print')}
          </Button>
        </Card>
      ) : null}

      {!m.paid ? (
        <>
          <Note tone="warn" icon="wallet" title={t('vendor.mint.noPrepayTitle')} detail={t('vendor.mint.noPrepayDetail')} />
          <div class="scr__cta">
            <Button busy={state.busy === `settle:${m.parcel.parcelId}`} onClick={() => void actions.settleOrder(m.parcel.parcelId)}>
              {t('vendor.payNow')}
            </Button>
          </div>
        </>
      ) : null}

      {/* Reading B — handed in at a hub, in bulk: booked on an arrival from the Dock screen. */}
      {m.parcel.handInMdpId ? (
        <Note
          tone="info"
          icon="truck"
          title={t('vendor.mint.handInTitle', { hub: state.hubOptions?.find((h) => h.mdpId === m.parcel.handInMdpId)?.name ?? m.parcel.handInMdpId })}
          detail={t('vendor.mint.handInDetail')}
        />
      ) : null}

      {m.parcel.collectionCode ? <CodeCard label={t('vendor.buyerCollectionCode')} code={m.parcel.collectionCode} scanAs="collect" /> : null}

      {/* DT — the parcel is born with a digital twin that already knows its route. */}
      {state.mintedJourney ? (
        <Card title={t('vendor.mint.plannedJourney')}>
          <p class="t-body">{state.mintedJourney.hops.join(' → ')}</p>
          <p class="card__note">
            {state.mintedJourney.mdpRouted ? t('vendor.mint.routedHub') : t('vendor.mint.directHop')}
            {state.mintedJourney.pickupReadyAt ? t('vendor.mint.readyAround', { time: new Date(state.mintedJourney.pickupReadyAt).toLocaleString(readerLocale()) }) : ''}
          </p>
        </Card>
      ) : null}

      <Card label={t('vendor.mint.keepRecords')}>
        <div class="kv">
          <span>{t('vendor.parcel')}</span>
          <b class="mono-t">{m.parcel.parcelId}</b>
        </div>
        {m.parcel.did ? (
          <div class="kv">
            <span>{t('vendor.mint.shipmentIdTwin')}</span>
            <b class="mono-t">{m.parcel.did}</b>
          </div>
        ) : null}
        {m.parcel.trackingKey ? (
          <div class="kv">
            <span>{t('vendor.trackingKey')}</span>
            <b class="mono-t">{m.parcel.trackingKey}</b>
          </div>
        ) : null}
        {m.parcel.shipmentCost != null ? (
          <div class="kv">
            <span>{t('vendor.mint.billed')}</span>
            <b>{money(m.parcel.shipmentCost, m.parcel.currency)}</b>
          </div>
        ) : null}
      </Card>

      <Button variant="outline" onClick={() => actions.startMint()}>
        {t('vendor.mint.shipAnother')}
      </Button>

      <div class="scr__foot">
        <Button variant="link" full={false} onClick={() => actions.go('orders')}>
          {t('vendor.backToOrders')}
        </Button>
      </div>
      <PaperSheet state={paper} />
    </div>
  );
}
