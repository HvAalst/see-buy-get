import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Icon, refusalSentence } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import { narrow, type SbgError } from '../../../lib/sbg';
import type { StaffRow } from '../api';
import type { CountryChecklist } from '../checklist';
import type { CompanyRecordView } from '../company';
import { languageNameOf, openWarnings, readinessLine } from '../company';
import { COUNTRY_WAYS, WAY_LEVEL, companyOf, countrySteps, lawsFor, openToAll, stepToOpen, wayOf, type CountryFacts, type CountryStep, type CountryWay, type LeftOut } from '../countrySteps';
import { GuidedSteps, Lookup, type LookupKey } from '../GuidedSteps';
import { LEVEL_LABEL, blankRow, countryNameOf, pendingFor, type CatalogueCountry, type CountryImpactView, type PresenceProposalRow, type PresenceRow } from '../presence';
import type { PriceCardsView } from '../priceCards';
import { comingCard, whoCanApprove } from '../pricingSteps';
import { staffListOf } from '../staff';
import type { TowerActions, TowerState } from '../useTowerApp';
import { openStaffSteps } from '../staffSteps';
import type { ZoneSetup } from '../zones';
import { CompanyStep } from './CountryCompanyStep';
import type { DocEntry } from '../documentSteps';
import { CountryTextSteps } from './DocumentsScreen';
import { CountryTickList, Testers } from './PresenceScreen';
import { CountryRateSteps } from './ExchangeRateSteps';
import { PartnerMoneyPanel, PartnerMoneySteps } from './PartnerMoneySteps';
import { ZonesAndPricesPanel, ZonesAndPricesSteps } from './ZonesAndPricesSteps';
import { DoorPart, Fact, NotYet, OnFoot, signedUp, type CountryCtx } from './countryStepCtx';

/**
 * 2026-12-31 — OPENING A COUNTRY, STEP BY STEP (the owner: "opening a country is next"). Seven steps that do the work: how we work there,
 * sign-ups, what its law says, the company, its zones and prices, testers, and everybody. Opened from Where we operate, or by the notice that a
 * change of a country waits; everything done already is read from the server (countrySteps.ts), so a colleague goes on where it stands.
 *
 * What walking it as two people of ours and a company's administrator found is held here: the order was said nowhere; a country could be kept to
 * its testers with nobody on the list; a test list on a country open to everybody shut everybody else out; two colleagues could block each other
 * over the terms for good; and a company was switched on without a price of its own, or in a language the apps are not written in, and found out
 * on the day.
 */
const NAMES: Record<CountryStep, MessageKey> = { country: 'tower.oc.country', signups: 'tower.oc.signups', rules: 'tower.oc.rules', company: 'tower.oc.company', prices: 'tower.oc.prices', test: 'tower.oc.test', open: 'tower.oc.open' };
const LOOKS: Partial<Record<CountryStep, LookupKey>> = { country: 'ways', rules: 'unclaimed', test: 'testers', signups: 'secondCountry', open: 'secondCountry' };

interface Read {
  f: CountryFacts;
  registered: CountryImpactView['registered'] | null;
  pricing: { zones: ZoneSetup; view: PriceCardsView } | null;
}

