import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Icon, refusalSentence } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import type { SbgError } from '../../../lib/sbg';
import { GuidedSteps, Lookup, StepsPanel, type LookupKey } from '../GuidedSteps';
import { countryNameOf } from '../presence';
import { stampDay } from '../stamp';
import type { StaffRow } from '../api';
import { staffListOf } from '../staff';
import type { TowerActions, TowerState } from '../useTowerApp';
import type { ZoneSetup, ZoneShapes } from '../zones';
import { termsOf, workingCard, type PriceCardTerms, type PriceCardsView } from '../priceCards';
import { comingCard, givenBack, idleCard, pricingSteps, stepToOpen, whoCanApprove, type PricingStep } from '../pricingSteps';
import type { StepCtx } from './pricingStepCtx';
import { WayStep, ZonesStep } from './ZonesAndWaySteps';
import { PricesStep, StartStep, TryStep } from './PriceSteps';
import { ApproveStep } from './ApproveStep';

/**
 * 2026-12-31 — ZONES AND PRICES, STEP BY STEP (the owner: "yes, build the zones and price card steps"). Six steps that do the work: the zones,
 * how parcels are priced, the prices, a look at what they leave, from when, and the approval by somebody else. Opened from the Zones page, the
 * Prices page, or the notice that a card waits; what is done already is read from the server (pricingSteps.ts), so it can be left at any step.
 *
 * What went wrong before is held here: a card of the kind the country does not price by priced nothing and nobody said so (it takes over on its
 * day now); a first card stood thirty days away without a word; the costs shown were the figures every company starts with; a full bag was
 * counted where the first bags carry one parcel; and nobody was told that a card waited for them.
 */
const NAMES: Record<PricingStep, MessageKey> = { zones: 'tower.zp.zones', way: 'tower.zp.way', prices: 'tower.zp.prices', try: 'tower.zp.try', start: 'tower.zp.start', approve: 'tower.zp.approve' };
const LOOKS: Partial<Record<PricingStep, LookupKey>> = { zones: 'zones', way: 'way', prices: 'cost', start: 'notice', approve: 'second' };

/** The line on a page that leads into the steps: where the work stands, and the button that goes on there. */
export function ZonesAndPricesPanel({ zones, view, me, onGo }: { zones: ZoneSetup; view: PriceCardsView; me?: string; onGo: () => void }) {
  const t = useT();
  const steps = pricingSteps(zones, view, me);
  const at = steps.findIndex((s) => s.key === stepToOpen(steps, view));
  const row = steps[at];
  const card = workingCard(view);
  const coming = comingCard(view);
  const begun = Boolean(card || zones.draft || zones.inForce || view.inForce || idleCard(view));
  const back = givenBack(view);
  const said = back
    ? t('tower.zp.prices.back', { who: back.backBy ?? '', version: back.version, why: back.backWhy ?? '' })
    : row.state === 'waits'
      ? t(card?.status === 'filed' ? 'tower.zp.said.regulator' : 'tower.zp.said.waits', { version: card?.version ?? 0 })
      : row.state === 'done'
        ? coming
          ? t('tower.zp.said.coming', { version: coming.version, date: stampDay(coming.effectiveFrom ?? '') })
          : t('tower.zp.said.done', { version: view.inForce?.version ?? 0, date: stampDay(view.inForce?.effectiveFrom ?? '') })
        : row.key === 'approve' && card
          ? t('tower.zp.said.yours', { version: card.version, who: card.readyBy ?? '' })
          : begun
            ? t('tower.zp.said.next', { at: at + 1, total: steps.length, name: t(NAMES[row.key]) })
            : t('tower.zp.said.none');
  return <StepsPanel title={t('tower.zp.title')} said={said} primary={row.state === 'now' || Boolean(back)} go={t(row.state === 'now' || back ? (begun ? 'tower.zp.goOn' : 'tower.zp.begin') : 'tower.zp.look')} onGo={onGo} />;
}

