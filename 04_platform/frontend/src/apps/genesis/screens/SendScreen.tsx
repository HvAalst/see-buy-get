import { useStep } from '../../../shared/steps';
import { PayOnlineCard } from './PayOnline';
import { CarrierOffers, howPaid, offersAloud } from './CarrierOffers';
import { WaitingCard } from './WaitingCard';
import { TrackingCode } from './TrackingCode';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Checklist, ErrorNote, Icon, Listing, Note, OsmCredit, PlaceMap, Pill, ReadAloud, ShopDetailSheet, PhoneField, WeightInput } from '../../../shared/ui';
import { useT, readerLocale } from '../../../shared/i18n';
import { fromPlaceWords } from '../../../shared/placewords';
import type { GeoPoint } from '../../../shared/geo';
import { bookWaitsFor, carrierChosen, closedDaysLine, carriersLine, coverLine, dimsBlocker, hoursNowLine, journeyLine, lockedPrice, mintChecklist, mintTaxLine, money, pointDistance, pointLine, quoteSummary, reputationLine, selectablePoints, servingSince, shopsInTown, sizeMeta, taxLine, toPay, type Translate } from '../logic';
import type { NetworkPoint } from '../types';
import type { SendActions, SendState } from '../useSendApp';
import { SizePriceNote } from '../../../shared/SizePriceNote';
import { ForbiddenGoods } from '../../../shared/ui/ForbiddenGoods';
import { GoodsWord } from '../../../shared/ui/GoodsWord';
import { frontDoorUrl } from '../../../shared/frontDoor';
import { ShopWeek } from '../../../shared/ui/ShopWeek';
import { closuresWithin } from '../../../shared/shopWeek';
import { KeptNote } from '../../../shared/ui/KeptNote';
import { sendVisitor } from '../api';

export interface SendScreenProps {
  state: SendState;
  actions: SendActions;
  /** 2026-12-26 — what was filled in before is back: said on the first step, with the way to start again. */
  parcelBack?: boolean;
}

/**
 * The SEE of See-Buy-Get, now a real booking (PG3): measure the parcel → drop-off shop →
 * delivery shop → the price — and a signed-in sender carries on: receiver → MINT. The mint
 * is the identical genesis the vendor console gets, so the flow ends with the label on
 * their own phone, not a "pay there and hope" checklist. Guests still price + walk up.
 */
export function SendScreen({ state, actions, parcelBack = false }: SendScreenProps) {
  // This is the app's first screen: a parcel is begun once something of it was typed.
  useStep('send-parcel', state.step === 'done' ? null : state.step === 'quote' ? 'price' : state.step !== 'parcel' ? state.step : Object.values(state.dims).some((v) => v.trim()) && 'parcel');
  switch (state.step) {
    case 'parcel':
      return <ParcelStep state={state} actions={actions} parcelBack={parcelBack} />;
    case 'from':
      return <PointStep state={state} actions={actions} kind="from" />;
    case 'to':
      return <PointStep state={state} actions={actions} kind="to" />;
    case 'quote':
      return <QuoteStep state={state} actions={actions} />;
    case 'book':
      return <BookStep state={state} actions={actions} />;
    default:
      return <DoneStep state={state} actions={actions} />;
  }
}

