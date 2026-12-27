import { useStep } from '../../../shared/steps';
import { FiscalCodeLines } from '../../../shared/ui/FiscalCodes';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Button, Card, CheckGate, Checklist, ErrorNote, GlanceNumber, Listing, LiveBagTag, Note, PaidDirectSheet, PhotoField, ScanField, SearchInput, Sheet } from '../../../shared/ui';
import { capLine } from '../../../shared/custodyCap';
import { onLaunch } from '../../../shared/launch';
import { listingMatch } from '../../../shared/ui/Listing';
import { LoadFinderContext, useLoadFinder, type LoadFinder, type LoadFound } from '../../../shared/loadFinder';
import { InstructionsBlock } from '../../../shared/InstructionsBlock';
import { LoadWorkSummary } from '../../../shared/load-work/LoadWorkSummary';
import { PackageList } from '../../../shared/packages/PackageList';
import { CountPackages, NOT_COUNTED, countAsked, countedOf } from './CountPackages';
import { allScanned } from '../../../shared/packageScan';
import { doorLabels, ScanAtDoor, ScanOne } from './ScanPackages';
import { hasInstructions } from '../../../shared/instructions';
import { useT, type MessageKey } from '../../../shared/i18n';
import { canLoadBag, capacitySubLine, cash, claimControl, isFull, loadSignalSaid, loadsSummary, usedPercent } from '../logic';
import { foundOf, loadFilters, loadGroup, loadOfLabel, loadWaits, loadWords, type LoadShow } from '../my-loads';
import { vehicleWord } from '../vehicle-words';
import { RunSection } from './RunSection';
import { ScreenTitle } from './ScreenTitle';
import { HeldProblemsCard } from './HeldProblems';
import { LoadRow, LoadSheet, type LoadActs } from './MyLoad';
import { PassageSheet } from './PassageStrip';
import { HeldSheet } from './HeldStrip';
import { BrokenSealSheet, DeliverySeals, PickupSeals, pickupSealsReady, TamperSheet, type SealRead, type TamperTarget } from './SealSteps';
import { InspectionSection } from './Inspection';
import { FoundSection } from './Found';
import { foundBody, foundProblem, noneFound, unloadItemsAfter, type FoundForm } from '../found';
import { inspectionBody, inspectionReady, type InspectionLook } from '../inspection';
import { gateForms, gateKind, NO_GATE, type GateForm } from '../gateForms';
import { useKeptForm } from '../../../shared/keptForm';
import { KeptNote } from '../../../shared/ui/KeptNote';
import { heldLine } from '../../../shared/tamper';
import { utcMoment } from '../../../shared/refusal';
import { ShopClosedSheet, type ShopClosedTarget } from './ShopClosedSheet';
import { LooseParcels } from './LooseParcels';
import { ClosedBoxes } from './ClosedBoxes';
import type { Result, SbgClient } from '../../../lib/sbg';
import { manifestGapWords } from '../../../shared/manifestGaps';
import { BagReportSheet } from '../../../shared/BagSealFields';
import { receiptBody } from '../../../shared/bagSeal';
import { BagTakeFields, BagTakeSheet, useBagTake } from './BagTake';
import { StickerField } from '../../../shared/ui/StickerField';
import { bagTagRead, stickerProof, type StickerShown } from '../../../shared/sticker';
import type { LiveTagRead } from '../../../shared/ui/LiveBagTag';
import type { SbgError } from '../../../lib/sbg';
import type { PassageKind } from '../../../shared/passages';
import type { SealsAtDelivery } from '../../../shared/seals';
import type { Claimable } from '../types';
import type { DriverActions, DriverState } from '../useDriverApp';
import { MolliePay } from './MolliePay';

export interface LoadsScreenProps {
  state: DriverState;
  actions: DriverActions;
  /** 2026-12-16 — for the closed boxes this driver carries to a hub (E8). */
  sbg?: SbgClient | null;
}

