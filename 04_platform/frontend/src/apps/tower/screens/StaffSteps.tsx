import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Result, SbgError } from '../../../lib/sbg';
import { useT, type MessageKey } from '../../../shared/i18n';
import { ErrorNote, Icon, refusalSentence } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag } from '../../../shared/ui/ctag';
import { myStaffAccount, sendStaffLink, type StaffInvited, type StaffRow } from '../api';
import { BeforeItHappens, GuidedSteps, Lookup, type LookupKey } from '../GuidedSteps';
import { SCREEN_META } from '../nav';
import { countryNameOf, type CatalogueCountry } from '../presence';
import { linkWords, staffListOf } from '../staff';
import { countriesWords, EVERY_COUNTRY } from '../staffCountries';
import { ROLE_WORDS, rolesOf, rolesWords, STAFF_ROLES, type StaffRole } from '../staffRoles';
import {
  allDoubts,
  cameIn,
  doubtKey,
  doubtsIn,
  draftOf,
  emptyDraft,
  firstOpen,
  holdersOf,
  isLonely,
  keepNewcomer,
  lessonsFor,
  linkDead,
  newcomerOf,
  NEW,
  pagesOf,
  partReady,
  reaches,
  readNewcomer,
  secondsFor,
  staffSteps,
  staffStepToOpen,
  stillToPass,
  stopIn,
  type Doubt,
  type Newcomer,
  type NewcomerDraft,
  type Part,
  type StaffAsk,
  type StaffLists,
  type StaffStep,
} from '../staffSteps';
import { stamp, stampDay } from '../stamp';
import { cellSaid, EVERY, type BoardCell, type BoardView } from '../training';
import type { Screen, TowerActions } from '../useTowerApp';
import { Fact, NotYet, OnFoot, WhyNot } from './countryStepCtx';
import { CountryPicker } from './NetworkScreen';
import { Done, someOf } from './PartnerMoneyAccount';

/**
 * 2027-01-01 — A NEW COLLEAGUE, STEP BY STEP. Six steps that do the work, in place of a form with two fields, five ticks and a list of
 * countries: who it is and how we know them; what they will do, with the pages that opens; where; a second person, who reads all of it and holds
 * the address against somebody who knows; they come in, with six digits a colleague tells them; and what they learn first. The rules are in
 * staffSteps.ts.
 */
const NAMES: Record<StaffStep, MessageKey> = { who: 'tower.sf.who', roles: 'tower.sf.roles', where: 'tower.sf.where', second: 'tower.sf.second', come: 'tower.sf.come', learn: 'tower.sf.learn' };
const LOOKS: Partial<Record<StaffStep, LookupKey>> = { who: 'oneEach', roles: 'roles', where: 'places', second: 'secondStaff', come: 'joinCode' };

type Client = NonNullable<ReturnType<TowerActions['client']>>;
type T = ReturnType<typeof useT>;

interface StaffCtx {
  n: Newcomer | null;
  lists: StaffLists;
  me: StaffRow;
  lonely: boolean;
  draft: NewcomerDraft;
  setDraft: (d: NewcomerDraft | null) => void;
  lessons: BoardCell[] | null;
  /** The lessons for staff that are released; null while that is not read. */
  heads: BoardView['staffModules'] | null;
  catalogue: CatalogueCountry[] | null;
  /** What the last approval, or link, answered: whether the email went, and in a sandbox the link itself. */
  invited: StaffInvited | null;
  busy: boolean;
  /** One act: refused, it is said above the step and null comes back; else everything is read again. */
  act: <R>(call: () => Promise<Result<R>>, message: string, to?: StaffStep, id?: (r: R) => string | undefined) => Promise<R | null>;
  goTo: (step: StaffStep) => void;
  /** Another one's steps, or (`undefined`) a new one's. */
  show: (ask: StaffAsk, said?: string, step?: StaffStep) => void;
  onTraining: () => void;
  client: Client;
}

/** The staff list, who is reading it, and — once there is somebody to look for — what the training list says of them. */
function useStaff(client: Client | null) {
  const [read, setRead] = useState<{ lists: StaffLists; me: StaffRow } | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const load = useCallback(async () => {
    if (!client) return;
    const [list, mine] = await Promise.all([client.api.staff(), myStaffAccount(client)]);
    const wrong = list.error ?? mine.error;
    if (wrong || !mine.data) return setError(wrong ?? null);
    const { items, waiting, givenBack } = staffListOf<StaffRow>(list.data);
    setError(null);
    setRead({ lists: { items, waiting, givenBack }, me: mine.data });
  }, [client]);
  useEffect(() => {
    void load();
  }, [load]);
  // Decided, or come in, while this page was somewhere else: read again when somebody comes back to it.
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [load]);
  return { read, error, load };
}

