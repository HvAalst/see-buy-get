import { useStep } from '../../../shared/steps';
import { AskToOpen } from '../../../shared/opening/AskToOpen';
import { slotName } from '../../../shared/shelfSlot';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ForbiddenGoods } from '../../../shared/ui/ForbiddenGoods';
import { GoodsWord } from '../../../shared/ui/GoodsWord';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, CheckGate, ErrorNote, Listing, Explainer, GlanceNumber, Icon, NeedsSignalNote, Note, OptionPicker, OsmCredit, Pill, PlaceMap, ReadAloud, ScanField, Sheet, PhoneField, WeightInput } from '../../../shared/ui';
import { useConnectivity } from '../../../shared/connectivity';
import { agentConfig } from '../api';
import { useT, type Translate, readerLocale } from '../../../shared/i18n';
import { BODY_HINTS, NATURES, bookedWithNoSignal, walkUpOffered, storeWeighed, abroadBlock, abroadRouteFor, acceptMissing, freightStepMissing, money, parcelStatusWord, parseDims, pointDistance, selectablePoints, sizeMeta, takeInTermsNotice, termsCountry, phonePayBlock, termsBlock, termsNeedTelling, weighedFor, waitingToSay } from '../logic';
import { FreightBooking } from './FreightBooking';
import type { AbroadRoute, NetworkPoint, TakeInTerms } from '../types';
import type { AgentActions, AgentState, TakenInPlace } from '../useAgentApp';
import { PhotoField } from './PhotoField';
import { KeptNote } from '../../../shared/ui/KeptNote';
import { TakenInLabel } from './TakenInLabel';
import { RefuseAtCounterSheet } from './RefuseAtCounterSheet';
import { PhonePayCard } from './PhonePayCard';
import { bookedDue, counterBlock, counterMoney, walkUpDue } from '../counterPay';
import { BookedCarrierCard, CarrierCard } from './CarrierCard';
import { CounterPayCard } from './CounterPayCard';
import { bookedBlock, carrierBlock, carrierOf, carriersHere, paidHow, sizeHere, soldSaid } from '../carrier';
import { BuyerReturnCounter } from './BuyerReturnCounter';

export interface AcceptScreenProps {
  state: AgentState;
  actions: AgentActions;
  /** 2026-12-26 — what was filled in before is back: said, with the way to start again. */
  back?: boolean;
  /** 2026-12-26 — Earnings, where a carrier's cash is handed over. */
  onEarnings?: () => void;
}

/** F2 — a human day/time for the freight receipt (the booking confirmation, not a data surface). */
function whenText(iso?: string): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? '' : new Date(ms).toLocaleString(readerLocale());
}

/** F2 — the plain-words site-equipment advisory shown on the freight receipt (which end can't lift the load). */
function freightGapDetail(gaps: Array<'origin' | 'dest'>, t: Translate): string {
  const here = gaps.includes('origin');
  const there = gaps.includes('dest');
  const where = here && there ? t('agent.accept.gapBoth') : here ? t('agent.accept.gapHere') : t('agent.accept.gapThere');
  return t('agent.accept.gapDetail', { where });
}

/** FB2d — the clerk's own word for a body where the short picker has one, the API's made readable where it
 *  does not. The receipt reads the SERVER's copy of the load, so it must stay legible if that list widens. */
function bodyLabel(value: string, t: Translate): string {
  const known = BODY_HINTS.find((b) => b.value === value);
  return known ? t(known.labelKey as 'agent.accept.bodyAny') : value.replace(/_/g, ' ');
}

/**
 * Take in a parcel. Scanning the sticker decides which counter this is (PG4): a code the
 * network already knows — a peer send booked in the Send app (collect the locked cash) or
 * a prepaid store order — shows a confirm card with everything pre-filled; a fresh sticker
 * falls through to the walk-up form (size, destination, phones, photo) exactly as before.
 */