export function LoadsScreen({ state, actions, sbg = null }: LoadsScreenProps) {
  const t = useT();
  const [openRef, setOpenRef] = useState<string | null>(null); // 2026-12-27 — the load opened from the list, on its own sheet
  const [typed, setTyped] = useState('');
  const [show, setShow] = useState<LoadShow>('all');
  const [pick, setPick] = useState<Claimable | null>(null);
  const [gate, setGate] = useState<{ claim: Claimable; start?: 'hand' | 'fail' } | null>(null); // S33 — the freight in the load/unload safety gate
  const [tempFor, setTempFor] = useState<Claimable | null>(null); // S33b — the freight whose temperature we're logging
  const [passage, setPassage] = useState<{ claim: Claimable; kind: PassageKind } | null>(null); // round 14 — a border or a hub being said
  const [brokenFor, setBrokenFor] = useState<Claimable | null>(null); // round 15 — a seal found broken on the road
  const [paidFor, setPaidFor] = useState<Claimable | null>(null); // a load the shipper pays for directly, being said paid
  const [tamper, setTamper] = useState<TamperTarget | null>(null); // round 35 — tampering found: the load held, operations told
  const [heldFor, setHeldFor] = useState<Claimable | null>(null); // held by the police or customs: being said
  const [readFor, setReadFor] = useState<Claimable | null>(null); // round 37 — a bag loaded onto them by their pass, to read
  const [bagReport, setBagReport] = useState<{ claim: Claimable; numberRead?: string } | null>(null); // round 37 — a bag not as closed
  const [shopFor, setShopFor] = useState<ShopClosedTarget | null>(null); // 2026-11-06 — its shop closed, or found shut
  const [tagOf, setTagOf] = useState<string | null>(null); // 2026-12-04 — a bag aboard whose tag is shown on this phone
  const pickTake = useBagTake(pick); // round 37 — the bag taken on its seal
  // 2026-12-03 — and its tag in front of the phone: scanned, or its number typed with the check code under its QR code.
  const [pickTag, setPickTag] = useState<StickerShown>({ code: '' });
  const [pickCheck, setPickCheck] = useState('');
  const [pickRefused, setPickRefused] = useState<SbgError | null>(null);
  useEffect(() => {
    setPickTag({ code: '' });
    setPickCheck('');
    setPickRefused(null);
  }, [pick?.ref]);
  const pickProof = stickerProof(pickTag, pickCheck);
  // 2026-12-04 — no signal, said by how the bag was shown; no answer in time said apart (logic.ts loadSignalSaid).
  const pickSignalSaid = loadSignalSaid(pickRefused, pickProof);
  const pickSignalWords = pickSignalSaid ? t(pickSignalSaid) : null;
  // The bag on board after all (an answer that came too late, read again): the sheet has done its work.
  const pickOnBoard = Boolean(pick && state.claims.some((c) => c.ref === pick.ref && claimControl(c) === 'onboard'));
  useEffect(() => {
    if (pickOnBoard) setPick(null);
  }, [pickOnBoard]);
  // 2026-12-04 — the barcode under the tag's QR code read instead of it: the right bag only by its whole GRAI, which the
  // claim carries (the review of 12-04: its serial alone was compared, which another company's GRAI can share).
  const pickRead = pick ? bagTagRead(pickTag.code, { code: pick.code ?? pick.ref, grai: pick.grai }) : 'none';
  const pickByBarcode = pickRead === 'barcode';
  const pickOtherTag = pickRead === 'other';
  const v = state.vehicle;
  const hasBadge = canLoadBag(state.driver?.badgeId);

  // 2026-12-27 — THE LOAD A NOTICE NAMES (`/?go=loads&load=<id>`) opens on its own sheet, in the one tap that opened the notice. One told of
  // a moment ago may not be in what was read before: read again, and it opens once it is there.
  const refreshFor = useRef<(ref: string) => void>(() => undefined);
  refreshFor.current = (ref) => {
    if (!state.claims.some((c) => c.ref === ref)) void actions.refresh();
  };
  useEffect(
    () =>
      onLaunch('load', ({ id }) => {
        setOpenRef(id);
        refreshFor.current(id);
      }),
    [],
  );
  // The load on its sheet as it stands now. Gone from the list — delivered, handed back, called off — its sheet goes with it: but never from
  // under something opened over it, where what is typed would go too.
  const over = Boolean(pick || gate || tempFor || passage || brokenFor || paidFor || tamper || heldFor || readFor || bagReport || tagOf || shopFor?.kind === 'bag');
  const last = useRef<Claimable | null>(null);
  const found = openRef ? (state.claims.find((c) => c.ref === openRef) ?? null) : null;
  if (found) last.current = found;
  const open = found ?? (openRef && over && last.current?.ref === openRef ? last.current : null);
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (open) shown.current = open.ref;
    else if (openRef && shown.current === openRef) setOpenRef(null);
  }, [open, openRef]);

  const acts = (c: Claimable): LoadActs => ({
    take: () => setPick(c),
    gate: (start) => setGate({ claim: c, ...(start ? { start } : {}) }),
    temp: () => setTempFor(c),
    passage: (kind) => setPassage({ claim: c, kind }),
    broken: () => setBrokenFor(c),
    authority: () => setHeldFor(c),
    paid: () => setPaidFor(c),
    tamper: () => setTamper({ claim: c, finding: 'wrap_cut' }),
    readSeal: () => setReadFor(c),
    reportBag: () => setBagReport({ claim: c }),
    showTag: () => setTagOf(c.code ?? c.ref),
    shop: (shut) => setShopFor({ kind: 'bag', ref: c.code ?? c.ref, shop: c.destShop?.name ?? '', shut }),
  });
  const waiting = (c: Claimable) => loadWaits(c, state, t).length > 0;
  const filters = loadFilters(state.claims, waiting);
  // A filter whose last load went is no filter: all of them again.
  const chosen = filters.some((f) => f.show === show) ? show : 'all';
  const rows = state.claims.filter((c) => (chosen === 'all' || (chosen === 'waits' ? waiting(c) : loadGroup(c) === chosen)) && listingMatch(loadWords(c, t), typed));
  const shopSheet = <ShopClosedSheet target={shopFor} actions={actions} busy={shopFor ? state.busy === `shop-choice:${shopFor.ref}` : false} onClose={() => setShopFor(null)} />;

  return (
    <div class="scr">
      <ScreenTitle title={t('driver.nav.loads')} aloud={() => loadsSummary(state.claims, state.remaining, t)} />

      {state.error ? <ErrorNote error={state.error} onRetry={actions.refresh} /> : null}

      {/* Round 38 — a new independent rider's custody cap: what they carry, the most they may now, how it grows. */}
      {(() => {
        const line = capLine(state.custodyCap, t);
        return line ? <Note tone={line.full ? 'warn' : 'info'} icon="info" title={line.title} detail={line.detail} /> : null;
      })()}

      {/* F3 — the runs the fleet rostered this driver onto. Here rather than on the home screen because a
          booked consignment on a scheduled run IS a load, and this is the tab called My loads. Renders
          nothing at all for a courier who is on no line, which is most of them. */}
      <RunSection state={state} actions={actions} />

      {/* 2026-11-15 — a delivered load whose pay is held: the sender reported a problem; the driver answers once (the hold). */}
      <HeldProblemsCard state={state} actions={actions} />

      {v ? (
        <GlanceNumber
          label={t('driver.home.spaceLabel', { vehicle: vehicleWord(v.vehicleClass, t) })}
          value={state.remaining}
          unit="kg"
          percent={usedPercent(v.capacityKg, state.remaining)}
          alert={isFull(state.remaining)}
          sub={capacitySubLine(state.remaining, v.capacityKg, state.claims.length, t, undefined, vehicleWord(v.vehicleClass, t))}
        />
      ) : null}

      {!hasBadge && state.claims.length > 0 ? (
        <Note
          tone="warn"
          icon="badge"
          title={t('driver.loads.noBadgeTitle')}
          detail={t('driver.loads.noBadgeDetail')}
        />
      ) : null}

      {/* 2026-12-27 — THE LIST (the owner: "Make it rather a list with a search filter and open the details in a slide up"): found by a word or by
          a scan, narrowed by what comes next, one line a load. A tap opens the load on its sheet (MyLoad.tsx). */}
      {state.claims.length === 0 ? (
        <Card title={t('driver.loads.emptyTitle')} tone="soft">
          <Checklist items={[t('driver.loads.empty1'), t('driver.loads.empty2'), t('driver.loads.empty3')]} />
        </Card>
      ) : (
        <>
          <FindLoad claims={state.claims} typed={typed} onTyped={setTyped} onOpen={setOpenRef} />
          {filters.length ? (
            <div class="chips" role="group" aria-label={t('driver.loads.show')}>
              {filters.map((f) => (
                <button key={f.show} type="button" class={`chip chip--tap${chosen === f.show ? ' chip--on' : ''}`} aria-pressed={chosen === f.show} onClick={() => setShow(f.show)}>
                  {t(SHOW_WORD[f.show], { n: f.n })}
                </button>
              ))}
            </div>
          ) : null}
          {rows.length ? (
            <Listing rows={rows} words={(c) => loadWords(c, t)} searchFrom={Infinity}>
              {(page) => (
                <div class="rows">
                  {page.map((c) => (
                    <LoadRow key={c.ref} claim={c} state={state} onOpen={() => setOpenRef(c.ref)} />
                  ))}
                </div>
              )}
            </Listing>
          ) : (
            <p class="hint" role="status">
              {t('common.noMatches')}
            </p>
          )}
        </>
      )}

      {/* 2026-11-06 — the parcels handed to this driver loose over a counter: each one's shop; closed, another found for it. */}
      {/* 2026-12-16 — boxes staff closed, to collect where this driver takes a bag to their hub, and those with them (E8). */}
      <ClosedBoxes sbg={sbg} />
      <LooseParcels loose={state.loose ?? []} onFind={(p, shut) => setShopFor({ kind: 'parcel', ref: p.parcelId, shop: p.destShop?.name ?? '', shut })} />
      {shopFor?.kind === 'parcel' ? shopSheet : null}

      <div class="scr__cta">
        {/* The one filled button only with nothing aboard: with loads, the next step is on a load. */}
        <Button variant={state.claims.length ? 'outline' : 'primary'} onClick={() => actions.go('route')}>
          {t('driver.loads.findMore')}
        </Button>
      </div>

      {/* What a load's sheet opens stands inside it, over it: a tap beside the second closes the second alone (ui/Sheet.tsx). */}
      {open ? (
      <LoadSheet claim={open} state={state} actions={actions} hasBadge={hasBadge} acts={acts(open)} onClose={() => setOpenRef(null)}>
      <PaidDirectSheet
        open={!!paidFor}
        code={paidFor?.code ?? paidFor?.ref ?? ''}
        amount={paidFor ? cash(paidFor.lockedPrice, paidFor.currency ?? state.session.currency) : ''}
        busy={Boolean(paidFor) && state.busy === `paid:${paidFor?.ref}`}
        onYes={() => {
          const c = paidFor;
          if (c) void actions.sayPaid(c.ref).then(() => setPaidFor(null));
        }}
        onClose={() => setPaidFor(null)}
      />

      <Sheet open={!!pick} onClose={() => setPick(null)} title={t('driver.loads.pickSheetTitle')}>
        {pick ? (
          <>
            <p class="t-body">{t('driver.loads.pickBody', { ref: pick.ref, kg: pick.weightKg, dest: pick.destLabel })}</p>
            <Checklist items={[t('driver.loads.pick1', { vehicle: vehicleWord(v?.vehicleClass, t) }), t('driver.loads.pick2'), t('driver.loads.pick3')]} />
            {/* 2026-12-03 — the bag's tag, in front of the phone (the owner: "a QR and a code that needs to match"): its QR
                code scanned, or its number typed with the check code — typed, the phone must surely say it is at the bag. */}
            <StickerField
              id={`tag-${pick.ref}`}
              label={t('driver.bag.tagLabel')}
              expect="tote"
              shown={pickTag}
              onShown={(v) => {
                setPickTag(v);
                setPickRefused(null);
              }}
              check={pickCheck}
              onCheck={setPickCheck}
              checkHint={t('driver.bag.tagCheckHint')}
            />
            {pickOtherTag ? <Note tone="warn" icon="warning" title={t('driver.bag.otherTag', { code: pick.code ?? pick.ref })} /> : null}
            {pickByBarcode && !pickOtherTag && !pickProof ? <Note tone="info" icon="scan" title={t('driver.bag.barcodeRead')} /> : null}
            {/* 2026-12-04 — a number typed with its check code is checked by SeeBuyGet, so with no signal it is not kept. */}
            {pickSignalWords ? <Note tone="warn" icon="offline" title={pickSignalWords} /> : null}
            {/* Round 37 — taken on its seal: read off it, photographed as taken, as it was closed. */}
            <BagTakeFields
              claim={pick}
              take={pickTake}
              actions={actions}
              busy={state.busy === `load:${pick.ref}`}
              refused={pickSignalWords ? null : pickRefused}
              selfLoad
              onReport={(numberRead) => {
                setBagReport({ claim: pick, numberRead });
                setPick(null);
              }}
            />
            <Button
              chevron={false}
              busy={state.busy === `load:${pick.ref}`}
              disabled={!pickTake.ready || !pickProof || !pickTag.code || pickOtherTag}
              onClick={async () => {
                const ref = pick.ref;
                const take = receiptBody(pickTake.form);
                const refused = await actions.loadBag(ref, take, pickProof);
                if (refused) return setPickRefused(refused);
                setPick(null);
              }}
            >
              {t('driver.loads.pickConfirm')}
            </Button>
            <Button variant="link" icon="close" onClick={() => setPick(null)}>
              {t('driver.notYet')}
            </Button>
          </>
        ) : null}
      </Sheet>

      <FreightGate
        claim={gate?.claim ?? null}
        start={gate?.start}
        state={state}
        actions={actions}
        onClose={() => setGate(null)}
        onTamper={(target) => {
          setGate(null);
          setTamper(target);
        }}
      />
      <TempSheet claim={tempFor} state={state} actions={actions} onClose={() => setTempFor(null)} />
      <PassageSheet claim={passage?.claim ?? null} kind={passage?.kind ?? null} state={state} actions={actions} onClose={() => setPassage(null)} />
      <BrokenSealSheet claim={brokenFor} state={state} actions={actions} onClose={() => setBrokenFor(null)} />
      <TamperSheet target={tamper} state={state} actions={actions} onClose={() => setTamper(null)} />
      <HeldSheet claim={heldFor} state={state} actions={actions} onClose={() => setHeldFor(null)} />
      {shopFor?.kind === 'bag' ? shopSheet : null}
      <BagTakeSheet
        claim={readFor}
        state={state}
        actions={actions}
        onClose={() => setReadFor(null)}
        onReport={(claim, numberRead) => {
          setReadFor(null);
          setBagReport({ claim, numberRead });
        }}
      />
      <BagReportSheet
        code={bagReport ? (bagReport.claim.code ?? bagReport.claim.ref) : null}
        closedWith={bagReport?.claim.bagSeal?.closedWith}
        numberRead={bagReport?.numberRead}
        upload={(f) => actions.uploadPhoto('tamper', f)}
        busy={!!bagReport && state.busy === `bag-tamper:${bagReport.claim.ref}`}
        onSend={(body) => {
          const ref = bagReport?.claim.ref;
          if (!ref) return;
          void actions.reportBagTamper(ref, body).then((ok) => ok && setBagReport(null));
        }}
        onClose={() => setBagReport(null)}
      />
      <BagTagSheet code={tagOf} ask={actions.bagTag} onClose={() => setTagOf(null)} />
      </LoadSheet>
      ) : null}
    </div>
  );
}