export function ZonesAndPricesSteps({ state, actions, entityId, onLeave }: { state: TowerState; actions: TowerActions; entityId: string; onLeave: () => void }) {
  const t = useT();
  const client = actions.client();
  const company = (state.entities ?? []).find((e) => e.entityId === entityId);
  const country = company?.jurisdiction ? countryNameOf(company.jurisdiction, state.catalogue) : (company?.name ?? '');
  const me = state.who?.name;
  const isStaff = state.who?.mode === 'operator';

  const [zones, setZones] = useState<ZoneSetup | null>(null);
  const [view, setView] = useState<PriceCardsView | null>(null);
  const [shapes, setShapes] = useState<ZoneShapes | null>(null);
  const [people, setPeople] = useState<string[] | null>(null);
  const [at, setAt] = useState<PricingStep | null>(null);
  const [terms, setTerms] = useState<PriceCardTerms | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [looked, setLooked] = useState(false);
  const typed = useRef(false);
  // The prices as typed, for whoever goes to another page by the menu instead of by a button here: saved on the way out, never lost.
  const latest = useRef<PriceCardTerms | null>(null);
  latest.current = terms;
  useEffect(
    () => () => {
      if (typed.current && latest.current) void client?.api.savePriceCard(entityId, latest.current);
    },
    [],
  );

  const load = useCallback(
    async (withShapes = false) => {
      if (!client) return null;
      const [z, p] = await Promise.all([client.api.zones(entityId), client.api.priceCards(entityId)]);
      const refused = z.error ?? p.error;
      if (refused) {
        setError(refusalSentence(refused as SbgError));
        return null;
      }
      const setup = z.data as unknown as ZoneSetup;
      const cards = p.data as unknown as PriceCardsView;
      const card = workingCard(cards);
      setZones(setup);
      setView(cards);
      typed.current = false;
      setTerms(card ? termsOf(card) : null);
      if (withShapes && (setup.draft || setup.inForce)) {
        const s = await client.api.zoneShapes(entityId);
        if (!s.error) setShapes(s.data as unknown as ZoneShapes);
      }
      return { setup, cards };
    },
    [client, entityId],
  );

  useEffect(() => {
    let live = true;
    void load(true).then((r) => {
      if (live && r) setAt((was) => was ?? stepToOpen(pricingSteps(r.setup, r.cards, me), r.cards));
    });
    return () => {
      live = false;
    };
  }, [load]);

  // Who may approve it, once: said before a card is sent off in a country where nobody can. A list that cannot be had says nothing.
  useEffect(() => {
    if (!client) return undefined;
    let live = true;
    const staff = isStaff ? client.api.staff().then((r) => (r.error ? null : staffListOf<StaffRow>(r.data).items), () => null) : Promise.resolve(null);
    const admins = client.api.admins(entityId).then((r) => (r.error ? null : ((r.data as unknown as { items?: Array<{ name: string; revokedAt?: string }> })?.items ?? null)), () => null);
    void Promise.all([staff, admins]).then(([s, a]) => {
      if (live) setPeople(isStaff && !s ? null : whoCanApprove(s, a, company?.jurisdiction ?? '', me));
    });
    return () => {
      live = false;
    };
  }, [client, entityId]);

  /** One act: what the server says of it is shown, and everything is read again. The answer, or null where it was refused. */
  const run: StepCtx['run'] = async (key, write, message, withShapes = false) => {
    setBusy(key);
    setError(null);
    setDone(null);
    // Everything is read again after an act: prices typed and not saved yet are saved first, so none is lost by it.
    if (key !== 'save' && typed.current && latest.current && client) {
      const kept = await client.api.savePriceCard(entityId, latest.current);
      if (kept.error) {
        setBusy(null);
        setError(refusalSentence(kept.error));
        return null;
      }
    }
    const r = await write();
    if (r.error) {
      setBusy(null);
      setError(refusalSentence(r.error as SbgError));
      return null;
    }
    const now = await load(withShapes);
    setBusy(null);
    if (message) setDone(message);
    return now;
  };

  const change = (next: PriceCardTerms) => {
    typed.current = true;
    setLooked(false);
    setTerms(next);
  };
  /** What was typed is saved before a step is left, whichever way it is left. False: it could not be, and the step stays. */
  const keep = async () => (typed.current && terms && client ? Boolean(await run('save', () => client.api.savePriceCard(entityId, terms))) : true);
  const goTo: StepCtx['goTo'] = async (key, said) => {
    if (!(await keep())) return;
    setError(null);
    setDone(said ?? null);
    if (at === 'try' && key === 'start') setLooked(true);
    setAt(key);
  };
  const leaveTo: StepCtx['leaveTo'] = async (screen) => {
    if (!(await keep())) return;
    onLeave();
    if (screen) actions.go(screen);
  };

  if (!zones || !view || !at || !client) {
    return (
      <>
        <header class="cons__head">
          <h1 class="cons__title">{t('tower.zp.title')}</h1>
        </header>
        {error ? <p class="cerr">{error}</p> : <p class="cons__empty">{t('tower.prices.loading')}</p>}
      </>
    );
  }

  const steps = pricingSteps(zones, view, me, looked);
  const card = workingCard(view);
  const zoneList = zones.inForce?.zones ?? [];
  const ctx: StepCtx = { zones, view, shapes, country, people, me, busy, run, goTo, leaveTo, api: client.api, entityId, actions, zoneList };
  const draw = () => {
    if (at === 'zones') return <ZonesStep {...ctx} />;
    if (at === 'way') return <WayStep {...ctx} card={card} />;
    if (at === 'approve') return <ApproveStep {...ctx} card={card} />;
    if (!card || !terms) return <p class="chint">{t('tower.zp.noCard')}</p>;
    if (at === 'prices') return <PricesStep {...ctx} card={card} terms={terms} change={change} />;
    if (at === 'try') return <TryStep {...ctx} card={card} terms={terms} />;
    return <StartStep {...ctx} card={card} />;
  };

  return (
    <GuidedSteps title={t('tower.zp.titleOf', { country })} steps={steps.map((s) => ({ ...s, name: t(NAMES[s.key]) }))} at={at} onAt={(key) => void goTo(key)} onLeave={() => void leaveTo()} lookup={LOOKS[at] ? <Lookup of={LOOKS[at]!} /> : undefined}>
      {done ? (
        <p class="twr-done" role="status">
          <Icon name="check" size={16} />
          {done}
        </p>
      ) : null}
      {error ? (
        <p class="cerr" role="alert">
          <Abbreviated text={error} />
        </p>
      ) : null}
      {draw()}
    </GuidedSteps>
  );
}
