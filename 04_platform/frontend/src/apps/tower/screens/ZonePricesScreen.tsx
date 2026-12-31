import { useCallback, useEffect, useState } from 'preact/hooks';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Icon, Listing, refusalSentence } from '../../../shared/ui';
import { useT, readerLocale } from '../../../shared/i18n';
import { ConsolePick } from '../ConsolePick';
import { ConsoleFold } from '../ConsoleFold';
import { Queue } from '../Queue';
import { BusinessRatesFold } from './BusinessRatesFold';
import { holds } from '../staffRoles';
import type { TowerActions, TowerState } from '../useTowerApp';
import { NoCompanyOpen } from './NoCompanyOpen';
import type { ZoneSetup } from '../zones';
import { approveFrom, earliestDay, marginOf, statusKey, termsOf, weekShift, workingCard, type PriceCardTerms, type PriceReportView, type PriceCardView, type PriceCardsView } from '../priceCards';
import type { SbgError } from '../../../lib/sbg';
import { stamp, stampDay } from '../stamp';
import { Lookup } from '../GuidedSteps';
import { BandsPart, EndsPart, PairsPart, SurchargesPart, TablePart, WeighingPart } from './PriceCardParts';
import { CardSettingsForm } from './CardSettingsForm';
import { TryPrice } from './TryPrice';
import { ZonesAndPricesPanel } from './ZonesAndPricesSteps';

type Write = () => Promise<{ error?: SbgError | null } | { error?: unknown; data?: unknown }>;

/**
 * A COUNTRY'S PRICES BY ZONE (2026-11-08 — zone pricing, step 2). Its company drafts a price card on its published zones —
 * bands, a table of prices by weight, a charge for each group's ends, surcharges, the size rules — makes it ready, files it
 * with its regulator where its regulator requires that, and a second person approves it from a date at least the
 * country's notice ahead. The shops' own fees, our fee and the tax are added to the card's price, as today.
 *
 * 2026-12-31 — the whole card on one page, for whoever changes one thing; the line on top leads into the steps that make one from the
 * start (`onSteps`, ZonesAndPricesSteps.tsx). An approved card is what prices from its day, whichever kind it is.
 */