export function AcceptScreen({ state, actions, back = false, onEarnings }: AcceptScreenProps) {
  const t = useT();
  const f = state.accept;
  // A dedicated (P4+) walk-up no longer dead-ends (F2): it switches the tail to the "book as freight" flow.
  // So the parcel-accept block is just the missing walk-up fields; the freight branch owns its own block.
  const isDedicated = Boolean(state.acceptDerived?.dedicated);
  // P3 — the terms are part of what must be complete before the goods are accepted, not a legend beside it.
  // 2026-11-18 — to a shop in another country a route is on to (step 2b): declared here, and only with a signal.
  const abroad = abroadRouteFor(state.acceptPoints, f.destPudoDid, state.agent?.country, state.abroadRoutes);
  // 2026-11-23 — by road to another EU country: no declaration, the sender's word on what it holds (step 3b).
  const road = abroad?.by === 'road' ? abroad : null;
  const { online } = useConnectivity();
  // 2026-12-26 — where a carrier sells the trip: which ones may, and the one this parcel goes with (carrier.ts).
  const carriers = carriersHere(state.takeInTermsState === 'ready' ? state.takeInTerms : null);
  const seller = carrierOf(carriers, f.carrierEntityId);
  // 2026-12-27 — paid at this counter without cash, where our own company sells (counterPay.ts): asked last, once the rest is there.
  const beforePay =
    // Nobody may sell a trip here: said before anything is filled in, never after it.
    (carriers && !carriers.length ? carrierBlock(carriers, f, null, online, t) : null) ??
    acceptMissing(f, t) ??
    carrierBlock(carriers, f, state.acceptPrice?.gross ?? null, online, t) ??
    abroadBlock(abroad, f, t) ??
    termsBlock(state.takeInTerms, state.takeInTermsState, state.termsTold, t) ??
    (abroad && !online ? t('agent.accept.abroad.needsSignal') : null) ??
    // 2026-11-20 — paid by phone first, where the counter takes no cash (a partner's country, 4b).
    phonePayBlock(state.takeInTermsState === 'ready' ? state.takeInTerms : null, state.phonePay, f.parcelId, online, t);
  const terms = state.takeInTermsState === 'ready' ? state.takeInTerms : null;
  const counter = { pay: state.phonePay, cashFor: state.payCashFor, moved: state.payMoved, gate: state.gate, online };
  const paying = carriers ? null : counterMoney({ ...counter, terms, due: walkUpDue(f.parcelId, state.acceptPrice, state.agent?.pricePerParcel, state.agent?.currency) });
  const blockReason = beforePay ?? counterBlock(paying, online, t);
  const said = terms ? takeInTermsNotice(terms, t, seller?.name) : null;
  const termsAloud = said ? `${said.title}. ${said.detail} ` : '';
  // A walk-up too big for the bus is booked as freight once it is measured and has a shop to go to.
  const entryBlock = freightStepMissing('goods', f, Date.now(), t);
  const [booking, setBooking] = useState(false);
  // Only a SETTLED preview drives the confirm card — never a stale one still resolving under a new scan.
  const pm = state.preMintState === 'ready' ? state.preMint : null;
  // 2026-11-04 — NOTHING CAN BE TAKEN IN HERE (the owner: "it should rather move to the top"): said first, with the way to ask
  // SeeBuyGet to open in this country — not above the button that cannot work.
  const closedHere = terms?.promise === 'none' ? terms : pm?.terms?.promise === 'none' ? pm.terms : null;
  // Round 13 — which parcel's papers the counter saw in the pouch: a tick belongs to one parcel, never the next one scanned.
  const [papersSeen, setPapersSeen] = useState<string | null>(null);
  // 2026-12-13 — a booked parcel refused here, with why and a photo (RefuseAtCounterSheet).
  const [refusing, setRefusing] = useState(false);
  const booked = pm && (pm.kind === 'peer_send' || pm.kind === 'vendor_order');
  // 2026-12-26 — a trip the sender booked with a carrier, where SeeBuyGet only matches: its money, or that it takes no new parcels now.
  const theirs = pm?.kind === 'peer_send' ? pm.carrier : undefined;
  const theirBlock = bookedBlock(theirs, f, t);
  // 2026-12-27 — a booked parcel, the same: by phone or QR code first, at the weight found here.
  const bookedPaying = counterMoney({ ...counter, terms: pm?.terms ?? terms, due: bookedDue(pm) });
  const bookedBlocked = counterBlock(bookedPaying, online, t);
  const stopped = Boolean(theirs && !theirs.sells);
  const paidStraight = Boolean(theirs?.sells && paidHow(theirs, f) === 'direct');
  // The walk-up form applies to a FRESH sticker (idle) or when a preview blipped (error, so a plain
  // walk-up is never blocked by a network hiccup). While a code is resolving, neither shows.
  // 2026-12-13 — booked to be handed in here and no signal to read it: set aside, never the walk-up form (logic.bookedWithNoSignal).
  const setAside = bookedWithNoSignal({ state: state.preMintState, error: state.preMintError }, state.shelf?.expected, state.accept.parcelId);
  const walkUp = walkUpOffered(state.preMintState, setAside);

  // 2026-12-27 — how far a take-in gets (shared/steps.ts): one long form, so the step is the first part not ready yet; begun once it is measured.
  const measuring = Object.values(f.dims).some((v) => v.trim());
  useStep('take-in', walkUp && !booked && !isDedicated && Boolean(f.parcelId.trim()) && measuring && (!parseDims(f.dims) ? 'size' : !f.destPudoDid ? 'where' : !f.photoRef ? 'photo' : beforePay ? 'terms' : 'pay'));
  useStep('booked-in', Boolean(booked) && (theirBlock || !state.intakePhotoRef ? 'check' : 'pay'));

  // Booked (the take-in is cleared) or no longer too big: the next walk-up starts at the take-in again.
  useEffect(() => {
    if (!isDedicated) setBooking(false);
  }, [isDedicated]);

  // Booking it as freight is the whole screen, one part at a time, until it is booked or taken back to the take-in.
  if (booking && isDedicated && walkUp && !entryBlock) {
    return (
      <div class="scr">
        {state.error ? <ErrorNote error={state.error} /> : null}
        <FreightBooking state={state} actions={actions} onTakeIn={() => setBooking(false)} />
      </div>
    );
  }

  return (
    <div class="scr">
      <h1 class="scr__title">{t('agent.accept.title')}</h1>
      {closedHere ? (
        <>
          <TermsNote terms={closedHere} />
          {state.staff || closedHere.onHold ? null : <AskToOpen country={closedHere.jurisdiction} kind="shop" config={agentConfig()} />}
        </>
      ) : null}
      {carriers && !carriers.length ? <Note tone="warn" icon="warning" title={t('agent.carrier.noneTitle')} detail={t('agent.carrier.noneDetail', { country: termsCountry(terms) })} /> : null}
      <Explainer who={state.agent?.did} id="agent.accept.how" text={t('agent.accept.lede')} />
      <KeptNote back={back} onAgain={actions.clearAccept} />

      {state.error ? <ErrorNote error={state.error} /> : null}

      <Card>
        <ScanField
          id="sticker"
          label={t('agent.accept.scanLabel')}
          value={f.parcelId}
          onValue={(v) => actions.setAccept({ parcelId: v })}
          onScan={() => actions.stickerByCamera()}
          expect="parcel"
          placeholder={t('agent.scanPlaceholder')}
          upper
        />
        {state.preMintState === 'loading' ? <p class="card__note">{t('agent.accept.checking')}</p> : null}
      </Card>

      {state.preMintState === 'error' && state.preMintError && !setAside ? <ErrorNote error={state.preMintError} onRetry={actions.retryPreview} /> : null}
      {/* 2026-12-15 — a return a buyer brings with a code from their app: offered while no sticker is being taken in. */}
      {f.parcelId ? null : <BuyerReturnCounter did={state.agent?.did} api={actions.buyerReturns} upload={(file) => actions.uploadPhoto('dropoff', file)} counter={{ ...counter, terms, busy: state.busy, actions }} />}
      {setAside ? <Note tone="warn" icon="offline" title={t('agent.accept.bookedNoSignal')} detail={t('agent.accept.bookedNoSignalDetail')} /> : null}

      {pm && !booked ? (
        <Note tone="warn" icon="warning" title={t('agent.accept.inUseTitle')} detail={t('agent.accept.inUseDetail', { status: parcelStatusWord(pm.status, t).toLowerCase() })} />
      ) : null}

      {pm && booked && !pm.intakeReady ? (
        pm.kind === 'vendor_order' && pm.status === 'Created' ? (
          <Note tone="warn" icon="wallet" title={t('agent.accept.awaitPayTitle')} detail={t('agent.accept.awaitPayDetail')} />
        ) : (
          <Note tone="warn" icon="warning" title={t('agent.accept.alreadyTitle')} detail={t('agent.accept.alreadyDetail', { status: parcelStatusWord(pm.status, t).toLowerCase() })} />
        )
      ) : null}

      {pm && booked && pm.intakeReady ? (
        <>
          {pm.kind === 'peer_send' && pm.paidOnline ? (
            /* 2026-11-21 — paid online when booked (the payments plan, 5b): nothing to take, the label is on it already. */
            <Note tone="ok" icon="check" title={t('agent.accept.paidOnlineTitle')} detail={t('agent.accept.paidOnlineDetail')} />
          ) : theirs ? (
            <BookedCarrierCard
              c={theirs}
              sub={pm.weighedKg != null ? t('agent.accept.priceWeighed', { kg: pm.weighedKg, booked: pm.bookedKg ?? pm.weightKg, price: money(pm.bookedCashDue ?? 0, pm.currency) }) : t('agent.carrier.priceBooked', { carrier: theirs.name })}
              form={f}
              onForm={actions.setAccept}
              onEarnings={onEarnings}
            />
          ) : pm.kind === 'peer_send' ? (
            <GlanceNumber
              label={t(bookedPaying?.way === 'digital' ? 'agent.accept.pay.amount' : 'agent.accept.collectCash')}
              value={money(pm.cashDue, pm.currency)}
              sub={pm.weighedKg != null ? t('agent.accept.priceWeighed', { kg: pm.weighedKg, booked: pm.bookedKg ?? pm.weightKg, price: money(pm.bookedCashDue ?? 0, pm.currency) }) : t(pm.weighs ? 'agent.accept.weighHint' : 'agent.accept.priceLocked')}
            />
          ) : (
            <Note tone="info" icon="wallet" title={t('agent.accept.prepaidTitle')} detail={t('agent.accept.prepaidDetail')} />
          )}

          {pm.terms && pm.terms.promise !== 'none' && !stopped ? <TermsNote terms={pm.terms} carrier={theirs?.name} /> : null}

          <Card label={pm.kind === 'peer_send' ? t('agent.accept.bookedInApp') : t('agent.accept.storeOrder')}>
            <div class="kv">
              <span>{t('agent.accept.goingTo')}</span>
              <b>{pm.destShopName ?? pm.destZone}</b>
            </div>
            <div class="kv">
              <span>{t('agent.accept.size')}</span>
              <b>{`${pm.size} · ${pm.weightKg} kg${pm.fragile ? ` · ${t('agent.accept.fragile')}` : ''}`}</b>
            </div>
          </Card>

          {/* Round 13 — a store's parcel crossing a border goes with its papers: the shop looks for them before taking it in. */}
          {pm.senderSaidNothingForbidden ? <Note tone="info" icon="check" title={t('common.forbidden.title')} detail={t('common.forbidden.said')} /> : null}
          {pm.papers ? (
            <Card label={t('agent.accept.papersLabel')}>
              <p class="card__note">{t('agent.accept.papersNote', { crossing: pm.papers.crossing })}</p>
              <CheckGate items={[{ key: 'papers', label: t('agent.accept.papersItem', { n: pm.papers.copies }) }]} checked={papersSeen === pm.parcelId ? ['papers'] : []} onChange={(keys) => setPapersSeen(keys.length ? pm.parcelId : null)} />
            </Card>
          ) : null}

          {/* 2026-11-13 — weighed here, on a scale that counts: the price follows its weight (site tools, T2). */}
          {/* 2026-12-13 — a store's order too: a weight unlike the store's is kept and the store told; its price stays. */}
          {(pm.kind === 'peer_send' || pm.kind === 'vendor_order') && pm.weighs && !stopped ? (
            <Card label={t('agent.accept.weighLabel')}>
              <WeightInput id="intake-weighed" value={state.intakeWeighed} onInput={(kg) => actions.setIntakeWeighed(kg)} />
              {/* 2026-12-07 — refused at this weight: why, in the server's words, not a wait for a price that is not coming (the third
                  review of W5). */}
              {pm.kind === 'vendor_order' ? (
                <p class="hint">{t(storeWeighed(pm, state.intakeWeighed) == null ? 'agent.accept.weighStoreHint' : 'agent.accept.weighStoreKept')}</p>
              ) : state.intakeWeighError ? (
                <ErrorNote error={state.intakeWeighError} asSaid />
              ) : weighedFor(pm, state.intakeWeighed) === null ? (
                <p class="hint">{t('agent.accept.weighWait')}</p>
              ) : null}
            </Card>
          ) : null}

          {/* 2026-12-13 — a store's order photographed as it is handed in too (the counter reviewed by common practice). */}
          {booked && !stopped ? (
            <Card label={t('agent.accept.proofPhoto')}>
              <PhotoField id="intake-photo" value={state.intakePhotoRef} label={t('agent.accept.takePhoto')} upload={(file) => actions.uploadPhoto('dropoff', file)} onCapture={actions.setIntakePhoto} />
              <p class="card__note">{t('agent.accept.photoNote')}</p>
            </Card>
          ) : null}

          {bookedPaying && pm.terms?.promise !== 'none' ? (
            <CounterPayCard
              m={bookedPaying}
              before={
                !state.intakePhotoRef
                  ? t('agent.accept.photoFirst')
                  : weighedFor(pm, state.intakeWeighed) === null
                    ? t('agent.accept.weighWait')
                    : pm.papers && papersSeen !== pm.parcelId
                      ? t('agent.accept.papersFirst')
                      : null
              }
              online={online}
              busy={state.busy}
              actions={actions}
            />
          ) : null}

          <div class="scr__cta">
            <Button
              onClick={() => void actions.submitIntake(papersSeen === pm.parcelId)}
              disabled={(booked && !state.intakePhotoRef) || pm.terms?.promise === 'none' || (pm.papers ? papersSeen !== pm.parcelId : false) || weighedFor(pm, state.intakeWeighed) === null || Boolean(theirBlock) || Boolean(bookedBlocked)}
              busy={state.busy === 'intake'}
            >
              {pm.kind === 'peer_send' && !pm.paidOnline && !paidStraight && !stopped && bookedPaying?.way !== 'digital' ? t('agent.accept.collectAndTakeIn', { amount: money(pm.cashDue, pm.currency) }) : t('agent.accept.takeIn')}
            </Button>
            {booked && !state.intakePhotoRef && !stopped ? <p class="hint" style="margin-top:8px">{t('agent.accept.photoFirst')}</p> : null}
            {theirBlock ? <p class="hint" style="margin-top:8px">{theirBlock}</p> : null}
            {bookedBlocked && state.intakePhotoRef ? <p class="hint" style="margin-top:8px">{bookedBlocked}</p> : null}
            {pm.papers && papersSeen !== pm.parcelId ? <p class="hint" style="margin-top:8px">{t('agent.accept.papersFirst')}</p> : null}
            {pm.status === 'Created' && booked ? (
              <>
                <Button variant="link" icon="close" onClick={() => setRefusing(true)}>
                  {t('agent.refuse.open')}
                </Button>
                <RefuseAtCounterSheet
                  key={pm.parcelId}
                  open={refusing}
                  parcelId={pm.parcelId}
                  busy={state.busy === 'refuse'}
                  upload={(file) => actions.uploadPhoto('dropoff', file)}
                  onRefuse={(reason, photoRef, note) => void actions.refuseAtCounter(reason, photoRef, note).then((done) => done && setRefusing(false))}
                  onClose={() => setRefusing(false)}
                />
              </>
            ) : null}
          </div>

          <div class="scr__foot">
            <ReadAloud
              text={() =>
                (pm.terms && !stopped ? `${takeInTermsNotice(pm.terms, t, theirs?.name).title}. ${takeInTermsNotice(pm.terms, t, theirs?.name).detail} ` : '') +
                (theirs
                  ? stopped
                    ? `${t('agent.carrier.stoppedTitle', { carrier: theirs.name })}. ${t('agent.carrier.stopped')}`
                    : soldSaid({ name: theirs.name, price: theirs.price, currency: theirs.currency, paid: paidStraight ? 'direct' : 'cash' }, t)
                  : pm.kind === 'peer_send' && !pm.paidOnline ? t(bookedPaying?.way === 'digital' ? 'agent.counterPay.aloudBooked' : 'agent.accept.aloudBooked', { amount: money(pm.cashDue, pm.currency) }) : t('agent.accept.aloudPrepaid'))
              }
              label={t('agent.readAloud')}
            />
          </div>
        </>
      ) : null}

      {!walkUp ? null : (
        <>
      <Card label={t('agent.accept.dimensions')}>
        <div class="dims">
          {(
            [
              ['l', t('agent.accept.dimL')],
              ['w', t('agent.accept.dimW')],
              ['h', t('agent.accept.dimH')],
            ] as const
          ).map(([k, label]) => (
            <div key={k} class="field">
              <label class="field__label" for={`accept-dim-${k}`}>
                {label}
              </label>
              <input
                id={`accept-dim-${k}`}
                class="input"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.1"
                value={f.dims[k]}
                onInput={(e) => actions.setDims({ [k]: e.currentTarget.value } as never)}
                onBlur={() => void actions.deriveSize()}
              />
            </div>
          ))}
          {/* 2026-11-05 — the weight in kilograms or grams; the form still holds kilograms. */}
          <div class="field">
            <label class="field__label" for="accept-dim-kg">
              {t('agent.accept.dimKg')}
            </label>
            <WeightInput id="accept-dim-kg" value={f.dims.kg} onInput={(kg) => actions.setDims({ kg } as never)} onBlur={() => void actions.deriveSize()} />
          </div>
        </div>
        {state.acceptDerived ? (
          <Pill tone={state.acceptDerived.dedicated ? 'warn' : 'info'}>
            {t('agent.accept.sizePill', { label: sizeMeta(state.acceptDerived.size, t).label, hint: sizeMeta(state.acceptDerived.size, t).hint })}
          </Pill>
        ) : (
          <p class="card__note">{t('agent.accept.dimsNote')}</p>
        )}
        <label class="checkline" style="margin-top:12px">
          <input type="checkbox" checked={f.fragile} onChange={(e) => actions.setAccept({ fragile: e.currentTarget.checked })} />
          <span>{t('agent.accept.fragileCheck')}</span>
        </label>
        {/* 2026-11-08 — what the sender pays, said before the parcel is taken in. */}
        {state.acceptPrice && !carriers ? (
          <GlanceNumber
            label={t(paying?.way === 'digital' ? 'agent.accept.pay.amount' : 'agent.accept.collectCash')}
            value={money(paying?.due.amount ?? state.acceptPrice.gross, state.acceptPrice.currency)}
            sub={t(paying?.way === 'digital' ? 'agent.counterPay.priceSaid' : state.acceptPrice.local ? 'agent.accept.priceOnPhone' : 'agent.accept.priceShown')}
          />
        ) : null}
        <WaitingToSay lines={waitingToSay(state.acceptWaiting, t)} />
      </Card>

      <Card label={t('agent.accept.whatsInside')}>
        {/* No field label of its own — the Card is already headed "What's inside?", so the picker takes that
            as its title and the sheet asks the same question back. */}
        <OptionPicker
          topic="nature"
          title={t('agent.accept.whatsInside')}
          options={NATURES.map((n) => ({ key: n.key, label: t(n.labelKey), detail: t(n.detailKey) }))}
          value={f.natureCode}
          onChange={(key) => actions.setAccept({ natureCode: key as typeof f.natureCode })}
          placeholder={t('agent.accept.whatsInside')}
          config={agentConfig()}
        />
        <p class="card__note">{t('agent.accept.natureNote')}</p>
      </Card>

      <DestinationCard state={state} actions={actions} />

      {isDedicated ? (
        <>
          <Note tone="info" icon="truck" title={t('agent.accept.tooBigTitle')} detail={t('agent.accept.tooBigDetail')} />
          {/* 2026-11-03 — measured and its shop chosen, the booking itself is one part per screen (FreightBooking.tsx). */}
          <div class="scr__cta">
            <Button onClick={() => setBooking(true)} disabled={Boolean(entryBlock)}>
              {t('agent.freightSteps.open')}
            </Button>
            {entryBlock ? <p class="hint" style="margin-top:8px"><Abbreviated text={entryBlock} /></p> : null}
          </div>
          <div class="scr__foot">
            <ReadAloud text={() => entryBlock ?? t('agent.freightSteps.openReady')} label={t('agent.accept.whatMissing')} />
          </div>
        </>
      ) : (
        <>

      {carriers?.length ? (
        <CarrierCard
          carriers={carriers}
          form={f}
          size={sizeHere(state.acceptDerived, state.counterPrices, f.dims)}
          from={state.agent?.location}
          to={f.destPudoDid === state.agent?.did ? state.agent?.location : state.acceptPoints.find((p) => p.did === f.destPudoDid)?.location}
          price={state.acceptPrice?.gross ?? null}
          onForm={actions.setAccept}
          onEarnings={onEarnings}
        />
      ) : null}

      <Card label={t('agent.accept.phones')}>
        <div class="field">
          <label class="field__label" for="sender">
            {t('agent.accept.senderPhone')}
          </label>
          <PhoneField id="sender" value={f.senderMobile} onInput={(v) => actions.setAccept({ senderMobile: v })} autoComplete="off" />
        </div>
        <div class="field" style="margin-top:12px">
          <label class="field__label" for="receiver">
            {t('agent.accept.receiverPhone')}
          </label>
          <PhoneField id="receiver" value={f.receiverMobile} onInput={(v) => actions.setAccept({ receiverMobile: v })} autoComplete="off" />
        </div>
        <p class="card__note">{t('agent.accept.phonesNote')}</p>
      </Card>

      <Card label={t('agent.accept.proofPhoto')}>
        <PhotoField id="accept-photo" value={f.photoRef} label={t('agent.accept.takePhoto')} upload={(file) => actions.uploadPhoto('dropoff', file)} onCapture={(ref) => actions.setAccept({ photoRef: ref })} />
        <p class="card__note">{t('agent.accept.photoNote')}</p>
      </Card>

      <ForbiddenGoods asker="counter" said={f.nothingForbidden} onChange={(nothingForbidden) => actions.setAccept({ nothingForbidden })} />

      {abroad && !road ? <AbroadCard route={abroad} state={state} actions={actions} /> : null}
      {road && state.agent?.country ? <GoodsWord passage={{ fromCountry: state.agent.country, toCountry: road.to }} said={f.noGoodsWithOwnRules} onChange={(noGoodsWithOwnRules) => actions.setAccept({ noGoodsWithOwnRules })} /> : null}

      {terms?.payByPhone ? (
        <PhonePayCard pay={state.phonePay} terms={terms as TakeInTerms & { payByPhone: NonNullable<TakeInTerms['payByPhone']> }} parcelId={f.parcelId} senderPhone={f.senderMobile} online={online} busy={state.busy === 'phonePay'} onAsk={(phone) => void actions.askPhonePayment(phone)} />
      ) : null}

      {paying ? <CounterPayCard m={paying} before={beforePay} phone={f.senderMobile} online={online} busy={state.busy} actions={actions} /> : null}

      {/* P3 — said out loud before acceptance: whose promise, who answers, and the cover. Directly above the
          button, so it is the last thing read before the goods change hands. */}
      {state.takeInTermsState === 'error' ? (
        <Note tone="warn" icon="warning" title={t('agent.accept.termsFailed')} detail="" />
      ) : null}
      {state.takeInTermsState === 'error' ? (
        <Button variant="outline" chevron={false} onClick={actions.retryTerms}>
          {t('agent.tryAgain')}
        </Button>
      ) : null}
      {terms && terms.promise !== 'none' ? <TermsNote terms={terms} carrier={seller?.name} /> : null}
      {termsNeedTelling(terms) ? (
        <label class="checkline" style="margin-top:12px">
          <input type="checkbox" checked={state.termsTold} onChange={(e) => actions.setTermsTold(e.currentTarget.checked)} />
          <span>{seller ? t('agent.carrier.told', { carrier: seller.name }) : t(terms?.promise === 'theirs' ? 'agent.accept.termsTheirsTick' : 'agent.accept.termsNoCoverTick')}</span>
        </label>
      ) : null}

      <div class="scr__cta">
        <Button onClick={() => void actions.submitAccept()} disabled={Boolean(blockReason)} busy={state.busy === 'accept'}>
          {t('agent.accept.confirm')}
        </Button>
        {blockReason ? <p class="hint" style="margin-top:8px">{blockReason}</p> : null}
      </div>

      <div class="scr__foot">
        <ReadAloud text={() => termsAloud + (blockReason ?? t('agent.accept.ready'))} label={t('agent.accept.whatMissing')} />
      </div>
        </>
      )}
        </>
      )}

      {/* PG4 — the booked-parcel intake confirmation: what was collected, where it goes next. */}
      <Sheet open={Boolean(state.intakeDone)} onClose={actions.dismissIntakeDone} title={t('agent.accept.takenInTitle')}>
        {state.intakeDone ? (
          <>
            <p class="t-body">
              {state.intakeDone.sold
                ? soldSaid(state.intakeDone.sold, t)
                : state.intakeDone.paidHere
                ? t('agent.counterPay.done', { amount: money(state.intakeDone.cashDue, state.intakeDone.currency) })
                : state.intakeDone.kind === 'peer_send' && state.intakeDone.cashDue > 0
                ? // 2026-12-14 — its label is made now (below): the sentence about the sender's own label is for a parcel that came with one.
                  t(cashSaid(state.intakeDone), { amount: money(state.intakeDone.cashDue, state.intakeDone.currency) })
                : t('agent.accept.donePrepaid')}
            </p>
            {state.intakeDone.destShopName ? <p class="hint">{t('agent.accept.doneTravels', { shop: state.intakeDone.destShopName })}</p> : null}
            {/* 2026-11-05 — where it goes now: the open bag for its next stop, or a shelf slot until it is bagged. */}
            <PlaceNote place={state.intakeDone.place} />
            {/* 2026-11-20 — a person's booking, paid now: its label, made only now, to print and stick on (P4-e). */}
            {state.intakeDone.label ? (
              <>
                <p class="t-body">{t('agent.accept.donePrintLabel', { parcel: state.intakeDone.parcelId })}</p>
                <TakenInLabel label={state.intakeDone.label} onThermal={(id) => void actions.thermalLabel(id)} busy={state.busy === 'thermal'} />
              </>
            ) : null}
            <Button onClick={actions.dismissIntakeDone}>{t('agent.accept.doneAnother')}</Button>
          </>
        ) : null}
      </Sheet>

      {/* DT — the parcel is born with a printable label; show it so the agent prints + sticks it on the parcel. */}
      <Sheet open={Boolean(state.acceptedLabel)} onClose={actions.dismissAcceptedLabel} title={t(state.acceptedLabel?.queued ? 'agent.accept.queuedTitle' : 'agent.accept.labelReadyTitle')}>
        {state.acceptedLabel ? (
          <>
            <p class="t-body">{t(state.acceptedLabel.queued ? 'agent.accept.queuedBody' : 'agent.accept.labelBody', { parcel: state.acceptedLabel.parcelId })}</p>
            {/* The label, the tracking key and the pickup code for the SENDER standing here — or, taken in without a
                signal, nothing yet: they are made when it reaches SeeBuyGet, and shown then. */}
            {/* Collected here: on this shop's shelf already, and the cash to take for it (2026-11-05). */}
            {state.acceptedLabel.here ? (
              <Note
                tone="info"
                icon="home"
                title={state.acceptedLabel.here.binSlot ? t('agent.accept.hereShelved', { slot: slotName(state.acceptedLabel.here.binSlot, t) }) : t('agent.accept.hereShelvedNoSlot')}
                detail={
                  state.acceptedLabel.here.cashDue
                    ? t('agent.accept.hereCash', { amount: money(state.acceptedLabel.here.cashDue, state.acceptedLabel.here.currency) })
                    : t('agent.accept.herePhoto')
                }
              />
            ) : null}
            {state.acceptedLabel.cash ? <Note tone="info" icon="wallet" title={t('agent.accept.walkInCash', { amount: money(state.acceptedLabel.cash.amount, state.acceptedLabel.cash.currency) })} detail="" /> : null}
            {state.acceptedLabel.paidHere ? <Note tone="ok" icon="check" title={t('agent.counterPay.done', { amount: money(state.acceptedLabel.paidHere.amount, state.acceptedLabel.paidHere.currency) })} /> : null}
            {state.acceptedLabel.sold ? <Note tone="info" icon="wallet" title={soldSaid(state.acceptedLabel.sold, t)} detail="" /> : null}
            <PlaceNote place={state.acceptedLabel.place} />
            <TakenInLabel label={state.acceptedLabel} onThermal={(id) => void actions.thermalLabel(id)} busy={state.busy === 'thermal'} />
            <Button variant="link" icon="check" onClick={actions.dismissAcceptedLabel}>
              {t('agent.accept.doneAnother')}
            </Button>
          </>
        ) : null}
      </Sheet>

      {/* F2 — the counter-freight receipt: the tracking code to print, the cash cap to collect, and a lifting advisory. */}
      <Sheet open={Boolean(state.bookedFreight)} onClose={actions.dismissBookedFreight} title={t('agent.accept.freightBookedTitle')}>
        {state.bookedFreight ? (
          <>
            <p class="t-body">
              {state.bookedFreight.status === 'scheduled'
                ? t('agent.accept.freightScheduled', { when: whenText(state.bookedFreight.scheduledPickupAt) })
                : t('agent.accept.freightMarket')}
            </p>
            <Card label={t('agent.accept.trackingCode')}>
              <p class="t-body">
                <b style="font-size:22px; letter-spacing:1px">{state.bookedFreight.code}</b>
              </p>
              <p class="card__note">{t('agent.accept.freightReceiptNote')}</p>
              {state.bookedFreight.trackingKey ? <p class="hint">{t('agent.accept.freightKey', { key: state.bookedFreight.trackingKey })}</p> : null}
            </Card>
            {state.bookedFreight.maxSpend != null ? (
              <p class="hint">{t('agent.accept.freightCollect', { amount: money(state.bookedFreight.maxSpend, state.bookedFreight.currency) })}</p>
            ) : null}
            {/* FB2c — hand the conclusion back to the person who supplied the facts it ran on. It is also the
                only place a clerk finds out that skipping the measurements left us guessing from weight. */}
            {state.bookedFreight.bodyDerived ? (
              <p class="hint">
                {state.bookedFreight.bodyDerived.basis === 'measured'
                  ? t('agent.accept.derivedBody', { body: state.bookedFreight.bodyDerived.body.replace('_', ' ') })
                  : t('agent.accept.derivedBodyGuess', { body: state.bookedFreight.bodyDerived.body.replace('_', ' ') })}
              </p>
            ) : null}
            {/* FB2d — what the customer's refusal actually became. Worth its own line on the receipt because
                it is the one recorded fact that will TURN A DRIVER AWAY, and the customer should be told the
                shop wrote it down before it does. */}
            {state.bookedFreight.excludedBodies?.length ? <p class="hint">{t('agent.accept.excludedRecorded', { bodies: state.bookedFreight.excludedBodies.map((b) => bodyLabel(b, t)).join(', ') })}</p> : null}
            {state.bookedFreight.equipmentGaps?.length ? (
              <Note tone="warn" icon="warning" title={t('agent.accept.liftTitle')} detail={freightGapDetail(state.bookedFreight.equipmentGaps, t)} />
            ) : null}
            <Button onClick={actions.dismissBookedFreight}>{t('agent.accept.freightAnother')}</Button>
          </>
        ) : null}
      </Sheet>
    </div>
  );
}

