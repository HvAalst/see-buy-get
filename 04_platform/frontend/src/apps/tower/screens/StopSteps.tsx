import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { useT, type MessageKey } from '../../../shared/i18n';
import { Icon, refusalSentence } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag } from '../../../shared/ui/ctag';
import { kindWords } from '../cases';
import { ConsolePick } from '../ConsolePick';
import { BeforeItHappens, Choice, GuidedSteps, Lookup, type LookupKey } from '../GuidedSteps';
import { SCREEN_META } from '../nav';
import { countryNameOf } from '../presence';
import { stampDay, stampDayUtc } from '../stamp';
import {
  aboardLine,
  CAUSES,
  doubtsIn,
  emptyStop,
  HEARD,
  keepStop,
  KIND_WORDS,
  kindOf,
  mayLeave,
  openBefore,
  OTHER_WAYS,
  readStop,
  SOURCES,
  standsKey,
  stepToOpen,
  stopSteps,
  toSend,
  wantsIn,
  WAY_SCREEN,
  WORDS_MOST,
  type OtherWay,
  type StopAsk,
  type StopDraft,
  type StopFound,
  type StopPart,
  type StopPerson,
  type StopRow,
  type StopStep,
  type StopSubject,
  type Want,
} from '../stopSteps';
import type { TowerActions, TowerState } from '../useTowerApp';
import { Fact, NotYet, OnFoot } from './countryStepCtx';
import { CallThem, Found, LookDays, StopActs, StopFacts } from './StopDetail';

/**
 * 2027-01-01 — STOPPING A SHOP, A HUB, A DRIVER OR A FLEET, STEP BY STEP, in place of one text box under each of them: who it is, found by name,
 * badge or number; what it is about and where we know it from, with what is often right instead; whether they were heard, with the button that
 * calls them; what stands there now and what becomes of it; the words they read, looked through before they go; and the day we look again. The
 * rules are in stopSteps.ts.
 */
const NAMES: Record<StopStep, MessageKey> = { who: 'tower.st.who', what: 'tower.st.what', heard: 'tower.st.heard', there: 'tower.st.there', words: 'tower.st.words', after: 'tower.st.after' };
const LOOKS: Partial<Record<StopStep, LookupKey>> = { what: 'stopRight', heard: 'heardFirst', words: 'stopWords' };
const ORDER: readonly StopStep[] = ['who', 'what', 'heard', 'there', 'words', 'after'];

type Steps = Extract<StopAsk, { steps: unknown }>;

interface Ctx {
  s: StopSubject;
  d: StopDraft;
  me: string;
  set: (over: Partial<StopDraft>) => void;
  goTo: (step: StopStep) => void;
}