export function StaffSteps({ actions, catalogue, ask, onLeave }: { actions: TowerActions; catalogue: CatalogueCountry[] | null; ask: StaffAsk; onLeave: () => void }) {
  const t = useT();
  const client = actions.client();
  const { read, error: unread, load } = useStaff(client);
  const [at, setAt] = useState<{ ask: StaffAsk; step?: StaffStep }>({ ask });
  const [, redraw] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [invited, setInvited] = useState<StaffInvited | null>(null);
  const [board, setBoard] = useState<BoardView | null>(null);
  // Where they were opened, kept: a step that is finished while somebody types in it does not go on by itself under their hands.
  const opened = useRef<{ ask: StaffAsk; step: StaffStep } | null>(null);

  const me = read?.me;
  const n = read ? newcomerOf(read.lists, at.ask.id) : null;
  const key = n?.back ? n.back.proposalId : NEW;
  // What they were opened with is put into what was begun, and never over it: words somebody typed are theirs.
  useEffect(() => {
    if (!me || !read) return;
    const was = readNewcomer(me.operatorId, key);
    const { start } = at.ask;
    const own = me.countries && !me.countries.includes(EVERY_COUNTRY) && me.countries.length === 1 ? { countries: [...me.countries] } : {};
    const first = n?.back ? draftOf(n.back) : emptyDraft({ ...own, ...start });
    if (!was) keepNewcomer(me.operatorId, key, first);
    else if (start?.countries && !was.countries.length) keepNewcomer(me.operatorId, key, { ...was, countries: start.countries });
    redraw((x) => x + 1);
  }, [Boolean(read), me?.operatorId, key, at.ask]);

  const person = n?.person;
  useEffect(() => {
    if (!client || !me) return undefined;
    let live = true;
    const country = !me.countries || me.countries.includes(EVERY_COUNTRY) ? EVERY : (me.countries.find((c) => person && reaches(person.countries, [c])) ?? me.countries[0]);
    // Before there is an account too: which lessons are released says what they will be asked.
    void client.api.trainingBoard(country, { q: (person ?? me).name }).then((r) => {
      const view = (r as unknown as { data?: BoardView }).data;
      if (live && view) setBoard(view);
    });
    return () => {
      live = false;
    };
  }, [client, me?.operatorId, person?.operatorId, person ? cameIn(person) : undefined]);

  if (!client || !read || !me) {
    return (
      <>
        <Head title={t('tower.sf.title')} onLeave={onLeave} />
        {unread ? <ErrorNote error={unread} onRetry={() => void load()} showDetail /> : <p class="cons__empty">{t('tower.imports.loading')}</p>}
      </>
    );
  }
  const lists: StaffLists = { ...read.lists, shut: catalogue?.filter((c) => c.level === 'observed').map((c) => c.code) };
  if (at.ask.id && !n) {
    return (
      <>
        <Head title={t('tower.sf.title')} onLeave={onLeave} />
        {/* Given back a moment ago: that is why it is gone, and it is said alone. */}
        {done ? <Done>{done}</Done> : <NotYet said={t('tower.sf.gone')} go={t('tower.sf.gone.go')} onGo={() => setAt({ ask: {} })} />}
      </>
    );
  }
  const lonely = isLonely(lists.items, me);
  const draft = readNewcomer(me.operatorId, key) ?? emptyDraft();
  const setDraft = (d: NewcomerDraft | null) => {
    keepNewcomer(me.operatorId, key, d);
    redraw((x) => x + 1);
  };
  const writing = !n || n.back ? draft : null;
  const lessons = person ? (board?.staff.find((s) => s.operatorId === person.operatorId)?.modules ?? null) : null;
  if (opened.current?.ask !== at.ask) opened.current = { ask: at.ask, step: staffStepToOpen(n, writing, lists, lonely) };
  const step = at.step ?? opened.current.step;
  const goTo = (to: StaffStep) => {
    setError(null);
    setDone(null);
    setAt({ ...at, step: to });
  };
  const act: StaffCtx['act'] = async (call, message, to, id) => {
    setBusy(true);
    setError(null);
    setDone(null);
    const r = await call();
    // Read again after a refusal too: what stood in the way is often what somebody else did meanwhile.
    await load();
    setBusy(false);
    if (r.error) {
      setError(refusalSentence(r.error));
      return null;
    }
    const data = (r.data ?? {}) as NonNullable<typeof r.data>;
    const next = id?.(data);
    if (to || next) setAt({ ask: next ? { id: next } : at.ask, step: to });
    if (typeof (data as Partial<StaffInvited>).sent === 'boolean') setInvited(data as unknown as StaffInvited);
    setDone(message);
    return data;
  };
  const show: StaffCtx['show'] = (next, said, to) => {
    setError(null);
    setDone(said ?? null);
    setInvited(null);
    setAt({ ask: next, step: to });
  };
  const ctx: StaffCtx = {
    n,
    lists,
    me,
    lonely,
    draft,
    setDraft,
    lessons,
    heads: board?.staffModules ?? null,
    catalogue,
    invited: invited && person && invited.operatorId === person.operatorId ? invited : null,
    busy,
    act,
    goTo,
    show,
    onTraining: () => actions.go('training'),
    client,
  };
  const name = n?.person?.name ?? n?.waiting?.name ?? draft.name.trim();
  const title = name ? t('tower.sf.titleOf', { name }) : t('tower.sf.title');
  return (
    <GuidedSteps title={title} steps={staffSteps(n?.back ? null : n, writing, lists, lonely, lessons).map((s) => ({ ...s, open: true, name: t(NAMES[s.key]) }))} at={step} onAt={goTo} onLeave={onLeave} lookup={LOOKS[step] ? <Lookup of={LOOKS[step]!} /> : undefined}>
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
      {step === 'second' ? <SecondPart {...ctx} /> : step === 'come' ? <ComePart {...ctx} /> : step === 'learn' ? <LearnPart {...ctx} /> : writing ? step === 'who' ? <WhoPart {...ctx} /> : step === 'roles' ? <RolesPart {...ctx} /> : <WherePart {...ctx} /> : <AsItWas {...ctx} at={step} />}
    </GuidedSteps>
  );
}