const SHOW_WORD: Record<LoadShow, MessageKey> = {
  all: 'driver.loads.show.all',
  waits: 'driver.loads.show.waits',
  collect: 'driver.loads.show.collect',
  aboard: 'driver.loads.show.aboard',
};

/**
 * 2026-12-04 — A BAG ABOARD, ITS TAG ON THIS PHONE: when the tag on the bag is lost or will not scan, the shop or hub it is
 * handed to scans this QR code, or types the bag's number with the check code. The server answers only the driver carrying
 * the bag; its QR code changes every 30 seconds and is asked again while the sheet is open (a tag made new at a counter
 * shows the new one). A counter takes a code that ran out too, so with no signal the last one stays.
 */
function BagTagSheet({ code, ask, onClose }: { code: string | null; ask: LiveTagRead; onClose: () => void }) {
  const t = useT();
  return (
    <Sheet open={!!code} onClose={onClose} title={t('common.sticker.tagFor', { code: code ?? '' })}>
      {code ? (
        <>
          <p class="t-body">{t('driver.bag.tagShowLede')}</p>
          <LiveBagTag key={code} code={code} read={ask} label={t('common.sticker.tagFor', { code })} carried />
        </>
      ) : null}
      <Button variant="link" icon="close" onClick={onClose}>
        {t('driver.close')}
      </Button>
    </Sheet>
  );
}