export function ZonePricesScreen({ state, actions, onSteps }: { state: TowerState; actions: TowerActions; onSteps?: () => void }) {
  const t = useT();
  const client = actions.client();
  const sisters = (state.entities ?? []).filter((e) => e.kind === 'sister');
  // 2026-12-25 — of the company that is open, the one its sidebar names: a chooser here was a second answer to "which company".
  const entityId = sisters.find((s) => s.entityId === state.entityId)?.entityId ?? null;
  const writer = state.who?.mode === 'company' || holds(state.who?.roles, 'admin');

  const [view, setView] = useState<PriceCardsView | null>(null);
  const [zones, setZones] = useState<ZoneSetup | null>(null);
  const [terms, setTerms] = useState<PriceCardTerms | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!client || !entityId) return;
    const [r, z] = await Promise.all([client.api.priceCards(entityId), client.api.zones(entityId)]);
    if (r.error) {
      setError(refusalSentence(r.error));
      return;
    }
    const v = r.data as unknown as PriceCardsView;
    setView(v);
    if (!z.error) setZones(z.data as unknown as ZoneSetup);
    const w = workingCard(v);
    setTerms(w ? termsOf(w) : null);
  }, [client, entityId]);

  useEffect(() => {
    setView(null);
    setTerms(null);
    setError(null);
    setDone(null);
    void load();
  }, [load]);

  const run = async (key: string, write: Write, message: string) => {
    setBusy(key);
    setError(null);
    setDone(null);
    const r = (await write()) as { error?: SbgError | null };
    setBusy(null);
    if (r.error) {
      setError(refusalSentence(r.error));
      return false;
    }
    setDone(message);
    await load();
    return true;
  };

  const card = workingCard(view);
  const editing = writer && card?.status === 'draft' && terms;
  const zoneList = zones?.inForce?.zones ?? [];
  const zoneName = (code: string) => zoneList.find((z) => z.code === code)?.name ?? code;

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.prices.title')}</h1>
        <p class="cons__lede">{t('tower.prices.lede')}</p>
      </header>

      {done ? (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {done}
        </p>
      ) : null}
      {error ? (
        <p class="cerr">
          <Abbreviated text={error} />
        </p>
      ) : null}

      {!entityId ? (
        <NoCompanyOpen state={state} actions={actions} />
      ) : !view ? (
        <p class="cons__empty">{t('tower.prices.loading')}</p>
      ) : (
        <>
          {writer && zones && onSteps ? <ZonesAndPricesPanel zones={zones} view={view} me={state.who?.name} onGo={onSteps} /> : null}
          <BusinessRatesFold entityId={entityId} actions={actions} />
          <ModeFold view={view} writer={writer} busy={busy === 'mode'} onSave={(mode) => client && run('mode', () => client.api.setPricingMode(entityId, mode), t(mode === 'fixed' ? 'tower.prices.mode.savedFixed' : 'tower.prices.mode.savedFactors'))} />
          <section class="cons__panel twr-zonestatus">
            {view.inForce ? (
              <p>{t('tower.prices.inForce', { version: view.inForce.version, date: stamp(view.inForce.effectiveFrom ?? ''), who: view.inForce.approvedBy ?? '' })}</p>
            ) : (
              <p>{t(view.mode === 'factors' ? 'tower.prices.noneInForceFactors' : 'tower.prices.noneInForceFixed')}</p>
            )}
            {view.inForceOther ? <p class="chint">{t('tower.prices.otherInForce', { version: view.inForceOther.version, kind: t(view.inForceOther.kind === 'fixed' ? 'tower.prices.kind.fixed' : 'tower.prices.kind.zones') })}</p> : null}
            {view.pending
              .filter((c) => c.status === 'scheduled')
              .map((c) => (
                <p key={c.version}>
                  {t('tower.prices.scheduled', { version: c.version, date: stamp(c.effectiveFrom ?? ''), who: c.approvedBy ?? '' })}{' '}
                  {writer ? (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => client && run('withdraw', () => client.api.withdrawPriceCard(entityId, c.version), t('tower.prices.withdrawn'))}>
                      {t('tower.prices.withdraw')}
                    </button>
                  ) : null}
                </p>
              ))}
          </section>

          <ConsoleFold title={t('tower.prices.settings.title')} hint={t(view.settings.filingRequired ? 'tower.prices.settings.hintFiled' : 'tower.prices.settings.hint', { days: view.settings.noticeDays })}>
            <CardSettingsForm view={view} writer={writer} busy={busy === 'settings'} onSave={(s) => client && run('settings', () => client.api.setPriceCardSettings(entityId, s), t('tower.prices.settings.saved'))} />
          </ConsoleFold>

          {!card ? (
            writer ? (
              <StartCard view={view} busy={busy === 'start'} onStart={(kind, v) => client && run('start', () => client.api.startPriceCard(entityId, v, kind), t('tower.prices.started'))} />
            ) : null
          ) : (
            <ConsoleFold title={t('tower.prices.card', { version: card.version })} hint={t(statusKey(card.status))} defaultOpen>
              <p class="chint">{card.kind === 'fixed' ? t('tower.prices.fixedOn', { currency: card.currency }) : t('tower.prices.onMap', { version: card.zoneMapVersion, currency: card.currency })}</p>
              {/* 2026-11-08 — how it measures the km between two zones, fixed when it is made ready (step 4). */}
              {card.distances ? <p class="chint">{t(card.distances === 'roads' ? 'tower.prices.distances.roads' : card.distances === 'measuring' ? 'tower.prices.distances.measuring' : 'tower.prices.distances.estimate')}{card.distancesWhy ? ' ' + t('tower.prices.distances.why', { why: card.distancesWhy }) : ''}</p> : null}
              {card.problems.length ? (
                <div class="cerr">
                  <b>{t('tower.prices.problems')}</b>
                  <ul>
                    {card.problems.map((p) => (
                      <li key={p}>
                        <Abbreviated text={p} />
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <CardTerms terms={editing ? terms! : termsOf(card)} card={card} costs={view.costs} groups={zones?.groups ?? []} zoneList={zoneList} zoneName={zoneName} editable={Boolean(editing)} onChange={setTerms} />

              {writer ? (
                <CardActions
                  card={card}
                  view={view}
                  busy={busy}
                  onSave={() => terms && client && run('save', () => client.api.savePriceCard(entityId, terms), t('tower.prices.saved'))}
                  onReady={() => client && run('ready', () => client.api.readyPriceCard(entityId), t('tower.prices.readied'))}
                  onDiscard={() => client && run('discard', () => client.api.discardPriceCard(entityId), t('tower.prices.discarded'))}
                  onFiled={(ref) => client && run('filed', () => client.api.filePriceCard(entityId, card.version, ref), t('tower.prices.filedDone'))}
                  onCleared={(ref) => client && run('cleared', () => client.api.clearPriceCard(entityId, card.version, ref), t('tower.prices.clearedDone'))}
                  onApprove={(from) => client && run('approve', () => client.api.approvePriceCard(entityId, card.version, from, true), t('tower.prices.approved'))}
                  onWithdraw={() => client && run('withdraw', () => client.api.withdrawPriceCard(entityId, card.version), t('tower.prices.withdrawn'))}
                />
              ) : null}
            </ConsoleFold>
          )}

          {card || view.inForce ? <TryPrice entityId={entityId} actions={actions} zoneList={zoneList} fixed={(view.inForce ?? card)?.kind === 'fixed'} /> : null}
          {/* 2026-11-08 — once a card has priced anything: its price against what carrying it costs, pair by pair (step 4). */}
          {view.inForce || view.history.length ? <PriceReport entityId={entityId} actions={actions} /> : null}

          <ConsoleFold title={t('tower.prices.history')} hint={t('tower.prices.historyHint', { n: view.history.length })}>
            {view.history.length ? (
              <Listing rows={view.history} words={(c) => [`v${c.version}`, c.version, t(statusKey(c.status)), c.withdrawnBy, c.approvedBy, c.createdBy]}>
                {(shown) => (
              <Queue
                rows={shown}
                rowKey={(c) => String(c.version)}
                cols={[
                  { head: t('tower.prices.col.card'), lead: true, cell: (c) => c.version },
                  { head: t('tower.col.state'), cell: (c) => t(statusKey(c.status)) },
                  { head: t('tower.col.byWhom'), cell: (c) => c.withdrawnBy ?? c.approvedBy ?? c.createdBy },
                ]}
              />
                )}
              </Listing>
            ) : (
              <p class="cons__empty">{t('tower.prices.historyNone')}</p>
            )}
          </ConsoleFold>
        </>
      )}
    </>
  );
}

/**
 * PRICE AND COST PER PAIR OF ZONES, A WEEK AT A TIME (2026-11-08 — zone pricing, step 4). What the card priced each pair's
 * parcels at against what carrying them was planned to cost — the road at the cheapest carrier, the hubs' fees, the bag
 * loading — worst first, the pairs priced below cost marked. Planned costs at estimated distances for now.
 */
function PriceReport({ entityId, actions }: { entityId: string; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [week, setWeek] = useState<string | undefined>(undefined);
  const [report, setReport] = useState<PriceReportView | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!client) return;
    let live = true;
    setProblem(null);
    void client.api.priceReport(entityId, week).then((r) => {
      if (!live) return;
      if (r.error) setProblem(refusalSentence(r.error));
      else setReport(r.data as unknown as PriceReportView);
    });
    return () => {
      live = false;
    };
  }, [client, entityId, week]);
  const money = (n: number) => n.toLocaleString(readerLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <ConsoleFold title={t('tower.prices.report.title')} hint={report ? t('tower.prices.report.hint', { from: report.week, to: report.weekEnds }) : ''}>
      <p class="chint">{t('tower.prices.report.lede')}</p>
      <div class="twr-zonepublish">
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={!report} onClick={() => report && setWeek(weekShift(report.week, -7))}>
          {t('tower.prices.report.prev')}
        </button>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={!report || weekShift(report.week, 7) > new Date().toISOString().slice(0, 10)} onClick={() => report && setWeek(weekShift(report.week, 7))}>
          {t('tower.prices.report.next')}
        </button>
      </div>
      {problem ? (
        <p class="cerr">
          <Abbreviated text={problem} />
        </p>
      ) : null}
      {report && !report.rows.length ? <p class="cons__empty">{t('tower.prices.report.none')}</p> : null}
      {report && report.rows.length ? (
        <Listing rows={report.rows} words={(r) => [r.fromName, r.toName, r.from, r.to, r.band]}>
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.prices.report.col.pair')}</th>
              <th>{t('tower.prices.col.band')}</th>
              <th>{t('tower.prices.report.col.parcels')}</th>
              <th>{t('tower.prices.report.col.price', { currency: report.currency })}</th>
              <th>{t('tower.prices.report.col.planned', { currency: report.currency })}</th>
              <th>{t('tower.prices.report.col.left', { currency: report.currency })}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const left = marginOf(r);
              return (
                <tr key={`${r.from}>${r.to}`} class={left < 0 ? 'twr-below' : undefined}>
                  <td class="ctbl__strong">{t('tower.prices.report.pair', { from: r.fromName, to: r.toName })}</td>
                  <td>
                    <span class="ctbl__lbl">{t('tower.prices.col.band')}</span>
                    {r.band}
                  </td>
                  <td class="ctbl__num">
                    <span class="ctbl__lbl">{t('tower.prices.report.col.parcels')}</span>
                    {r.parcels}
                  </td>
                  <td class="ctbl__num">
                    <span class="ctbl__lbl">{t('tower.prices.report.col.price', { currency: report.currency })}</span>
                    {money(r.price)}
                  </td>
                  <td class="ctbl__num">
                    <span class="ctbl__lbl">{t('tower.prices.report.col.planned', { currency: report.currency })}</span>
                    {money(r.planned)}
                  </td>
                  <td class="ctbl__num">
                    <span class="ctbl__lbl">{t('tower.prices.report.col.left', { currency: report.currency })}</span>
                    {money(left)}
                    {r.below ? <span class="chint"> {t('tower.prices.report.below', { n: r.below })}</span> : null}
                  </td>
                </tr>
              );
            })}
            <tr>
              <td class="ctbl__strong">{t('tower.prices.report.total')}</td>
              <td />
              <td class="ctbl__num">
                <span class="ctbl__lbl">{t('tower.prices.report.col.parcels')}</span>
                {report.totals.parcels}
              </td>
              <td class="ctbl__num">
                <span class="ctbl__lbl">{t('tower.prices.report.col.price', { currency: report.currency })}</span>
                {money(report.totals.price)}
              </td>
              <td class="ctbl__num">
                <span class="ctbl__lbl">{t('tower.prices.report.col.planned', { currency: report.currency })}</span>
                {money(report.totals.planned)}
              </td>
              <td class="ctbl__num">
                <span class="ctbl__lbl">{t('tower.prices.report.col.left', { currency: report.currency })}</span>
                {money(marginOf(report.totals))}
              </td>
            </tr>
          </tbody>
        </table>
          )}
        </Listing>
      ) : null}
      {report?.unplanned ? <p class="chint">{t('tower.prices.report.unplanned', { n: report.unplanned })}</p> : null}
    </ConsoleFold>
  );
}