export function StopSteps({ state, actions, ask, onLeave, onShow, onHub }: { state: TowerState; actions: TowerActions; ask: Steps; onLeave: () => void; onShow: (who: string) => void; onHub: (mdpId: string) => void }) {
  const t = useT();
  const client = actions.client();
  const me = state.who?.name ?? '';
  const [who, setWho] = useState<string | undefined>(ask.steps.who);
  const [s, setSubject] = useState<StopSubject | null>(null);
  const [at, setAt] = useState<StopStep | null>(null);
  const [row, setRow] = useState<StopRow | null>(null);
  const [, redraw] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const opened = useRef<StopStep>('who');

  const read = async (of: string): Promise<StopSubject | null> => {
    if (!client) return null;
    const r = (await client.api.whoToStop(of)) as unknown as Result<StopSubject>;
    if (r.error) {
      setError(refusalSentence(r.error));
      return null;
    }
    setSubject(r.data as StopSubject);
    return r.data as StopSubject;
  };
  useEffect(() => {
    if (!who || !client) return;
    let live = true;
    setSubject(null);
    void read(who).then((found) => {
      if (!live || !found) return;
      // Opened from a case: that is where we know it from, unless something was written already.
      if (!readStop(me, who)) keepStop(me, who, emptyStop(ask.steps.caseId ? { source: 'case', caseId: ask.steps.caseId } : {}));
      opened.current = stepToOpen(found, readStop(me, who)!, me);
      redraw((x) => x + 1);
    });
    return () => {
      live = false;
    };
  }, [who, Boolean(client)]);

  const d = (who && readStop(me, who)) || emptyStop();
  const set = (over: Partial<StopDraft>) => {
    if (!who) return;
    keepStop(me, who, { ...(readStop(me, who) ?? emptyStop()), ...over });
    redraw((x) => x + 1);
  };
  const step: StopStep = row ? 'after' : s ? (at ?? opened.current) : 'who';
  const goTo = (to: StopStep) => {
    setError(null);
    setAt(to);
  };
  const choose = (next: string | undefined) => {
    setError(null);
    setSubject(null);
    setAt(null);
    setWho(next);
  };
  const send = async () => {
    if (!client || !s) return;
    setBusy(true);
    setError(null);
    const r = (await client.api.stopThem(s.who, toSend(d, s, me || undefined))) as unknown as Result<StopRow>;
    setBusy(false);
    if (r.error) {
      setError(refusalSentence(r.error));
      // What stood in the way is often what somebody else did meanwhile: what stands there is read again.
      return void read(s.who);
    }
    keepStop(me, s.who, null);
    setRow(r.data as StopRow);
    setDone(t('tower.st.stoppedDone', { name: s.name }));
    void actions.refresh();
  };

  const made = Boolean(row);
  const list = stopSteps(s, d, me, made);
  const ctx: Ctx | null = s ? { s, d, me, set, goTo } : null;
  return (
    <GuidedSteps
      title={s ? t('tower.st.titleOf', { name: s.name }) : t('tower.st.title')}
      // Once they are stopped the steps before are done with: what was decided is changed on the stop, and not in them.
      steps={list.map((x) => ({ ...x, name: t(NAMES[x.key]), open: made ? x.key === 'after' : x.key === 'who' || (Boolean(s) && !s!.cannot && !s!.stopped && x.key !== 'after') }))}
      at={step}
      onAt={goTo}
      onLeave={onLeave}
      lookup={LOOKS[step] ? <Lookup of={LOOKS[step]!} /> : undefined}
    >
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
      {row ? (
        <>
          <p>{t('tower.st.after.lede', { day: stampDayUtc(row.lookAgainBy) })}</p>
          <StopFacts row={row} catalogue={state.catalogue} actions={actions} />
          <StopActs
            row={row}
            actions={actions}
            me={me}
            justMade
            onRow={(next, said) => {
              setRow(next);
              setDone(said);
            }}
          />
          <div>
            <button type="button" class="cbtn cbtn--primary" onClick={onLeave}>
              {t('common.done')}
            </button>
          </div>
        </>
      ) : step === 'who' || !ctx ? (
        <WhoPart state={state} actions={actions} people={ask.steps.people ?? []} s={s} waiting={Boolean(who) && !s && !error} onPick={choose} onShow={onShow} onNext={() => goTo('what')} />
      ) : step === 'what' ? (
        <WhatPart {...ctx} actions={actions} onHub={onHub} onOther={() => choose(undefined)} />
      ) : step === 'heard' ? (
        <HeardPart {...ctx} actions={actions} />
      ) : step === 'there' ? (
        <TherePart {...ctx} />
      ) : (
        <WordsPart {...ctx} busy={busy} onSend={() => void send()} />
      )}
    </GuidedSteps>
  );
}

/* ------------------------------------------------------------------------------------------ what stands out -- */

/** What was found in one part: put right, or looked at and ticked. */
function Check({ part, s, d, me, set }: Ctx & { part: StopPart }) {
  return <Found name={part} found={doubtsIn(part, d, s, me)} looked={d.looked[part]} onLooked={(key) => set({ looked: { ...d.looked, [part]: key } })} />;
}

const WANTS: Record<Want, MessageKey | null> = {
  cause: 'tower.st.wants.cause',
  source: 'tower.st.wants.source',
  sourceWords: 'tower.st.wants.sourceWords',
  heard: 'tower.st.wants.heard',
  heardWords: 'tower.st.wants.heardWords',
  notYetWords: 'tower.st.wants.notYetWords',
  when: 'tower.st.wants.when',
  read: null,
  reason: 'tower.st.wants.reason',
};