/** S33b — log a temperature reading for a cold-chain freight in transit. */
function TempSheet({ claim, state, actions, onClose }: { claim: Claimable | null; state: DriverState; actions: DriverActions; onClose: () => void }) {
  const t = useT();
  const [val, setVal] = useState('');
  useEffect(() => setVal(''), [claim?.ref]);
  const band = claim?.tempBand;
  const num = Number(val);
  const valid = val.trim() !== '' && Number.isFinite(num);
  const busy = claim ? state.busy === `temp:${claim.ref}` : false;
  return (
    <Sheet open={!!claim} onClose={onClose} title={t('driver.loads.logTempTitle')}>
      {claim && band ? (
        <>
          <p class="t-body">{t('driver.loads.logTempBody', { min: band.minC, max: band.maxC })}</p>
          <div class="field">
            <label class="field__label" for={`temp-${claim.ref}`}>
              {t('driver.loads.tempFieldLabel')}
            </label>
            <input id={`temp-${claim.ref}`} class="input" type="number" inputMode="decimal" step="0.1" value={val} onInput={(e) => setVal(e.currentTarget.value)} />
          </div>
          <div style="margin-top:14px">
            <Button
              chevron={false}
              busy={busy}
              disabled={!valid}
              onClick={() => {
                const ref = claim.ref;
                void actions.logTemp(ref, num);
                onClose();
              }}
            >
              {t('driver.loads.logReading')}
            </Button>
          </div>
          <Button variant="link" icon="close" onClick={onClose}>
            {t('driver.cancel')}
          </Button>
        </>
      ) : null}
    </Sheet>
  );
}

/**
 * S33 — the heavy-cargo safety gate. A claimed freight can't be picked up until the driver ticks every
 * load-safety item AND attaches a securement photo; an in-transit one can't be delivered until the unload
 * checklist is complete. The items come from the backend (the SAME list it enforces), so the checklist a
 * driver clears is exactly the checklist the server requires.
 */