/**
 * The destination-PUDO picker (walk-up intake): a Map | Address toggle over the same shop directory. On the
 * map, tap a pin or a row to pick the collection shop. In Address mode, type an area and tap Find — the
 * shops re-rank nearest-first around it (place/area geocoding, flagged when only approximate). Either way
 * the pick is a specific dest PUDO, not a coarse zone.
 */
export function DestinationCard({ state, actions }: { state: AgentState; actions: AgentActions }) {
  const t = useT();
  const f = state.accept;

  // 2026-11-05 — collected here, at this shop: one stop, on the shelf at once, no bus (it was refused).
  const me = state.agent;
  const here = Boolean(me && f.destPudoDid === me.did);

  return (
    <Card label={t('agent.accept.whereGo')}>
      {me ? (
        <div class="rows" role="group" aria-label={t('agent.accept.whereGo')}>
          <button type="button" class="row" aria-pressed={here} onClick={() => actions.pickDest({ did: me.did, zone: me.zone, shopName: me.shopName })}>
            <span class="row__ic">
              <Icon name={here ? 'check' : 'home'} size={24} />
            </span>
            <span class="row__body">
              <span class="row__t">{t('agent.accept.here')}</span>
              <span class="row__s">{t('agent.accept.hereSub')}</span>
            </span>
          </button>
        </div>
      ) : null}
      {/* Ticked, the map and the other shops fold away (the owner, 2026-11-05): one link brings them back. */}
      {here ? (
        <div class="linkcol">
          <Button variant="link" icon="home" onClick={() => actions.pickDest({ did: '', zone: '', shopName: '' })}>
            {t('agent.accept.hereOther')}
          </Button>
        </div>
      ) : (
        <OtherShops state={state} actions={actions} />
      )}
    </Card>
  );
}