function StepDots({ at }: { at: number }) {
  const t = useT();
  return (
    <div class="dots" role="img" aria-label={t('send.stepDots', { at })}>
      {[1, 2, 3, 4].map((n) => (
        <span key={n} class={`dots__dot${n === at ? ' dots__dot--on' : n < at ? ' dots__dot--done' : ''}`} />
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------- parcel -- */

/**
 * 2026-12-28 — SEEBUYGET.COM/SEND, FOR SOMEBODY WHO SCANNED THE POSTER (the owner: the Send code "should land on SeeBuyGet.com/send and
 * get their content there"). They met four boxes to measure a parcel in and nothing that said what this is. Now what it is, in one
 * sentence and three steps, above the same first step. Without a shop to send from, no button promises a price.
 */
function SendWelcome({ onStart }: { onStart?: () => void }) {
  const t = useT();
  return (
    <section class="sendhi">
      <h1 class="scr__title">{t('send.welcome.title')}</h1>
      <p class="sendhi__lede">{t('send.welcome.lede')}</p>
      <ol class="sendhi__steps">
        <li>{t('send.welcome.step1')}</li>
        <li>{t('send.welcome.step2')}</li>
        <li>{t('send.welcome.step3')}</li>
      </ol>
      {onStart ? (
        <div data-tap="start">
          <Button onClick={onStart} chevron={false}>
            {t('send.welcome.start')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function ParcelStep({ state, actions, parcelBack = false }: SendScreenProps) {
  const t = useT();
  const blocked = dimsBlocker(state.dims, t);
  const derived = state.derived;
  // NO SHOP YET, SAID BEFORE ANYBODY MEASURES (2026-10-25: on the empty live network a newcomer measured a parcel and
  // only then read "no shops"). The shops are asked for as this step opens; with none at all, the step says so first.
  useEffect(() => {
    if (state.pointsState === 'idle') void actions.loadPoints();
  }, []);
  const noShops = state.pointsState === 'ready' && state.points.length === 0;
  // 2026-12-28 — new here: nobody signed in, followed a parcel or began one on this browser, and no towns came along from the front page's price.
  const [visitor] = useState(() => sendVisitor() && !parcelBack && !state.carried?.from && !state.carried?.to && !Object.values(state.dims).some((v) => v.trim()));
  const newHere = visitor && !state.identity && !state.restoring && !parcelBack;
  /** The first box to fill in, brought into view: the phone's keyboard opens on it. */
  const toMeasure = () => {
    const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('send-measure')?.scrollIntoView?.({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    document.getElementById('send-dim-l')?.focus({ preventScroll: true });
  };

  return (
    <div class="scr">
      {newHere ? <SendWelcome onStart={noShops ? undefined : toMeasure} /> : null}
      <StepDots at={1} />
      {newHere ? <h2 class="scr__title" id="send-measure">{t('send.parcel.title')}</h2> : <h1 class="scr__title">{t('send.parcel.title')}</h1>}
      <p class="scr__lede">{t('send.parcel.lede')}</p>
      <KeptNote back={parcelBack} onAgain={actions.startAgain} />

      {noShops ? (
        <>
          <Note tone="warn" icon="home" title={t('send.parcel.noShopsTitle')} detail={t('send.parcel.noShopsDetail')} />
          {/* An address and not a button (2026-12-28): a visit goes along over a link only (shared/visits.ts). */}
          <a class="btn btn--link" href="/for/shops/">
            <Icon name="home" size={20} class="btn__ic" />
            <span>{t('send.parcel.noShopsJoin')}</span>
          </a>
        </>
      ) : null}

      <Card label={t('send.parcel.measurements')}>
        <div class="dims" data-tap="measure">
          {(
            [
              ['l', 'send.parcel.dimL'],
              ['w', 'send.parcel.dimW'],
              ['h', 'send.parcel.dimH'],
            ] as const
          ).map(([k, labelKey]) => (
            <div key={k} class="field">
              <label class="field__label" for={`send-dim-${k}`}>
                {t(labelKey)}
              </label>
              <input
                id={`send-dim-${k}`}
                class="input"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.1"
                value={state.dims[k]}
                onInput={(e) => actions.setDims({ [k]: e.currentTarget.value } as never)}
              />
            </div>
          ))}
          {/* 2026-11-05 — the weight in kilograms or grams (a letter is 20 g, not 0.02 kg); the form still holds kilograms. */}
          <div class="field">
            <label class="field__label" for="send-dim-kg">
              {t('send.parcel.dimKg')}
            </label>
            <WeightInput id="send-dim-kg" value={state.dims.kg} onInput={(kg) => actions.setDims({ kg } as never)} />
          </div>
        </div>
        {derived ? <Pill tone={derived.dedicated ? 'warn' : 'info'}>{`${sizeMeta(derived.size, t).label} — ${sizeMeta(derived.size, t).hint}`}</Pill> : <p class="card__note">{t('send.parcel.fillHint')}</p>}
        <label class="checkline" style="margin-top:12px">
          <input type="checkbox" checked={state.fragile} onChange={(e) => actions.setFragile(e.currentTarget.checked)} />
          <span>{t('send.parcel.fragile')}</span>
        </label>
      </Card>

      {derived?.dedicated ? (
        <>
          <Note
            tone="warn"
            icon="truck"
            title={t('send.parcel.dedicatedTitle')}
            detail={<Abbreviated text={t('send.parcel.dedicatedDetail')} />}
          />
          {/* 2026-11-13 — and the way on: post it as a load, for drivers to name a price (unusual loads, U5). */}
          <Button variant="outline" chevron={false} onClick={() => actions.go('load')}>
            {t('send.load.entryButton')}
          </Button>
        </>
      ) : (
        <div class="linkcol">
          <Button variant="link" icon="truck" onClick={() => actions.go('load')}>
            {t('send.load.entry')}
          </Button>
        </div>
      )}

      {state.deriveError ? <ErrorNote error={state.deriveError} onRetry={() => void actions.submitParcel()} /> : null}

      {newHere ? null : (
        <Card title={t('send.parcel.howTitle')} tone="soft">
          <Checklist items={[t('send.parcel.howPrice'), state.identity ? t('send.parcel.howBook') : t('send.parcel.howWalkUp'), t('send.parcel.howCollect')]} />
        </Card>
      )}

      <div class="scr__cta">
        <Button busy={state.deriveBusy} disabled={Boolean(blocked) || Boolean(derived?.dedicated) || noShops} onClick={() => void actions.submitParcel()}>
          {t('send.parcel.continue')}
        </Button>
        {blocked || noShops ? <p class="hint" style="margin-top:8px">{noShops ? t('send.parcel.noShopsBlock') : blocked}</p> : null}
      </div>

      <div class="scr__foot">
        <ReadAloud text={() => t('send.parcel.aloud')} label={t('send.readAloud')} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ from / to -- */

function PointStep({ state, actions, kind }: SendScreenProps & { kind: 'from' | 'to' }) {
  const t = useT();
  const from = kind === 'from';
  /**
   * WHERE, SHOWN RATHER THAN SPELLED (the user, 2026-10-25: three words were "nearly mission impossible for new comers
   * and they have no way to confirm if their guess is right. A map is the better option and a toggle for an address").
   *
   * On the map: tap where you are — or let the phone say — and the place is marked and the shops re-order nearest
   * first. An address: typed, found, and marked on the same map, which can be tapped to correct it; a shop's three
   * words, as on its sign, still work in that box. Either way the place only orders the list: a tapped point and the
   * phone's position stay on the phone, and a typed address is looked up and kept with nobody.
   */
  const [how, setHow] = useState<'map' | 'address'>('map');
  const [here, setHere] = useState<GeoPoint | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [addressText, setAddressText] = useState('');
  const [finding, setFinding] = useState(false);
  const [locating, setLocating] = useState(false);
  // G4 — the shop whose detail sheet is open (tapping a map pin previews it before committing). The list
  // rows still commit directly; the map is the "look before you leap" surface.
  const [openShop, setOpenShop] = useState<string | null>(null);
  const near = here;
  // 2026-11-05 — the drop-off shop is offered for the collection too: collected where it is dropped off, one stop (it was
  // left out of the list).
  const points = selectablePoints(state.points, undefined, near);
  // 2026-12-17 — the town the front page's price was seen for (`?from=&to=`): its shops are offered first, the sender still picks
  // one, and every shop is one tap away. A town unknown here, or with no shop taking parcels, is as if none was carried.
  // One step's "every shop" is not the other's: the same screen serves both.
  const [everyShop, setEveryShop] = useState({ from: false, to: false });
  const inTown = everyShop[kind] ? [] : shopsInTown(points, from ? state.carried.from : state.carried.to);
  const offered = inTown.length ? inTown : points;
  const mark = (point: GeoPoint, words: string) => {
    setHere(point);
    setSaid(words);
  };
  /** The phone's own position — asked only when the button is pressed, and never sent anywhere. */
  const useMine = () => {
    if (!globalThis.navigator?.geolocation) {
      setSaid(t('send.point.mineFailed'));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        mark({ lat: pos.coords.latitude, lng: pos.coords.longitude }, t('send.point.mineFound'));
      },
      () => {
        setLocating(false);
        setSaid(t('send.point.mineFailed'));
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  };
  const find = async () => {
    const q = addressText.trim();
    if (!q) return;
    // A shop's three words, read off its sign: a place already, no lookup needed.
    const words = fromPlaceWords(q);
    if (words) {
      mark(words, t('send.point.foundWords'));
      return;
    }
    setFinding(true);
    const found = await actions.findPlace(q);
    setFinding(false);
    if (!found) {
      setSaid(t('send.point.notFound'));
      return;
    }
    const where = found.matched ?? q;
    mark(found.location, found.confidence === 'exact' ? t('send.point.foundExact', { where }) : t('send.point.foundApprox', { where }));
  };
  const picked = from ? state.fromDid : state.toDid;
  const pick = (did: string) => (from ? actions.pickFrom(did) : actions.pickTo(did));
  const preview = openShop ? points.find((p) => p.did === openShop) ?? null : null;

  return (
    <div class="scr">
      <StepDots at={from ? 2 : 3} />
      <h1 class="scr__title">{from ? t('send.point.titleFrom') : t('send.point.titleTo')}</h1>
      <p class="scr__lede">{from ? t('send.point.ledeFrom') : t('send.point.ledeTo')}</p>
      {/* 2026-11-24 — always beside the shops (route plan part 9; the owner: "Always, beside shops"): a load instead, picked up and
          delivered where the person says — to another EU country too, where no shop or hub is near. */}
      <div class="linkcol">
        <Button variant="link" icon="truck" onClick={() => actions.go('load')}>
          {t('send.point.asLoad')}
        </Button>
      </div>
      {inTown.length ? (
        <p class="hint" role="status">
          {t('send.point.inTown', { town: inTown[0].zone, count: inTown.length })}{' '}
          <button type="button" class="linkbtn" onClick={() => setEveryShop((e) => ({ ...e, [kind]: true }))}>
            {t('send.point.everyShop')}
          </button>
        </p>
      ) : null}

      {state.pointsState === 'loading' ? <p class="hint">{t('send.point.finding')}</p> : null}
      {state.pointsState === 'error' && state.pointsError ? <ErrorNote error={state.pointsError} onRetry={() => void actions.loadPoints()} /> : null}
      {state.pointsState === 'ready' && points.length === 0 ? (
        <Card>
          <p class="t-body">{t('send.point.none')}</p>
        </Card>
      ) : null}

      {/* How to say where: the map first, an address the other way (the user, 2026-10-25). With no shop at all there is
          nothing to be near, and a map switch with no map under it is a broken screen: neither is offered. */}
      {state.pointsState === 'ready' && state.points.length === 0 ? null : (
      <>
      <div class="seg" role="group" aria-label={t('send.point.howAria')}>
        <button type="button" class={`seg__btn${how === 'map' ? ' seg__btn--on' : ''}`} aria-pressed={how === 'map'} onClick={() => setHow('map')}>
          <Icon name="pin" size={18} /> {t('send.point.byMap')}
        </button>
        <button type="button" class={`seg__btn${how === 'address' ? ' seg__btn--on' : ''}`} aria-pressed={how === 'address'} onClick={() => setHow('address')}>
          <Icon name="search" size={18} /> {t('send.point.byAddress')}
        </button>
      </div>

      {how === 'map' ? (
        <div class="send__where">
          <p class="card__note">{from ? t('send.point.tapFrom') : t('send.point.tapTo')}</p>
          {/* Only for the sender's own place: the receiver is not where this phone is. */}
          {from ? (
            <Button variant="outline" full={false} chevron={false} busy={locating} onClick={useMine}>
              {t('send.point.useMine')}
            </Button>
          ) : null}
        </div>
      ) : (
        <form
          class="send__where"
          onSubmit={(e) => {
            e.preventDefault();
            void find();
          }}
        >
          <label class="field__label" for={`where-${kind}`}>
            {from ? t('send.point.addressFrom') : t('send.point.addressTo')}
          </label>
          <div class="findrow">
            <input
              id={`where-${kind}`}
              class="input"
              value={addressText}
              onInput={(e) => setAddressText(e.currentTarget.value)}
              placeholder={t('send.point.addressPh')}
              autocomplete="street-address"
              enterkeyhint="search"
            />
            <Button type="submit" variant="outline" full={false} chevron={false} busy={finding} disabled={!addressText.trim()}>
              {t('send.point.find')}
            </Button>
          </div>
          {/* Where an address is found, credited as its keepers ask (the user, 2026-10-25: OpenStreetMap's service). */}
          <OsmCredit />
        </form>
      )}
      </>
      )}

      {offered.length ? (
        <PlaceMap
          label={near ? t('send.point.mapLabelHere', { count: offered.length }) : t('send.point.mapLabel', { count: offered.length })}
          pins={offered.filter((p) => p.location && p.openState === 'open').map((p) => ({ id: p.did, label: p.shopName, point: p.location! }))}
          selectedId={openShop ?? picked}
          onPick={setOpenShop}
          reference={near}
          // Once a place is marked, the map frames it and the three shops nearest to it, close enough to check it is right.
          nearest={3}
          // A tap anywhere but a shop marks the place — the way to correct a found address, too.
          onDrop={(p) => mark(p, t('send.point.markedTap'))}
        />
      ) : null}
      {said ? (
        <p class="card__note" role="status">
          {said}
        </p>
      ) : null}

      <Listing rows={offered} words={(p) => [p.shopName, p.formerly, p.zone, p.landmark]}>
        {(shown) => (
      <div class="rows" role="list">
        {shown.map((p) => (
          <PointRow key={p.did} point={p} picked={picked === p.did} away={pointDistance(p, near)} full={from && p.freeSlots === 0} tooHeavy={tooHeavyFor(p, state.dims.kg)} onPick={() => pick(p.did)} />
        ))}
      </div>
        )}
      </Listing>

      <div class="scr__foot">
        <Button variant="link" icon="chevronLeft" full={false} onClick={() => actions.backTo(from ? 'parcel' : 'from')}>
          {t('send.point.back')}
        </Button>
        <ReadAloud
          text={() =>
            `${t('send.point.aloudCount', { count: offered.length })} ${near ? t('send.point.aloudNearest') : ''} ${from ? t('send.point.aloudPickFrom') : t('send.point.aloudPickTo')}`
          }
          label={t('send.readAloud')}
        />
      </div>

      {/* G4 — tap a pin on the map to preview the shop (price, distance, rating) before committing. The
          list rows still commit directly; the shared sheet is the same on every shop picker (G4b). */}
      <ShopDetailSheet
        open={!!preview}
        title={preview?.shopName ?? t('send.point.sheetTitle')}
        subtitle={preview ? [preview.landmark, t('send.zone', { zone: preview.zone })].filter(Boolean).join(' · ') : undefined}
        lines={preview ? shopFacts(preview, pointDistance(preview, near), t) : []}
        // 2026-12-17 — its whole week, today marked, on its own clock; the closures it planned within a fortnight by their dates.
        extra={preview ? <ShopWeek card={{ week: preview.week, clock: preview.clock, closedDays: preview.closures }} /> : null}
        location={preview?.location ?? null}
        onChoose={preview ? () => { const did = preview.did; setOpenShop(null); pick(did); } : undefined}
        chooseLabel={t('send.point.choose')}
        // 2026-11-05 — a drop-off shop with no place left to hold for a new booking is not chosen (pre-drop-off).
        chooseDisabled={preview?.openState === 'closed' || (from && preview?.freeSlots === 0)}
        onClose={() => setOpenShop(null)}
      />
    </div>
  );
}

/** The detail lines a shop's public profile shows (what the row can't): price, distance, open state, slots,
 *  reputation (honest "New" when unrated) and how long it has served. REP1 turns this preview into a real
 *  public profile the sender can weigh before committing. */
function shopFacts(shop: NetworkPoint, away: string | null, t: Translate): string[] {
  return [
    t('send.point.factHandle', { price: money(shop.pricePerParcel, shop.currency) }),
    away ? t('send.point.factAway', { dist: away }) : t('send.point.factZone', { zone: shop.zone }),
    // 2026-12-17 — its hours said, never chosen by: "Closed now, opens at 08:00" while the choose button stays.
    shop.openState === 'open' ? (hoursNowLine(shop, t, readerLocale()) ?? t('send.point.openNow')) : t('send.point.closedNow'),
    // 2026-12-15 (E6) — the next days it planned to be closed: whole days, never why. 2026-12-17 — once: a closure within a fortnight
    // is said under its week (ShopWeek), one further off here.
    ...(!closuresWithin(shop.closures, shop.clock, Date.now()).length && closedDaysLine(shop, t) ? [closedDaysLine(shop, t)!] : []),
    ...(shop.freeSlots != null ? [shop.freeSlots === 1 ? t('send.point.slotOne', { count: shop.freeSlots }) : t('send.point.slotMany', { count: shop.freeSlots })] : []),
    reputationLine(shop.rating, t), // REP1 — always shown, honest about the cold start
    ...(servingSince(shop.since, t) ? [servingSince(shop.since, t)!] : []),
    // 2026-11-13 — what its tools let it take (the owner: "shop and hub tools").
    ...(shop.maxParcelKg != null ? [t('send.point.factMaxKg', { kg: shop.maxParcelKg })] : []),
    ...(shop.printsLabels ? [t('send.point.factPrints')] : []),
    ...(shop.weighs ? [t('send.point.factWeighs')] : []),
  ];
}

/** 2026-11-13 — the parcel is heavier than this shop's tools let it take (T3): shown, and not offered. */
export function tooHeavyFor(point: Pick<NetworkPoint, 'maxParcelKg'>, kgText: string): boolean {
  const kg = Number(String(kgText ?? '').replace(',', '.'));
  return point.maxParcelKg != null && kg > 0 && kg > point.maxParcelKg;
}

function PointRow({ point, picked, away, full, tooHeavy, onPick }: { point: NetworkPoint; picked: boolean; away: string | null; full?: boolean; tooHeavy?: boolean; onPick: () => void }) {
  const t = useT();
  const closed = point.openState === 'closed';
  const hours = closed || full ? null : hoursNowLine(point, t, readerLocale());
  if (tooHeavy && !closed) {
    return (
      <button type="button" class="row" disabled aria-pressed={false}>
        <span class="row__ic">
          <Icon name="home" size={24} />
        </span>
        <span class="row__body">
          <span class="row__t">{point.shopName}</span>
          {point.formerly ? <span class="row__s">{t('shop.formerly', { name: point.formerly })}</span> : null}
          <span class="row__s">{t('send.point.factMaxKg', { kg: point.maxParcelKg ?? 0 })}</span>
        </span>
        <span class="row__end">
          <Pill tone="idle" dot>
            {t('send.point.tooHeavy')}
          </Pill>
        </span>
      </button>
    );
  }
  return (
    <button type="button" class="row" disabled={closed || full} aria-pressed={picked} onClick={onPick}>
      <span class="row__ic">
        <Icon name={picked ? 'check' : 'home'} size={24} />
      </span>
      <span class="row__body">
        <span class="row__t">{point.shopName}</span>
        {/* 2026-12-09 — found by its former name for 90 days after a rename, its name now first (P3). */}
        {point.formerly ? <span class="row__s">{t('shop.formerly', { name: point.formerly })}</span> : null}
        <span class="row__s">{closed ? t('send.point.closedNow') : full ? t('send.point.fullNow') : `${away ? `${away} · ` : ''}${pointLine(point, t)}`}</span>
        {/* 2026-12-17 — its hours, said beside: a shop closed by its hours is still picked for tomorrow's drop-off. */}
        {hours ? <span class="row__s">{hours}</span> : null}
      </span>
      <span class="row__end">
        {closed || full ? (
          <Pill tone="idle" dot>
            {closed ? t('send.point.closed') : t('send.point.full')}
          </Pill>
        ) : (
          <Icon name="chevronRight" size={22} />
        )}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ quote -- */

function QuoteStep({ state, actions }: SendScreenProps) {
  const t = useT();
  const q = state.quote;
  // 2026-12-26 — where we only match: the carriers' own prices, and the one the sender takes (CarrierOffers.tsx).
  const cq = q ? null : state.carrierQuote;
  const seller = carrierChosen(cq, state.carrierId);
  const from = state.points.find((p) => p.did === state.fromDid);
  const signedIn = Boolean(state.identity);

  return (
    <div class="scr">
      <StepDots at={4} />
      <h1 class="scr__title">{t(cq && cq.carriers.length > 1 ? 'send.carrier.titleMany' : 'send.quote.title')}</h1>

      {/* Which carriers set the price (the user, 2026-10-25: "the asker should be able to filter quotations from 'near
          me'"): all that can carry it, or only those near the shop it starts from. Outside the price, so it stays put
          while the price is asked again. A shop with no place on record offers no "near me". Not where the country's price card
          prices it (2026-11-08): whoever carries it, the price is the card's. */}
      {from?.location && !q?.zone && !cq ? (
        <div class="seg" role="group" aria-label={t('send.quote.carriersAria')}>
          <button type="button" class={`seg__btn${state.nearMe ? '' : ' seg__btn--on'}`} aria-pressed={!state.nearMe} onClick={() => actions.setNearMe(false)}>
            <Icon name="truck" size={18} /> {t('send.quote.allCarriers')}
          </button>
          <button type="button" class={`seg__btn${state.nearMe ? ' seg__btn--on' : ''}`} aria-pressed={state.nearMe} onClick={() => actions.setNearMe(true)}>
            <Icon name="pin" size={18} /> {t('send.quote.nearMe')}
          </button>
        </div>
      ) : null}

      {state.quoteState === 'loading' ? <p class="hint">{t('send.quote.working')}</p> : null}
      {state.quoteState === 'error' && state.quoteError ? <ErrorNote error={state.quoteError} onRetry={actions.retryQuote} asSaid={state.quoteError.code === 'FORBIDDEN'} /> : null}

      {/* The market moved between the price and the mint — we bounced back here with the fresh price to re-confirm. */}
      {state.mintError?.code === 'PRICE_CHANGED' ? (
        <Note tone="warn" icon="wallet" title={t('send.quote.changedTitle')} detail={t(cq ? 'send.carrier.changed' : 'send.quote.changedDetail')} />
      ) : cq && state.mintError ? (
        <ErrorNote error={state.mintError} asSaid />
      ) : null}

      {cq ? (
        <>
          <CarrierOffers q={cq} chosen={state.carrierId} onPick={actions.pickCarrier} />
          {signedIn || !seller ? null : (
            <Card title={t('send.quote.nextTitle')}>
              <Checklist items={[t('send.quote.nextTake', { shop: from?.shopName ?? t('send.dropShop') }), howPaid(seller, t), t('send.quote.nextCode')]} />
            </Card>
          )}
        </>
      ) : null}

      {q ? (
        <>
          <div class="prices">
            <div class="price price--lead">
              <span class="price__title">{t('send.quote.priceTitle')}</span>
              <span class="price__total">{money(lockedPrice(q, t).total, q.currency)}</span>
              <span class="price__sub">{lockedPrice(q, t).sub}</span>
              {/* The tax the price already contains — named, never added on at the end. Rendered only when
                  there is one, which today is nowhere: a line reading zero is noise on a receipt. */}
              {taxLine(q, t) ? <span class="price__sub">{taxLine(q, t)}</span> : null}
              {/* What happens if we break it — the one line on this card about things going wrong. */}
              {coverLine(q, t) ? <span class="price__sub">{coverLine(q, t)}</span> : null}
            </div>
          </div>
          {carriersLine(q, from?.shopName ?? t('send.dropShop'), t) ? (
            <p class="card__note" role="status">
              {carriersLine(q, from?.shopName ?? t('send.dropShop'), t)}
            </p>
          ) : null}

          <Card label={t('send.quote.journey')}>
            <p class="t-body">{journeyLine(q)}</p>
            <p class="card__note">{t('send.quote.about', { km: Math.round(q.totalKm), fees: money(q.nodeFees, q.currency) })}</p>
            {/* The tier is on the parcel step as a Pill, so without this the price looks like the tier's
                price. It is not — the tier is what the network will HANDLE it as; the price follows the
                centimetres. Said only when it is true, so it never becomes a line nobody reads. */}
            {q.factorBasis === 'measured' ? <p class="card__note">{t('send.quote.measuredPrice')}</p> : null}
            {/* …and which of the two set it, size or weight, with the rule a tap away (2026-10-27). */}
            <SizePriceNote chargedBy={q.chargedBy} />
          </Card>

          {/* 2026-12-18 — what waiting at the shop it goes to costs, said before anybody books: the days free, a day after them, who pays,
              and what happens when nobody comes (the server's figures). Nothing where a day costs nothing there. */}
          <WaitingCard waiting={q.waiting} reader="sender" />

          {signedIn ? null : (
            <Card title={t('send.quote.nextTitle')}>
              <Checklist
                items={[
                  t('send.quote.nextTake', { shop: from?.shopName ?? t('send.dropShop') }),
                  t('send.quote.nextPay'),
                  t('send.quote.nextCode'),
                ]}
              />
            </Card>
          )}
        </>
      ) : null}

      {q || cq ? (
        <div class="scr__cta">
          {signedIn ? (
            <Button disabled={!q && !seller} onClick={actions.toBook}>
              {t('send.quote.book')}
            </Button>
          ) : (
            <Button disabled={!q && !seller} onClick={() => actions.go('account')}>
              {t('send.quote.signIn')}
            </Button>
          )}
          {!q && !seller ? <p class="hint" style="margin-top:8px">{t('send.carrier.chooseFirst')}</p> : null}
        </div>
      ) : null}

      <div class="scr__foot">
        <Button variant="link" icon="home" full={false} onClick={() => actions.backTo('to')}>
          {t('send.quote.changeShop')}
        </Button>
        <Button variant="link" icon="wallet" full={false} onClick={actions.startAgain}>
          {t('send.quote.another')}
        </Button>
        <ReadAloud text={() => (q ? quoteSummary(q, t) : cq ? offersAloud(cq, t) : t('send.quote.aloudLoading'))} label={t('send.readAloud')} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- book -- */

function BookStep({ state, actions }: SendScreenProps) {
  const t = useT();
  const q = state.quote;
  // 2026-12-26 — what is paid, and to whom: our price, or the carrier the sender chose where we only match.
  const pay = toPay(state);
  const seller = q ? null : carrierChosen(state.carrierQuote, state.carrierId);
  const from = state.points.find((p) => p.did === state.fromDid);
  const to = state.points.find((p) => p.did === state.toDid);
  // 2026-11-23 — to another EU country: the sender's word on what it holds, before the label (step 3b).
  const { ready, hint } = bookWaitsFor({ receiverMobile: state.receiverMobile, quote: q, noGoodsWithOwnRules: state.noGoodsWithOwnRules, nothingForbidden: state.nothingForbidden });

  return (
    <div class="scr">
      <h1 class="scr__title">{t('send.book.title')}</h1>
      <p class="scr__lede">{t('send.book.lede')}</p>

      <Card label={t('send.book.receiver')}>
        <div class="field">
          <label class="field__label" for="rcv-phone">
            {t('send.book.phoneLabel')}
          </label>
          <PhoneField id="rcv-phone" value={state.receiverMobile} onInput={(v) => actions.setReceiver(v)} autoComplete="off" />
        </div>
        <Button variant="link" icon="person" full={false} onClick={() => void actions.pickReceiverContact()}>
          {t('send.pickContacts')}
        </Button>
      </Card>

      <Card label={t('send.book.yourSend')}>
        <div class="kv">
          <span>{t('send.book.from')}</span>
          <b>{from?.shopName ?? '—'}</b>
        </div>
        <div class="kv">
          <span>{t('send.book.to')}</span>
          <b>{to?.shopName ?? '—'}</b>
        </div>
        {/* The one shop at both ends (2026-11-05): no bus, the shop's fee once — said, so the low price is not a surprise. */}
        {from && to && from.did === to.did ? <p class="card__note">{t('send.book.sameShop')}</p> : null}
        {state.derived ? (
          <div class="kv">
            <span>{t('send.book.size')}</span>
            <b>{sizeMeta(state.derived.size, t).label}</b>
          </div>
        ) : null}
        {seller ? (
          <div class="kv">
            <span>{t('send.carrier.label')}</span>
            <b>{seller.name}</b>
          </div>
        ) : null}
        {pay ? (
          <div class="kv">
            <span>{t('send.youPay')}</span>
            <b>{money(pay.total, pay.currency)}</b>
          </div>
        ) : null}
        {q && taxLine(q, t) ? <p class="card__note">{taxLine(q, t)}</p> : null}
        {seller ? <p class="card__note">{`${howPaid(seller, t)} ${t('send.carrier.answers')}`}</p> : null}
      </Card>

      <ForbiddenGoods said={state.nothingForbidden} onChange={actions.setNothingForbidden} />
      {q?.withinUnion ? <GoodsWord passage={q.withinUnion} said={state.noGoodsWithOwnRules} onChange={actions.setGoodsWord} /> : null}
      {/* 2026-11-23 — how it goes: one price, the route's drivers, its central hub (the plan, step 3d). */}
      {q?.withinUnion ? (
        <p class="hint">
          <a href={`${frontDoorUrl()}help/parcel-in-the-eu/`} target="_blank" rel="noopener">
            {t('send.road.how')}
          </a>
        </p>
      ) : null}

      {state.mintError ? <ErrorNote error={state.mintError} /> : null}

      <div class="scr__cta">
        <Button busy={state.mintBusy} disabled={!ready} onClick={() => void actions.submitMint()}>
          {t('send.book.makeLabel')}
        </Button>
        {hint ? <p class="hint" style="margin-top:8px">{t(hint)}</p> : null}
      </div>

      <div class="scr__foot">
        <Button variant="link" icon="wallet" full={false} onClick={() => actions.backTo('quote')}>
          {t('send.book.backToPrice')}
        </Button>
        <ReadAloud text={() => t('send.book.aloud', { price: pay ? money(pay.total, pay.currency) : t('send.book.thePrice'), shop: from?.shopName ?? t('send.book.theShop') })} label={t('send.readAloud')} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- done -- */

function DoneStep({ state, actions }: SendScreenProps) {
  const t = useT();
  const m = state.minted;
  // The shop the parcel was actually minted at — snapshotted at mint, immune to any later back-navigation.
  const fromName = state.mintedFromName ?? t('send.dropShop');
  if (!m) return null;
  // 2026-11-20 — a code to show at the shop, not a label (P4-e): the shop prints the label once the sender has paid there.
  const svg = m.code?.svg ?? null;
  const carrier = m.parcel.dropOff?.carrier;

  return (
    <div class="scr">
      <h1 class="scr__title">{t('send.done.title')}</h1>
      <p class="scr__lede">{t('send.done.lede')}</p>

      {/* Trusted markup: the SVG comes from OUR backend's mint response, nothing user-authored. */}
      {svg ? <div class="labelbox" dangerouslySetInnerHTML={{ __html: svg }} /> : null}
      <p class="hint">{t('send.done.codeHint')}</p>

      {/* 2026-11-21 — pay now by iDEAL and print the label at home, where it is offered (the payments plan, 5a); the code stays. */}
      <PayOnlineCard parcelId={m.parcel.parcelId} look={actions.bookingPay} pay={actions.payBooking} onPaid={() => void actions.openParcel(m.parcel.parcelId)} />

      <Card title={t('send.done.nextTitle')}>
        <Checklist items={mintChecklist(fromName, m.price.total, m.price.currency, t, carrier)} />
      </Card>

      {m.journey ? (
        <Card title={t('send.done.journeyTitle')}>
          <p class="t-body">{m.journey.hops.join(' → ')}</p>
          <p class="card__note">
            {m.journey.mdpRouted ? t('send.done.routedHub') : t('send.done.directHop')}
            {m.journey.pickupReadyAt ? t('send.done.readyAround', { time: new Date(m.journey.pickupReadyAt).toLocaleString(readerLocale()) }) : ''}
          </p>
        </Card>
      ) : null}

      <Card label={t('send.done.recordsTitle')}>
        <div class="kv">
          <span>{t('send.done.parcel')}</span>
          <b class="mono-t">{m.parcel.parcelId}</b>
        </div>
        {carrier ? (
          <div class="kv">
            <span>{t('send.carrier.label')}</span>
            <b>{carrier.name}</b>
          </div>
        ) : null}
        <div class="kv">
          <span>{t('send.youPay')}</span>
          <b>{money(m.price.total, m.price.currency)}</b>
        </div>
        {/* From the PARCEL's own price, not from a fresh quote — this is a receipt, and it must show the
            tax this shipment was actually sold with even if the rate has moved since. */}
        {mintTaxLine(m.price, t) ? <p class="card__note">{mintTaxLine(m.price, t)}</p> : null}
        <TrackingCode code={m.parcel.trackingKey} of={m.parcel.parcelId} />
      </Card>

      <div class="scr__cta">
        <Button onClick={() => actions.go('parcels')}>{t('send.done.seeInParcels')}</Button>
      </div>

      <div class="scr__foot">
        <Button variant="link" icon="plus" full={false} onClick={actions.startAgain}>
          {t('send.done.another')}
        </Button>
        <ReadAloud text={() => t('send.done.aloud', { shop: fromName, price: money(m.price.total, m.price.currency) })} label={t('send.readAloud')} />
      </div>
    </div>
  );
}
