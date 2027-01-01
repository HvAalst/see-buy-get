import { ctag } from '../../../shared/ui/ctag';
import { RulesAsideLine } from './RegulationsScreen';
import { HubsStoppedFold, SiteStopStaff } from './SiteStopStaff';
import { PlacedFromAddressLine } from './PlacedFromAddress';
import { SiteNameStaff } from './SiteNameStaff';
import { FleetVehiclesStaff } from './VehicleOrderStaff';
import { Fragment, type ComponentChildren } from 'preact';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { credentialAge } from '../../../shared/account/password';
import { resetTwoStep, sendStaffLink, stopStaffRemoval, type StaffInvited, type StaffRow } from '../api';
import { useState, useCallback, useEffect, useRef } from 'preact/hooks';
import { Icon, Listing, PlaceMap, ServerListing, useServerListing, refusalSentence } from '../../../shared/ui';
import { ConsoleFold } from '../ConsoleFold';
import { ConsolePick } from '../ConsolePick';
import { HUB_DOWN_REASONS, HUB_DOWN_WORDS, isDownNow, unconfirmedPast, type HubDownReason } from '../../../shared/hubDown';
import { PlanVsActualFold } from './PlanVsActualFold';
import { OurGs1Line } from './OurGs1Line';
import { useT, type MessageKey } from '../../../shared/i18n';
import { toolsSummary } from '../../../shared/siteTools';
import { paperDay } from '../../../shared/papers';
import {
  AGENT_OFFLINE_H,
  AGENT_STATES,
  HUB_STATE_WORDS,
  agentState,
  checkedIn,
  ageLabel,
  coverageLine,
  fillPct,
  flagLabel,
  groupFlags,
  hubLevelLine,
  hubSpaceLine,
  hubWallScreensLine,
  parcelStatusWord,
  placedFromAddress,
  ratingLabel,
  slotsLabel,
  statusMixRows,
  type AgentRow,
  type HubRow,
} from '../network';
import { amount } from '../queues';
import { countryInView, moneyLines } from '../countryMoney';
import { fleetStatusWord, fleetSystemWords, rotateDoneKey, type FleetSystemCounts } from '../fleets';
import { linkWords, opensItself, staffFoldHint, staffListOf, waitingActions, waitingLine, waitingRoles, type StaffGivenBack, type StaffWaiting } from '../staff';
import { cameIn, justIn, openStaffSteps, type StaffAsk } from '../staffSteps';
import { holds, ROLE_WORDS, rolesOf, STAFF_ROLES, type StaffRole } from '../staffRoles';
import { countriesWords, givable, waitingCountries, EVERY_COUNTRY } from '../staffCountries';
import { countryNameOf, type CatalogueCountry } from '../presence';
import type { DashboardView, TowerActions, TowerState } from '../useTowerApp';
import type { SbgError } from '../../../lib/sbg';
import { stamp, stampDay, stampTime } from '../stamp';
import { Queue } from '../Queue';
import { NotYet } from './countryStepCtx';

/**
 * The network at a glance — the MONITORING half of an operator's screen.
 *
 * Deliberately not a queue. Nothing on it is waiting for a decision, and most of it is fine most of the
 * time, so its whole job is making the exceptions findable without teaching anybody to skim: a number
 * always carries its denominator, an alert type carries how long its worst example has been standing,
 * and every "nothing here" says whether it means nothing or means not-yet-read.
 */
/**
 * 2026-11-11 — A HUB DOWN, SAID BY STAFF when the hub cannot be reached (ISO 28000 gap 12): why, and a few words; nothing is
 * sent to it, bags on their way go to other hubs for their zones, the extra leg the network's. The hub is told. Open again.
 */
function HubDownStaff({ hub, actions }: { hub: HubRow; actions: TowerActions }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<HubDownReason | ''>('');
  const [note, setNote] = useState('');
  const [until, setUntil] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const client = actions.client();
  if (!client) return null;
  const run = async (call: () => Promise<{ error?: SbgError | null }>) => {
    setBusy(true);
    const r = await call();
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    setError(null);
    setOpen(false);
    setReason('');
    setNote('');
    setUntil('');
    await actions.refresh();
  };
  if (isDownNow(hub.down)) {
    const down = hub.down!;
    return (
      <div style="margin-top:6px">
        {down.until ? <p class="chint">{t(unconfirmedPast(down) ? 'tower.network.downUnconfirmed' : 'tower.network.downUntil', { until: stamp(down.until) })}</p> : null}
        {down.collectable ? <p class="chint">{t('tower.network.downCollecting')}</p> : null}
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void run(() => client.api.hubUp(hub.mdpId) as never)}>
          {t('tower.network.openAgain')}
        </button>{' '}
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void run(() => client.api.hubCollect(hub.mdpId, !down.collectable) as never)}>
          {down.collectable ? t('tower.network.stopCollect') : t('tower.network.letCollect')}
        </button>
        {error ? <p class="cerr">{error}</p> : null}
      </div>
    );
  }
  return (
    <div style="margin-top:6px">
      {!open ? (
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setOpen(true)}>
          {t('tower.network.markDown')}
        </button>
      ) : (
        <div class="crow">
          <span class="crow__body">
            <span class="chint">{t('tower.network.downHint')}</span>
            <ConsolePick label={t('tower.network.downReason')} value={reason} onChange={(v) => setReason((v || '') as HubDownReason | '')} options={HUB_DOWN_REASONS.map((r) => ({ value: r, label: t(HUB_DOWN_WORDS[r]) }))} />
            <label class="cfield">
              <span class="cfield__label">{t('tower.network.downUntilLabel')}</span>
              <input class="cinput" type="datetime-local" required value={until} onInput={(e) => setUntil(e.currentTarget.value)} />
            </label>
            <input class="cinput" maxLength={200} placeholder={t('tower.network.downNote')} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
          </span>
          <span class="crow__tail">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={!reason || !until || busy} onClick={() => void run(() => client.api.hubDown(hub.mdpId, { reason: reason as HubDownReason, until: new Date(until).toISOString(), ...(note.trim() ? { note: note.trim() } : {}) }) as never)}>
              {t('tower.network.downSave')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </button>
          </span>
        </div>
      )}
      {error ? <p class="cerr">{error}</p> : null}
    </div>
  );
}

/**
 * `askedHub` (2026-12-09, w-stop 1): a hub a notice asked for (`?hub=`, openFromLink.ts) — its card is opened in the hubs below,
 * then `onAskedHubSeen` forgets it, so the same notice is not opened again on the next draw.
 */
