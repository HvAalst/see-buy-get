import { Abbreviated } from '../../../shared/ui/Abbr';
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Icon, LISTING_PAGE, Listing, ServerListing, refusalSentence, useServerListing } from '../../../shared/ui';
import { useT, type MessageKey, type Translate, readerLocale } from '../../../shared/i18n';
import { EntityPicker } from './EntityPicker';
import { ConsoleFold } from '../ConsoleFold';
import { quoteWho } from '../../../shared/quote';
import { HubFeesFold } from './HubFeesFold';
import { HubBagsFold } from './HubBagsFold';
import { ShopTakeOutFold } from './ShopTakeOutFold';
import { adminAddedLine, adminGoneLine, adminsHint, amountsFold, changesHint, impactHint, topUpFeeHint } from '../folds';
import {
  AMOUNT_HINT,
  AMOUNT_LABEL,
  AMOUNT_ORDER,
  DIRECT_PAY_AMOUNTS,
  ROAD_AMOUNTS,
  amountsFormError,
  amountsFormOf,
  amountsInForce,
  amountsPayload,
  counterParcelMath,
  coverFormError,
  coverFormOf,
  coverPayload,
  isOwnedHere,
  laneLabel,
  originLabel,
  pctLabel,
  pctText,
  rateFormError,
  rateFormOf,
  ratesPayload,
  taxFormError,
  taxFormOf,
  taxPayload,
  topUpFeeFormError,
  topUpFeeFormOf,
  topUpFeePayload,
  type CoverForm,
  type EntityPricing,
  type LanePricing,
  type RateForm,
  type TaxForm,
  type TopUpFeeForm,
  type AmountsForm,
} from '../money';
import type { EntityAdminRow, TowerActions, TowerState } from '../useTowerApp';
import { custodyCapsBody } from '../custodyCaps';

/** A parcel's figures: everything on the list but the road's two and our fee on a payment by Mollie. */
const PARCEL_AMOUNTS = AMOUNT_ORDER.filter((key) => !ROAD_AMOUNTS.includes(key) && !DIRECT_PAY_AMOUNTS.includes(key));

/**
 * What each sister charges — the three rate layers, the tax it collects, and the cover it carries.
 *
 * THE SPLIT IS INTERNAL. A buyer sees a price; a merchant sees one platform fee; only this screen sees
 * that the fee is a cost of risk plus a return for carrying it plus a margin. The separation exists so
 * somebody can answer "are we earning because the market is good, or because we are carrying risk nobody
 * is paying for" — a question a single blended percentage cannot be asked.
 *
 * The table's real subject is INHERITANCE. Every number here resolves through fallbacks, so two lanes
 * showing 2% can be two completely different situations: one a decision, the other the absence of one.
 * Only one of them moves when the default moves, so every cell says which it is.
 */
export function RatesScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const pricing = state.pricing;

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.rates.title')}</h1>
        <p class="cons__lede">{t('tower.rates.lede')}</p>
      </header>

      <p class="cons__caveat">
        <Icon name="lock" size={18} />
        <span>
          <b>{t('tower.rates.caveatLead')}</b> {t('tower.rates.caveat')}
        </span>
      </p>

      <EntityPicker
        entities={state.entities ?? []}
        chosen={state.entityId}
        onChoose={(id) => void actions.chooseEntity(id)}
        label={t('tower.rates.pickSister')}
      />

      {state.error ? (
        <p class="cerr" style="max-width:96ch">
          <b>{t('tower.rates.failedTitle')}</b> — {refusalSentence(state.error)}
        </p>
      ) : null}

      {!pricing ? (
        <p class="cons__empty">{t('tower.rates.loading')}</p>
      ) : pricing.kind === 'partner' ? (
        <PartnerList pricing={pricing} state={state} actions={actions} />
      ) : (
        <>
          {/* A company that cannot transact gets the explanation and NOTHING ELSE. The resolution still
              answers for it — every fallback ends at the network default — so a table here would show the
              mother company charging 2%% under a paragraph saying it charges nothing. The numbers are real
              and the row would be a lie. */}
          {!pricing.transacting ? (
            <p class="cons__caveat">
              <Icon name="info" size={18} />
              <span>
                <b>{t('tower.rates.groupLead', { name: pricing.name })}</b> {t('tower.rates.groupBody')}
              </span>
            </p>
          ) : (
          <>
          <section class="cons__panel">
            <div class="cons__panelhead">
              <span class="cons__panelt">{t('tower.rates.whatItCharges', { name: pricing.name })}</span>
              <span class="ctbl__sub">
                {pricing.taxRegistration
                  ? t('tower.rates.registeredAs', { registration: pricing.taxRegistration })
                  : t('tower.rates.notRegistered')}
              </span>
            </div>

            {state.done ? (
              <p class="twr-done">
                <Icon name="check" size={16} />
                {state.done}
              </p>
            ) : null}

            <table class="ctbl">
              <thead>
                <tr>
                  <th>{t('tower.rates.col.lane')}</th>
                  <th class="ctbl__num">{t('tower.rates.costOfRisk')}</th>
                  <th class="ctbl__num">{t('tower.rates.profitOnRisk')}</th>
                  <th class="ctbl__num">{t('tower.rates.margin')}</th>
                  <th class="ctbl__num">{t('tower.rates.col.total')}</th>
                  <th class="ctbl__num">{t('tower.tax.rate')}</th>
                  <th class="ctbl__num">{t('tower.cover.freeLimit')}</th>
                  <th class="ctbl__num">{t('tower.cover.premium')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pricing.lanes.map((row) => (
                  <LaneRow key={row.lane ?? 'default'} row={row} pricing={pricing} state={state} actions={actions} />
                ))}
              </tbody>
            </table>
          </section>

          <Amounts pricing={pricing} state={state} actions={actions} />
          <TopUpFee pricing={pricing} state={state} actions={actions} />
          <ShopTakeOutFold entityId={pricing.entityId} editable={pricing.editable} actions={actions} />
          <CarrierPapers pricing={pricing} state={state} actions={actions} />
          <SealRules pricing={pricing} state={state} actions={actions} />
          <RunPay pricing={pricing} state={state} actions={actions} />
          <HubFeesFold pricing={pricing} state={state} actions={actions} />
          <HubBagsFold pricing={pricing} state={state} actions={actions} />
          <CustodyCaps pricing={pricing} state={state} actions={actions} />
          <RecentChanges pricing={pricing} />
          <Administrators pricing={pricing} state={state} actions={actions} />
          <RateImpact state={state} />
          </>
          )}
        </>
      )}
    </>
  );
}