function StartCard({ view, busy, onStart }: { view: PriceCardsView; busy: boolean; onStart: (kind: 'zones' | 'fixed', zoneMapVersion?: number) => void }) {
  const t = useT();
  const [map, setMap] = useState(String(view.zoneMaps[0] ?? ''));
  // 2026-11-12 — the owner's D3: a fixed card (one price per size, near or far) needs no zones; the kind the country prices
  // by comes first.
  const fixed = (
    <section key="fixed" class="cons__panel twr-zonechosen">
      <p class="twr-clear__t">{t('tower.prices.startFixed')}</p>
      <p class="chint">{t('tower.prices.startFixedLede')}</p>
      <button type="button" class={`cbtn cbtn--sm ${view.mode === 'fixed' ? 'cbtn--primary' : 'cbtn--ghost'}`} disabled={busy} onClick={() => onStart('fixed')}>
        {t('tower.prices.startFixedGo')}
      </button>
    </section>
  );
  const zones = !view.zoneMaps.length ? (
    <p key="zones" class="cons__empty">{t('tower.prices.needZones')}</p>
  ) : (
    <section key="zones" class="cons__panel twr-zonechosen">
      <p class="twr-clear__t">{t('tower.prices.startZones')}</p>
      <p class="chint">{t('tower.prices.startLede')}</p>
      <div class="twr-zonechosen__row">
        <ConsolePick label={t('tower.prices.zoneMap')} value={map} onChange={setMap} small options={view.zoneMaps.map((v) => ({ value: String(v), label: t('tower.prices.zoneMapN', { version: v }) }))} />
        <button type="button" class={`cbtn cbtn--sm ${view.mode === 'factors' ? 'cbtn--primary' : 'cbtn--ghost'}`} disabled={busy} onClick={() => onStart('zones', map ? Number(map) : undefined)}>
          {t('tower.prices.startGo')}
        </button>
      </div>
    </section>
  );
  return <>{view.mode === 'factors' ? [zones, fixed] : [fixed, zones]}</>;
}