function FreightGate({ claim, start, state, actions, onClose, onTamper }: { claim: Claimable | null; /** 2026-12-27 — opened for one of the other two endings alone: "I cannot take it", "I could not deliver". */ start?: 'hand' | 'fail'; state: DriverState; actions: DriverActions; onClose: () => void; onTamper: (target: TamperTarget) => void }) {
  const t = useT();
  const [checked, setChecked] = useState<string[]>([]);
  const [photoId, setPhotoId] = useState('');
  // FP3 — box 18 at pickup (the carrier's reservations), box 24 at delivery (who received it, the photo, their words).
  const [reservations, setReservations] = useState('');
  const [receiver, setReceiver] = useState('');
  const [podId, setPodId] = useState('');
  const [remarks, setRemarks] = useState('');
  // D9 — what the receiver found not as the note says: short, over, damaged, wrong — beside their name on the note.
  const [foundOpen, setFoundOpen] = useState(false);
  const [found, setFound] = useState<FoundForm>(noneFound);
  // FP3b — the other ending at the door: nobody there, refused, or unreachable.
  const [failing, setFailing] = useState(false);
  const [failure, setFailure] = useState<'absent' | 'refused' | 'unreachable' | 'no_code'>('absent');
  const [failNote, setFailNote] = useState('');
  // FP8 — the way out before pickup: hand the load back, with a reason.
  const [handing, setHanding] = useState(false);
  const [handReason, setHandReason] = useState('');
  // Round 15 — the seals: each read off the door at pickup; looked at with the receiver at delivery.
  const [sealReads, setSealReads] = useState<Record<string, SealRead>>({});
  const [sealsAtDoor, setSealsAtDoor] = useState<SealsAtDelivery | null>(null);
  // Round 40 — the 7-point inspection at pickup: each point ticked, with its photograph.
  const [looks, setLooks] = useState<Record<string, InspectionLook>>({});
  // 2026-11-01 — where road meets air: the pieces counted at the cargo shed, the handler's receipt at the cargo terminal.
  const [counted, setCounted] = useState('');
  const [packageCount, setPackageCount] = useState(NOT_COUNTED); // 2026-12-24 — of a load of several packages (CMR Art. 8)
  const [scanned, setScanned] = useState<number[]>([]); // …and the labels read off them, by package
  const [byHand, setByHand] = useState(false); // …at the door, the others checked without a scan
  const [receipt, setReceipt] = useState('');
  // 2026-11-13 — a load paid first: the code the sender gave whoever receives it (part 3b).
  const [deliveryCode, setDeliveryCode] = useState('');
  const [nameChecked, setNameChecked] = useState(false); // 2026-11-15 — the code was emailed: their name checked (R2)
  const [paidSeen, setPaidSeen] = useState(false); // 2026-11-19 — paid, said as the goods change hands (the payments plan, part 1)
  const [molliePaid, setMolliePaid] = useState(false); // 2026-11-19 — …or paid here by Mollie (part 2b): no word of the driver's asked

  useEffect(() => {
    setDeliveryCode('');
    setNameChecked(false);
    setPaidSeen(false);
    setMolliePaid(false);
    setHanding(start === 'hand');
    setHandReason('');
    setFailing(start === 'fail');
    setFailure('absent');
    setFailNote('');
    fill(NO_GATE);
  }, [claim?.ref, start]);
  // 2026-12-26 — THE STEPS AT THE GATE AND AT THE DOOR ARE NOT LOST when the phone closes the app halfway, or when the server says no after
  // "Confirm": ticks, seals, counts and what was photographed come back for the same load. The code, the name checked and "paid" are
  // asked again: they are said as the goods change hands.
  const fill = (g: GateForm) => {
    setChecked(g.checked);
    setPhotoId(g.photoId);
    setReservations(g.reservations);
    setReceiver(g.receiver);
    setPodId(g.podId);
    setRemarks(g.remarks);
    setFoundOpen(g.foundOpen);
    setFound(g.found);
    setSealReads(g.sealReads);
    setSealsAtDoor(g.sealsAtDoor);
    setLooks(g.looks);
    setCounted(g.counted);
    setPackageCount(g.packageCount);
    setScanned(g.scanned);
    setByHand(g.byHand);
    setReceipt(g.receipt);
  };
  const driverDid = state.driver?.did;
  const gates = useMemo(() => gateForms(driverDid), [driverDid]);
  const gate = useKeptForm({
    store: gates,
    kind: claim ? gateKind(claim.status === 'claimed' ? 'pickup' : 'deliver', claim.ref) : '',
    form: { checked, photoId, reservations, receiver, podId, remarks, foundOpen, found, sealReads, sealsAtDoor, looks, counted, packageCount, scanned, byHand, receipt },
    blank: NO_GATE,
    put: fill,
    live: Boolean(claim) && !start,
  });

  const isPickup = claim?.status === 'claimed';
  // D9 — goods the receiver found damaged are not called intact: that line comes off the unload check, and what was
  // found goes on the note instead (the server asks the same).
  const items = isPickup ? (claim?.loadChecklist ?? []) : unloadItemsAfter(claim?.unloadChecklist ?? [], found, foundOpen);
  const allChecked = items.length > 0 && items.every((i) => checked.includes(i.key));
  const photoOk = !isPickup || photoId.length > 0;
  const receiverOk = isPickup || receiver.trim().length >= 2;
  const podOk = isPickup || podId.length > 0;
  // Round 35 — not as the note says: reported first (operations told before the receiver takes the goods).
  const doorOk = sealsAtDoor !== 'not_as_on_the_note' || Boolean(claim?.doorReported);
  const sealsOk = !claim ? true : isPickup ? pickupSealsReady(claim, sealReads) : !claim.seals?.length || (sealsAtDoor !== null && doorOk);
  const inspectionOk = !isPickup || inspectionReady(claim, looks);
  // 2026-11-01 — a count before the goods leave the shed; a receipt before they are called handed in. The server asks the same.
  const shed = claim?.airTerminal;
  const countedN = counted.trim() === '' ? null : Number(counted);
  const countOk = !isPickup || shed?.side !== 'collection' || (countedN !== null && Number.isInteger(countedN) && countedN >= 0);
  const several = countAsked(claim);
  const packagesCounted = several ? countedOf(packageCount, several) : null;
  const packagesOk = !several || (packagesCounted !== null && packagesCounted >= scanned.length);
  // 2026-12-24 — our label on each: at the door every one scanned, or said to be checked by hand. What was found not as the note says is
  // written there instead. One package is offered the scan, never held up for it.
  const toRead = doorLabels(claim);
  const scansOk = !toRead || allScanned(toRead, scanned) || byHand || foundOpen;
  const receiptOk = isPickup || shed?.side !== 'acceptance' || receipt.trim().length >= 3;
  const foundWrong = !isPickup && foundOpen ? foundProblem(found, claim?.packages) : null;
  // 2026-12-27 — how far a pickup and a delivery get (shared/steps.ts): the first part of the form that is not ready yet.
  const checking = Boolean(claim) && !start;
  useStep('load-pickup', checking && isPickup && (!allChecked ? 'check' : !photoOk ? 'photo' : sealsOk && inspectionOk && countOk && packagesOk ? 'ready' : 'seals'));
  useStep('load-deliver', checking && !isPickup && (!allChecked ? 'check' : !receiverOk ? 'receiver' : !podOk ? 'photo' : sealsOk && scansOk && receiptOk && packagesOk ? 'ready' : 'seals'));
  const held = claim?.held;
  const busy = claim ? state.busy === `freight:${claim.ref}` : false;

  return (
    <Sheet open={!!claim} onClose={onClose} title={t(start === 'hand' ? 'driver.loads.handBackOpen' : start === 'fail' ? 'driver.loads.couldNotDeliver' : isPickup ? 'driver.loads.loadSafetyTitle' : 'driver.loads.unloadTitle')}>
      {claim ? (
        <>
          {start ? null : (
          <>
          <p class="t-body">
            {isPickup
              ? t('driver.loads.gateBodyPickup', { ref: claim.code ?? claim.ref, kg: claim.weightKg, dest: claim.destLabel })
              : t('driver.loads.gateBodyDeliver', { ref: claim.code ?? claim.ref, kg: claim.weightKg, dest: claim.destLabel })}
          </p>
          <KeptNote back={gate.back} onAgain={() => fill(NO_GATE)} />
          {isPickup && claim.invoiceMissing ? <Note tone="warn" icon="warning" title={t('driver.loads.invoiceMissingTitle')} detail={t('driver.loads.invoiceMissingDetail')} /> : null}
          {/* 2026-11-10 — between Kenya and Ethiopia: the border manifest complete before the goods are taken over, each gap and whose. */}
          {isPickup && claim.borderManifest?.missing.length ? <Note tone="warn" icon="warning" title={t('driver.manifest.missingTitle')} detail={claim.borderManifest.missing.map((g) => manifestGapWords(g, t)).join(' · ')} /> : null}
          {/* 2026-11-01 — a truck run as a flight: said where the goods change hands. */}
          {claim.truckFlight ? <Note tone="info" icon="info" title={t('driver.air.truckFlightTitle')} detail={claim.truckFlight} /> : null}
          {/* 2026-11-23 — Romania's UIT or Bulgaria's UTN: what to show at a check, and one that ran out stops the taking over. */}
          <FiscalCodeLines cards={claim.fiscalCodes} title={t('common.fiscal.showTitle')} compliance={claim.fiscalCompliance} />
          {isPickup && claim.fiscalWordAwaited ? <Note tone="warn" icon="warning" title={t('driver.loads.senderWordTitle')} detail={t('driver.loads.senderWordDetail')} /> : null}
          {isPickup && claim.collectAtHub && !claim.collectAtHub.handed ? <Note tone="warn" icon="warning" title={t('driver.loads.collectFirstTitle')} detail={t('driver.loads.collectFirstDetail', { parcel: claim.collectAtHub.parcelId, hub: claim.collectAtHub.hubName })} /> : null}
          {isPickup && claim.sealMissing ? <Note tone="warn" icon="warning" title={t('driver.loads.sealMissingTitle')} detail={t('driver.loads.sealMissingDetail', { why: claim.sealMissing })} /> : null}
          {/* Round 35 — held under the tamper protocol: it changes hands with nobody until operations releases it. */}
          {held ? <Note tone="warn" icon="warning" title={t('common.tamper.heldTitle')} detail={`${heldLine(held, t)} ${t('common.tamper.heldWait')}`} /> : null}
          {/* Refused at the door: kept aboard until the sender says where the goods go; taken after all, delivered as usual. */}
          {!isPickup && claim.refusedUntil ? <Note tone="warn" icon="warning" title={t('driver.loads.refusedTitle')} detail={t('driver.loads.refusedDetail', { by: utcMoment(claim.refusedUntil) })} /> : null}
          {/* 2026-12-22 — our label on each package: the packages with this code go to the receiver named on them. */}
          {claim.labelled ? <Note tone="info" icon="info" title={t('driver.loads.labelledTitle', { code: claim.code ?? '' })} detail={t(isPickup ? 'driver.loads.labelledPickup' : 'driver.loads.labelledDoor')} /> : null}
          {/* 2026-12-24 — …or another way of telling them apart, and what they are. */}
          {claim.marking === 'name' && claim.forName ? <Note tone="info" icon="info" title={t('driver.loads.named', { name: claim.forName })} detail={t('driver.loads.namedDetail')} /> : null}
          {claim.marking === 'own' ? <Note tone="info" icon="info" title={t('driver.loads.ownLabels')} detail={t('driver.loads.ownLabelsDetail')} /> : null}
          <PackageList load={claim} />
          {/* FP7 — the sender's instructions, at the gate where they are acted on. */}
          {hasInstructions(claim.instructions) ? (
            <Card title={t('common.instructions.title')} tone="soft">
              <InstructionsBlock view={claim.instructions} />
            </Card>
          ) : null}
          {claim.work ? (
            <Card title={t('work.title')} tone="soft">
              <LoadWorkSummary work={claim.work} />
            </Card>
          ) : null}
          <CheckGate items={items} checked={checked} onChange={setChecked} disabled={busy} />
          {isPickup ? (
            <>
              <div class="field" style="margin-top:14px">
                <span class="field__label">{t('driver.loads.securePhotoLabel')}</span>
                <PhotoField
                  id={`sec-${claim.ref}`}
                  value={photoId}
                  upload={(f) => actions.uploadPhoto('securement', f)}
                  onCapture={setPhotoId}
                  label={t('driver.loads.securePhotoAria')}
                  disabled={busy}
                />
                {/* 2026-11-10 — where the phone is goes with the photo and the time: said, so it is never a surprise. */}
                <p class="hint">{t('driver.loads.positionKept')}</p>
              </div>
              <InspectionSection claim={claim} looks={looks} setLooks={setLooks} actions={actions} busy={busy} onReport={() => onTamper({ claim, finding: 'inspection_failed' })} />
              <PickupSeals claim={claim} actions={actions} busy={busy} reads={sealReads} setReads={setSealReads} onReport={(s, numberRead) => onTamper({ claim, finding: 'seal_not_as_written', seal: { sealId: s.sealId, no: s.no, numberRead } })} />
              {/* 2026-11-01 — collected from an airline's cargo shed: the pieces counted before the goods leave it. A count that
                  differs goes on the note as the driver's reservation — and the importer is told its airline's deadline. */}
              {shed?.side === 'collection' ? (
                <div class="field" style="margin-top:14px">
                  <label class="field__label" for={`cnt-${claim.ref}`}>
                    {t('driver.air.countLabel')}
                  </label>
                  <input id={`cnt-${claim.ref}`} class="input" type="number" inputMode="numeric" min="0" step="1" value={counted} onInput={(e) => setCounted(e.currentTarget.value)} disabled={busy} />
                  <p class="hint">{t('driver.air.countHint', { awb: shed.awb, pieces: shed.pieces, handler: shed.handler })}</p>
                  {countedN !== null && countOk && countedN !== shed.pieces ? <Note tone="warn" icon="warning" title={t('driver.air.countDiffers', { counted: countedN, pieces: shed.pieces })} detail={t('driver.air.countDiffersDetail')} /> : null}
                </div>
              ) : null}
              <CountPackages claim={claim} claims={state.claims} value={packageCount} onChange={setPackageCount} scanned={scanned} onScanned={setScanned} disabled={busy} />
              {!several && shed?.side !== 'collection' ? <ScanOne claim={claim} claims={state.claims} scanned={scanned} onScanned={setScanned} disabled={busy} /> : null}
              {/* FP3 — the carrier's reservations (CMR box 18). Optional, and the driver's protection: a sack torn
                  BEFORE taking over is on the note as such, not as damage in transit. */}
              <div class="field" style="margin-top:14px">
                <label class="field__label" for={`res-${claim.ref}`}>
                  {t('driver.loads.reservationsLabel')}
                </label>
                <textarea id={`res-${claim.ref}`} class="input" rows={2} maxLength={500} value={reservations} onInput={(e) => setReservations(e.currentTarget.value)} disabled={busy} />
                <p class="hint">{t('driver.loads.reservationsHint')}</p>
              </div>
            </>
          ) : (
            <>
              {/* 2026-12-24 — the right packages, by their labels, before anything is written about them. */}
              {toRead ? <ScanAtDoor claim={claim} claims={state.claims} scanned={scanned} onScanned={setScanned} byHand={byHand} setByHand={setByHand} disabled={busy} /> : <ScanOne claim={claim} claims={state.claims} scanned={scanned} onScanned={setScanned} disabled={busy} />}
              {/* FP3 — proof of delivery (CMR box 24): who received the goods, a photo of them as put down, and what
                  the receiver said. Required, like the securement photo: "delivered" on its own is only the
                  driver's word. */}
              <div class="field" style="margin-top:14px">
                <label class="field__label" for={`rcv-${claim.ref}`}>
                  {t('driver.loads.receiverLabel')}
                </label>
                <input id={`rcv-${claim.ref}`} class="input" type="text" autocomplete="off" maxLength={120} placeholder={t('driver.loads.receiverPlaceholder')} value={receiver} onInput={(e) => setReceiver(e.currentTarget.value)} disabled={busy} />
              </div>
              <div class="field" style="margin-top:14px">
                <span class="field__label">{t('driver.loads.podPhotoLabel')}</span>
                <PhotoField
                  id={`pod-${claim.ref}`}
                  value={podId}
                  upload={(f) => actions.uploadPhoto('pod', f)}
                  onCapture={setPodId}
                  label={t('driver.loads.podPhotoAria')}
                  disabled={busy}
                />
                <p class="hint">{t('driver.loads.positionKept')}</p>
              </div>
              {/* 2026-11-01 — handed in at an airline's cargo terminal: the handler's receipt, by its number. */}
              {shed?.side === 'acceptance' ? (
                <div class="field" style="margin-top:14px">
                  <label class="field__label" for={`rct-${claim.ref}`}>
                    {t('driver.air.receiptLabel')}
                  </label>
                  <input id={`rct-${claim.ref}`} class="input" type="text" autocomplete="off" maxLength={60} value={receipt} onInput={(e) => setReceipt(e.currentTarget.value)} disabled={busy} />
                  <p class="hint">{t('driver.air.receiptHint', { awb: shed.awb, handler: shed.handler })}</p>
                </div>
              ) : null}
              <FoundSection claim={claim} open={foundOpen} setOpen={setFoundOpen} form={found} setForm={setFound} actions={actions} busy={busy} />
              <DeliverySeals claim={claim} value={sealsAtDoor} onChange={setSealsAtDoor} busy={busy} onReport={() => onTamper({ claim, finding: 'seal_not_as_on_the_note' })} />
              {claim.deliveryCodeNeeded ? (
                <div class="field" style="margin-top:14px">
                  <label class="field__label" for={`code-${claim.ref}`}>
                    {t('driver.loads.deliveryCode')}
                  </label>
                  <input id={`code-${claim.ref}`} class="input" inputMode="numeric" maxLength={6} value={deliveryCode} onInput={(e) => setDeliveryCode(e.currentTarget.value.replace(/\D/g, ''))} disabled={busy} />
                  <p class="hint">{t('driver.loads.deliveryCodeHint')}</p>
                  {claim.checkName ? (
                    <label class="checkline" style="margin-top:8px">
                      <input type="checkbox" checked={nameChecked} disabled={busy} onChange={(e) => setNameChecked(e.currentTarget.checked)} />
                      <span>{t('driver.loads.checkName', { name: claim.checkName })}</span>
                    </label>
                  ) : null}
                </div>
              ) : null}
              {/* 2026-11-19 — a load the shipper pays directly: paid, said as the goods change hands (the payments plan, part 1). It
                  never holds the delivery back: when to hand over unpaid is the driver's call, and "not paid" can still be said later. */}
              {claim.paidByShipper && !claim.paidDirect && claim.lockedPrice != null ? (
                <>
                  {/* 2026-11-19 — or paid here by Mollie, from a QR code, where the carrier connected its own account (part 2b):
                      once Mollie says it is paid, the driver's own word is not asked for. */}
                  <MolliePay freightId={claim.ref} actions={actions} onPaid={() => setMolliePaid(true)} />
                  {!molliePaid ? (
                    <div class="field" style="margin-top:14px">
                      <label class="checkline">
                        <input type="checkbox" checked={paidSeen} disabled={busy} onChange={(e) => setPaidSeen(e.currentTarget.checked)} />
                        <span>{t('driver.loads.paidSeen', { amount: cash(claim.lockedPrice, claim.currency ?? state.session.currency) })}</span>
                      </label>
                      <p class="hint">{t('driver.loads.paidSeenHint')}</p>
                    </div>
                  ) : null}
                </>
              ) : null}
              <div class="field" style="margin-top:14px">
                <label class="field__label" for={`rem-${claim.ref}`}>
                  {t('driver.loads.remarksLabel')}
                </label>
                <textarea id={`rem-${claim.ref}`} class="input" rows={2} maxLength={500} value={remarks} onInput={(e) => setRemarks(e.currentTarget.value)} disabled={busy} />
                <p class="hint">{t('driver.loads.remarksHint')}</p>
              </div>
            </>
          )}
          <div style="margin-top:14px">
            <Button
              chevron={false}
              busy={busy}
              disabled={Boolean(held) || !allChecked || !photoOk || !receiverOk || !podOk || !sealsOk || !inspectionOk || !countOk || !packagesOk || !scansOk || !receiptOk || foundWrong !== null || (!isPickup && Boolean(claim.deliveryCodeNeeded) && deliveryCode.length !== 6) || (!isPickup && Boolean(claim.checkName) && !nameChecked)}
              onClick={() => {
                const ref = claim.ref;
                if (isPickup) {
                  // Each seal as read off the door: only at pickup — at the door the receiver looks, nothing is read again.
                  const seals = (claim.seals ?? []).filter((s) => s.state === 'on').map((s) => ({ sealId: s.sealId, number: sealReads[s.sealId]?.number.trim() ?? '', photoRef: sealReads[s.sealId]?.photoRef ?? '' }));
                  const inspection = inspectionBody(claim, looks);
                  void actions.pickupFreight(ref, { confirmed: checked, securementPhotoId: photoId, ...(reservations.trim() ? { reservations: reservations.trim() } : {}), ...(seals.length ? { seals } : {}), ...(inspection ? { inspection } : {}), ...(shed?.side === 'collection' && countedN !== null ? { countedPieces: countedN } : packagesCounted !== null ? { countedPieces: packagesCounted } : {}), ...(scanned.length ? { scannedPackages: scanned } : {}) });
                } else {
                  const exceptions = foundOpen ? foundBody(found) : undefined;
                  void actions.deliverFreight(ref, { confirmed: checked.filter((k) => items.some((i) => i.key === k)), receiverName: receiver.trim(), podPhotoId: podId, ...(remarks.trim() ? { remarks: remarks.trim() } : {}), ...(exceptions ? { exceptions } : {}), ...(sealsAtDoor ? { sealsAtDelivery: sealsAtDoor } : {}), ...(shed?.side === 'acceptance' ? { terminalReceipt: receipt.trim() } : {}), ...(claim.deliveryCodeNeeded ? { deliveryCode } : {}), ...(claim.checkName && nameChecked ? { nameChecked: true } : {}), ...(scanned.length ? { scannedPackages: scanned } : {}), ...(toRead && byHand && !allScanned(toRead, scanned) ? { packagesByHand: true } : {}), ...(paidSeen && claim.paidByShipper && !claim.paidDirect ? { paidSeen: true } : {}) });
                }
                onClose();
              }}
            >
              {isPickup ? t('driver.loads.confirmPickup') : t('driver.loads.confirmDelivery')}
            </Button>
            {held ? (
              <p class="hint" style="margin-top:8px">{t('driver.tamper.heldHint')}</p>
            ) : !allChecked ? (
              <p class="hint" style="margin-top:8px">{t('driver.loads.tickAll')}</p>
            ) : !photoOk ? (
              <p class="hint" style="margin-top:8px">{t('driver.loads.addPhoto')}</p>
            ) : !receiverOk ? (
              <p class="hint" style="margin-top:8px">{t('driver.loads.addReceiver')}</p>
            ) : !podOk ? (
              <p class="hint" style="margin-top:8px">{t('driver.loads.addPodPhoto')}</p>
            ) : !sealsOk ? (
              <p class="hint" style="margin-top:8px">{t(isPickup ? 'driver.seal.readAll' : doorOk ? 'driver.seal.doorAsk' : 'driver.tamper.doorFirst')}</p>
            ) : !countOk ? (
              <p class="hint" style="margin-top:8px">{t('driver.air.countFirst')}</p>
            ) : !packagesOk ? (
              <p class="hint" style="margin-top:8px">{t(packagesCounted === null ? 'driver.count.first' : 'driver.scan.fewer', { n: scanned.length })}</p>
            ) : !scansOk ? (
              <p class="hint" style="margin-top:8px">{t('driver.scan.doorFirst')}</p>
            ) : !receiptOk ? (
              <p class="hint" style="margin-top:8px">{t('driver.air.receiptFirst')}</p>
            ) : !inspectionOk ? (
              <p class="hint" style="margin-top:8px">{t('driver.inspection.doAll')}</p>
            ) : foundWrong ? (
              <p class="hint" style="margin-top:8px">
                {foundWrong.kind === 'count'
                  ? t('driver.found.problem.count')
                  : foundWrong.kind === 'photo'
                    ? t('driver.found.problem.photo')
                    : foundWrong.kind === 'none_came'
                      ? t('driver.found.problem.noneCame', { n: foundWrong.packages })
                      : foundWrong.kind === 'refused_no_count'
                        ? t('driver.found.problem.refusedNoCount')
                        : foundWrong.kind === 'all_refused'
                          ? t('driver.found.problem.allRefused', { came: foundWrong.came })
                          : t('driver.found.problem.moreThanCame', { came: foundWrong.came })}
              </p>
            ) : null}
          </div>
          {/* Round 35 — the wrap cut, the load opened, at the gate or at the door: held where it is, operations told. */}
          {!held ? (
            <Button variant="link" icon="warning" onClick={() => onTamper({ claim, finding: 'wrap_cut' })}>
              {t('driver.tamper.open')}
            </Button>
          ) : null}
          </>
          )}
          {/* FP8 — the other half of dispatch: a load can be put on a driver, so a driver can say no — and a driver
              who claimed it can change their mind. Only before the goods are on the vehicle; from pickup on, the
              way out is delivery or the sender's withdrawal. The reason travels to the sender and the office. */}
          {isPickup ? (
            !handing ? (
              <Button variant="link" icon="close" onClick={() => setHanding(true)}>
                {t('driver.loads.handBackOpen')}
              </Button>
            ) : (
              <div class="card card--soft" style="margin-top:14px">
                <p class="t-body">{t('driver.loads.handBackBody')}</p>
                <div class="field">
                  <label class="field__label" for={`hb-${claim.ref}`}>
                    {t('driver.loads.handBackWhy')}
                  </label>
                  <textarea id={`hb-${claim.ref}`} class="input" rows={2} maxLength={500} value={handReason} onInput={(e) => setHandReason(e.currentTarget.value)} disabled={busy} />
                </div>
                <div style="margin-top:12px">
                  <Button
                    variant={start ? 'primary' : 'outline'}
                    chevron={false}
                    busy={busy}
                    disabled={handReason.trim().length < 3}
                    onClick={() => {
                      const ref = claim.ref;
                      void actions.handBack(ref, handReason.trim());
                      onClose();
                    }}
                  >
                    {t('driver.loads.handBackConfirm')}
                  </Button>
                  <Button variant="link" icon="close" onClick={() => (start ? onClose() : setHanding(false))}>
                    {t('driver.loads.handBackKeep')}
                  </Button>
                </div>
              </div>
            )
          ) : null}
          {/* FP3b — the delivery that cannot be made. Not a way out of the proof above: it records that the driver
              was at the door and why the goods are still on the van, and it tells the sender, who is the one
              who can do something about it. */}
          {!isPickup ? (
            !failing ? (
              <Button variant="link" icon="warning" onClick={() => setFailing(true)}>
                {t('driver.loads.couldNotDeliver')}
              </Button>
            ) : (
              <div class="card card--soft" style="margin-top:14px">
                <p class="t-body">{t('driver.loads.failBody')}</p>
                <div class="field">
                  <label class="field__label" for={`fail-${claim.ref}`}>
                    {t('driver.loads.failWhatLabel')}
                  </label>
                  <select id={`fail-${claim.ref}`} class="input" value={failure} onChange={(e) => setFailure(e.currentTarget.value as 'absent' | 'refused' | 'unreachable' | 'no_code')} disabled={busy}>
                    <option value="absent">{t('driver.loads.failAbsent')}</option>
                    <option value="refused">{t('driver.loads.failRefused')}</option>
                    <option value="unreachable">{t('driver.loads.failUnreachable')}</option>
                    {/* 2026-11-15 — the receiver has no delivery code: it goes to them again, the sender is asked. */}
                    {claim.deliveryCodeNeeded ? <option value="no_code">{t('driver.loads.failNoCode')}</option> : null}
                  </select>
                  {failure === 'no_code' ? <p class="hint">{t('driver.loads.failNoCodeHint')}</p> : null}
                </div>
                <div class="field" style="margin-top:10px">
                  <label class="field__label" for={`failnote-${claim.ref}`}>
                    {t('driver.loads.failNoteLabel')}
                  </label>
                  <textarea id={`failnote-${claim.ref}`} class="input" rows={2} maxLength={500} value={failNote} onInput={(e) => setFailNote(e.currentTarget.value)} disabled={busy} />
                </div>
                <div style="margin-top:12px">
                  <Button
                    variant={start ? 'primary' : 'outline'}
                    chevron={false}
                    busy={busy}
                    onClick={() => {
                      const ref = claim.ref;
                      void actions.failDelivery(ref, { outcome: failure, ...(failNote.trim() ? { note: failNote.trim() } : {}) });
                      onClose();
                    }}
                  >
                    {t('driver.loads.failConfirm')}
                  </Button>
                  <Button variant="link" icon="truck" onClick={() => (start ? onClose() : setFailing(false))}>
                    {t('driver.loads.failBack')}
                  </Button>
                </div>
              </div>
            )
          ) : null}
          {start ? null : (
            <Button variant="link" icon="close" onClick={onClose}>
              {t('driver.notYet')}
            </Button>
          )}
        </>
      ) : null}
    </Sheet>
  );
}