export function NetworkScreen({ state, actions, askedHub, onAskedHubSeen, askedShop }: { state: TowerState; actions: TowerActions; askedHub?: string | null; onAskedHubSeen?: () => void; /** 2026-12-21 — a shop the console's bar found, by its name. */ askedShop?: { name: string; seq: number } | null }) {
  const t = useT();
  const d = state.dashboard;
  const now = Date.now();
  /**
   * Which shop a pin belongs to — local, because nothing outside this screen cares.
   *
   * The map COMPLEMENTS the list rather than replacing it (the rule this network settled on for every
   * map it has): tapping a pin does not open a different view, it points at the row that was already
   * there. So no pin is a dead tap, and everything the row says stays readable.
   */
  const [pinned, setPinned] = useState<string | null>(null);
  // 2026-11-30 — THE ROWS COME FROM THE SERVER A PAGE AT A TIME, searched there: the float, the shelf, the rating and the
  // tools are worked out for the twenty shown. `state.agents` is the light list of every shop, for the map and the count.
  // 2026-11-30 — a pick of ONE state: asked of the server, since a word the screen prints is not found by its search.
  const [inState, setInState] = useState('');
  const shops = useServerListing<AgentRow>(
    async (ask) => {
      const r = await actions.client()?.api.agentsPage({ ...ask, ...(inState ? { state: inState } : {}) });
      const page = r && !r.error ? (r.data as { items: AgentRow[]; total: number } | undefined) : undefined;
      return page ?? null;
    },
    [state.readAt, inState],
  );
  // The hubs the same way (2026-11-30): a page from the server, each hub's row saying the bags that stand there.
  const [hubsIn, setHubsIn] = useState('');
  // 2026-12-09 — ONE HUB'S CARD, opened from elsewhere (w-stop 1): a notice's `?hub=`, or "Show its card" among the hubs staff
  // stopped. The server is asked for that hub by its exact id (w2-hub 3) — never a search by words, which found every hub whose id
  // begins the same — whatever state was picked; the fold opened and scrolled to, and the card marked. "Show every hub" lets it go.
  const [shownHub, setShownHub] = useState<string | null>(null);
  const hubs = useServerListing<HubRow>(
    async (ask) => {
      const r = await actions.client()?.api.hubsPage({ ...ask, ...(hubsIn ? { state: hubsIn } : {}), ...(shownHub ? { mdpId: shownHub } : {}) });
      const page = r && !r.error ? (r.data as { items: HubRow[]; total: number } | undefined) : undefined;
      return page ?? null;
    },
    [state.readAt, hubsIn, shownHub],
  );
  const [hubsOpen, setHubsOpen] = useState(false);
  const hubsRef = useRef<HTMLElement>(null);
  const showHub = (mdpId: string) => {
    setHubsIn('');
    hubs.setOffset(0);
    hubs.setTyped('');
    setShownHub(mdpId);
    setHubsOpen(true);
    setTimeout(() => hubsRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), 0);
  };
  useEffect(() => {
    if (!askedHub) return;
    showHub(askedHub);
    onAskedHubSeen?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedHub]);
  // 2026-12-21 — a shop the bar found: the shops' list searched for it, whatever its state, as a pin does.
  useEffect(() => {
    if (!askedShop) return;
    setInState('');
    shops.setTyped(askedShop.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedShop?.seq]);
  const couldNotRead = (again: () => void) => (
    <p class="cons__empty">
      {t('common.listFailed')}{' '}
      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={again}>
        {t('common.retry')}
      </button>
    </p>
  );
  // A pin points at its row: the list is searched for that shop, so the row is on the page whichever page it was on.
  const pick = (id: string) => {
    const next = id === pinned ? null : id;
    setPinned(next);
    // The shop a pin points at is shown whatever its state.
    if (next) setInState('');
    const shop = next ? (state.agents ?? []).find((a) => a.did === next) : undefined;
    shops.setTyped(shop ? (shop.shopName ?? shop.did) : '');
  };
  // 2026-12-09 — staff who hold vetting stop a shop or a hub, and let it work again (the owner's S3); the rest read the stop.
  const stops = state.who?.mode === 'operator' && holds(state.who.roles, 'vetting');
  const pins = (state.agents ?? [])
    .filter((a): a is typeof a & { location: { lat: number; lng: number } } => Boolean(a.location))
    // 2026-12-09 (w2-shop) — a pin from its address is said so on the map too: it is near the shop, not at its door; and the former
    // name, within its 90 days (P3): picked, the shop is found by the name it has now.
    .map((a) => ({ id: a.did, label: [`${a.shopName ?? t('tower.network.unnamedShop')}${a.formerly ? ` (${t('shop.formerly', { name: a.formerly })})` : ''}`, placedFromAddress(a) ? t('tower.network.placedFromAddress') : ''].filter(Boolean).join(' · '), point: a.location }));

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.network.title')}</h1>
        <p class="cons__lede">{t('tower.network.lede')}</p>
      </header>

      <div class="cons__panelhead" style="padding:0 0 12px">
        <span class="ctbl__sub">{state.readAt ? t('tower.hazards.updatedAt', { time: stampTime(state.readAt) }) : ''}</span>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void actions.refresh()} disabled={state.loading}>
          <Icon name="refresh" size={16} />
          {t('tower.hazards.refresh')}
        </button>
      </div>

      {state.error ? (
        <p class="cerr" style="max-width:96ch">
          <b>{t('tower.queues.failedTitle')}</b> — {refusalSentence(state.error)}
        </p>
      ) : null}

      {/* 2026-11-30 — a national rule that is not enforced now is said here, so nobody forgets one. */}
      <RulesAsideLine state={state} actions={actions} />

      {/* The five numbers. Each carries what it is OF: "1 online" says nothing until you know it is one
          of six, and a float with no currency is a number pretending to be money. */}
      <div class="twr-kpis">
        <Kpi label={t('tower.network.kpi.alerts')} value={d ? String(d.criticalAlerts ?? 0) : '—'} risk={Boolean(d?.criticalAlerts)} />
        <Kpi label={t('tower.network.kpi.inTransit')} value={d ? String(d.parcelsInTransit ?? 0) : '—'} />
        {/* Counted from the shop list below, on the same rule its rows are labelled with — see
            checkedIn(). A tile that disagrees with the table under it is worse than no tile. */}
        <Kpi
          label={t('tower.network.kpi.shopsOnline', { hours: AGENT_OFFLINE_H })}
          value={state.agents ? `${checkedIn(state.agents, now).online}/${checkedIn(state.agents, now).total}` : '—'}
        />
        {/* 2026-12-23 — always a country's: the one in view alone, or each on a line with its name. Never the network's money. */}
        <Kpi label={t('tower.network.kpi.float')} value={d ? <Floats d={d} state={state} /> : '—'} />
        <Kpi label={t('tower.network.kpi.active')} value={d ? `${Math.round((d.agentRetention ?? 0) * 100)}%` : '—'} />
      </div>

      <ConsoleFold
        title={t('tower.network.mixTitle')}
        hint={d ? t('tower.network.fold.parcels', { n: statusMixRows(d.statusMix).reduce((sum, r) => sum + r.count, 0) }) : t('tower.queues.loading')}
      >
        <p class="cons__lede">{t('tower.network.mixHint')}</p>
        {!d ? (
          <p class="cons__empty">{t('tower.queues.loading')}</p>
        ) : (
          <table class="ctbl">
            <thead>
              <tr>
                <th>{t('tower.network.col.status')}</th>
                <th class="ctbl__num">{t('tower.network.col.parcels')}</th>
                <th>{t('tower.network.col.share')}</th>
              </tr>
            </thead>
            <tbody>
              {statusMixRows(d.statusMix).map((row) => (
                <tr key={row.status}>
                  <td class="ctbl__strong">{parcelStatusWord(row.status, t)}</td>
                  <td class="ctbl__num">{row.count}</td>
                  <td>
                    {/* A bar, and the number beside it: the bar is for comparing, the number is for
                        quoting to somebody on the phone. */}
                    <span class="twr-share">
                      <span class="twr-share__fill" style={`width:${Math.round(row.share * 100)}%`} />
                    </span>
                    <span class="ctbl__sub"> {Math.round(row.share * 100)}%</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ConsoleFold>

      {/* Each lane against the promises kept when its parcels were taken in. */}
      <PlanVsActualFold client={actions.client()} />

      <ConsoleFold
        title={t('tower.network.flagsTitle')}
        hint={!d ? t('tower.queues.loading') : groupFlags(d.flags ?? []).length === 0 ? t('tower.network.fold.noAlerts') : t('tower.network.fold.alerts', { kinds: groupFlags(d.flags ?? []).length, n: (d.flags ?? []).length })}
        aside={<>{d && groupFlags(d.flags ?? []).length ? <span class="ctag ctag--warn">{t('tower.network.fold.oldest', { age: ageLabel(groupFlags(d.flags ?? [])[0].oldestHours, t) })}</span> : null}</>}
      >
        <p class="cons__lede">{t('tower.network.flagsHint')}</p>
        {!d ? (
          <p class="cons__empty">{t('tower.queues.loading')}</p>
        ) : groupFlags(d.flags ?? []).length === 0 ? (
          <div class="cons__empty">
            <p class="cons__emptyt">{t('tower.network.noFlagsTitle')}</p>
            <p>{t('tower.network.noFlagsBody')}</p>
          </div>
        ) : (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.network.col.alert')}</th>
                <th class="ctbl__num">{t('tower.network.col.howMany')}</th>
                <th>{t('tower.network.col.longest')}</th>
                <th>{t('tower.network.col.example')}</th>
              </tr>
            </thead>
            <tbody>
              {groupFlags(d.flags ?? []).map((g) => (
                <tr key={g.type}>
                  <td class="ctbl__strong">{flagLabel(g.type, t)}</td>
                  <td class="ctbl__num">
                    <span class="ctbl__lbl">{t('tower.network.col.howMany')}</span>
                    {g.count}
                  </td>
                  <td>
                    <span class="ctbl__lbl">{t('tower.network.col.longest')}</span>
                    {ageLabel(g.oldestHours, t)}
                  </td>
                  <td class="ctbl__sub">
                    <span class="ctbl__lbl">{t('tower.network.col.example')}</span>
                    <span class="ctbl__mono">{g.example.subject}</span> {g.example.detail ? `· ${g.example.detail}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ConsoleFold>

      <ConsoleFold
        title={t('tower.network.shopsTitle')}
        hint={coverageLine(state.coverage ?? undefined, t)}
      >
        {/* 2026-11-09 — SeeBuyGet's own GS1 prefix: the location numbers its collection points and hubs carry. */}
        <OurGs1Line client={actions.client()} />

        {/* Where the shops actually are. A shop with no pin on it is not missing from the network — it
            simply never dropped one, so it stays in the table below and out of here. */}
        {pins.length ? (
          <div class="twr-map">
            <PlaceMap pins={pins} selectedId={pinned} onPick={pick} label={t('tower.network.mapLabel')} />
            <p class="chint">{pinned ? t('tower.network.pinned', { name: pins.find((p) => p.id === pinned)?.label ?? '' }) : t('tower.network.mapHint')}</p>
          </div>
        ) : null}
        <ConsolePick
          label={t('tower.network.col.state')}
          value={inState}
          onChange={(v) => {
            setInState(v);
            shops.setOffset(0);
          }}
          options={[{ value: '', label: t('tower.network.stateAll') }, ...Object.entries(AGENT_STATES).map(([key, s]) => ({ value: key, label: t(s.labelKey) }))]}
        />
        {
          <ServerListing
            list={shops}
            loading={<p class="cons__empty">{t('tower.queues.loading')}</p>}
            failed={couldNotRead(shops.reload)}
            empty={inState ? (
              <p class="chint" role="status">{t('tower.network.stateNone')}</p>
            ) : (
              <div class="cons__empty">
                <p class="cons__emptyt">{t('tower.network.noShopsTitle')}</p>
                <p>{t('tower.network.noShopsBody')}</p>
              </div>
            )}
          >
            {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.network.col.shop')}</th>
                <th>{t('tower.network.col.zone')}</th>
                <th>{t('tower.network.col.state')}</th>
                <th class="ctbl__num">{t('tower.network.col.wallet')}</th>
                <th class="ctbl__num">{t('tower.network.col.slots')}</th>
                <th class="ctbl__num">{t('tower.network.col.rating')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const s = agentState(row, now);
                return (
                  // Orange marks the row a pin is pointing at — a STATE, the same as everywhere else here.
                  <tr key={row.did} class={pinned === row.did ? 'is-open' : undefined}>
                    <td>
                      <div class="ctbl__strong">{row.shopName ?? t('tower.network.unnamedShop')}</div>
                      {/* 2026-12-09 — found by its former name for 90 days after a rename, its name now first (P3). */}
                      {row.formerly ? <div class="ctbl__sub">{t('shop.formerly', { name: row.formerly })}</div> : null}
                      {row.gln ? <div class="ctbl__sub"><Abbreviated text={t('tower.network.gln', { gln: row.gln })} /></div> : null}
                      {/* 2026-11-13 — what its tools let it take: the shop's word, read here (site tools). */}
                      {row.toolsView ? <div class="ctbl__sub">{toolsSummary(row.toolsView, t, paperDay)}</div> : null}
                      {/* 2026-12-09 (w2-shop) — where it stands: from its address until it drops its own pin. */}
                      <PlacedFromAddressLine row={row} />
                      <SiteStopStaff kind="shop" id={row.did} name={row.shopName ?? t('tower.network.unnamedShop')} stopped={row.stoppedByStaff} may={stops} actions={actions} onDone={shops.reload} />
                      {/* 2026-12-09 — a name offensive or misleading, refused with why (moderation): staff who vet places. */}
                      <SiteNameStaff kind="shop" id={row.did} refused={row.nameRefused} may={stops} actions={actions} onDone={shops.reload} />
                    </td>
                    <td>
                      <span class="ctbl__lbl">{t('tower.network.col.zone')}</span>
                      {row.zone ?? '—'}
                    </td>
                    <td>
                      <span class="ctbl__lbl">{t('tower.network.col.state')}</span>
                      <span class={ctag(s.tone === 'bad' ? 'warn' : s.tone)}>{t(s.labelKey)}</span>
                    </td>
                    {/* A dash, never 0.00: no float rail is a different fact from an empty till. */}
                    <td class="ctbl__num">
                      <span class="ctbl__lbl">{t('tower.network.col.wallet')}</span>
                      {row.balance == null ? '—' : amount(row.balance, row.currency)}
                    </td>
                    <td class="ctbl__num">
                      <span class="ctbl__lbl">{t('tower.network.col.slots')}</span>
                      {slotsLabel(row)}
                    </td>
                    <td class="ctbl__num">
                      <span class="ctbl__lbl">{t('tower.network.col.rating')}</span>
                      {ratingLabel(row)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
            )}
          </ServerListing>
        }
      </ConsoleFold>

      {state.who?.mode === 'operator' ? <NetworkFleets actions={actions} rotates={holds(state.who.roles, 'vetting')} by={state.who.name || undefined} /> : null}
      {/* Round 38 — who is on staff, and what they hold, is administration's. 2026-12-25: the same panel has a page of its own too (StaffScreen.tsx). */}
      {state.who?.mode === 'operator' && holds(state.who.roles, 'admin') ? (
        <StaffPanel
          actions={actions}
          named={Boolean(state.who.named)}
          mine={state.who.countries}
          catalogue={state.catalogue}
          onSteps={(ask) => {
            openStaffSteps(ask);
            actions.go('staff');
          }}
        />
      ) : null}

      {/* 2026-12-09 — the hubs staff stopped, and the bags waiting because of it (w-stop 1): vetting's, whose doors stop a hub. */}
      {stops ? <HubsStoppedFold actions={actions} readAt={state.readAt} onShow={showHub} /> : null}

      <ConsoleFold
        title={t('tower.network.hubsTitle')}
        hint={state.bagsOnRoad == null ? undefined : t('tower.network.bagsOnRoad', { n: state.bagsOnRoad })}
        open={hubsOpen}
        onOpenChange={setHubsOpen}
        panelRef={hubsRef}
      >
        <ConsolePick
          label={t('tower.network.col.state')}
          value={hubsIn}
          onChange={(v) => {
            setHubsIn(v);
            setShownHub(null); // a state picked asks for every hub in it, not the one a notice opened
            hubs.setOffset(0);
          }}
          options={[{ value: '', label: t('tower.network.stateAll') }, ...Object.entries(HUB_STATE_WORDS).map(([key, word]) => ({ value: key, label: t(word) }))]}
        />
        {shownHub ? (
          <p class="chint" role="status">
            {t('tower.network.pinned', { name: hubs.rows?.find((h) => h.mdpId === shownHub)?.name ?? shownHub })}{' '}
            <button
              type="button"
              class="cbtn cbtn--ghost cbtn--sm"
              onClick={() => {
                setShownHub(null);
                hubs.setOffset(0);
              }}
            >
              {t('tower.network.showAll')}
            </button>
          </p>
        ) : null}
        {
          <ServerListing
            list={hubs}
            loading={<p class="cons__empty">{t('tower.queues.loading')}</p>}
            failed={couldNotRead(hubs.reload)}
            empty={shownHub ? (
              <p class="chint" role="status">{t('common.noMatches')}</p>
            ) : hubsIn ? (
              <p class="chint" role="status">{t('tower.network.hubStateNone')}</p>
            ) : (
              <div class="cons__empty">
                <p class="cons__emptyt">{t('tower.network.noHubsTitle')}</p>
                <p>{t('tower.network.noHubsBody')}</p>
              </div>
            )}
          >
            {(shown) => (
          <div class="twr-hubs">
            {shown.map((hub) => ({ hub, filling: hub.bags?.filling ?? [], free: hub.bags?.free ?? 0 })).map(({ hub, filling, free }) => (
              <div key={hub.mdpId} class={shownHub === hub.mdpId ? 'twr-hub is-open' : 'twr-hub'} aria-current={shownHub === hub.mdpId ? 'true' : undefined}>
                <div class="twr-hub__head">
                  <span class="ctbl__strong">{hub.name ?? hub.mdpId}</span>
                  <span class="ctbl__sub">
                    {(hub.zones ?? []).join(', ') || '—'} · {t('tower.network.freeBags', { n: free })}
                    {/* 2026-11-02 — its floor against its space: "full — bags wait" where nothing more is sent to it. */}
                    {hubSpaceLine(hub.space, t) ? ` · ${hubSpaceLine(hub.space, t)}` : ''}
                    {/* 2026-12-08 — its level and bag size (hub plan part 3). */}
                    {hubLevelLine(hub.level, t) ? ` · ${hubLevelLine(hub.level, t)}` : ''}
                    {/* 2026-12-09 — how many wall screens it has paired: the number only (the owner: "just the number"). */}
                    {hubWallScreensLine(hub.wallScreens, t) ? ` · ${hubWallScreensLine(hub.wallScreens, t)}` : ''}
                    {hub.gln ? <> · <Abbreviated text={t('tower.network.gln', { gln: hub.gln })} /></> : null}
                    {hub.counter && !hub.counter.stoppedAt ? ` · ${t('tower.network.handsOut')}` : ''}
                    {/* 2026-11-11 — a hub down (ISO 28000 gap 12): said in red, with why. */}
                    {isDownNow(hub.down) ? <> · <span class="ctag ctag--warn">{t('tower.network.down', { since: stamp(hub.down!.since), reason: t(HUB_DOWN_WORDS[hub.down!.reason as HubDownReason] ?? 'common.hubDown.reason.other') })}</span></> : null}
                  </span>
                </div>
                {/* 2026-11-13 — what its tools let it take: the hub's word, read here (site tools). */}
                {hub.toolsView ? <p class="chint">{toolsSummary(hub.toolsView, t, paperDay)}</p> : null}
                {/* 2026-12-09 — found by its former name for 90 days after a rename, its name now first (hubs as shops). */}
                {hub.formerly ? <p class="chint">{t('shop.formerly', { name: hub.formerly })}</p> : null}
                <SiteStopStaff kind="hub" id={hub.mdpId} name={hub.name ?? hub.mdpId} stopped={hub.stoppedByStaff} may={stops} actions={actions} onDone={hubs.reload} />
                <SiteNameStaff kind="hub" id={hub.mdpId} refused={hub.nameRefused} may={stops} actions={actions} onDone={hubs.reload} />
                <HubDownStaff hub={hub} actions={actions} />
                {filling.length === 0 ? (
                  <p class="chint">{t('tower.network.noOpenBags')}</p>
                ) : (
                  <table class="ctbl ctbl--stack">
                    <thead>
                      <tr>
                        <th>{t('tower.network.col.bag')}</th>
                        <th>{t('tower.network.col.destination')}</th>
                        <th class="ctbl__num">{t('tower.network.col.parcels')}</th>
                        <th class="ctbl__num">{t('tower.network.col.fill')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filling.map((bag) => (
                        <tr key={bag.toteId}>
                          <td class="ctbl__mono">{bag.code}</td>
                          <td>
                            <span class="ctbl__lbl">{t('tower.network.col.destination')}</span>
                            {bag.destinationLabel ?? bag.destinationNodeId ?? '—'}
                          </td>
                          <td class="ctbl__num">
                            <span class="ctbl__lbl">{t('tower.network.col.parcels')}</span>
                            {bag.parcels?.length ?? 0}
                          </td>
                          <td class="ctbl__num">
                            <span class="ctbl__lbl">{t('tower.network.col.fill')}</span>
                            {fillPct(bag)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ))}
          </div>
            )}
          </ServerListing>
        }
      </ConsoleFold>

      <RecordPanel actions={actions} />
    </>
  );
}

interface EvidenceView {
  ledger?: { anchors: number; whole: boolean; brokenAt?: number; reason?: string; first?: string; last?: string };
  store: { engine: 'postgres' | 'files'; claimed: boolean; pid?: number; since?: string };
}

/**
 * THE RECORD (the user, 2026-10-18: "evidence that lasts"): whether every fingerprint the network has handed out — on a
 * scan, a signature, a damage claim report — can still be checked, and which one server writes the store. A chain that
 * breaks opens the fold and says so at the top, where it cannot be missed.
 */
function RecordPanel({ actions }: { actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [view, setView] = useState<EvidenceView | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!client) return;
    const r = await client.api.evidence();
    if (r.error) return setError(refusalSentence(r.error));
    setError(null);
    setView(r.data as unknown as EvidenceView);
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  const l = view?.ledger;
  const day = (iso?: string) => (iso ? stamp(iso) : '—');
  return (
    <ConsoleFold
      title={t('tower.record.title')}
      hint={!view ? t('tower.queues.loading') : !l ? t('tower.record.noLedger') : l.whole ? t('tower.record.whole', { n: l.anchors }) : t('tower.record.broken', { block: l.brokenAt ?? 0 })}
      defaultOpen={Boolean(l && !l.whole)}
    >
      {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
      {view ? (
        <Queue
          rows={[
            l
              ? {
                  key: 'ledger',
                  tag: <span class={ctag(l.whole ? 'ok' : 'danger')}>{t(l.whole ? 'tower.record.wholeTag' : 'tower.record.brokenTag')}</span>,
                  name: t('tower.record.fingerprints', { n: l.anchors }),
                  sub: l.whole ? t('tower.record.wholeSub', { first: day(l.first), last: day(l.last) }) : t('tower.record.brokenSub', { block: l.brokenAt ?? 0, reason: l.reason ?? '' }),
                }
              : null,
            {
              key: 'store',
              tag: <span class={ctag(view.store.claimed ? 'ok' : 'warn')}>{t(view.store.engine === 'postgres' ? 'tower.record.postgres' : 'tower.record.files')}</span>,
              name: view.store.claimed ? t('tower.record.oneWriter', { pid: view.store.pid ?? 0 }) : t('tower.record.notKept'),
              sub: view.store.claimed ? t('tower.record.oneWriterSub', { since: day(view.store.since) }) : t('tower.record.notKeptSub'),
            },
          ].filter((r): r is NonNullable<typeof r> => r !== null)}
          rowKey={(r) => r.key}
          cols={[
            { head: t('tower.col.state'), cell: (r) => r.tag },
            { head: t('tower.col.what'), lead: true, cell: (r) => r.name },
            { head: t('tower.col.details'), words: true, cell: (r) => r.sub },
          ]}
        />
      ) : null}
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void load()}>
          <Icon name="refresh" size={16} />
          {t('tower.record.checkAgain')}
        </button>
      </div>
    </ConsoleFold>
  );
}

/** One number, and what it is a number OF. A tile without its denominator is a tile nobody can act on. */
/** What the shops hold, a country at a time (countryMoney.ts). */
function Floats({ d, state }: { d: DashboardView; state: TowerState }) {
  const t = useT();
  const one = countryInView(state) !== null;
  const lines = moneyLines({ floats: d.floats }, one, (code) => countryNameOf(code, state.catalogue));
  if (!lines.length) return <span class="twr-kpi__none">{t('tower.money.noFloat')}</span>;
  if (one) return <>{lines.map((l) => l.float).join(' · ')}</>;
  return (
    <ul class="twr-kpi__lines">
      {lines.map((l) => (
        <li key={l.key}>
          <span>{l.where}</span>
          <b>{l.float}</b>
        </li>
      ))}
    </ul>
  );
}

function Kpi({ label, value, risk }: { label: string; value: ComponentChildren; risk?: boolean }) {
  return (
    <div class={`twr-kpi${risk ? ' twr-kpi--risk' : ''}`}>
      <div class="twr-kpi__v">{value}</div>
      <div class="twr-kpi__l">{label}</div>
    </div>
  );
}

/**
 * The fleets, with each one's sign-in code — which only network staff and the fleet itself may see. A fleet that has
 * lost or leaked its code is issued a new one here; the old one stops naming the fleet at once, and nobody is signed
 * out, because the code names the company and each manager signs in as themselves.
 */
export function NetworkFleets({
  actions,
  rotates,
  by,
}: {
  actions: TowerActions;
  /** Round 38 — a fleet's sign-in code is vetting's to change; 2026-12-09, and taking one of its vehicles out of service (w2-fleet 1). */
  rotates: boolean;
  /** The member of staff's name, for a sign-in that carries none. */
  by?: string;
}) {
  const t = useT();
  const client = actions.client();
  // 2026-12-09 — why a fleet gets a new code (w2-fleet 2): its office is told these words; and the fleet whose vehicles are open.
  const [why, setWhy] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [vehiclesOf, setVehiclesOf] = useState<string | null>(null);
  // 2026-12-07 — `stoppedByStaff`: stopped by one of us (W5); still ACTIVE, and taking on nothing new.
  const [rows, setRows] = useState<Array<{ did: string; companyName: string; status: string; loginCode?: string; codeRotatedAt?: string; createdAt?: string; system?: FleetSystemCounts; stoppedByStaff?: { reason: string; at: string } }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!client) return;
    const r = await client.api.fleets();
    if (r.error) setError(refusalSentence(r.error));
    else setRows(((r.data as unknown as Array<{ did: string; companyName: string; status: string; loginCode?: string; codeRotatedAt?: string; createdAt?: string; system?: FleetSystemCounts; stoppedByStaff?: { reason: string; at: string } }>) ?? []).sort((a, b) => a.companyName.localeCompare(b.companyName)));
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ConsoleFold
      title={t('tower.network.fleetsTitle')}
      hint={rows === null ? t('tower.queues.loading') : t('tower.network.fold.fleets', { n: rows.length })}
    >
      {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
      {done ? (
        <p class="twr-done" role="status">
          <Icon name="check" size={16} />
          {done}
        </p>
      ) : null}
      {rows === null ? (
        <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.network.fleetsNone')}</p>
      ) : (
        <Listing
          rows={rows}
          // 2026-12-07 — found by the words its row shows: "stopped by SeeBuyGet staff" too, whose status stays active (the review of W5);
          // its status in words, as the row says it (the second review).
          words={(f) => [f.companyName, t(fleetStatusWord(f.status)), f.loginCode, f.did, f.stoppedByStaff ? t('tower.fleets.step.stopped') : null]}
        >
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.network.fleets.company')}</th>
              <th>{t('tower.network.fleets.status')}</th>
              <th>{t('tower.network.fleets.code')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((f) => (
              <Fragment key={f.did}>
              <tr>
                <td class="ctbl__strong">
                  {f.companyName}
                  {/* Round 11 — its own system, counted. Staff read it; they send nothing in the fleet's name. */}
                  {f.system ? <div class="ctbl__sub">{fleetSystemWords(f.system, t)}</div> : null}
                </td>
                <td><span class="ctbl__lbl">{t('tower.network.fleets.status')}</span>
                  <span class={`ctag ${f.status === 'ACTIVE' ? 'ctag--ok' : 'ctag--quiet'}`}>{t(fleetStatusWord(f.status))}</span>
                  {/* 2026-12-07 — stopped by one of us (W5): said in words beside the status, never by its look alone. */}
                  {f.stoppedByStaff ? <span class={ctag('danger')}>{t('tower.fleets.step.stopped')}</span> : null}
                </td>
                <td><span class="ctbl__lbl">{t('tower.network.fleets.code')}</span>
                  {/* 2026-12-09 — a code replaced since the fleet was made active is the fleet's alone (w2-fleet 2): said so, never a dash. */}
                  {f.loginCode ? <span class="ctbl__mono">{f.loginCode}</span> : f.codeRotatedAt ? <span class="ctbl__sub">{t('tower.network.fleets.codeTheirs')}</span> : <span class="ctbl__mono">—</span>}
                  {f.codeRotatedAt ? <div class="ctbl__sub">{t('tower.network.fleets.rotatedAt', { when: stamp(f.codeRotatedAt) })}</div> : null}
                  {credentialAge(f.codeRotatedAt ?? f.createdAt)?.due ? <span class="ctag ctag--warn">{t('tower.network.fleets.due')}</span> : null}
                </td>
                <td>
                  {f.status !== 'ACTIVE' || !rotates ? null : confirm === f.did ? (
                    // 2026-12-09 — why, asked first (w2-fleet 2): the fleet's office is told these words with the office of its
                    // country, never who of us. The new code goes to the fleet alone; this answer carries none.
                    <div class="twr-clear">
                      <label class="cfield">
                        <span class="cfield__label">{t('tower.network.fleets.rotateWhy')}</span>
                        <textarea class="ctextarea" rows={2} value={why} disabled={busy === f.did} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
                      </label>
                      <p class="chint">{t('tower.network.fleets.rotateNote')}</p>
                      <p class="chint">{t('tower.network.fleets.rotateNoteFirst')}</p>
                      <span class="twr-panelend">
                        <button
                          type="button"
                          class="cbtn cbtn--primary cbtn--sm"
                          disabled={busy === f.did || !why.trim()}
                          onClick={async () => {
                            if (!client) return;
                            setBusy(f.did);
                            const r = await client.api.rotateFleetCode(f.did, { reason: why.trim(), ...(by ? { by } : {}) });
                            setBusy(null);
                            if (r.error) return setError(refusalSentence(r.error));
                            setConfirm(null);
                            setWhy('');
                            setError(null);
                            setDone(t(rotateDoneKey(r.data), { name: f.companyName }));
                            await load();
                          }}
                        >
                          {t('tower.network.fleets.rotateConfirm')}
                        </button>
                        <button
                          type="button"
                          class="cbtn cbtn--ghost cbtn--sm"
                          onClick={() => {
                            setConfirm(null);
                            setWhy('');
                          }}
                        >
                          {t('tower.presence.cancel')}
                        </button>
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      class="cbtn cbtn--ghost cbtn--sm"
                      onClick={() => {
                        setWhy('');
                        setDone(null);
                        setConfirm(f.did);
                      }}
                    >
                      {t('tower.network.fleets.rotate')}
                    </button>
                  )}
                  {/* 2026-12-09 — its vehicles, where one is taken out of service (w2-fleet 1): vetting's, as the code is. */}
                  {rotates && f.status === 'ACTIVE' ? (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-expanded={vehiclesOf === f.did} onClick={() => setVehiclesOf(vehiclesOf === f.did ? null : f.did)}>
                      <Icon name="truck" size={14} />
                      {t('tower.vehicleOrder.vehicles')}
                    </button>
                  ) : null}
                </td>
              </tr>
              {vehiclesOf === f.did ? (
                <tr>
                  <td colSpan={4}>
                    <FleetVehiclesStaff did={f.did} actions={actions} by={by} />
                  </td>
                </tr>
              ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
          )}
        </Listing>
      )}
    </ConsoleFold>
  );
}

/**
 * ALL THE SETUP KEY HAS, OUTSIDE A SANDBOX: who is on staff, and setting them up. The key is nobody — no name, no
 * account — so there it opens no other screen, decides nothing and acts for nobody; the server refuses it everything
 * else, and this is shown instead of a console full of refusals.
 */
export function StaffSetupScreen({ actions }: { actions: TowerActions }) {
  const t = useT();
  return (
    <>
      <div class="cons__head">
        <h1 class="cons__title">{t('tower.setup.title')}</h1>
        <p class="cons__lede">{t('tower.setup.lede')}</p>
      </div>
      <StaffPanel actions={actions} named={false} startOpen />
    </>
  );
}

/**
 * Round 38 — THE ROLES SOMEBODY IS TO HOLD, each with what it covers (the user: "Four roles"). Several may be ticked; at
 * least one is, or the button beside it stays off. What each opens is the server's to enforce — this only asks.
 */
function RolePicker({ value, onChange, hint }: { value: StaffRole[]; onChange: (roles: StaffRole[]) => void; /** A new account's, or a change's. */ hint: MessageKey }) {
  const t = useT();
  return (
    <div class="cfield">
      <span class="cfield__label">{t('tower.roles.pick')}</span>
      {STAFF_ROLES.map((r) => (
        <label class="cfield cfield--check" key={r}>
          <input
            type="checkbox"
            checked={value.includes(r)}
            onChange={(e) => {
              const on = (e.target as HTMLInputElement).checked;
              onChange(STAFF_ROLES.filter((x) => (x === r ? on : value.includes(x))));
            }}
          />
          <span>
            <b>{t(ROLE_WORDS[r].name)}</b> — {t(ROLE_WORDS[r].covers)}
          </span>
        </label>
      ))}
      <span class="chint">{t(hint)}</span>
    </div>
  );
}

/**
 * Who works for the network — one sign-in each. The panel exists so that "a different person must approve this" can
 * be true: until the first account is made, everybody holds the one setup key and every name is typed.
 *
 * A NEW SIGN-IN TAKES TWO PEOPLE. 2027-01-01 — asked for, approved and brought in step by step (StaffSteps.tsx): this
 * panel says who is on staff and how each new one stands, and opens the steps at them. Nobody is shown a password. Only
 * the setup key (`named` is false) makes an account at once here, with a password shown once — its own first account on a
 * new installation — and says yes here where no colleague could.
 */
/**
 * 2026-11-01 — THE COUNTRIES SOMEBODY IS TO WORK IN (staff separated by country). Only countries the reader works in are
 * offered — and every country only to somebody who works in every country; at least one is chosen, or the button beside
 * it stays off. The server refuses anything else; this only asks.
 */
export function CountryPicker({
  value,
  onChange,
  mine,
  catalogue,
  hint,
}: {
  value: string[];
  onChange: (countries: string[]) => void;
  mine: string[] | undefined;
  catalogue: CatalogueCountry[] | null;
  hint: MessageKey;
}) {
  const t = useT();
  const offer = givable(mine, catalogue);
  const nameOf = (code: string) => countryNameOf(code, catalogue);
  const every = value.includes(EVERY_COUNTRY);
  const rest = offer.codes.filter((c) => !value.includes(c));
  return (
    <div class="cfield">
      <span class="cfield__label">{t('tower.countries.pick')}</span>
      {offer.every ? (
        <label class="cfield cfield--check">
          <input type="checkbox" checked={every} onChange={(e) => onChange((e.target as HTMLInputElement).checked ? [EVERY_COUNTRY] : [])} />
          <span>{t('tower.countries.everyOption')}</span>
        </label>
      ) : null}
      {every ? null : (
        <>
          {value.length ? (
            <span class="twr-caps">
              {value.map((c) => (
                <button type="button" class="ctag ctag--quiet" key={c} aria-label={t('tower.countries.remove', { name: nameOf(c) })} onClick={() => onChange(value.filter((x) => x !== c))}>
                  {nameOf(c)} ×
                </button>
              ))}
            </span>
          ) : null}
          {rest.length ? (
            <ConsolePick
              bare
              small
              label={t('tower.countries.add')}
              placeholder={t('tower.countries.add')}
              value=""
              onChange={(code) => code && onChange([...value, code].sort())}
              options={rest.map((c) => ({ value: c, label: nameOf(c), tag: c }))}
            />
          ) : null}
        </>
      )}
      <span class="chint">{t(hint)}</span>
    </div>
  );
}

export function StaffPanel({
  actions,
  named,
  startOpen = false,
  mine,
  catalogue = null,
  onSteps,
}: {
  actions: TowerActions;
  named: boolean;
  /** 2027-01-01 — the steps for a new colleague: one's own, or those of somebody on the way. Not for the setup key. */ onSteps?: (ask: StaffAsk) => void;
  /** The only thing on the screen: it arrives open. */ startOpen?: boolean;
  /** 2026-11-01 — the countries the reader works in: all they can give. */ mine?: string[];
  catalogue?: CatalogueCountry[] | null;
}) {
  const t = useT();
  const client = actions.client();
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [waiting, setWaiting] = useState<StaffWaiting[]>([]);
  const [back, setBack] = useState<StaffGivenBack[]>([]);
  const [declining, setDeclining] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  // Opened for the reader when an account waits that is theirs to decide: work behind a click is work nobody does.
  const [fold, setFold] = useState(startOpen);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  // Shown until it is closed BY HAND: this is the only time this password exists anywhere.
  const [made, setMade] = useState<{ name: string; email: string; temporaryPassword: string } | null>(null);
  // Approved, or sent a new link: whether the email went. Never a password — there is none.
  const [invited, setInvited] = useState<StaffInvited | null>(null);
  // Round 38 — whose roles are being changed here, and to what.
  const [changing, setChanging] = useState<{ operatorId: string; roles: StaffRole[] } | null>(null);
  // Round 38 — a change of roles asked for, or approved: said until the next thing is done here.
  const [said, setSaid] = useState<string | null>(null);
  // 2026-11-01 — whose countries are being changed here, and to what.
  const [moving, setMoving] = useState<{ operatorId: string; countries: string[] } | null>(null);
  const nameOf = (code: string) => countryNameOf(code, catalogue);

  const load = useCallback(async () => {
    if (!client) return;
    const r = await client.api.staff();
    if (r.error) return setError(refusalSentence(r.error));
    const data = staffListOf<StaffRow>(r.data);
    setRows(data.items);
    setWaiting(data.waiting);
    setBack(data.givenBack);
    if (opensItself(data.waiting, named)) setFold(true);
  }, [client, named]);

  useEffect(() => {
    void load();
  }, [load]);

  /** The setup key makes it at once: its own first account on a new installation. */
  const add = async () => {
    if (!client) return;
    setBusy('create');
    setError(null);
    setSaid(null);
    const r = await client.api.createStaff({ email: email.trim(), name: name.trim() });
    setBusy(null);
    if (r.error) return setError(refusalSentence(r.error));
    setMade(r.data as unknown as { name: string; email: string; temporaryPassword: string });
    setName('');
    setEmail('');
    setOpen(false);
    await load();
  };

  /** The second person: yes — and the new colleague is emailed a link to choose their password — or no, with the reason. */
  const decide = async (p: StaffWaiting, yes: boolean, why?: string) => {
    if (!client) return;
    setBusy(p.proposalId);
    setError(null);
    setSaid(null);
    const r = yes ? await client.api.approveStaff(p.proposalId) : await client.api.declineStaff(p.proposalId, why);
    setBusy(null);
    setDeclining(null);
    setReason('');
    if (r.error) setError(refusalSentence(r.error));
    // A change of roles sends no email: the person was signed out, and their next sign-in carries the new roles.
    else if (yes && p.kind === 'roles') setSaid(t('tower.roles.approved', { name: p.name }));
    else if (yes && p.kind === 'countries') setSaid(t('tower.countries.approved', { name: p.name }));
    else if (yes) setInvited(r.data as unknown as StaffInvited);
    await load();
  };

  /** Round 38 — ask that somebody hold other roles. Nothing changes until a second member of staff approves. */
  const askRoles = async (a: StaffRow, roles: StaffRole[]) => {
    if (!client) return;
    setBusy(`roles:${a.operatorId}`);
    setError(null);
    setSaid(null);
    const r = await client.api.proposeStaffRoles(a.operatorId, roles);
    setBusy(null);
    if (r.error) return setError(refusalSentence(r.error));
    setChanging(null);
    setSaid(t('tower.roles.asked', { name: a.name }));
    await load();
  };

  /** 2026-11-01 — ask that somebody work in other countries. Nothing changes until a second member of staff approves. */
  const askCountries = async (a: StaffRow, countries: string[]) => {
    if (!client) return;
    setBusy(`countries:${a.operatorId}`);
    setError(null);
    setSaid(null);
    const r = await client.api.proposeStaffCountries(a.operatorId, countries);
    setBusy(null);
    if (r.error) return setError(refusalSentence(r.error));
    setMoving(null);
    setSaid(t('tower.countries.asked', { name: a.name }));
    await load();
  };

  /** The email did not arrive, or its two days passed: a new link, to the same address. The one before it stops working. */
  const sendLink = async (a: StaffRow) => {
    if (!client) return;
    setBusy(`link:${a.operatorId}`);
    setError(null);
    const r = await sendStaffLink(client, a.operatorId);
    setBusy(null);
    if (r.error) setError(refusalSentence(r.error));
    else setInvited(r.data ?? null);
    await load();
  };

  /** The setup key asked to take a colleague's sign-in away, and everybody was told: any one of us stops it. */
  const stopRemoval = async (a: StaffRow) => {
    if (!client) return;
    setBusy(`stop:${a.operatorId}`);
    setError(null);
    const r = await stopStaffRemoval(client, a.operatorId);
    setBusy(null);
    if (r.error) setError(refusalSentence(r.error));
    await load();
  };
  const day = (iso: string) => stampDay(iso);

  return (
    <ConsoleFold
      title={t('tower.staff.title')}
      hint={rows === null ? t('tower.queues.loading') : staffFoldHint(rows.length, waiting.length, t)}
      aside={waiting.length ? <span class="ctag ctag--warn">{t('tower.staff.waiting.tag', { n: waiting.length })}</span> : undefined}
      open={fold}
      onOpenChange={setFold}
    >
      {rows === null ? null : (
        <div class="twr-panelend">
          {onSteps ? (
            <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={() => onSteps({})}>
              {t('tower.staff.add')}
            </button>
          ) : (
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? t('common.close') : t('tower.staff.add')}
            </button>
          )}
        </div>
      )}
      <p class="cons__lede">{t(named ? 'tower.staff.lede' : 'tower.staff.ledeKey')}</p>
      {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
      {said ? (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {said}
        </p>
      ) : null}

      {made ? (
        <div class="twr-reveal">
          <p class="twr-clear__t">{t('tower.staff.revealTitle', { name: made.name })}</p>
          <p class="twr-clear__b">{t('tower.staff.revealBody')}</p>
          <p class="twr-reveal__creds">
            <span class="ctbl__mono">{made.email}</span>
            <span class="ctbl__mono twr-reveal__pw">{made.temporaryPassword}</span>
          </p>
          <button type="button" class="cbtn cbtn--primary" onClick={() => setMade(null)}>
            {t('tower.staff.revealDone')}
          </button>
        </div>
      ) : null}

      {/* Approved, or sent a new link. What is said is whether the email WENT — and, where none leaves (a laptop), the
          link itself, so the sandbox can be walked through. There is no password to show. */}
      {invited ? (
        <div class="twr-reveal">
          <p class="twr-clear__t">{t('tower.staff.invited.title', { name: invited.name })}</p>
          <p class="twr-clear__b">{t(invited.sent ? 'tower.staff.invited.sent' : 'tower.staff.invited.notSent', { email: invited.email })}</p>
          {invited.link ? (
            <>
              <p class="twr-clear__b">{t('tower.staff.invited.sandbox')}</p>
              <p class="twr-reveal__creds">
                <span class="ctbl__mono twr-reveal__link">{invited.link}</span>
              </p>
            </>
          ) : null}
          {/* 2027-01-01 — the six digits are a colleague's to tell: outside a sandbox the setup key is not handed them. */}
          <p class="twr-clear__b">{invited.joinCode ? t('tower.sf.code.key', { code: invited.joinCode }) : t('tower.sf.code.elsewhere')}</p>
          <button type="button" class="cbtn cbtn--primary" onClick={() => setInvited(null)}>
            {t('common.close')}
          </button>
        </div>
      ) : null}

      {open ? (
        <div class="twr-knobs">
          <div class="twr-knobs__row">
            <div class="twr-knob">
              <label class="cfield">
                <span class="cfield__label">{t('tower.staff.name')}</span>
                <input class="cinput" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
                <span class="chint">{t('tower.staff.nameHint')}</span>
              </label>
              <label class="cfield">
                <span class="cfield__label">{t('tower.staff.email')}</span>
                <input class="cinput" type="email" value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
              </label>
              {/* The setup key's own first account holds every role: it is the one setting the network up. */}
              <p class="chint">{t('tower.roles.keyMakesAll')}</p>
              <button
                type="button"
                class="cbtn cbtn--primary"
                disabled={busy === 'create' || !email.trim() || !name.trim()}
                onClick={() => void add()}
              >
                {t('tower.staff.create')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 2027-01-01 — what a colleague gave back is the asker's to go on with: filled in as they sent it, with why above it. */}
      {onSteps
        ? back.map((b) => <NotYet key={b.proposalId} said={b.by ? t('tower.sf.back.row', { by: b.by, name: b.name, why: b.why ?? '' }) : t('tower.sf.back.rowNobody', { name: b.name })} go={t('tower.zp.goOn')} onGo={() => onSteps({ id: b.proposalId })} />)
        : null}

      {/* Asked for, and not yet anybody: nothing here can sign in. The one who asked may only take it back — the
          server refuses them an approval, so the button is not drawn for them. */}
      {waiting.length ? (
        <>
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.staff.waiting.title')}</span>
            <span class="ctag ctag--warn">{waiting.length}</span>
          </div>
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th scope="col">{t('tower.col.name')}</th>
                <th scope="col">{t('tower.col.details')}</th>
                <th scope="col">{t('tower.col.act')}</th>
              </tr>
            </thead>
            <tbody>
              {waiting.map((p) => {
                const may = waitingActions(p, named);
                const roles = waitingRoles(p, t);
                const places = waitingCountries(p, nameOf, t);
                return (
                  <tr key={p.proposalId}>
                    <td>
                      <span class="ctbl__lbl">{t('tower.col.name')}</span>
                      <div class="ctbl__strong">{p.name}</div>
                      <div class="ctbl__mono">{p.email}</div>
                    </td>
                    <td class="ctbl__sub">
                      <span class="ctbl__lbl">{t('tower.col.details')}</span>
                      {roles ? <div>{roles}</div> : null}
                      {places ? <div>{places}</div> : null}
                      {waitingLine(p, named, t, day)}
                    </td>
                    <td>
                      <span class="ctbl__lbl">{t('tower.col.act')}</span>
                      {/* A new colleague is looked at, decided and taken back in the steps; a change of roles or countries here. */}
                      {onSteps && !p.kind ? (
                        <button type="button" class={`cbtn ${may.includes('approve') ? 'cbtn--primary' : 'cbtn--ghost'} cbtn--sm`} onClick={() => onSteps({ id: p.proposalId })}>
                          {t(may.includes('approve') ? 'tower.fx.row.decide' : 'tower.fx.row.see')}
                        </button>
                      ) : declining === p.proposalId ? (
                        <span class="twr-panelend">
                          <input
                            class="cinput"
                            value={reason}
                            placeholder={t('tower.staff.declineReason', { who: p.askedBy })}
                            aria-label={t('tower.staff.declineReason', { who: p.askedBy })}
                            onInput={(e) => setReason((e.target as HTMLInputElement).value)}
                          />
                          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy === p.proposalId || !reason.trim()} onClick={() => void decide(p, false, reason.trim())}>
                            {t('tower.staff.decline')}
                          </button>
                          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setDeclining(null)}>
                            {t('tower.presence.cancel')}
                          </button>
                        </span>
                      ) : (
                        <span class="twr-panelend">
                          {may.includes('approve') ? (
                            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy === p.proposalId} onClick={() => void decide(p, true)}>
                              {t('tower.staff.approve')}
                            </button>
                          ) : null}
                          {may.includes('decline') ? (
                            <button
                              type="button"
                              class="cbtn cbtn--ghost cbtn--sm"
                              disabled={busy === p.proposalId}
                              onClick={() => {
                                setReason('');
                                setDeclining(p.proposalId);
                              }}
                            >
                              {t('tower.staff.decline')}
                            </button>
                          ) : null}
                          {may.includes('takeBack') ? (
                            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy === p.proposalId} onClick={() => void decide(p, false)}>
                              {t('tower.staff.takeBack')}
                            </button>
                          ) : null}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      ) : null}

      {rows === null ? (
        <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.staff.none')}</p>
      ) : (
        <Listing rows={rows} words={(a) => [a.name, a.email, ...rolesOf(a.roles), ...(a.countries ?? [])]}>
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.staff.col.who')}</th>
              <th>{t('tower.staff.col.email')}</th>
              <th>{t('tower.roles.col')}</th>
              <th>{t('tower.countries.col')}</th>
              <th>{t('tower.staff.col.lastSeen')}</th>
              <th>{t('tower.staff.col.password')}</th>
              <th>{t('tower.staff.col.twoStep')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((a) => (
              <tr key={a.operatorId}>
                <td>
                  <div class="ctbl__strong">{a.name}</div>
                  {/* 2027-01-01 — what they promised of what they see here (the welcome, or Settings). Not asked before they are in. */}
                  {cameIn(a) ? <div class="chint">{a.promisedAt ? t('tower.sf.row.promised', { day: stampDay(a.promisedAt) }) : t('tower.sf.row.promisedNot')}</div> : null}
                  {/* The setup key asked to take this sign-in away. Said to everybody; stopped by any member of staff. */}
                  {a.removalFrom ? (
                    <div class="chint">
                      {t('tower.staff.removalAsked', { when: stamp(a.removalFrom) })}
                      {named ? (
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" style="margin:6px 0 0;display:block" disabled={busy === `stop:${a.operatorId}`} onClick={() => void stopRemoval(a)}>
                          {t('tower.staff.removalStop')}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </td>
                <td class="ctbl__mono">
                  <span class="ctbl__lbl">{t('tower.staff.col.email')}</span>
                  {a.email}
                </td>
                {/* Round 38 — what they hold, and the way to ask that they hold something else: one change waiting at a time. */}
                <td>
                  <span class="ctbl__lbl">{t('tower.roles.col')}</span>
                  <span class="twr-caps">
                    {rolesOf(a.roles).map((r) => (
                      <span key={r} class="ctag ctag--quiet">
                        {t(ROLE_WORDS[r].name)}
                      </span>
                    ))}
                  </span>
                  {waiting.some((p) => p.kind === 'roles' && p.operatorId === a.operatorId) ? (
                    <div class="chint">{t('tower.roles.changeWaiting')}</div>
                  ) : !named ? null : changing?.operatorId === a.operatorId ? (
                    <>
                      <RolePicker value={changing.roles} onChange={(roles) => setChanging({ operatorId: a.operatorId, roles })} hint="tower.roles.changeHint" />
                      <span class="twr-panelend">
                        <button
                          type="button"
                          class="cbtn cbtn--primary cbtn--sm"
                          disabled={busy === `roles:${a.operatorId}` || !changing.roles.length || changing.roles.join() === rolesOf(a.roles).join()}
                          onClick={() => void askRoles(a, changing.roles)}
                        >
                          {t('tower.roles.askChange')}
                        </button>
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setChanging(null)}>
                          {t('tower.presence.cancel')}
                        </button>
                      </span>
                    </>
                  ) : (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" style="margin-top:6px;display:block" onClick={() => setChanging({ operatorId: a.operatorId, roles: rolesOf(a.roles) })}>
                      {t('tower.roles.change')}
                    </button>
                  )}
                </td>
                {/* 2026-11-01 — where they work, and the way to ask that they work somewhere else: one change waiting at a time. */}
                <td>
                  <span class="ctbl__lbl">{t('tower.countries.col')}</span>
                  <span>{countriesWords(a.countries, nameOf, t)}</span>
                  {waiting.some((p) => p.kind === 'countries' && p.operatorId === a.operatorId) ? (
                    <div class="chint">{t('tower.countries.changeWaiting')}</div>
                  ) : !named ? null : moving?.operatorId === a.operatorId ? (
                    <>
                      <CountryPicker value={moving.countries} onChange={(countries) => setMoving({ operatorId: a.operatorId, countries })} mine={mine} catalogue={catalogue} hint="tower.countries.changeHint" />
                      <span class="twr-panelend">
                        <button
                          type="button"
                          class="cbtn cbtn--primary cbtn--sm"
                          disabled={busy === `countries:${a.operatorId}` || !moving.countries.length || moving.countries.join() === (a.countries ?? [EVERY_COUNTRY]).join()}
                          onClick={() => void askCountries(a, moving.countries)}
                        >
                          {t('tower.countries.askChange')}
                        </button>
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setMoving(null)}>
                          {t('tower.presence.cancel')}
                        </button>
                      </span>
                    </>
                  ) : (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" style="margin-top:6px;display:block" onClick={() => setMoving({ operatorId: a.operatorId, countries: [...(a.countries ?? [EVERY_COUNTRY])] })}>
                      {t('tower.countries.change')}
                    </button>
                  )}
                </td>
                <td class="ctbl__sub">
                  <span class="ctbl__lbl">{t('tower.staff.col.lastSeen')}</span>
                  {a.passwordLinkUntil ? (
                    <>
                      <span class="ctag ctag--warn">{t('tower.staff.noPassword')}</span>
                      <span class="chint">{linkWords(a.passwordLinkUntil, Date.now(), t, (iso) => stamp(iso))}</span>
                      {onSteps ? (
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" style="margin-top:6px" onClick={() => onSteps({ id: a.operatorId })}>
                          {t('tower.fx.row.see')}
                        </button>
                      ) : (
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" style="margin-top:6px" disabled={busy === `link:${a.operatorId}`} onClick={() => void sendLink(a)}>
                          {t('tower.staff.sendLink')}
                        </button>
                      )}
                    </>
                  ) : a.lastSeenAt ? (
                    stamp(a.lastSeenAt)
                  ) : (
                    t('tower.staff.never')
                  )}
                  {/* Just come in: what they learn first is the last step, and it is gone on with from here. */}
                  {onSteps && justIn(a) ? (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" style="margin-top:6px;display:block" onClick={() => onSteps({ id: a.operatorId })}>
                      {t('tower.fx.row.see')}
                    </button>
                  ) : null}
                </td>
                <td class="ctbl__sub">
                  <span class="ctbl__lbl">{t('tower.staff.col.password')}</span>
                  {a.passwordChangedAt ? stampDay(a.passwordChangedAt) : t('tower.staff.never')}
                </td>
                {/* Two-step sign-in, and the reset two OTHER people make when somebody loses their phone: the first
                    asks, a second completes. The server refuses the person themselves and a single pair of hands. */}
                <td class="ctbl__sub">
                  <span class="ctbl__lbl">{t('tower.staff.col.twoStep')}</span>
                  {a.twoStep ? <span class="ctag ctag--ok">{t('tower.twoStep.on')}</span> : <span class="ctag ctag--warn">{t('tower.twoStep.off')}</span>}
                  {a.twoStepResetAskedBy ? <span class="chint">{t('tower.staff.resetAsked', { name: a.twoStepResetAskedBy })}</span> : null}
                  {a.twoStep ? (
                    <button
                      type="button"
                      class="cbtn cbtn--ghost cbtn--sm"
                      style="margin-top:6px"
                      disabled={busy === `reset:${a.operatorId}`}
                      onClick={async () => {
                        if (!client) return;
                        setBusy(`reset:${a.operatorId}`);
                        setError(null);
                        const r = await resetTwoStep(client, a.operatorId);
                        setBusy(null);
                        if (r.error) setError(refusalSentence(r.error));
                        else await load();
                      }}
                    >
                      {a.twoStepResetAskedBy ? t('tower.staff.resetApprove') : t('tower.staff.resetAsk')}
                    </button>
                  ) : null}
                </td>
                {/* NOT ctbl__num: a cell of buttons is not a figure, and that class's nowrap would stop a
                    label from wrapping — the trap the required-papers row fell into. */}
                <td>
                  {confirm === a.operatorId ? (
                    <span class="twr-panelend">
                      <button
                        type="button"
                        class="cbtn cbtn--primary cbtn--sm"
                        disabled={busy === a.operatorId}
                        onClick={async () => {
                          if (!client) return;
                          setBusy(a.operatorId);
                          const r = await client.api.revokeStaff(a.operatorId);
                          setBusy(null);
                          setConfirm(null);
                          if (r.error) setError(refusalSentence(r.error));
                          else await load();
                        }}
                      >
                        {t('tower.staff.revokeConfirm')}
                      </button>
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setConfirm(null)}>
                        {t('tower.presence.cancel')}
                      </button>
                    </span>
                  ) : (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setConfirm(a.operatorId)}>
                      {t('tower.staff.revoke')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
          )}
        </Listing>
      )}
    </ConsoleFold>
  );
}