/**
 * 2026-11-12 — HOW PARCELS ARE PRICED HERE (the owner's D3: "Pricing is a setting per country: a fixed card … or by factors
 * … Every country starts on a fixed card"). The card that prices is the one in force of the kind this names.
 */
function ModeFold({ view, writer, busy, onSave }: { view: PriceCardsView; writer: boolean; busy: boolean; onSave: (mode: 'fixed' | 'factors') => void }) {
  const t = useT();
  const [draft, setDraft] = useState(view.mode);
  useEffect(() => setDraft(view.mode), [view.mode]);
  const MODES = ['fixed', 'factors'] as const;
  return (
    <ConsoleFold title={t('tower.prices.mode.title')} hint={t(view.mode === 'factors' ? 'tower.prices.mode.factors' : 'tower.prices.mode.fixed')}>
      <div class="twr-knobs">
        <p class="chint">
          {t('tower.prices.mode.about')} <Lookup of="way" />
        </p>
        {view.modeNext ? <p class="cnote">{t('tower.prices.mode.next', { date: stampDay(view.modeNext.from), way: t(view.modeNext.mode === 'fixed' ? 'tower.prices.mode.fixed' : 'tower.prices.mode.factors'), version: view.modeNext.card })}</p> : null}
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          {MODES.map((m) => (
            <button key={m} type="button" class={`cbtn cbtn--sm ${draft === m ? 'cbtn--primary' : 'cbtn--ghost'}`} aria-pressed={draft === m} disabled={!writer || busy} onClick={() => setDraft(m)}>
              {draft === m ? <Icon name="check" size={14} /> : null}
              {t(m === 'fixed' ? 'tower.prices.mode.fixed' : 'tower.prices.mode.factors')}
            </button>
          ))}
        </div>
        <p class="chint">{t(draft === 'fixed' ? 'tower.prices.mode.fixedLede' : 'tower.prices.mode.factorsLede')}</p>
        {writer ? (
          <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || draft === view.mode} onClick={() => onSave(draft)}>
            {t('tower.prices.mode.save')}
          </button>
        ) : null}
      </div>
    </ConsoleFold>
  );
}