/**
 * Round 19 — "IS THIS ONE OF MINE?" — and since 2026-12-27 the list's own search box: a word narrows the list (a code, a place, a name),
 * and a package's barcode or the square code on our label opens the load it belongs to, at once where it is one of theirs. What the
 * phone holds is asked first, so it works in a yard with no signal. One that is not theirs is said so: the wrong pallet, before it is on
 * the truck. With bags alone there is nothing to scan here: a plain search box, from two of them.
 */
function FindLoad({ claims, typed, onTyped, onOpen }: { claims: Claimable[]; typed: string; onTyped: (typed: string) => void; onOpen: (ref: string) => void }) {
  const t = useT();
  const outer = useLoadFinder();
  if (!claims.some((c) => c.kind === 'freight')) return claims.length > 1 ? <SearchInput value={typed} onInput={onTyped} placeholder={t('driver.loads.findPh')} label={t('driver.loads.findLabel')} /> : null;
  const finder: LoadFinder = {
    find: async (scanned): Promise<Result<LoadFound>> => {
      const here = loadOfLabel(claims, scanned);
      if (here) return { data: foundOf(here), error: null, status: 200 };
      return outer ? outer.find(scanned) : { data: null, error: { code: 'NOT_FOUND', status: 404, title: '', detail: '', retryable: false }, status: 404 };
    },
    canOpen: (load) => claims.some((c) => c.ref === load.freightId),
    open: (load) => onOpen(load.freightId),
    atOnce: true,
  };
  return (
    <LoadFinderContext.Provider value={finder}>
      <div class="parts">
        <ScanField id="find-load" label={t('driver.loads.findLabel')} value={typed} onValue={onTyped} expect="load" loads="labels" placeholder={t('driver.loads.findPh')} enterKeyHint="search" />
        <p class="hint">{t('driver.loads.findHint')}</p>
      </div>
    </LoadFinderContext.Provider>
  );
}