/** What is still wanted here, and the way on. */
function Foot({ part, onNext, ...c }: Ctx & { part: StopPart; onNext?: () => void }) {
  const t = useT();
  const want = wantsIn(part, c.d, c.s);
  const said = want ? WANTS[want] : mayLeave(part, c.d, c.s, c.me) ? null : 'tower.st.wants.looked';
  const at = ORDER.indexOf(part);
  return (
    <>
      {said ? <p class="chint">{t(said)}</p> : null}
      <OnFoot
        onBack={() => c.goTo(ORDER[at - 1])}
        onNext={
          onNext ??
          (() => {
            if (part === 'there') c.set({ read: standsKey(c.s) });
            c.goTo(ORDER[at + 1]);
          })
        }
        primary
        disabled={!mayLeave(part, c.d, c.s, c.me)}
      />
    </>
  );
}

/* ----------------------------------------------------------------------------------------------- 1. who it is -- */

function WhoPart({ state, actions, people, s, waiting, onPick, onShow, onNext }: { state: TowerState; actions: TowerActions; people: StopPerson[]; s: StopSubject | null; waiting: boolean; onPick: (who: string | undefined) => void; onShow: (who: string) => void; onNext: () => void }) {
  const t = useT();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<StopFound[] | null>(null);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);
  const look = async () => {
    const typed = q.trim();
    const client = actions.client();
    if (typed.length < 3 || !client) return;
    const mine = ++turn.current;
    setLooking(true);
    setError(null);
    const r = (await client.api.findToStop(typed)) as unknown as Result<{ items: StopFound[] }>;
    if (mine !== turn.current) return;
    setLooking(false);
    if (r.error) return setError(refusalSentence(r.error));
    setFound(r.data?.items ?? []);
  };
  const line = (x: StopFound) => [t(KIND_WORDS[x.kind]), x.line, x.country ? countryNameOf(x.country, state.catalogue) : ''].filter(Boolean).join(' · ');
  if (waiting) return <p class="cons__empty">{t('tower.imports.loading')}</p>;
  if (s) {
    return (
      <>
        <dl class="cons__facts">
          <Fact k={t('tower.col.name')}>{s.name}</Fact>
          <Fact k={t('tower.st.f.more')}>{line(s)}</Fact>
          <Fact k={t('tower.st.f.before')}>
            {s.before.length
              ? s.before.slice(0, 3).map((b) => (
                  <div key={b.at} dir="auto">
                    {t('tower.st.beforeLine', { day: stampDay(b.at), words: b.reason })}
                  </div>
                ))
              : t('tower.st.beforeNone')}
          </Fact>
        </dl>
        {s.cannot ? <p>{t(`tower.st.cannot.${s.cannot}`)}</p> : null}
        {s.stopped ? <NotYet said={t('tower.st.already', { name: s.name })} go={t('tower.st.see')} onGo={() => onShow(s.who)} /> : null}
        <div>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => onPick(undefined)}>
            <Icon name="search" size={14} />
            {t('tower.st.other')}
          </button>
        </div>
        <OnFoot onNext={onNext} primary disabled={Boolean(s.cannot) || s.stopped} />
      </>
    );
  }
  return (
    <>
      <p>{t('tower.st.who.lede')}</p>
      {/* Opened from a case: the people it is about, one tap each. Anybody else is looked up under them. */}
      {people.length && !found ? (
        <>
          <p class="cfield__label">{t('tower.st.fromCase')}</p>
          <ul class="twr-oc__list" aria-label={t('tower.st.fromCase')}>
            {people.map((x) => (
              <li key={x.who}>
                <button type="button" class="twr-oc__line" data-who={x.who} onClick={() => onPick(x.who)}>
                  <span>
                    {x.name}
                    <span class="chint">{t(KIND_WORDS[kindOf(x.who)])}</span>
                  </span>
                  <Icon name="chevronRight" size={16} class="twr-oc__go" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <label class="cfield">
        <span class="cfield__label">{t('tower.st.find')}</span>
        <input
          id="st-find"
          class="cinput"
          dir="auto"
          autoComplete="off"
          maxLength={80}
          value={q}
          aria-busy={looking}
          onInput={(e) => {
            setQ(e.currentTarget.value);
            setFound(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void look();
          }}
        />
        <span class="chint">{t('tower.st.find.hint')}</span>
      </label>
      <div>
        <button type="button" class="cbtn cbtn--primary" disabled={looking || q.trim().length < 3} onClick={() => void look()}>
          <Icon name="search" size={16} />
          {t('tower.st.find.go')}
        </button>
      </div>
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      {found && !found.length ? <p role="status">{t('tower.st.find.none')}</p> : null}
      {found?.length ? (
        <ul class="twr-oc__list" aria-label={t('tower.st.find')}>
          {found.map((x) => (
            <li key={x.who}>
              <button type="button" class="twr-oc__line" data-who={x.who} onClick={() => onPick(x.who)}>
                <span>
                  {x.name} {x.stopped ? <span class={ctag('warn')}>{t('tower.st.is.runs')}</span> : null}
                  <span class="chint">{line(x)}</span>
                </span>
                <Icon name="chevronRight" size={16} class="twr-oc__go" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

/* --------------------------------------------------------------------- 2. what it is about, and how we know -- */

function WhatPart({ actions, onHub, onOther, ...c }: Ctx & { actions: TowerActions; onHub: (mdpId: string) => void; onOther: () => void }) {
  const { s, d, set } = c;
  const t = useT();
  const go = (way: OtherWay): { said: string; go: () => void } | null => {
    if (way === 'down') return { said: t('tower.st.way.down.go'), go: () => onHub(s.who.slice(s.who.indexOf('~') + 1)) };
    if (way === 'one') return { said: t('tower.st.way.one.go'), go: onOther };
    const screen = WAY_SCREEN[way];
    return screen ? { said: t(SCREEN_META[screen].labelKey), go: () => actions.go(screen) } : null;
  };
  return (
    <>
      <section class="twr-before twr-before--wide">
        <p class="twr-clear__t">{t('tower.st.ways')}</p>
        <ul class="twr-found">
          {OTHER_WAYS[s.kind].map((way) => {
            const there = go(way);
            return (
              <li key={way} data-way={way}>
                <Icon name="info" size={16} />
                <div>
                  <p>{t(`tower.st.way.${way}`)}</p>
                  {there ? (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={there.go}>
                      {there.said}
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <p class="cfield__label" id="st-cause">
        {t('tower.st.f.cause')}
      </p>
      <div class="twr-choices" role="radiogroup" aria-labelledby="st-cause">
        {CAUSES.map((x) => (
          <Choice key={x} on={d.cause === x} name={t(`tower.st.cause.${x}`)} is={t(`tower.st.cause.${x}.is`)} onPick={() => set({ cause: x })} />
        ))}
      </div>
      <p class="cfield__label" id="st-source">
        {t('tower.st.f.source')}
      </p>
      <div class="twr-choices" role="radiogroup" aria-labelledby="st-source">
        {SOURCES.map((x) => (
          <Choice key={x} on={d.source === x} name={t(`tower.st.source.${x}`)} is={t(`tower.st.source.${x}.is`)} onPick={() => set({ source: x })} />
        ))}
      </div>
      {d.source === 'case' && (s.cases.length || d.caseId) ? (
        <ConsolePick
          label={t('tower.st.cases')}
          value={d.caseId ?? ''}
          onChange={(x) => set({ caseId: x || undefined })}
          options={[
            { value: '', label: t('tower.st.cases.other') },
            // Opened from a case that is about a load or a parcel of theirs, and not about them: it is no less where we know it from.
            ...(d.caseId && !s.cases.some((x) => x.caseId === d.caseId) ? [{ value: d.caseId, label: d.caseId }] : []),
            ...s.cases.map((x) => ({ value: x.caseId, label: `${stampDay(x.openedAt)} · ${kindWords(x.kind, t)}` })), // the day first: a phone cuts the end, and two cases can be of one kind
          ]}
        />
      ) : null}
      {d.source ? (
        <label class="cfield">
          <span class="cfield__label">{t(d.source === 'case' && d.caseId ? 'tower.st.sw.more' : (`tower.st.sw.${d.source}` as const))}</span>
          <input id="st-source-words" class="cinput" dir="auto" maxLength={WORDS_MOST} value={d.sourceWords} onInput={(x) => set({ sourceWords: x.currentTarget.value })} />
          <span class="chint">{t('tower.st.sw.hint')}</span>
        </label>
      ) : null}
      <Check part="what" {...c} />
      <Foot part="what" {...c} />
    </>
  );
}

/* ------------------------------------------------------------------------------ 3. whether they were heard -- */

function HeardPart({ actions, ...c }: Ctx & { actions: TowerActions }) {
  const { s, d, set } = c;
  const t = useT();
  return (
    <>
      <p>{t('tower.st.heard.lede')}</p>
      <CallThem who={s.who} kind={s.kind} callWho={s.callWho} held={s.callHeld} actions={actions} />
      <p class="cfield__label" id="st-heard">
        {t('tower.st.heard.q')}
      </p>
      <div class="twr-choices" role="radiogroup" aria-labelledby="st-heard">
        {HEARD.map((x) => (
          <Choice key={x} on={d.heard === x} name={t(`tower.st.heard.${x}`)} is={t(`tower.st.heard.${x}.is`)} onPick={() => set({ heard: x })} />
        ))}
      </div>
      {d.heard === 'spoke' || d.heard === 'notYet' ? (
        <label class="cfield">
          <span class="cfield__label">{t(`tower.st.hw.${d.heard}`)}</span>
          <textarea id="st-heard-words" class="cinput" dir="auto" rows={3} maxLength={WORDS_MOST} value={d.heardWords} onInput={(x) => set({ heardWords: x.currentTarget.value })} />
          <span class="chint">{t('tower.st.hw.hint')}</span>
        </label>
      ) : null}
      <Check part="heard" {...c} />
      <Foot part="heard" {...c} />
    </>
  );
}

/* --------------------------------------------------------------------- 4. what stands there, and what becomes of it -- */

/** What is there, and what becomes of it. Nothing there: that is said too, as "we did not look" would be another thing. */
function Stands({ k, n, said }: { k: string; n: number; said: string }) {
  const t = useT();
  return <Fact k={k}>{n ? said : t('tower.st.t.none')}</Fact>;
}

function TherePart(c: Ctx) {
  const { s, d, set } = c;
  const t = useT();
  const { shop, hub, driver, fleet } = s;
  return (
    <>
      <p>{t('tower.st.there.lede')}</p>
      {/* Opened from a row, the first step is passed by: that they were stopped before is said here as well. */}
      {s.before.length ? (
        <p dir="auto">
          {`${t('tower.st.f.before')}: `}
          {t('tower.st.beforeLine', { day: stampDay(s.before[0].at), words: s.before[0].reason })}
        </p>
      ) : null}
      <dl class="cons__facts">
        {shop ? (
          <>
            <Stands k={t('tower.st.t.shelf')} n={shop.shelf} said={t('tower.st.t.shelf.is', { n: shop.shelf })} />
            <Stands k={t('tower.st.t.coming')} n={shop.coming} said={t('tower.st.t.coming.is', { n: shop.coming })} />
            <Stands k={t('tower.st.t.booked')} n={shop.booked} said={t('tower.st.t.booked.is', { n: shop.booked })} />
          </>
        ) : null}
        {hub ? (
          <>
            <Stands k={t('tower.st.t.floor')} n={hub.floor} said={t('tower.st.t.floor.is', { n: hub.floor })} />
            <Stands k={t('tower.st.t.coming')} n={hub.coming} said={t('tower.st.t.taken.is', { n: hub.coming })} />
            <Stands k={t('tower.st.t.offered')} n={hub.offered} said={t('tower.st.t.offered.is', { n: hub.offered })} />
          </>
        ) : null}
        {driver ? (
          <>
            <Fact k={t('tower.st.t.shift')}>{driver.onShift ? (driver.plate ? t('tower.st.t.shift.on', { plate: driver.plate }) : t('tower.st.t.shift.onPlain')) : t('tower.st.t.shift.off')}</Fact>
            <Fact k={t('tower.st.f.aboard')}>{driver.aboard.length ? driver.aboard.map((a) => <div key={`${a.what}:${a.code}:${a.to ?? ''}`}>{aboardLine(a, t)}</div>) : t('tower.st.t.none')}</Fact>
            <Stands k={t('tower.st.t.toFetch')} n={driver.toFetch} said={t('tower.st.t.toFetch.is', { n: driver.toFetch })} />
            {driver.fleet ? <Stands k={t('tower.st.t.office')} n={driver.officeLoads} said={t('tower.st.t.office.is', { n: driver.officeLoads, fleet: driver.fleet })} /> : null}
          </>
        ) : null}
        {fleet ? (
          <>
            <Fact k={t('tower.st.t.drivers')}>{t('tower.st.t.drivers.is', { n: fleet.drivers, on: fleet.onShift })}</Fact>
            <Fact k={t('tower.st.t.carried')}>
              {fleet.parcels ? <div>{t('tower.st.loose', { n: fleet.parcels })}</div> : null}
              {fleet.loads + fleet.bags || !fleet.parcels ? <div>{fleet.loads + fleet.bags ? t('tower.st.t.carried.is', { loads: fleet.loads, bags: fleet.bags }) : t('tower.st.t.none')}</div> : null}
            </Fact>
          </>
        ) : null}
      </dl>
      {driver?.aboard.length ? (
        <>
          <p class="cfield__label" id="st-when">
            {t('tower.st.when')}
          </p>
          <div class="twr-choices" role="radiogroup" aria-labelledby="st-when">
            {(['empty', 'now'] as const).map((x) => (
              <Choice key={x} on={d.when === x} name={t(`tower.st.when.${x}`)} is={t(`tower.st.when.${x}.is`)} onPick={() => set({ when: x })} />
            ))}
          </div>
        </>
      ) : null}
      <Check part="there" {...c} />
      <Foot part="there" {...c} />
    </>
  );
}

/* -------------------------------------------------------------------------------------- 5. what they read -- */

function WordsPart({ busy, onSend, ...c }: Ctx & { busy: boolean; onSend: () => void }) {
  const { s, d, me, set, goTo } = c;
  const t = useT();
  const open = openBefore(d, s, me);
  const first = open ? <NotYet said={t('tower.sf.first', { step: t(NAMES[open]) })} go={t(NAMES[open])} onGo={() => goTo(open)} /> : null;
  const ready = !wantsIn('words', d, s) && mayLeave('words', d, s, me) && !open;
  const brings = Boolean(s.driver?.aboard.length) && d.when !== 'now';
  const office = s.kind === 'driver' && s.callWho === 'office';
  const want = wantsIn('words', d, s);
  const told: ComponentChildren = office ? t('tower.st.b.toldOffice', { name: s.name, fleet: s.driver?.fleet ?? '' }) : t('tower.st.b.told', { name: s.name });
  return (
    <>
      <label class="cfield">
        <span class="cfield__label">{t('tower.st.reason')}</span>
        <textarea id="st-reason" class="cinput" dir="auto" rows={4} maxLength={WORDS_MOST} value={d.reason} onInput={(x) => set({ reason: x.currentTarget.value })} />
        <span class="chint">{t('tower.st.reason.hint')}</span>
      </label>
      <Check part="words" {...c} />
      <LookDays days={d.days} onDays={(days) => set({ days })} />
      {want ? <p class="chint">{t(WANTS[want]!)}</p> : mayLeave('words', d, s, me) ? null : <p class="chint">{t('tower.st.wants.looked')}</p>}
      {first}
      {ready ? (
        <BeforeItHappens
          said={{
            what: t(s.kind === 'driver' ? (brings ? 'tower.st.b.what.brings' : 'tower.st.b.what.driver') : (`tower.st.b.what.${s.kind}` as const), { name: s.name }),
            who: s.fleet ? t('tower.st.b.who.fleet', { n: s.fleet.drivers }) : t(s.kind === 'driver' ? 'tower.st.b.who.driver' : 'tower.st.b.who.place'),
            when: `${t('tower.zp.now')}.`,
            told,
            undo: t('tower.st.b.undo'),
          }}
        >
          <button type="button" class="cbtn cbtn--danger" disabled={busy} onClick={onSend}>
            {t(`tower.st.do.${s.kind}`)}
          </button>
        </BeforeItHappens>
      ) : null}
      <OnFoot onBack={() => goTo('there')} />
    </>
  );
}