export function OpenCountrySteps({ state, actions, code, onLeave }: { state: TowerState; actions: TowerActions; code: string; onLeave: () => void }) {
  const t = useT();
  const client = actions.client();
  const country = countryNameOf(code, state.catalogue);
  const me = state.who?.name;
  const named = Boolean(state.who?.named);

  const [read, setRead] = useState<Read | null>(null);
  const [chosen, setChosen] = useState<CountryWay | null>(null);
  // Which of several partners, where none is on yet; '' for one that is not on record.
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [left, setLeft] = useState<LeftOut>({});
  const [people, setPeople] = useState<string[] | null>(null);
  const [at, setAt] = useState<CountryStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pricing, setPricing] = useState(false);
  const [moneyOpen, setMoneyOpen] = useState(false);
  const [rating, setRating] = useState(false);
  const [writing, setWriting] = useState(false);

  // The last one asked is the one that counts: another way or another partner may be chosen while the one before is still being read.
  const asked = useRef(0);
  const load = useCallback(async (): Promise<Read | null> => {
    if (!client) return null;
    const mine = ++asked.current;
    const { api } = client;
    const [map, proposals, catalogue, list, testers, impact] = await Promise.all([api.presence(), api.presenceProposals(), api.countryCatalogue(), api.countryChecklist(code), api.presenceTesters(code), api.presenceImpact(code, 'observed')]);
    const refused = map.error ?? proposals.error ?? catalogue.error ?? list.error ?? testers.error;
    if (refused) {
      setError(refusalSentence(refused as SbgError));
      return null;
    }
    const row = (narrow<{ items: PresenceRow[] }>(map.data)?.items ?? []).find((r) => r.jurisdiction === code) ?? blankRow(code);
    const proposal = pendingFor(narrow<{ items: PresenceProposalRow[] }>(proposals.data)?.items ?? [], code);
    const way = chosen ?? wayOf(row, proposal);
    const company = way === 'partner' && companyId !== null ? row.companies?.find((c) => c.entityId === companyId) : companyOf(row, way);
    const own = company?.kind === 'sister';
    const [record, papers, zones, cards] = await Promise.all([company ? api.companyRecord(company.entityId) : null, own ? api.documents() : null, own ? api.zones(company.entityId) : null, own ? api.priceCards(company.entityId) : null]);
    const waiting = papers && !papers.error ? narrow<{ items: DocEntry[] }>(papers.data)?.items.find((e) => e.kind === 'terms' && e.country === code)?.pending : undefined;
    const view = cards && !cards.error ? (cards.data as unknown as PriceCardsView) : null;
    const next: Read = {
      f: {
        code,
        entry: (narrow<{ items: CatalogueCountry[] }>(catalogue.data)?.items ?? []).find((c) => c.code === code),
        row,
        proposal,
        laws: narrow<CountryChecklist>(list.data)?.items ?? [],
        company: record && !record.error ? (record.data as unknown as CompanyRecordView) : undefined,
        testers: narrow<{ testers: unknown[] }>(testers.data)?.testers.length ?? 0,
        priced: Boolean(view && (view.inForce || comingCard(view))),
        terms: waiting ? { writtenBy: waiting.writtenBy, mine: Boolean(waiting.mine) } : undefined,
        me,
        named,
      },
      registered: impact.error ? null : (narrow<CountryImpactView>(impact.data)?.registered ?? null),
      pricing: view && zones && !zones.error ? { zones: zones.data as unknown as ZoneSetup, view } : null,
    };
    if (mine !== asked.current) return null;
    setRead(next);
    return next;
  }, [client, code, chosen, companyId, me, named]);

  // Read again when another way is chosen: the company is another one then. The step it opens at is set once, on arriving.
  useEffect(() => {
    let live = true;
    void load().then((r) => {
      if (live && r) setAt((was) => was ?? stepToOpen(countrySteps(r.f, chosen ?? wayOf(r.f.row, r.f.proposal), left), r.f));
    });
    return () => {
      live = false;
    };
  }, [load]);

  // Who can approve a change there, once: said before it is asked in a country where nobody can.
  useEffect(() => {
    if (!client) return undefined;
    let live = true;
    void client.api.staff().then(
      (r) => live && setPeople(r.error ? null : whoCanApprove(staffListOf<StaffRow>(r.data).items, null, code, me)),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [client, code]);

  const run: CountryCtx['run'] = async (key, write, message) => {
    setBusy(key);
    setError(null);
    setDone(null);
    const r = await write();
    // Read again after a refusal too: what stood in the way is often what somebody else did meanwhile.
    await load();
    setBusy(null);
    if (r.error) {
      setError(refusalSentence(r.error as SbgError));
      return false;
    }
    if (message) setDone(message);
    return true;
  };
  const goTo: CountryCtx['goTo'] = (key, said) => {
    setError(null);
    setDone(said ?? null);
    setAt(key);
  };
  const leaveTo: CountryCtx['leaveTo'] = (screen) => {
    // 2027-01-01 — to Network staff because nobody could be the second person here: the steps for a new colleague, with this country in them.
    if (screen === 'staff') openStaffSteps({ start: { countries: [code], roles: ['admin'] } });
    onLeave();
    if (screen && screen !== state.screen) actions.go(screen);
    else void actions.refresh();
  };

  if (!read || !at || !client) {
    return (
      <>
        <header class="cons__head">
          <h1 class="cons__title">{t('tower.oc.titleOf', { country })}</h1>
        </header>
        {error ? <p class="cerr">{error}</p> : <p class="cons__empty">{t('tower.queues.loading')}</p>}
      </>
    );
  }

  const { f } = read;
  const company = f.company?.entity;
  // Its zones and prices have steps of their own: they open here, and leaving them comes back to this country.
  if (pricing && company) {
    return (
      <ZonesAndPricesSteps
        state={state}
        actions={actions}
        entityId={company.entityId}
        onLeave={() => {
          setPricing(false);
          void load();
        }}
      />
    );
  }

  // …and so have a partner's bank account and its payment key.
  if (moneyOpen && company) {
    return (
      <PartnerMoneySteps
        state={state}
        actions={actions}
        entityId={company.entityId}
        onLeave={() => {
          setMoneyOpen(false);
          void load();
        }}
      />
    );
  }

  // …and so has the exchange rate of its money, without which nothing there can be priced.
  if (rating && f.entry) {
    return (
      <CountryRateSteps
        state={state}
        actions={actions}
        currency={f.entry.currency}
        onLeave={() => {
          setRating(false);
          void load();
        }}
      />
    );
  }

  // …and so have its terms of use, where somebody writes them in words of their own.
  if (writing) {
    return (
      <CountryTextSteps
        state={state}
        actions={actions}
        country={code}
        onLeave={() => {
          setWriting(false);
          void load();
        }}
      />
    );
  }

  const way = chosen ?? wayOf(f.row, f.proposal);
  const steps = countrySteps(f, way, left);
  const ctx: CountryCtx = {
    f,
    way,
    setWay: setChosen,
    setCompany: setCompanyId,
    leaveOut: (what) => setLeft((was) => ({ ...was, [what]: true })),
    country,
    people,
    interest: state.interest?.find((r) => r.country === code)?.waiting ?? 0,
    registered: read.registered,
    pricing: read.pricing,
    onCompany: (view) => setRead((was) => (was ? { ...was, f: { ...was.f, company: view } } : was)),
    onPrices: () => setPricing(true),
    onMoney: () => setMoneyOpen(true),
    onRate: () => setRating(true),
    onTerms: () => setWriting(true),
    busy,
    run,
    reload: async () => void (await load()),
    goTo,
    leaveTo,
    api: client.api,
    state,
    actions,
  };
  const draw = () => {
    if (at === 'country') return <CountryPart {...ctx} />;
    if (at === 'signups') return <SignupsPart {...ctx} />;
    if (at === 'rules') return <RulesPart {...ctx} />;
    if (at === 'company') return <CompanyStep key={company?.entityId ?? 'new'} {...ctx} />;
    if (at === 'prices') return <PricesPart {...ctx} />;
    if (at === 'test') return <TestPart {...ctx} />;
    return <OpenPart {...ctx} />;
  };

  return (
    <GuidedSteps title={t('tower.oc.titleOf', { country })} steps={steps.map((s) => ({ ...s, open: true, name: t(NAMES[s.key]) }))} at={at} onAt={(key) => goTo(key)} onLeave={() => leaveTo()} lookup={LOOKS[at] ? <Lookup of={LOOKS[at]!} /> : undefined}>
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

const Done = ({ children }: { children: string }) => (
  <p class="twr-done">
    <Icon name="check" size={16} />
    {children}
  </p>
);

const WAY_WORDS: Record<CountryWay, { name: MessageKey; is: MessageKey; needs: MessageKey }> = {
  match: { name: 'tower.oc.way.match', is: 'tower.oc.way.match.is', needs: 'tower.oc.way.match.needs' },
  partner: { name: 'tower.oc.way.partner', is: 'tower.oc.way.partner.is', needs: 'tower.oc.way.partner.needs' },
  own: { name: 'tower.oc.way.own', is: 'tower.oc.way.own.is', needs: 'tower.oc.way.own.needs' },
};

/** The first step: what is known of the country, and how we work there. */
function CountryPart({ f, way, setWay, country, people, interest, goTo, leaveTo, onRate }: CountryCtx) {
  const t = useT();
  const { entry, row } = f;
  const language = entry?.languages[0] ? languageNameOf(entry.languages[0]) : '';
  return (
    <>
      <dl class="cons__facts">
        <Fact k={t('tower.presence.col.standing')}>{t(LEVEL_LABEL[row.level])}{row.testersOnly ? ` · ${t('tower.presence.testingTag', { n: row.testers ?? 0 })}` : ''}</Fact>
        {entry ? <Fact k={t('tower.oc.f.money')}>{t(entry.priceable ? 'tower.oc.f.moneyYes' : 'tower.oc.f.moneyNo', { currency: entry.currency })}</Fact> : null}
        {language ? <Fact k={t('tower.oc.f.language')}>{t(entry?.spoken === false ? 'tower.oc.f.languageNo' : 'tower.oc.f.languageYes', { language })}</Fact> : null}
        <Fact k={t('tower.oc.f.asking')}>{t('tower.oc.f.askingN', { n: interest })}</Fact>
        {people ? <Fact k={t('tower.oc.f.approve')}>{people.length ? people.slice(0, 6).join(', ') : t('tower.oc.f.approveNone')}</Fact> : null}
      </dl>
      {people && !people.length ? <NotYet said={t('tower.oc.nobody', { country })} go={t('tower.sf.add')} onGo={() => leaveTo('staff')} /> : null}
      {entry && !entry.priceable ? <NotYet said={t('tower.oc.noRate', { currency: entry.currency })} go={t('tower.nav.fxrates')} onGo={onRate} /> : null}

      <p>{t('tower.oc.way', { country })}</p>
      <div class="twr-choices" role="radiogroup" aria-label={t('tower.oc.way', { country })}>
        {COUNTRY_WAYS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={way === k} class={`twr-choice${way === k ? ' twr-choice--on' : ''}`} onClick={() => setWay(k)}>
            <span class="twr-choice__t">
              {way === k ? <Icon name="check" size={18} /> : null}
              {t(WAY_WORDS[k].name)}
            </span>
            <span>{t(WAY_WORDS[k].is)}</span>
            <span class="chint">{t(WAY_WORDS[k].needs)}</span>
          </button>
        ))}
      </div>
      {way === 'own' && entry?.spoken === false ? <p class="cerr">{t('tower.oc.noWords', { country })}</p> : null}
      <p class="chint">{t('tower.oc.way.later')}</p>
      {way ? <OnFoot onNext={() => goTo(row.capabilities.signUp || row.openedAt ? 'rules' : 'signups')} primary /> : null}
    </>
  );
}

/** Door 1: people make their accounts ahead of the day. Not needed, and not possible any more once goods could move there. */
function SignupsPart(p: CountryCtx) {
  const { f, country, interest, goTo, leaveOut } = p;
  const t = useT();
  if (f.row.capabilities.signUp || (f.row.openedAt && !f.proposal)) {
    return (
      <>
        {f.row.capabilities.signUp ? <Done>{t('tower.oc.su.done', { country, n: signedUp(p.registered) })}</Done> : <p>{t('tower.oc.su.over', { country })}</p>}
        <OnFoot onBack={() => goTo('country')} onNext={() => goTo('rules')} primary />
      </>
    );
  }
  return (
    <>
      <p>{t('tower.oc.su.lede', { country })}</p>
      <p class="chint">{t('tower.oc.su.optional')}</p>
      <DoorPart
        {...p}
        door="signups"
        ask={t('tower.zp.start.ask')}
        said={{
          what: t('tower.oc.su.b.what', { country }),
          who: t('tower.oc.su.b.who', { country }),
          told: t('tower.oc.su.b.told', { n: interest }),
          undo: t('tower.oc.su.b.undo'),
        }}
      />
      <OnFoot
        onBack={() => goTo('country')}
        next={f.proposal ? undefined : t('tower.oc.su.skip')}
        onNext={() => {
          if (!f.proposal) leaveOut('signups');
          goTo('rules');
        }}
      />
    </>
  );
}

/** What its law says: answered by one of us, confirmed by another, on the same tick list as on Where we operate. */
function RulesPart({ f, way, country, reload, goTo, state, actions }: CountryCtx) {
  const t = useT();
  const items = lawsFor(way);
  const force = items.every((item) => f.laws.find((l) => l.item === item)?.current);
  return (
    <>
      {force ? <Done>{t('tower.oc.ru.done', { country })}</Done> : <p>{t(items.length > 1 ? 'tower.oc.ru.both' : 'tower.oc.ru.one', { country })}</p>}
      <p class="chint">{t('tower.oc.ru.how')}</p>
      <CountryTickList row={f.row} state={state} actions={actions} only={items} onChanged={() => void reload()} />
      <OnFoot onBack={() => goTo('signups')} onNext={() => goTo(way === 'match' ? 'test' : 'company')} primary={force} />
    </>
  );
}

/** Its zones and its price card, in the steps they have of their own, and what a hub is paid there. */
function PricesPart({ f, way, pricing, onPrices, onMoney, goTo, state, actions, api }: CountryCtx) {
  const t = useT();
  const foot = <OnFoot onBack={() => goTo('company')} onNext={() => goTo('test')} primary={way !== 'own' || f.priced} />;
  if (way !== 'own') {
    return (
      <>
        <p>{t(way === 'partner' ? 'tower.oc.pr.partner' : 'tower.oc.pr.match')}</p>
        {way === 'partner' && f.company ? <PartnerMoneyPanel entityId={f.company.entity.entityId} api={api} onGo={onMoney} /> : null}
        {foot}
      </>
    );
  }
  const company = f.company;
  if (!company || !pricing) {
    return (
      <>
        <NotYet said={t('tower.oc.pr.first')} go={t('tower.oc.company')} onGo={() => goTo('company')} />
        {foot}
      </>
    );
  }
  const hub = openWarnings(company.readiness).find((w) => w.key === 'warn:hub_list_figures');
  return (
    <>
      <p>{t('tower.oc.pr.lede')}</p>
      <ZonesAndPricesPanel zones={pricing.zones} view={pricing.view} me={state.who?.name} onGo={onPrices} />
      {hub ? <NotYet said={readinessLine(hub, t)} go={t('tower.nav.rates')} onGo={() => void actions.enterCompany(company.entity.entityId, 'rates')} /> : null}
      {foot}
    </>
  );
}

/** What the switch-on of a company changes besides the country, said with it. */
function useCompanyWords({ f, way }: CountryCtx) {
  const t = useT();
  const name = f.company?.entity.status === 'draft' ? f.company.entity.name : null;
  return {
    does: name ? ` ${t(way === 'own' ? 'tower.oc.b.ownOn' : 'tower.oc.b.partnerOn', { company: name })}` : '',
    stays: name ? ` ${t('tower.oc.b.stays', { company: name })}` : '',
    terms: f.terms ? ` ${t('tower.oc.b.terms')}` : '',
  };
}

/** Door 2: the real apps, for the numbers on the test list alone. */
function TestPart(p: CountryCtx) {
  const { f, way, country, reload, goTo, leaveOut, state, actions } = p;
  const t = useT();
  const words = useCompanyWords(p);
  const back = () => goTo(way === 'own' ? 'prices' : way === 'partner' ? 'company' : 'rules');
  if (openToAll(f.row) && !f.proposal) {
    return (
      <>
        <p>{t('tower.oc.te.public', { country })}</p>
        <OnFoot onBack={back} onNext={() => goTo('open')} primary />
      </>
    );
  }
  const arrived = Boolean(f.row.testersOnly && way && f.row.level === WAY_LEVEL[way]);
  return (
    <>
      {arrived ? (
        <>
          <Done>{t('tower.oc.te.done', { country, n: f.testers })}</Done>
          <p>{t('tower.oc.te.try')}</p>
        </>
      ) : (
        <p>{t('tower.oc.te.lede', { country })}</p>
      )}
      <div id="oc-testers">
        <Testers jurisdiction={f.code} state={state} actions={actions} onChanged={() => void reload()} />
      </div>
      {arrived ? null : (
        <DoorPart
          {...p}
          door="test"
          ask={t('tower.zp.start.ask')}
          said={{
            what: `${t('tower.oc.te.b.what', { country, n: f.testers })}${words.does}`,
            who: t('tower.oc.te.b.who', { n: f.testers }),
            told: `${t('tower.oc.te.b.told')}${words.terms}`,
            undo: `${t('tower.oc.te.b.undo')}${words.stays}`,
          }}
        />
      )}
      <OnFoot
        onBack={back}
        primary={arrived}
        next={arrived ? t('tower.oc.open') : f.proposal ? undefined : t('tower.oc.te.skip')}
        onNext={() => {
          if (!arrived && !f.proposal) leaveOut('test');
          goTo('open');
        }}
      />
    </>
  );
}

/** Door 3: everybody. What is still thin is said once more, and does not stop it: the server says what does. */
function OpenPart(p: CountryCtx) {
  const { f, way, country, interest, registered, goTo, leaveTo } = p;
  const t = useT();
  const words = useCompanyWords(p);
  const n = signedUp(registered);
  // Before the opening and after it: a country can be opened without a price of its own, and is still without one then.
  const noPrices = way === 'own' && f.company && !f.priced ? <NotYet said={t('tower.oc.op.noPrices')} go={t('tower.oc.prices')} onGo={() => goTo('prices')} /> : null;
  if (openToAll(f.row) && (!way || f.row.level === WAY_LEVEL[way])) {
    return (
      <>
        <Done>{t('tower.oc.op.done', { country })}</Done>
        {noPrices}
        {way === 'match' ? <p>{t('tower.oc.way.later')}</p> : null}
        <OnFoot onBack={() => goTo('country')} onNext={() => leaveTo()} primary next={t('tower.nav.presence')} />
      </>
    );
  }
  const already = openToAll(f.row);
  return (
    <>
      <p>{t(already ? 'tower.oc.op.ledeCompany' : 'tower.oc.op.lede', { country, company: f.company?.entity.name ?? '' })}</p>
      {n && registered ? <p>{t('tower.presence.impact.registered', { ...registered })}</p> : null}
      {!already && !f.row.testersOnly ? <NotYet said={t('tower.oc.op.untested', { country })} go={t('tower.oc.test')} onGo={() => goTo('test')} /> : null}
      {noPrices}
      <DoorPart
        {...p}
        door="open"
        ask={t('tower.zp.start.ask')}
        said={{
          what: `${t(already ? 'tower.oc.op.b.whatOn' : 'tower.oc.op.b.what', { country })}${words.does}`,
          who: t('tower.oc.op.b.who', { country, n }),
          told: `${t(already ? 'tower.oc.op.b.toldOn' : 'tower.oc.op.b.told', { country, n: interest })}${words.terms}`,
          undo: `${t('tower.oc.op.b.undo')}${words.stays}`,
        }}
      />
      <OnFoot onBack={() => goTo('test')} />
    </>
  );
}