function Head({ title, onLeave }: { title: string; onLeave: () => void }) {
  const t = useT();
  return (
    <header class="cons__head">
      <h1 class="cons__title">{title}</h1>
      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onLeave}>
        <Icon name="arrowLeft" size={16} />
        {t('tower.steps.leave')}
      </button>
    </header>
  );
}

/* ------------------------------------------------------------------------------------------ what stands out -- */

type Whom = Pick<NewcomerDraft, 'name' | 'email' | 'roles' | 'countries'>;

/** What was found in it, each with why it matters; for whoever writes it, with the one press that puts it right where there is one. */
function FoundList({ found, d, catalogue, onMend }: { found: Doubt[]; d: Whom; catalogue: CatalogueCountry[] | null; onMend?: (email: string) => void }) {
  const t = useT();
  const said = (x: Doubt): { line: string; more?: ComponentChildren } => {
    switch (x.kind) {
      case 'typo':
        return {
          line: t('tower.sf.d.typo', { right: x.right }),
          more: onMend ? (
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => onMend(x.right)}>
              {t('tower.sf.d.typo.go', { right: x.right })}
            </button>
          ) : null,
        };
      case 'shared':
        return { line: t('tower.sf.d.shared', { box: x.box }) };
      case 'mailbox':
        return { line: t('tower.sf.d.mailbox', { name: x.name }) };
      case 'name':
        return { line: t('tower.sf.d.name', { name: d.name.trim(), email: x.email }) };
      case 'oneName':
        return { line: t('tower.sf.d.oneName') };
      case 'both':
        return { line: t('tower.sf.d.both') };
      case 'admin':
        return { line: t('tower.sf.d.admin') };
      case 'shut':
        return { line: t('tower.sf.d.shut', { countries: placesSaid(t, x.codes, catalogue) }) };
      default:
        return { line: t('tower.sf.d.every') };
    }
  };
  return (
    <ul class="twr-found">
      {found.map((x) => {
        const { line, more } = said(x);
        return (
          <li key={x.kind} data-found={x.kind}>
            <Icon name="warning" size={16} />
            <div>
              <p>{line}</p>
              {more}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** The check of one part, above its button: looked at and ticked, or put right. */
function Check({ part, ...p }: StaffCtx & { part: Part }) {
  const { draft: d, setDraft, lists, lonely } = p;
  const t = useT();
  const found = doubtsIn(part, d, lists, lonely);
  if (!found.length) return null;
  return (
    <section class="twr-before" data-check={part}>
      <p class="twr-clear__t">{t('tower.sf.found')}</p>
      <FoundList found={found} d={d} catalogue={p.catalogue} onMend={(email) => setDraft({ ...d, email })} />
      <label class="checkline">
        <input id={`sf-looked-${part}`} type="checkbox" checked={d.looked[part] === doubtKey(found)} onChange={(x) => setDraft({ ...d, looked: { ...d.looked, [part]: x.currentTarget.checked ? doubtKey(found) : undefined } })} />
        <span>{t('tower.sf.looked')}</span>
      </label>
    </section>
  );
}

/** What they see in the menu with these roles. */
const pagesSaid = (t: T, roles: readonly StaffRole[]): string => pagesOf(roles).map((s: Screen) => t(SCREEN_META[s].labelKey)).join(', ');

/* ----------------------------------------------------------------------------------------------- 1. who it is -- */

function WhoPart(p: StaffCtx) {
  const { n, draft: d, setDraft, lists, lonely, goTo, show } = p;
  const t = useT();
  const set = (over: Partial<NewcomerDraft>) => setDraft({ ...d, ...over });
  const stop = stopIn(d, lists);
  // Nothing is said of a field nobody filled in yet: only the line under the button says what is still wanted.
  const wants: MessageKey | null = stop ? (stop.kind === 'name' ? 'tower.sf.wants.name' : stop.kind === 'email' ? 'tower.sf.wants.email' : stop.kind === 'from' ? 'tower.sf.wants.from' : null) : partReady('who', d, lists, lonely) ? null : 'tower.sf.wants.look';
  return (
    <>
      {n?.back ? (
        <div class="twr-before">
          <p class="twr-clear__t">{n.back.by ? t('tower.sf.back', { by: n.back.by, day: stampDay(n.back.at) }) : t('tower.sf.back.nobody', { day: stampDay(n.back.at) })}</p>
          {n.back.why ? <p dir="auto">{n.back.why}</p> : null}
          <p>{t(n.back.by ? 'tower.sf.back.go' : 'tower.sf.back.goNobody')}</p>
        </div>
      ) : (
        <p>{t('tower.sf.who.lede')}</p>
      )}
      <label class="cfield">
        <span class="cfield__label">{t('tower.staff.name')}</span>
        <input id="sf-name" class="cinput" dir="auto" autoComplete="off" maxLength={120} value={d.name} onInput={(x) => set({ name: x.currentTarget.value })} />
        <span class="chint">{t('tower.staff.nameHint')}</span>
      </label>
      <label class="cfield">
        <span class="cfield__label">{t('tower.staff.email')}</span>
        <input id="sf-email" class="cinput" type="email" inputMode="email" autoComplete="off" autoCapitalize="none" spellcheck={false} maxLength={200} value={d.email} onInput={(x) => set({ email: x.currentTarget.value })} />
        <span class="chint">{t('tower.sf.email.hint')}</span>
      </label>
      {stop?.kind === 'staff' ? <NotYet said={t('tower.sf.on', { name: stop.name })} go={t('tower.sf.on.go')} onGo={() => show({ id: stop.id })} /> : null}
      {stop?.kind === 'asked' ? <NotYet said={t('tower.sf.asked')} go={t('tower.fx.row.see')} onGo={() => show({ id: stop.id })} /> : null}
      <Check part="who" {...p} />
      <label class="cfield">
        <span class="cfield__label">{t('tower.sf.from')}</span>
        <textarea id="sf-from" class="cinput" dir="auto" rows={3} maxLength={500} value={d.from} onInput={(x) => set({ from: x.currentTarget.value })} />
        <span class="chint">{t('tower.sf.from.hint')}</span>
      </label>
      {wants ? <p class="chint">{t(wants)}</p> : null}
      <OnFoot onNext={() => goTo('roles')} primary disabled={!partReady('who', d, lists, lonely)} />
    </>
  );
}

/* ------------------------------------------------------------------------------------- 2. what they will do -- */

function RolesPart(p: StaffCtx) {
  const { draft: d, setDraft, lists, lonely, goTo } = p;
  const t = useT();
  const turn = (role: StaffRole) => setDraft({ ...d, roles: STAFF_ROLES.filter((r) => (r === role ? !d.roles.includes(r) : d.roles.includes(r))) });
  return (
    <>
      <p>{t('tower.sf.roles.lede')}</p>
      <div class="twr-choices" role="group" aria-label={t('tower.roles.pick')}>
        {STAFF_ROLES.map((role) => {
          const on = d.roles.includes(role);
          const held = holdersOf(lists.items, role);
          return (
            <button key={role} type="button" role="checkbox" aria-checked={on} data-role={role} class={`twr-choice${on ? ' twr-choice--on' : ''}`} onClick={() => turn(role)}>
              <span class="twr-choice__t">
                {on ? <Icon name="check" size={18} /> : null}
                {t(ROLE_WORDS[role].name)}
              </span>
              <span>{t(`tower.sf.r.${role}` as const)}</span>
              <span class="chint">{held.length ? t('tower.sf.held', { names: someOf(t, held, 3) }) : t('tower.sf.heldNone')}</span>
            </button>
          );
        })}
      </div>
      {lonely && !d.roles.includes('admin') ? <NotYet said={t('tower.sf.lonely.roles')} go={t('tower.sf.lonely.rolesGo')} onGo={() => turn('admin')} /> : null}
      {d.roles.length ? (
        <p>
          <b>{t('tower.sf.pages')}</b> {pagesSaid(t, d.roles)}
        </p>
      ) : null}
      <Check part="roles" {...p} />
      {d.roles.length ? null : <p class="chint">{t('tower.sf.wants.roles')}</p>}
      <OnFoot onBack={() => goTo('who')} onNext={() => goTo('where')} primary disabled={!partReady('roles', d, lists, lonely)} />
    </>
  );
}

/* --------------------------------------------------------------------------------------- 3. where they work -- */

function WherePart(p: StaffCtx) {
  const { draft: d, setDraft, lists, lonely, me, catalogue, goTo } = p;
  const t = useT();
  const set = (countries: string[]) => setDraft({ ...d, countries });
  return (
    <>
      <p>{t('tower.sf.where.lede')}</p>
      <CountryPicker value={d.countries} onChange={set} mine={me.countries} catalogue={catalogue} hint="tower.countries.pickHint" />
      {lonely && d.roles.includes('admin') && d.countries.length && !reaches(d.countries, me.countries ?? [EVERY_COUNTRY]) ? <NotYet said={t('tower.sf.lonely.where')} go={t('tower.sf.lonely.whereGo')} onGo={() => set([...(me.countries ?? [EVERY_COUNTRY])])} /> : null}
      <Check part="where" {...p} />
      {d.countries.length ? null : <p class="chint">{t('tower.sf.wants.where')}</p>}
      <OnFoot onBack={() => goTo('roles')} onNext={() => goTo('second')} primary disabled={!partReady('where', d, lists, lonely)} />
    </>
  );
}

/* ---------------------------------------------------------------------------- what was asked for, as it was -- */

const placesSaid = (t: T, countries: readonly string[] | undefined, catalogue: CatalogueCountry[] | null): string => countriesWords(countries, (c) => countryNameOf(c, catalogue), t);

/** Everything about them in one place: what the second person reads, and what was asked for afterwards. */
function Facts({ of, catalogue, asked }: { of: { name: string; email: string; from?: string; roles?: readonly string[]; countries?: readonly string[] }; catalogue: CatalogueCountry[] | null; asked?: string }) {
  const t = useT();
  const roles = rolesOf(of.roles);
  return (
    <dl class="cons__facts">
      <Fact k={t('tower.staff.name')}>{of.name}</Fact>
      <Fact k={t('tower.staff.email')}>
        <span class="twr-reveal__link">{of.email.trim()}</span>
      </Fact>
      <Fact k={t('tower.sf.f.from')}>
        <span dir="auto">{of.from?.trim() || t('tower.sf.f.fromNone')}</span>
      </Fact>
      <Fact k={t('tower.roles.col')}>{rolesWords(roles, t)}</Fact>
      <Fact k={t('tower.sf.f.pages')}>{pagesSaid(t, roles)}</Fact>
      <Fact k={t('tower.countries.col')}>{placesSaid(t, of.countries, catalogue)}</Fact>
      {asked ? <Fact k={t('tower.sf.f.asked')}>{asked}</Fact> : null}
    </dl>
  );
}

/** One of the first three steps of somebody who was asked for already: read, and no longer written. */
function AsItWas({ n, catalogue, goTo, at }: StaffCtx & { at: StaffStep }) {
  const t = useT();
  const of = (n?.person ?? n?.waiting)!;
  return (
    <>
      <p>{t(n?.waiting ? (n.waiting.mine ? 'tower.sf.fixed.mine' : 'tower.sf.fixed.theirs') : 'tower.sf.fixed.on')}</p>
      <Facts of={of} catalogue={catalogue} />
      <OnFoot onBack={at === 'who' ? undefined : () => goTo(at === 'roles' ? 'who' : 'roles')} onNext={() => goTo(at === 'who' ? 'roles' : at === 'roles' ? 'where' : 'second')} primary />
    </>
  );
}

/* ------------------------------------------------------------------------------------- 4. a second person -- */

function SecondPart(p: StaffCtx) {
  const { n, lists, me, lonely, draft: d, setDraft, catalogue, busy, act, goTo, client } = p;
  const t = useT();
  const [knows, setKnows] = useState(false);
  const [address, setAddress] = useState(false);
  const [no, setNo] = useState(false);
  const what = (of: Whom) => t('tower.sf.b.what', { name: of.name.trim(), roles: rolesWords(rolesOf(of.roles), t), countries: placesSaid(t, of.countries, catalogue) });

  if (n?.person) {
    const { askedBy, approvedBy, createdAt } = n.person;
    return (
      <>
        <Done>{approvedBy ? t('tower.sf.saidYes', { by: approvedBy, asker: askedBy ?? '', day: stampDay(createdAt) }) : t('tower.sf.madeOn', { day: stampDay(createdAt) })}</Done>
        <OnFoot onBack={() => goTo('where')} onNext={() => goTo('come')} primary />
      </>
    );
  }

  const w = n?.waiting;
  if (!w) {
    const open = firstOpen(d, lists, lonely);
    if (open) return <NotYet said={t('tower.sf.first', { step: t(NAMES[open]) })} go={t(NAMES[open])} onGo={() => goTo(open)} />;
    const names = secondsFor(lists.items, me.operatorId, d.countries).map((x) => x.name);
    const send = async () => {
      const r = await act(
        () => client.api.askStaff({ name: d.name.trim(), email: d.email.trim(), from: d.from.trim(), roles: d.roles, countries: d.countries }) as unknown as Promise<Result<{ proposalId: string }>>,
        t('tower.sf.sent'),
        'second',
        (x) => x.proposalId,
      );
      if (r) setDraft(null);
    };
    return (
      <>
        <p>{names.length ? t('tower.sf.seconds', { names: someOf(t, names) }) : t('tower.sf.keySecond')}</p>
        <Facts of={d} catalogue={catalogue} />
        <BeforeItHappens
          said={{
            what: what(d),
            who: t('tower.sf.b.who', { name: d.name.trim() }),
            when: t('tower.sf.b.notYet'),
            told: names.length ? t('tower.sf.b.toldSecond', { names: someOf(t, names), name: d.name.trim() }) : t('tower.sf.b.toldNobody', { name: d.name.trim() }),
            undo: t('tower.sf.b.undoAsk'),
          }}
        >
          <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => void send()}>
            {t('tower.staff.ask')}
          </button>
        </BeforeItHappens>
        <OnFoot onBack={() => goTo('where')} />
      </>
    );
  }

  const asked = t('tower.sf.askedOn', { by: w.askedBy, date: stamp(w.askedAt), until: stampDay(w.until) });
  if (w.mine) {
    const names = secondsFor(lists.items, me.operatorId, w.countries ?? [EVERY_COUNTRY]).map((x) => x.name);
    const takeBack = async () => {
      if (!(await act(() => client.api.declineStaff(w.proposalId) as Promise<Result<unknown>>, t('tower.sf.tookBack')))) return;
      // Somebody else is being filled in already: that stays as it is, and this one is only said to be gone.
      if (readNewcomer(me.operatorId, NEW)?.name) return p.show({ id: w.proposalId });
      // Theirs again as they sent it: nothing that was typed is lost.
      keepNewcomer(me.operatorId, NEW, draftOf(w));
      p.show({}, t('tower.sf.tookBack'), 'who');
    };
    return (
      <>
        <p>{w.forSetupKey ? t('tower.sf.mine.key') : t('tower.sf.mine', { names: someOf(t, names) })}</p>
        {w.forSetupKey ? (
          <ol class="twr-pacc__steps">
            {(['tower.sf.key.1', 'tower.sf.key.2', 'tower.sf.key.3', 'tower.sf.key.4'] as const).map((k) => (
              <li key={k}>{t(k, { name: w.name })}</li>
            ))}
          </ol>
        ) : null}
        <Facts of={w} catalogue={catalogue} asked={asked} />
        <div>
          <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => void takeBack()}>
            {t('tower.staff.takeBack')}
          </button>
        </div>
      </>
    );
  }

  const found = allDoubts({ name: w.name, email: w.email, roles: rolesOf(w.roles), countries: w.countries ?? [] }, lists, false);
  const may = reaches(me.countries, w.countries ?? [EVERY_COUNTRY]);
  return (
    <>
      <p>{t('tower.sf.theirs', { by: w.askedBy })}</p>
      <Facts of={w} catalogue={catalogue} asked={asked} />
      {found.length ? (
        <section class="twr-before" data-check="second">
          <p class="twr-clear__t">{t('tower.sf.found')}</p>
          <FoundList found={found} d={{ name: w.name, email: w.email, roles: rolesOf(w.roles), countries: w.countries ?? [] }} catalogue={catalogue} />
        </section>
      ) : null}
      {may ? (
        <>
          <label class="checkline">
            <input id="sf-knows" type="checkbox" checked={knows} onChange={(x) => setKnows(x.currentTarget.checked)} />
            <span>{t('tower.sf.tick.knows', { name: w.name, by: w.askedBy })}</span>
          </label>
          <label class="checkline">
            <input id="sf-address" type="checkbox" checked={address} onChange={(x) => setAddress(x.currentTarget.checked)} />
            <span>{t('tower.sf.tick.address', { email: w.email })}</span>
          </label>
          <BeforeItHappens
            said={{
              what: what({ name: w.name, email: w.email, roles: rolesOf(w.roles), countries: w.countries ?? [] }),
              who: t('tower.sf.b.who', { name: w.name }),
              when: `${t('tower.zp.now')}.`,
              told: t('tower.sf.b.toldNow', { email: w.email, by: w.askedBy }),
              undo: t('tower.sf.b.undoNow'),
            }}
          >
            <button type="button" class="cbtn cbtn--primary" disabled={busy || !knows || !address || no} onClick={() => void act(() => client.api.approveStaff(w.proposalId) as unknown as Promise<Result<StaffInvited>>, t('tower.sf.approved', { name: w.name }), 'come')}>
              {t('tower.staff.approve')}
            </button>
            {no ? null : (
              <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setNo(true)}>
                {t('tower.dt.giveBack')}
              </button>
            )}
          </BeforeItHappens>
        </>
      ) : (
        <p>{t('tower.sf.notYours', { countries: placesSaid(t, w.countries, catalogue) })}</p>
      )}
      {no ? (
        <WhyNot
          label={t('tower.sf.why')}
          hint={t('tower.fx.why.reads', { by: w.askedBy })}
          go={t('tower.dt.giveBack')}
          busy={busy}
          onGo={(why) => void act(() => client.api.declineStaff(w.proposalId, why) as Promise<Result<unknown>>, t('tower.sf.gaveBack', { by: w.askedBy }))}
          onClose={() => setNo(false)}
        />
      ) : null}
    </>
  );
}

/* ---------------------------------------------------------------------------------------- 5. they come in -- */

const THEIR_PART = ['tower.sf.do.1', 'tower.sf.do.2', 'tower.sf.do.3', 'tower.sf.do.4', 'tower.sf.do.5', 'tower.sf.do.6', 'tower.sf.do.7'] as const;

function ComePart(p: StaffCtx) {
  const { n, me, invited, busy, act, goTo, client } = p;
  const t = useT();
  const [wrong, setWrong] = useState(false);
  const person = n?.person;
  if (!person) return <NotYet said={t('tower.sf.come.first')} go={t('tower.sf.second')} onGo={() => goTo('second')} />;
  const inSince = cameIn(person);
  if (inSince) {
    return (
      <>
        <Done>{t('tower.sf.in', { name: person.name, date: stamp(inSince) })}</Done>
        <p>{person.promisedAt ? t('tower.sf.promised', { as: person.promisedAs ?? person.name, day: stampDay(person.promisedAt) }) : t('tower.sf.promisedNot')}</p>
        <OnFoot onBack={() => goTo('second')} onNext={() => goTo('learn')} primary />
      </>
    );
  }
  if (!person.passwordLinkUntil) {
    return (
      <>
        <p class="twr-line">
          <Icon name="clock" size={16} />
          <span>{t('tower.sf.chosen', { name: person.name })}</span>
        </p>
        <OnFoot onBack={() => goTo('second')} onNext={() => goTo('learn')} />
      </>
    );
  }
  const dead = linkDead(person);
  const send = () => void act(() => sendStaffLink(client, person.operatorId), t('tower.sf.sentAgain', { email: person.email }));
  const again = async () => {
    // The sign-in nobody used goes; everything else that was typed stays, for the right address.
    if (!(await act(() => client.api.revokeStaff(person.operatorId) as Promise<Result<unknown>>, t('tower.sf.wrong.done')))) return;
    keepNewcomer(me.operatorId, NEW, { ...draftOf(person), email: '' });
    p.show({}, t('tower.sf.wrong.done'));
  };
  return (
    <>
      {dead ? (
        <NotYet said={t(person.joinCodeSpent ? 'tower.sf.spent' : 'tower.sf.lapsed', { name: person.name })} go={t('tower.staff.sendLink')} onGo={send} />
      ) : (
        <p>{invited && !invited.sent ? t('tower.staff.invited.notSent', { email: person.email }) : `${t('tower.sf.mailed', { email: person.email, date: stamp(person.passwordLinkSentAt ?? person.createdAt) })} ${linkWords(person.passwordLinkUntil, Date.now(), t, (iso) => stamp(iso))}`}</p>
      )}
      {person.joinCode && !dead ? (
        <section class="twr-before" data-joincode>
          <p class="twr-clear__t">{t('tower.sf.code', { name: person.name })}</p>
          <p class="twr-joincode" dir="ltr">
            {person.joinCode}
          </p>
          <p>{t('tower.sf.code.how')}</p>
        </section>
      ) : null}
      {invited?.link && !dead ? (
        <section class="twr-before" data-link>
          <p>{t('tower.staff.invited.sandbox')}</p>
          <p class="twr-reveal__link">{invited.link}</p>
        </section>
      ) : null}
      {dead ? null : (
        <section>
          <p>
            <b>{t('tower.sf.do', { name: person.name })}</b>
          </p>
          <ol class="twr-pacc__steps">
            {THEIR_PART.map((k) => (
              <li key={k}>
                <Abbreviated text={t(k)} />
              </li>
            ))}
          </ol>
        </section>
      )}
      {wrong ? (
        <div class="twr-before twr-before--wide">
          <p>{t('tower.sf.wrong.sure', { email: person.email })}</p>
          <div class="twr-before__act">
            <button type="button" class="cbtn cbtn--danger" disabled={busy} onClick={() => void again()}>
              {t('tower.sf.wrong.go')}
            </button>
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setWrong(false)}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <div class="twr-before__act">
          {dead ? null : (
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={send}>
              {t('tower.staff.sendLink')}
            </button>
          )}
          <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setWrong(true)}>
            {t('tower.sf.wrong')}
          </button>
        </div>
      )}
      <OnFoot onBack={() => goTo('second')} onNext={() => goTo('learn')} />
    </>
  );
}