/** One lane, read across: what it charges, and for each number, whether this lane is what decided it. */
function LaneRow({ row, pricing, state, actions }: { row: LanePricing; pricing: EntityPricing; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const key = row.lane ?? 'default';
  const open = state.openId === key;
  const money = (n: number) => (n ? `${n.toLocaleString(readerLocale())} ${pricing.currency ?? ''}`.trim() : '—');

  return (
    <>
      <tr class={open ? 'is-open' : undefined}>
        <td class="ctbl__strong">{laneLabel(row.lane, t)}</td>
        <Cell value={pctLabel(row.rates.costOfRiskPct)} origin={row.rateOrigin.costOfRiskPct} lane={row.lane} t={t} />
        <Cell value={pctLabel(row.rates.profitOnRiskPct)} origin={row.rateOrigin.profitOnRiskPct} lane={row.lane} t={t} />
        <Cell value={pctLabel(row.rates.marginPct)} origin={row.rateOrigin.marginPct} lane={row.lane} t={t} />
        <td class="ctbl__num ctbl__strong">{pctLabel(row.rates.totalPct)}</td>
        <Cell value={row.tax.ratePct ? `${pctLabel(row.tax.ratePct)} ${row.tax.label}` : '—'} origin={row.taxOrigin} lane={row.lane} t={t} />
        <Cell value={money(row.insurance.freeLimit)} origin={row.insuranceOrigin} lane={row.lane} t={t} />
        <Cell value={row.insurance.premiumPct ? pctLabel(row.insurance.premiumPct) : '—'} origin={row.insuranceOrigin} lane={row.lane} t={t} />
        <td class="ctbl__num">
          <button
            type="button"
            class="cbtn cbtn--ghost cbtn--sm"
            aria-expanded={open}
            disabled={!pricing.editable}
            onClick={() => actions.open(open ? null : key)}
          >
            {open ? t('common.close') : t('tower.rates.edit')}
          </button>
        </td>
      </tr>
      {open ? (
        <tr class="is-open ctbl__editor">
          <td colSpan={9}>
            <LaneEditor row={row} pricing={pricing} state={state} actions={actions} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

/**
 * WHAT A PARCEL COSTS AND WHAT EACH STEP PAYS — this company's own list, in its own money.
 *
 * These were numbers in the code: 1.60 to a shop's float for a parcel, 0.40 for a take-in, and so on, at a dollar's
 * scale and stamped as shillings. They are on every screen of every app and decide what a real top-up buys, and only
 * a developer could change one.
 *
 * ITS OWN PANEL, like the top-up fee and for the same reason: none of it varies by lane of work.
 *
 * AN EMPTY BOX IS NOT ZERO. It stands at what every company starts from, and the box shows that figure greyed, so
 * "not set" is a number somebody can read. Zero is a decision — a step this company pays nothing for — and is typed.
 */
/**
 * 2026-11-20 — A PARTNER'S OWN LIST (the payments plan, 3a; the owner: "the partner's own list"). Where its country is set to
 * Local partner, the partner pays the shops, hubs and drivers who work under its promise at these figures, in its own money,
 * and SeeBuyGet keeps the record of what it owes them. What a parcel costs and what each step pays — nothing else: no rate,
 * tax, road figure or fee of ours applies to a company that is never a party to a transaction of ours.
 */
export function PartnerList({ pricing, state, actions }: { pricing: EntityPricing; state: TowerState; actions: TowerActions }) {
  const t = useT();
  return (
    <>
      <p class="cons__caveat">
        <Icon name="info" size={18} />
        <span>
          <b>{t('tower.rates.partnerLead', { name: pricing.name })}</b> {t('tower.rates.partnerBody')}
        </span>
      </p>
      {state.done ? (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {state.done}
        </p>
      ) : null}
      <Amounts pricing={pricing} state={state} actions={actions} partner />
      <RecentChanges pricing={pricing} />
    </>
  );
}

function Amounts({ pricing, state, actions, partner }: { pricing: EntityPricing; state: TowerState; actions: TowerActions; partner?: boolean }) {
  const t = useT();
  const [form, setForm] = useState<AmountsForm>(() => amountsFormOf(pricing));
  const [tried, setTried] = useState(false);

  // A save re-reads the pricing, so the boxes follow what was actually stored rather than what was typed.
  useEffect(() => {
    setForm(amountsFormOf(pricing));
    setTried(false);
  }, [pricing]);

  const err = tried ? amountsFormError(form, pricing, t) : null;
  const busy = state.busyId === 'amounts';
  const currency = pricing.currency ?? '';
  const money = (n: number) => `${n.toLocaleString(readerLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`.trim();
  const body = amountsPayload(form, pricing);
  const changed = Object.keys(body).length > 0;
  const math = counterParcelMath(amountsInForce(form, pricing));

  const save = () => {
    setTried(true);
    if (amountsFormError(form, pricing, t) || !changed) return;
    void actions.saveAmounts(body);
  };
  // Opens of itself when the figures IN FORCE pay out more for a parcel than it brings in — read off the record, not the boxes.
  const fold = amountsFold(pricing, t);

  return (
    <ConsoleFold title={t('tower.amounts.title')} hint={fold.hint} defaultOpen={fold.open}>

      <div class="twr-knobs">
        <p class="chint">{t('tower.amounts.hint', { currency: currency || t('tower.amounts.itsMoney') })}</p>
        {/* A partner's list is a parcel's figures only: the road's and our fee by Mollie are not its to set (2026-11-20). */}
        {(partner ? [PARCEL_AMOUNTS] : [PARCEL_AMOUNTS, ROAD_AMOUNTS, DIRECT_PAY_AMOUNTS]).map((keys, i) => (
          <Fragment key={i}>
            {/* The road's two figures are not a parcel's: they sit under a heading of their own (2026-10-25). */}
            {i === 1 ? <p class="chint"><b>{t('tower.amounts.roadTitle')}</b> {t('tower.amounts.roadHint')}</p> : null}
            {/* 2026-11-19 — nor is our fee on a payment straight to the carrier by Mollie (the payments plan, part 2b). */}
            {i === 2 ? <p class="chint"><b>{t('tower.amounts.directPayTitle')}</b> {t('tower.amounts.directPayHint')}</p> : null}
            <div class="twr-knobs__row">
              {keys.map((key) => {
                const row = pricing.amounts.find((r) => r.key === key);
                return (
                  <section class="twr-knob" key={key}>
                    <Text
                      label={currency ? t('tower.topupfee.inCurrency', { label: t(AMOUNT_LABEL[key]), currency }) : t(AMOUNT_LABEL[key])}
                      value={form[key]}
                      placeholder={row ? String(row.startsAt) : ''}
                      hint={t(AMOUNT_HINT[key])}
                      onInput={(v) => setForm({ ...form, [key]: v })}
                    />
                  </section>
                );
              })}
            </div>
          </Fragment>
        ))}
        {/* Said before the button is pressed, in this company's own money: what one parcel brings in, and what its
            steps pay out. Loud only when the second is more than the first. */}
        <p class={math.over ? 'cerr' : 'chint'}>
          {t(math.over ? 'tower.amounts.mathOver' : 'tower.amounts.math', { price: money(math.price), out: money(math.perParcel) })}
        </p>
        {err ? <p class="cerr"><Abbreviated text={err} /></p> : null}
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--primary" disabled={!pricing.editable || busy || !changed} onClick={save}>
            {t('tower.rates.save')}
          </button>
          {!changed ? <span class="ctbl__sub">{t('tower.amounts.nothingChanged')}</span> : null}
        </div>
      </div>
    </ConsoleFold>
  );
}

/**
 * WHAT IT COSTS A SHOP OR A STORE TO PUT MONEY IN.
 *
 * ITS OWN PANEL, OUTSIDE THE TABLE, because it is the one charge on this screen that is not per lane.
 * Everything in the table above resolves through lane → sister → network; this resolves through nothing.
 * Putting it in a lane row would invite somebody to set a different top-up fee for bulk than for parcels,
 * which is not a distinction a payment has.
 *
 * ABSENT IS STATED IN WORDS, not shown as two zeroes. A threshold of 0 against a charge of 0 reads like a
 * decision somebody made and could adjust; nobody made it, and the difference matters because removing
 * the rule is the only way to charge nothing — a fee of zero is refused by the server on purpose.
 */
function TopUpFee({ pricing, state, actions }: { pricing: EntityPricing; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const [form, setForm] = useState<TopUpFeeForm>(() => topUpFeeFormOf(pricing));
  const [tried, setTried] = useState(false);

  // A save re-reads the pricing, so the boxes follow what was actually stored rather than what was typed.
  useEffect(() => {
    setForm(topUpFeeFormOf(pricing));
    setTried(false);
  }, [pricing]);

  const err = tried ? topUpFeeFormError(form, t) : null;
  const busy = state.busyId === 'topUpFee';
  const currency = pricing.currency ?? '';
  const label = (key: MessageKey) => (currency ? t('tower.topupfee.inCurrency', { label: t(key), currency }) : t(key));

  const save = () => {
    setTried(true);
    if (topUpFeeFormError(form, t)) return;
    void actions.saveTopUpFee(topUpFeePayload(form));
  };

  return (
    // What is charged TODAY, read off the record rather than off the boxes — the boxes are a draft until somebody
    // saves them, and the two are not the same claim. The headline says it short; the sentence inside says it whole.
    <ConsoleFold title={t('tower.topupfee.title')} hint={topUpFeeHint(pricing, t)}>
      <div class="twr-knobs">
        <p class="chint">
          {pricing.topUpFee
            ? t('tower.topupfee.current', {
                charge: `${pricing.topUpFee.amount.toLocaleString(readerLocale())} ${currency}`.trim(),
                freeAbove: `${pricing.topUpFee.freeAbove.toLocaleString(readerLocale())} ${currency}`.trim(),
              })
            : t('tower.topupfee.none')}
        </p>
        <p class="chint">{t('tower.topupfee.hint')}</p>
        <div class="twr-knobs__row">
          <section class="twr-knob">
            <Text label={label('tower.topupfee.charge')} value={form.charge} onInput={(v) => setForm({ ...form, charge: v })} />
            <Text
              label={label('tower.topupfee.freeAbove')}
              value={form.freeAbove}
              hint={t('tower.topupfee.clearHint')}
              onInput={(v) => setForm({ ...form, freeAbove: v })}
            />
            {err ? <p class="cerr"><Abbreviated text={err} /></p> : null}
            <button type="button" class="cbtn cbtn--primary" disabled={!pricing.editable || busy} onClick={save}>
              {t('tower.rates.save')}
            </button>
          </section>
        </div>
      </div>
    </ConsoleFold>
  );
}

/**
 * WHICH OF A CARRIER'S OWN PAPERS THIS SISTER WILL NOT TRADE WITHOUT.
 *
 * The first on/off knob on a company, and deliberately shaped like the others: a draft until Save, one
 * Save for one request. The toggles are pressed-state buttons rather than checkboxes because that is how
 * this console says "on" everywhere else.
 *
 * NOTHING IS THE DEFAULT, and the panel says why in its hint: every fleet on the network was onboarded
 * without an expiry date, so enforcing before the dates are recorded would refuse data that was legal when
 * it was given. And turning it off hides nothing — the dates stay on the Papers screen either way; this
 * decides only whether a lapse takes a carrier's runs off the board.
 */
const CARRIER_KINDS = ['operator_licence', 'carrier_insurance'] as const;
type CarrierKind = (typeof CARRIER_KINDS)[number];

/**
 * Round 38 — THE CUSTODY CAP here (the user: "Count cap that grows"; "each country's company sets the numbers"): what a new
 * shop holds and a new independent rider carries at once, and after how many hand-overs it lifts. Empty is no cap — the
 * default. A fleet's drivers are never capped here: the fleet answers for them.
 */
function CustodyCaps({ pricing, state, actions }: { pricing: EntityPricing; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const stored = pricing.custodyCaps ?? {};
  const text = (n?: number) => (n == null ? '' : String(n));
  const fromStored = () => ({ shopStart: text(stored.shop?.start), shopLift: text(stored.shop?.liftedAfter), riderStart: text(stored.rider?.start), riderLift: text(stored.rider?.liftedAfter) });
  const [draft, setDraft] = useState(fromStored);
  useEffect(() => setDraft(fromStored()), [pricing]);
  const busy = state.busyId === 'custodyCaps';
  const body = custodyCapsBody(draft);
  const changed = JSON.stringify(body.value ?? null) !== JSON.stringify({ ...(stored.shop ? { shop: stored.shop } : {}), ...(stored.rider ? { rider: stored.rider } : {}) });
  const field = (key: keyof typeof draft, id: string, label: string) => (
    <label class="cfield" style="max-width:16ch">
      <span class="cfield__label">{label}</span>
      <input id={id} class="cinput" inputMode="numeric" value={draft[key]} disabled={!pricing.editable || busy} onInput={(e) => setDraft({ ...draft, [key]: (e.target as HTMLInputElement).value })} />
    </label>
  );
  const said = (c?: { start: number; liftedAfter: number }) => (c ? t('tower.custodyCaps.said', { start: c.start, lift: c.liftedAfter }) : t('tower.custodyCaps.none'));

  return (
    <ConsoleFold title={t('tower.custodyCaps.title')} hint={t('tower.custodyCaps.current', { shop: said(stored.shop), rider: said(stored.rider) })}>
      <div class="twr-knobs">
        <p class="chint">{t('tower.custodyCaps.hint')}</p>
        <div class="twr-knobs__row">
          <section class="twr-knob">
            <p class="twr-clear__t">{t('tower.custodyCaps.shops')}</p>
            <div style="display:flex;flex-wrap:wrap;gap:12px">
              {field('shopStart', 'cap-shop-start', t('tower.custodyCaps.start'))}
              {field('shopLift', 'cap-shop-lift', t('tower.custodyCaps.lift'))}
            </div>
          </section>
          <section class="twr-knob">
            <p class="twr-clear__t">{t('tower.custodyCaps.riders')}</p>
            <div style="display:flex;flex-wrap:wrap;gap:12px">
              {field('riderStart', 'cap-rider-start', t('tower.custodyCaps.start'))}
              {field('riderLift', 'cap-rider-lift', t('tower.custodyCaps.lift'))}
            </div>
          </section>
        </div>
        {body.error ? <p class="cerr">{t(body.error)}</p> : <p class="chint">{t('tower.custodyCaps.effect')}</p>}
        <button type="button" class="cbtn cbtn--primary" disabled={!pricing.editable || busy || !changed || Boolean(body.error)} onClick={() => body.value && void actions.saveCustodyCaps(body.value)}>
          {t('tower.rates.save')}
        </button>
      </div>
    </ConsoleFold>
  );
}
/**
 * Round 38 — WHERE THIS COMPANY REQUIRES A SEAL (the user: "Each country decides"): on loads taken over in its country that
 * cross a border, on container legs. A required seal not written and the load is not taken over; the shipper and the
 * driver are told whose rule it is. Two toggles and a save, the carrier papers' shape beside it.
 */
/**
 * 2026-11-09 (D6; the owner: "both options, decided by individual countries") — HOW A RUN IS PAID HERE: by bag, each bag's own
 * pay; or by km, the km × the driver's rate. Read first by the extra leg of a bag whose hub is down (2026-11-11).
 */
function RunPay({ pricing, state, actions }: { pricing: EntityPricing; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const stored = pricing.runPay ?? 'bag';
  const [draft, setDraft] = useState(stored);
  useEffect(() => setDraft(pricing.runPay ?? 'bag'), [pricing]);
  const busy = state.busyId === 'runPay';
  const MODES = ['bag', 'km'] as const;
  return (
    <ConsoleFold title={t('tower.runPay.title')} hint={t(stored === 'km' ? 'tower.runPay.currentKm' : 'tower.runPay.currentBag')}>
      <div class="twr-knobs">
        <p class="chint">{t('tower.runPay.hint')}</p>
        <div class="twr-knobs__row">
          <section class="twr-knob">
            <p class="twr-clear__t">{t('tower.runPay.question')}</p>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              {MODES.map((m) => (
                <button key={m} type="button" class={`cbtn cbtn--sm ${draft === m ? 'cbtn--primary' : 'cbtn--ghost'}`} aria-pressed={draft === m} disabled={!pricing.editable || busy} onClick={() => setDraft(m)}>
                  {draft === m ? <Icon name="check" size={14} /> : null}
                  {t(m === 'km' ? 'tower.runPay.km' : 'tower.runPay.bag')}
                </button>
              ))}
            </div>
            <p class="chint">{t(draft === 'km' ? 'tower.runPay.effectKm' : 'tower.runPay.effectBag')}</p>
            <button type="button" class="cbtn cbtn--primary" disabled={!pricing.editable || busy || draft === stored} onClick={() => void actions.saveRunPay(draft)}>
              {t('tower.rates.save')}
            </button>
          </section>
        </div>
      </div>
    </ConsoleFold>
  );
}

function SealRules({ pricing, state, actions }: { pricing: EntityPricing; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const stored = pricing.sealRules ?? { crossBorder: false, containers: false };
  const [draft, setDraft] = useState(stored);
  useEffect(() => setDraft(pricing.sealRules ?? { crossBorder: false, containers: false }), [pricing]);
  const busy = state.busyId === 'sealRules';
  const changed = draft.crossBorder !== stored.crossBorder || draft.containers !== stored.containers;
  const where = (r: { crossBorder: boolean; containers: boolean }) => [r.crossBorder ? t('tower.sealRules.crossBorder') : '', r.containers ? t('tower.sealRules.containers') : ''].filter(Boolean).join(', ');
  const KINDS = ['crossBorder', 'containers'] as const;

  return (
    <ConsoleFold title={t('tower.sealRules.title')} hint={where(stored) ? t('tower.sealRules.current', { where: where(stored) }) : t('tower.sealRules.currentNone')}>
      <div class="twr-knobs">
        <p class="chint">{t('tower.sealRules.hint')}</p>
        <div class="twr-knobs__row">
          <section class="twr-knob">
            <p class="twr-clear__t">{t('tower.sealRules.question')}</p>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              {KINDS.map((k) => {
                const on = draft[k];
                return (
                  <button
                    key={k}
                    type="button"
                    class={`cbtn cbtn--sm ${on ? 'cbtn--primary' : 'cbtn--ghost'}`}
                    aria-pressed={on}
                    disabled={!pricing.editable || busy}
                    onClick={() => setDraft({ ...draft, [k]: !on })}
                  >
                    {on ? <Icon name="check" size={14} /> : null}
                    {t(k === 'crossBorder' ? 'tower.sealRules.crossBorder' : 'tower.sealRules.containers')}
                  </button>
                );
              })}
            </div>
            <p class="chint">{draft.crossBorder || draft.containers ? t('tower.sealRules.effectOn') : t('tower.sealRules.effectOff')}</p>
            <button type="button" class="cbtn cbtn--primary" disabled={!pricing.editable || busy || !changed} onClick={() => void actions.saveSealRules(draft)}>
              {t('tower.rates.save')}
            </button>
          </section>
        </div>
      </div>
    </ConsoleFold>
  );
}
function CarrierPapers({ pricing, state, actions }: { pricing: EntityPricing; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const stored = (pricing.carrierPapers?.enforce ?? []) as CarrierKind[];
  const [draft, setDraft] = useState<CarrierKind[]>(stored);
  // A save re-reads the pricing, so the toggles follow what was stored rather than what was pressed.
  useEffect(() => setDraft((pricing.carrierPapers?.enforce ?? []) as CarrierKind[]), [pricing]);

  const busy = state.busyId === 'carrierPapers';
  const changed = draft.length !== stored.length || draft.some((k) => !stored.includes(k));
  const toggle = (k: CarrierKind) => setDraft(draft.includes(k) ? draft.filter((x) => x !== k) : [...draft, k]);
  const label = (k: CarrierKind) => t(k === 'operator_licence' ? 'fleet.papers.operatorLicence' : 'fleet.papers.carrierInsurance');

  return (
    // What is enforced TODAY, off the record — the toggles are a draft until saved.
    <ConsoleFold title={t('tower.carrierPapers.title')} hint={stored.length ? t('tower.carrierPapers.current', { papers: stored.map(label).join(', ') }) : t('tower.carrierPapers.currentNone')}>
      <div class="twr-knobs">
        <p class="chint">{t('tower.carrierPapers.hint')}</p>
        <div class="twr-knobs__row">
          <section class="twr-knob">
            <p class="twr-clear__t">{t('tower.carrierPapers.question')}</p>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              {CARRIER_KINDS.map((k) => {
                const on = draft.includes(k);
                return (
                  <button
                    key={k}
                    type="button"
                    class={`cbtn cbtn--sm ${on ? 'cbtn--primary' : 'cbtn--ghost'}`}
                    aria-pressed={on}
                    disabled={!pricing.editable || busy}
                    onClick={() => toggle(k)}
                  >
                    {on ? <Icon name="check" size={14} /> : null}
                    {label(k)}
                  </button>
                );
              })}
            </div>
            <p class="chint">{draft.length ? t('tower.carrierPapers.effectOn') : t('tower.carrierPapers.effectOff')}</p>
            <button
              type="button"
              class="cbtn cbtn--primary"
              disabled={!pricing.editable || busy || !changed}
              onClick={() => void actions.saveCarrierPapers(CARRIER_KINDS.filter((k) => draft.includes(k)))}
            >
              {t('tower.rates.save')}
            </button>
          </section>
        </div>
      </div>
    </ConsoleFold>
  );
}

/**
 * WHO SET WHAT IS ON THIS SCREEN.
 *
 * The reason a company has administrators of its own is that a commercial decision has a person behind
 * it — which is only true if the decision is recorded with the person on it. Otherwise this console has
 * merely widened who may change a price.
 */
export function RecentChanges({ pricing }: { pricing: EntityPricing }) {
  const t = useT();
  if (!pricing.recentChanges.length) return null;
  return (
    <ConsoleFold title={t('tower.changes.title')} hint={changesHint(pricing.recentChanges, (iso) => new Date(iso).toLocaleString(readerLocale()), t)}>
      <p class="chint">{t('tower.changes.hint')}</p>
      <Listing rows={pricing.recentChanges} words={(c) => [quoteWho(c.by, c.byStaff, t), c.what, t(`tower.changes.what.${c.what}` as never), c.lane ? laneLabel(c.lane, t) : '', c.from, c.to, new Date(c.at).toLocaleDateString(readerLocale())]}>
        {(shown) => (
      <table class="ctbl ctbl--stack">
        <thead>
          <tr>
            <th>{t('tower.changes.col.when')}</th>
            <th>{t('tower.changes.col.who')}</th>
            <th>{t('tower.changes.col.what')}</th>
            <th>{t('tower.changes.col.from')}</th>
            <th>{t('tower.changes.col.to')}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((c, i) => (
            <tr key={`${c.at}-${i}`}>
              <td class="ctbl__sub">{new Date(c.at).toLocaleString(readerLocale())}</td>
              <td class="ctbl__strong"><span class="ctbl__lbl">{t('tower.changes.col.who')}</span>{quoteWho(c.by, c.byStaff, t)}</td>
              <td><span class="ctbl__lbl">{t('tower.changes.col.what')}</span>
                {t(`tower.changes.what.${c.what}` as never)}
                {c.lane ? <span class="ctbl__sub"> · {laneLabel(c.lane, t)}</span> : null}
              </td>
              <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.changes.col.from')}</span>{c.from}</td>
              <td><span class="ctbl__lbl">{t('tower.changes.col.to')}</span>{c.to}</td>
            </tr>
          ))}
        </tbody>
      </table>
        )}
      </Listing>
    </ConsoleFold>
  );
}

/**
 * Who may sign in for this company.
 *
 * Creating one is how a company stops depending on network staff to change its own prices. The password
 * is generated by the server and shown ONCE, in a panel closed by hand — never a toast, which would take
 * the only copy of a credential away on a timer.
 */
function Administrators({ pricing, state, actions }: { pricing: EntityPricing; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [open, setOpen] = useState(false);
  // 2026-12-09 (the owner, weakness 5) — the table holds the logins that work. Those taken away are read apart, by page, for staff
  // alone (w2-fleet 4: LoginsTakenAway); a server that still sends them in this list has them left out here.
  const rows = state.admins === null ? null : state.admins.filter((a) => !a.revokedAt);
  const staff = state.who?.mode === 'operator';
  const when = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });

  const add = () => {
    if (!email.trim() || !name.trim()) return;
    void actions.addAdmin(pricing.entityId, email.trim(), name.trim());
    setEmail('');
    setName('');
  };

  return (
    // Held open while a new password is on screen: it exists nowhere else, and is closed only by hand.
    <ConsoleFold title={t('tower.admins.title', { name: pricing.name })} hint={adminsHint(rows, t)} open={state.newAdmin ? true : undefined}>
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t('common.close') : t('tower.admins.add')}
        </button>
      </div>

      {/* Shown until it is closed BY HAND: this is the only time this password exists anywhere. */}
      {state.newAdmin ? (
        <div class="twr-reveal">
          <p class="twr-clear__t">{t('tower.admins.revealTitle', { name: state.newAdmin.name })}</p>
          <p class="twr-clear__b">{t('tower.admins.revealBody')}</p>
          <p class="twr-reveal__creds">
            <span class="ctbl__mono">{state.newAdmin.email}</span>
            <span class="ctbl__mono twr-reveal__pw">{state.newAdmin.password}</span>
          </p>
          <button type="button" class="cbtn cbtn--primary" onClick={actions.dismissNewAdmin}>
            {t('tower.admins.revealDone')}
          </button>
        </div>
      ) : null}

      {open ? (
        <div class="twr-knobs" style="padding:12px 0">
          <div class="twr-knobs__row">
            <div class="twr-knob">
              <label class="cfield">
                <span class="cfield__label">{t('tower.admins.name')}</span>
                <input class="cinput" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
                <span class="chint">{t('tower.admins.nameHint')}</span>
              </label>
              <label class="cfield">
                <span class="cfield__label">{t('tower.admins.email')}</span>
                <input class="cinput" type="email" value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
              </label>
              <button type="button" class="cbtn cbtn--primary" disabled={state.busyId === 'admin' || !email.trim() || !name.trim()} onClick={add}>
                {t('tower.admins.create')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {rows === null ? (
        <p class="cons__empty">{t('tower.admins.loading')}</p>
      ) : rows.length === 0 ? (
        <div class="cons__empty">
          <p class="cons__emptyt">{t('tower.admins.emptyTitle')}</p>
          <p>{t('tower.admins.emptyBody')}</p>
        </div>
      ) : (
        <Listing rows={rows} words={(a) => [a.name, a.email]}>
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.admins.col.who')}</th>
              <th>{t('tower.admins.col.email')}</th>
              <th>{t('tower.admins.col.lastSeen')}</th>
              {staff ? <th>{t('tower.admins.col.addedBy')}</th> : null}
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((a) => (
              <tr key={a.adminId}>
                <td class="ctbl__strong">{a.name}</td>
                <td class="ctbl__mono"><span class="ctbl__lbl">{t('tower.admins.col.email')}</span>{a.email}</td>
                <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.admins.col.lastSeen')}</span>{a.lastSeenAt ? new Date(a.lastSeenAt).toLocaleString(readerLocale()) : t('tower.admins.never')}</td>
                {staff ? <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.admins.col.addedBy')}</span>{adminAddedLine(a, when(a.createdAt), t)}</td> : null}
                <td>
                  <button
                    type="button"
                    class="cbtn cbtn--ghost cbtn--sm"
                    disabled={state.busyId === a.adminId}
                    onClick={() => void actions.revokeAdmin(pricing.entityId, a.adminId)}
                  >
                    {t('tower.admins.revoke')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
          )}
        </Listing>
      )}

      {/* 2026-12-09 (the owner, weakness 5) — the logins taken away, and who took each away: SeeBuyGet staff's alone to read. */}
      {staff ? <LoginsTakenAway entityId={pricing.entityId} actions={actions} again={state.admins} /> : null}
      {staff ? <p class="chint">{t('tower.admins.staffOnly')}</p> : null}
    </ConsoleFold>
  );
}

/** How many logins taken away are shown before "Show all". */
export const TAKEN_AWAY_FOLD = 10;

/**
 * 2026-12-09 — THE LOGINS TAKEN AWAY (w2-fleet 4; common practice: an audit list is read a page at a time from the server and
 * searched there, never sent whole). A company with years of people coming and going has hundreds: the first ten are read, newest
 * first, with "Show all N" when there are more; then the whole list, searched by name, email or who made or took away the login,
 * twenty at a time. Read again whenever the working logins change — one taken away comes here. SeeBuyGet staff's alone to read.
 */
export function LoginsTakenAway({ entityId, actions, again }: { entityId: string; actions: TowerActions; again: unknown }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const list = useServerListing<EntityAdminRow>(
    async (ask) => {
      const r = await actions.client()?.api.takenAwayAdmins(entityId, ask);
      const page = r && !r.error ? (r.data as { items: EntityAdminRow[]; total: number } | undefined) : undefined;
      return page ?? null;
    },
    [entityId, again, all],
    all ? LISTING_PAGE : TAKEN_AWAY_FOLD,
  );
  const when = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });
  if (list.rows === null && !list.failed) return null;
  if (!list.failed && list.whole === 0) return null;
  const drawn = (shown: EntityAdminRow[]) => (
    <div class="crows">
      {shown.map((a) => (
        <div class="crow" key={a.adminId}>
          <span class="crow__body">
            <span class="crow__top">
              <span class="crow__name">{a.name}</span>
            </span>
            <span class="crow__sub">{a.email}</span>
            <span class="crow__sub">{t('tower.admins.col.addedBy')}: {adminAddedLine(a, when(a.createdAt), t)}</span>
            {a.revokedAt ? <span class="crow__sub">{adminGoneLine(a, when(a.revokedAt), t)}</span> : null}
          </span>
        </div>
      ))}
    </div>
  );
  return (
    <section>
      <h3 class="cons__panelt">{t('tower.admins.gone.title')}</h3>
      {all ? (
        <ServerListing list={list} placeholder={t('tower.admins.gone.search')} failed={<p class="cerr" role="alert">{t('common.listFailed')}</p>}>
          {drawn}
        </ServerListing>
      ) : list.rows === null ? (
        <p class="cerr" role="alert">{t('common.listFailed')}</p>
      ) : (
        <>
          {drawn(list.rows)}
          {list.total > list.rows.length ? (
            <div class="twr-panelend">
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setAll(true)}>
                {t('tower.admins.gone.showAll', { n: list.total })}
              </button>
            </div>
          ) : null}
        </>
      )}
      {all && list.total > TAKEN_AWAY_FOLD ? (
        <div class="twr-panelend">
          <button
            type="button"
            class="cbtn cbtn--ghost cbtn--sm"
            onClick={() => {
              list.setTyped('');
              list.setOffset(0);
              setAll(false);
            }}
          >
            {t('tower.admins.gone.showFewer')}
          </button>
        </div>
      ) : null}
    </section>
  );
}

/** A number, and whether it was decided here or fell through from somewhere wider. */
function Cell({ value, origin, lane, t }: { value: string; origin: string; lane?: string; t: Translate }) {
  const owned = isOwnedHere(origin, lane);
  return (
    <td class="ctbl__num">
      <div class={owned ? 'ctbl__strong' : undefined}>{value}</div>
      {/* Said in words, never by colour alone: "inherited from the sister" is the whole difference
          between a number somebody chose and the absence of a choice. */}
      <div class="ctbl__sub">{owned ? t('tower.origin.here') : originLabel(origin, t)}</div>
    </td>
  );
}

/**
 * The editor: three panels, three saves, because they are three different acts against three endpoints.
 *
 * One combined Save would be a lie about what happens — a rate that is refused for busting the ceiling
 * would leave a tax change applied, or not, depending on the order they went out in.
 */
function LaneEditor({ row, pricing, state, actions }: { row: LanePricing; pricing: EntityPricing; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const [rates, setRates] = useState<RateForm>(() => rateFormOf(row));
  const [tax, setTax] = useState<TaxForm>(() => taxFormOf(row, pricing.taxRegistration));
  const [cover, setCover] = useState<CoverForm>(() => coverFormOf(row));
  const [shown, setShown] = useState<string | null>(null);

  // A fresh read replaces the row underneath this form (a save re-reads), so the boxes follow it. Without
  // this, saving a rate would leave the OTHER two panels holding values from before the save.
  useEffect(() => {
    setRates(rateFormOf(row));
    setTax(taxFormOf(row, pricing.taxRegistration));
    setCover(coverFormOf(row));
  }, [row, pricing.taxRegistration]);

  const busy = state.busyId === (row.lane ?? 'default');
  const rateErr = shown === 'rates' ? rateFormError(rates, pricing.bounds, t) : null;
  const taxErr = shown === 'tax' ? taxFormError(tax, pricing.bounds, t) : null;
  const coverErr = shown === 'cover' ? coverFormError(cover, pricing.bounds, t) : null;

  const save = (which: 'rates' | 'tax' | 'cover') => {
    setShown(which);
    const err =
      which === 'rates'
        ? rateFormError(rates, pricing.bounds, t)
        : which === 'tax'
          ? taxFormError(tax, pricing.bounds, t)
          : coverFormError(cover, pricing.bounds, t);
    if (err) return;
    const lane = row.lane;
    if (which === 'rates') void actions.saveRates(ratesPayload(rates, lane), lane);
    if (which === 'tax') void actions.saveTax(taxPayload(tax, lane), lane);
    if (which === 'cover') void actions.saveCover(coverPayload(cover, lane), lane);
  };

  return (
    <div class="twr-knobs">
      <p class="twr-clear__b">{t('tower.rates.emptyInherits')}</p>

      <div class="twr-knobs__row">
        <section class="twr-knob">
          <p class="twr-clear__t">{t('tower.rates.stackTitle')}</p>
          <p class="chint">{t('tower.rates.stackHint')}</p>
          <Pct label={t('tower.rates.costOfRisk')} value={rates.costOfRisk} placeholder={pctText(row.rates.costOfRiskPct)} onInput={(v) => setRates({ ...rates, costOfRisk: v })} />
          <Pct label={t('tower.rates.profitOnRisk')} value={rates.profitOnRisk} placeholder={pctText(row.rates.profitOnRiskPct)} onInput={(v) => setRates({ ...rates, profitOnRisk: v })} />
          <Pct label={t('tower.rates.margin')} value={rates.margin} placeholder={pctText(row.rates.marginPct)} onInput={(v) => setRates({ ...rates, margin: v })} />
          {rateErr ? <p class="cerr"><Abbreviated text={rateErr} /></p> : null}
          <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => save('rates')}>
            {t('tower.rates.save')}
          </button>
        </section>

        <section class="twr-knob">
          <p class="twr-clear__t">{t('tower.tax.title')}</p>
          <p class="chint">{t('tower.tax.hint')}</p>
          <Pct label={t('tower.tax.rate')} value={tax.rate} placeholder={pctText(row.tax.ratePct)} onInput={(v) => setTax({ ...tax, rate: v })} />
          <Text label={t('tower.tax.label')} value={tax.label} placeholder={row.tax.label} onInput={(v) => setTax({ ...tax, label: v })} />
          <Text label={t('tower.tax.registration')} value={tax.registration} hint={t('tower.tax.registrationHint')} onInput={(v) => setTax({ ...tax, registration: v })} />
          {taxErr ? <p class="cerr"><Abbreviated text={taxErr} /></p> : null}
          <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => save('tax')}>
            {t('tower.rates.save')}
          </button>
        </section>

        <section class="twr-knob">
          <p class="twr-clear__t">{t('tower.cover.title')}</p>
          <p class="chint">{t('tower.cover.hint')}</p>
          <Text
            label={t('tower.cover.freeLimitIn', { currency: pricing.currency ?? '' })}
            value={cover.freeLimit}
            placeholder={String(row.insurance.freeLimit)}
            onInput={(v) => setCover({ ...cover, freeLimit: v })}
          />
          <Pct label={t('tower.cover.premium')} value={cover.premium} placeholder={pctText(row.insurance.premiumPct)} onInput={(v) => setCover({ ...cover, premium: v })} />
          {coverErr ? <p class="cerr"><Abbreviated text={coverErr} /></p> : null}
          <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => save('cover')}>
            {t('tower.rates.save')}
          </button>
        </section>
      </div>

      {state.saveError ? (
        <p class="cerr">
          <b>{t('tower.rates.refused')}</b> — {refusalSentence(state.saveError)}
        </p>
      ) : null}
    </div>
  );
}

/** A percentage box. The suffix is part of the control: these are the boxes where a unit mistake is money. */
function Pct({ label, value, placeholder, onInput }: { label: string; value: string; placeholder: string; onInput: (v: string) => void }) {
  return (
    <label class="cfield">
      <span class="cfield__label">{label}</span>
      <span class="twr-pct">
        <input class="cinput" inputMode="decimal" value={value} placeholder={placeholder} onInput={(e) => onInput((e.target as HTMLInputElement).value)} />
        <span class="twr-pct__u">%</span>
      </span>
    </label>
  );
}

function Text({ label, value, placeholder, hint, onInput }: { label: string; value: string; placeholder?: string; hint?: string; onInput: (v: string) => void }) {
  return (
    <label class="cfield">
      <span class="cfield__label">{label}</span>
      <input class="cinput" value={value} placeholder={placeholder} onInput={(e) => onInput((e.target as HTMLInputElement).value)} />
      {hint ? <span class="chint">{hint}</span> : null}
    </label>
  );
}

/**
 * What each rate actually DID — the half of the question that is not arithmetic.
 *
 * What a rate earned per shipment anybody can work out in their head. What it did to the NUMBER of
 * shipments can only be observed, and it is the part that decides whether a change was worth making. Read
 * as spells so a rate raised and then lowered again shows as two periods to compare rather than one total.
 */
function RateImpact({ state }: { state: TowerState }) {
  const t = useT();
  const impact = state.rateImpact;
  if (!impact) return null;

  return (
    <ConsoleFold title={t('tower.impact.title')} hint={impactHint(impact, t)}>
      <p class="chint">{t('tower.impact.hint')}</p>
      {impact.spells.length === 0 ? (
        <div class="cons__empty">
          <p class="cons__emptyt">{t('tower.impact.emptyTitle')}</p>
          <p>{t('tower.impact.emptyBody')}</p>
        </div>
      ) : (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.impact.col.rate')}</th>
              <th>{t('tower.impact.col.period')}</th>
              <th class="ctbl__num">{t('tower.impact.col.shipments')}</th>
              <th class="ctbl__num">{t('tower.impact.col.gross')}</th>
              <th class="ctbl__num">{t('tower.impact.col.margin')}</th>
              <th class="ctbl__num">{t('tower.impact.col.avg')}</th>
            </tr>
          </thead>
          <tbody>
            {impact.spells.map((s, i) => (
              <tr key={`${s.from}-${i}`}>
                <td class="ctbl__strong">{pctLabel(s.feePct)}</td>
                <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.impact.col.period')}</span>
                  {new Date(s.from).toLocaleDateString(readerLocale())} → {new Date(s.to).toLocaleDateString(readerLocale())}
                </td>
                <td class="ctbl__num"><span class="ctbl__lbl">{t('tower.impact.col.shipments')}</span>{s.shipments}</td>
                <td class="ctbl__num"><span class="ctbl__lbl">{t('tower.impact.col.gross')}</span>{s.gross.toLocaleString(readerLocale())}</td>
                <td class="ctbl__num"><span class="ctbl__lbl">{t('tower.impact.col.margin')}</span>{s.margin.toLocaleString(readerLocale())}</td>
                <td class="ctbl__num"><span class="ctbl__lbl">{t('tower.impact.col.avg')}</span>{s.avgMargin.toLocaleString(readerLocale())}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {impact.unpriced ? <p class="chint" style="padding:8px 0 12px">{t('tower.impact.unpriced', { n: impact.unpriced })}</p> : null}
    </ConsoleFold>
  );
}