function CardTerms({
  terms,
  card,
  costs,
  groups,
  zoneList,
  zoneName,
  editable,
  onChange,
}: {
  terms: PriceCardTerms;
  card: PriceCardView;
  costs: PriceCardsView['costs'];
  groups: Array<{ key: string; name: string }>;
  zoneList: Array<{ code: string; name: string }>;
  zoneName: (code: string) => string;
  editable: boolean;
  onChange: (t: PriceCardTerms) => void;
}) {
  const t = useT();
  // 2026-11-12 — a fixed card (the owner's D3): one price for each size, near or far — no bands, no ends, no pairs.
  const fixed = card.kind === 'fixed';
  const part = { terms, card, editable, onChange };
  const zoned = { ...part, groups, zoneList, zoneName };
  return (
    <div class="twr-card">
      {fixed ? null : <BandsPart {...part} />}
      <TablePart {...part} costs={costs} look={<Lookup of="cost" />} />
      {fixed ? null : <EndsPart {...zoned} />}
      {fixed ? null : <PairsPart {...zoned} />}
      <p class="twr-clear__t">
        {t('tower.prices.rules')} <Lookup of="weigh" />
      </p>
      <div class="twr-knobs">
        <WeighingPart {...part} />
        <SurchargesPart {...part} />
      </div>
    </div>
  );
}