/* ------------------------------------------------------------------------------- 6. what they learn first -- */

function LearnPart({ n, lessons, heads, draft, goTo, onTraining }: StaffCtx) {
  const t = useT();
  const of = n?.person ?? n?.waiting ?? draft;
  const roles = rolesOf(of.roles);
  const { shut, days, none } = lessonsFor(roles, heads, lessons);
  const asked = (lessons ?? []).filter((c) => c.required);
  const owed = stillToPass(asked);
  return (
    <>
      <p>{t(none ? 'tower.sf.learn.notYet' : 'tower.sf.learn.lede')}</p>
      {n?.person && lessons && !none ? (
        asked.length ? (
          <>
            {owed.length ? null : <Done>{t('tower.sf.learn.all', { name: n.person.name })}</Done>}
            <ul class="twr-lessons">
              {asked.map((c) => {
                const said = cellSaid(c);
                return (
                  <li key={c.moduleId}>
                    <span>{heads?.find((h) => h.id === c.moduleId)?.title ?? c.moduleId}</span>
                    <span class={ctag(said.tone)}>{t(said.key, said.date ? { date: stampDay(said.date) } : {})}</span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p>{t('tower.sf.learn.none')}</p>
        )
      ) : null}
      {shut.length ? <p>{t('tower.sf.learn.shut', { roles: rolesWords(shut, t) })}</p> : null}
      {days.length ? <p>{t('tower.sf.learn.days', { roles: rolesWords(days, t) })}</p> : null}
      {none ? null : <p>{t('tower.sf.learn.where')}</p>}
      <div>
        <button type="button" class="cbtn cbtn--ghost" onClick={onTraining}>
          {t('tower.sf.learn.go')}
          <Icon name="chevronRight" size={16} />
        </button>
      </div>
      <OnFoot onBack={() => goTo('come')} />
    </>
  );
}