/** The other shops, by map or by area: shown until the counter ticks "Collected here, at this shop". */
function OtherShops({ state, actions }: { state: AgentState; actions: AgentActions }) {
  const t = useT();
  const f = state.accept;
  const near = f.destMode === 'address' ? state.acceptNear : null;
  // The accepting shop is not in the list of OTHER shops: it is the row of its own above (collected here).
  const own = state.agent?.country;
  const points = selectablePoints(state.acceptPoints, state.agent?.did ?? undefined, near, own, (state.abroadRoutes ?? []).map((r) => r.to));
  const abroadName = (p: NetworkPoint) => (p.country && own && p.country !== own ? ((state.abroadRoutes ?? []).find((r) => r.to === p.country)?.name ?? p.country) : null);
  const mapPins = points.filter((p) => p.location && p.openState === 'open').map((p) => ({ id: p.did, label: p.shopName, point: p.location! }));
  const pick = (p: NetworkPoint) => actions.pickDest({ did: p.did, zone: p.zone, shopName: p.shopName });

  return (
    <>
      {/* Names the picking METHOD, not the surface — so it doesn't collide with PlaceMap's own Map/Simple toggle. */}
      <div class="seg" role="group" aria-label={t('agent.accept.pickMethodAria')}>
        <button type="button" class={`seg__btn${f.destMode === 'map' ? ' seg__btn--on' : ''}`} aria-pressed={f.destMode === 'map'} onClick={() => actions.setDestMode('map')}>
          <Icon name="home" size={18} /> {t('agent.accept.pickShop')}
        </button>
        <button type="button" class={`seg__btn${f.destMode === 'address' ? ' seg__btn--on' : ''}`} aria-pressed={f.destMode === 'address'} onClick={() => actions.setDestMode('address')}>
          <Icon name="search" size={18} /> {t('agent.accept.byArea')}
        </button>
      </div>

      {state.acceptPointsState === 'loading' ? <p class="hint" style="margin-top:10px">{t('agent.accept.findingShops')}</p> : null}
      {state.acceptPointsState === 'error' ? (
        <p class="hint" style="margin-top:10px">{t('agent.accept.loadShopsFail')} <button type="button" class="linkbtn" onClick={() => actions.go('accept')}>{t('agent.tryAgain')}</button></p>
      ) : null}

      {f.destMode === 'address' ? (
        <>
          <div class="reg__dates" style="margin-top:10px">
            <div class="field" style="flex:1">
              <label class="field__label" for="dest-address">{t('agent.accept.areaLabel')}</label>
              <input id="dest-address" class="input" value={f.addressText} onInput={(e) => actions.setAddress(e.currentTarget.value)} placeholder={t('agent.accept.areaPh')} autocapitalize="words" />
            </div>
            <Button variant="outline" full={false} chevron={false} busy={state.acceptGeoBusy} onClick={() => void actions.geocodeAddress()}>
              {t('agent.accept.find')}
            </Button>
          </div>
          {state.acceptGeoNote ? <p class="card__note" role="status">{state.acceptGeoNote}</p> : null}
          <OsmCredit />
        </>
      ) : null}

      {/* The map in both ways of picking (2026-10-25): "By area" had none, so a place found from a typed name could not
          be checked by eye. Found, it closes in on the place and its three nearest shops, and a tap corrects it. */}
      {mapPins.length ? (
        <div style="margin-top:10px">
          <PlaceMap
            label={t('agent.accept.mapLabel', { count: mapPins.length })}
            pins={mapPins}
            selectedId={f.destPudoDid || null}
            reference={near}
            nearest={near ? 3 : undefined}
            onPick={(did) => { const p = points.find((x) => x.did === did); if (p) pick(p); }}
            onDrop={f.destMode === 'address' ? actions.markDestNear : undefined}
          />
        </div>
      ) : null}

      {points.length ? (
        <Listing rows={points} words={(p) => [p.shopName, p.zone, p.landmark, p.country]}>
          {(shown) => (
            <div class="rows" role="list" style="margin-top:10px">
              {shown.map((p) => (
                <DestRow key={p.did} point={p} picked={f.destPudoDid === p.did} away={pointDistance(p, near)} abroad={abroadName(p)} onPick={() => pick(p)} />
              ))}
            </div>
          )}
        </Listing>
      ) : state.acceptPointsState === 'ready' ? (
        <p class="hint" style="margin-top:10px">{t('agent.accept.noShops')}</p>
      ) : null}

      {f.destShopName ? <p class="card__note">{t('agent.accept.goingTo')} <b>{f.destShopName}</b>.</p> : null}
    </>
  );
}