function CardActions({
  card,
  view,
  busy,
  onSave,
  onReady,
  onDiscard,
  onFiled,
  onCleared,
  onApprove,
  onWithdraw,
}: {
  card: PriceCardView;
  view: PriceCardsView;
  busy: string | null;
  onSave: () => void;
  onReady: () => void;
  onDiscard: () => void;
  onFiled: (ref: string) => void;
  onCleared: (ref: string) => void;
  onApprove: (from?: string) => void;
  onWithdraw: () => void;
}) {
  const t = useT();
  const [ref, setRef] = useState('');
  const today = new Date().toISOString().slice(0, 10);
  const earliest = earliestDay(today, view.settings.noticeDays);
  const [day, setDay] = useState(earliest);
  const filing = view.settings.filingRequired;
  return (
    <div class="twr-panelend twr-zoneacts">
      {card.status === 'draft' ? (
        <>
          <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy !== null} onClick={onSave}>
            {t('tower.prices.save')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null || card.problems.length > 0} onClick={onReady}>
            {t('tower.prices.ready')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={onDiscard}>
            {t('tower.prices.discard')}
          </button>
          <p class="chint">{t(filing ? 'tower.prices.readyHintFiled' : 'tower.prices.readyHint')}</p>
        </>
      ) : null}
      {(card.status === 'ready' && filing) || card.status === 'filed' ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t(card.status === 'ready' ? 'tower.prices.filedRef' : 'tower.prices.clearedRef')}</span>
            <input id="price-card-ref" class="cinput" value={ref} maxLength={120} onInput={(e) => setRef((e.target as HTMLInputElement).value)} />
          </label>
          <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy !== null || !ref.trim()} onClick={() => (card.status === 'ready' ? onFiled(ref.trim()) : onCleared(ref.trim()))}>
            {t(card.status === 'ready' ? 'tower.prices.filed' : 'tower.prices.cleared')}
          </button>
        </>
      ) : null}
      {(card.status === 'ready' && !filing) || card.status === 'cleared' ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.from')}</span>
            <input id="price-card-from" class="cinput" type="date" min={earliest} value={day} onInput={(e) => setDay((e.target as HTMLInputElement).value)} />
          </label>
          <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy !== null} onClick={() => onApprove(approveFrom(day, earliest))}>
            {t('tower.prices.approve')}
          </button>
          <p class="chint">
            {t('tower.prices.approveHint', { days: view.settings.noticeDays, who: card.readyBy ?? '' })} <Lookup of="second" />
          </p>
          {(card.kind === 'fixed') !== (view.mode === 'fixed') ? <p class="cnote">{t('tower.prices.approveTakesOver', { way: t(card.kind === 'fixed' ? 'tower.prices.mode.fixed' : 'tower.prices.mode.factors') })}</p> : null}
        </>
      ) : null}
      {['ready', 'filed', 'cleared'].includes(card.status) ? (
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={onWithdraw}>
          {t('tower.prices.withdraw')}
        </button>
      ) : null}
    </div>
  );
}