/** 2026-11-05 — PRE-DROP-OFF: where a parcel just taken in goes (the owner: "the open bag for its next stop, or a shelf slot"). */
/**
 * 2026-12-14 — what the taken-in sheet says of the cash: a parcel whose label is made now (shown below it) is not one whose
 * sender's label is already on it, so that sentence is for a parcel that came with its own.
 */
export const cashSaid = (done: { label?: unknown }): 'agent.accept.doneCashOnly' | 'agent.accept.doneCash' => (done.label ? 'agent.accept.doneCashOnly' : 'agent.accept.doneCash');

export function PlaceNote({ place }: { place?: TakenInPlace }) {
  const t = useT();
  if (!place) return null;
  return place.bag ? (
    <Note tone="info" icon="bag" title={t('agent.accept.placeBag', { code: place.bag.code })} detail={t('agent.accept.placeBagDetail', { place: place.bag.label })} />
  ) : place.slot ? (
    <Note tone="info" icon="box" title={t('agent.accept.placeSlot', { slot: slotName(place.slot, t) })} detail={t('agent.accept.placeSlotDetail')} />
  ) : null;
}

/**
 * 2026-11-18 — A PARCEL ABROAD (parcels across a border, step 2b): where it leaves and arrives and who pays what there; then
 * what the counter checks with the sender and writes for customs — what is inside and how many, the value and its money from
 * the invoice, a photo of each, the seal put on it in front of them, and both names as the customs papers give them.
 */
export function AbroadCard({ route, state, actions }: { route: AbroadRoute; state: AgentState; actions: AgentActions }) {
  const t = useT();
  const a = state.accept.abroad;
  const field = (id: string, label: string, value: string, set: (v: string) => void, extra: Record<string, string | number> = {}) => (
    <div class="field" style="margin-top:12px">
      <label class="field__label" for={id}>
        {label}
      </label>
      <input id={id} class="input" value={value} onInput={(e) => set(e.currentTarget.value)} autoComplete="off" {...extra} />
    </div>
  );
  return (
    <Card label={t('agent.accept.abroad.title', { country: route.name })}>
      <p class="card__note">{t('agent.accept.abroad.route', { departure: route.departure ?? '', arrival: route.arrival ?? '' })}</p>
      <Note tone="info" icon="box" title={t('agent.accept.abroad.check')} detail="" />
      {field('abroad-contents', t('agent.accept.abroad.contents'), a.contents, (v) => actions.setAbroad({ contents: v }), { placeholder: t('agent.accept.abroad.contentsPh'), maxLength: 200 })}
      {field('abroad-items', t('agent.accept.abroad.items'), a.items, (v) => actions.setAbroad({ items: v }), { inputMode: 'numeric', maxLength: 3 })}
      <div class="reg__dates">
        <div style="flex:2">{field('abroad-value', t('agent.accept.abroad.value'), a.value, (v) => actions.setAbroad({ value: v }), { inputMode: 'decimal', maxLength: 12 })}</div>
        <div style="flex:1">{field('abroad-currency', t('agent.accept.abroad.currency'), a.currency, (v) => actions.setAbroad({ currency: v.toUpperCase() }), { maxLength: 3, autocapitalize: 'characters' })}</div>
      </div>
      <p class="card__note">{t('agent.accept.abroad.currencyHint')}</p>
      <div style="margin-top:12px">
        <PhotoField id="abroad-invoice" value={a.invoicePhotoRef} label={t('agent.accept.abroad.invoicePhoto')} upload={(file) => actions.uploadPhoto('invoice', file)} onCapture={(ref) => actions.setAbroad({ invoicePhotoRef: ref })} />
      </div>
      <div style="margin-top:12px">
        <PhotoField id="abroad-inside" value={a.contentsPhotoRef} label={t('agent.accept.abroad.contentsPhoto')} upload={(file) => actions.uploadPhoto('content', file)} onCapture={(ref) => actions.setAbroad({ contentsPhotoRef: ref })} />
      </div>
      {field('abroad-seal', t('agent.accept.abroad.seal'), a.seal, (v) => actions.setAbroad({ seal: v }), { maxLength: 40, autocapitalize: 'characters' })}
      {field('abroad-sender', t('agent.accept.abroad.senderName'), a.senderName, (v) => actions.setAbroad({ senderName: v }), { maxLength: 80, autocapitalize: 'words' })}
      {field('abroad-receiver', t('agent.accept.abroad.receiverName'), a.receiverName, (v) => actions.setAbroad({ receiverName: v }), { maxLength: 80, autocapitalize: 'words' })}
      <p class="card__note">{t('agent.accept.abroad.namesNote')}</p>
      <NeedsSignalNote title={t('agent.accept.abroad.needsSignal')} detail={t('agent.accept.abroad.needsSignalDetail')} />
    </Card>
  );
}

/** P3 — whose promise these goods are under, in the words the server's answer supplies. */
function TermsNote({ terms, carrier }: { terms: TakeInTerms; carrier?: string }) {
  const t = useT();
  const n = takeInTermsNotice(terms, t, carrier);
  return <Note tone={n.tone} icon={n.icon} title={n.title} detail={n.detail} />;
}

function DestRow({ point, picked, away, abroad, onPick }: { point: NetworkPoint; picked: boolean; away: string | null; abroad?: string | null; onPick: () => void }) {
  const t = useT();
  const closed = point.openState === 'closed';
  return (
    <button type="button" class="row" disabled={closed} aria-pressed={picked} onClick={onPick}>
      <span class="row__ic">
        <Icon name={picked ? 'check' : 'home'} size={24} />
      </span>
      <span class="row__body">
        <span class="row__t">{point.shopName}</span>
        <span class="row__s">{closed ? t('agent.accept.closedNow') : `${abroad ? `${t('agent.accept.abroad.rowTag', { country: abroad })} · ` : ''}${away ? `${away} · ` : ''}${t('agent.zone', { zone: point.zone })}${point.landmark ? ` · ${point.landmark}` : ''}`}</span>
      </span>
      <span class="row__end">{closed ? <Pill tone="idle" dot>{t('agent.closed')}</Pill> : <Icon name="chevronRight" size={22} />}</span>
    </button>
  );
}

/**
 * 2026-12-18 — WAITING COSTS MONEY, SAID AT THE COUNTER: under the sum a walk-up pays, what waiting at the shop it goes to costs, for the
 * shopkeeper to tell the sender before the parcel is taken in (waitingToSay). Nothing where a day costs nothing there.
 */
export function WaitingToSay({ lines }: { lines: string[] }) {
  const t = useT();
  if (!lines.length) return null;
  return (
    <div data-waiting-say>
      <p class="card__note">
        <strong>{t('agent.accept.waitingTitle')}</strong>
      </p>
      {lines.map((line) => (
        <p key={line} class="card__note" data-waiting-line>
          {line}
        </p>
      ))}
    </div>
  );
}
