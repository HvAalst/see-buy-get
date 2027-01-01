import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { narrow, type Result } from '../../../lib/sbg';
import { countryNameIn } from '../../../shared/documents/documents';
import { Markdown } from '../../../shared/documents/markdown';
import { sitePage } from '../../../shared/frontDoor';
import { useLocale, useT, type MessageKey } from '../../../shared/i18n';
import { Icon, Listing, refusalSentence } from '../../../shared/ui';
import { BeforeItHappens, Choice, GuidedSteps, Lookup, type LookupKey } from '../GuidedSteps';
import {
  askReady,
  doubtsOf,
  draftText,
  findIn,
  foundKey,
  givenBack,
  keepDraft,
  linkFits,
  mendLists,
  mustMend,
  noteReady,
  overtaken,
  readDraft,
  sameAsNow,
  startsOnAfter,
  systemMoved,
  textReady,
  textStepToOpen,
  textSteps,
  unsaidFigures,
  wordsOf,
  NOTICE,
  type DocEntry,
  type DocVersion,
  type Found,
  type NamedCompany,
  type Notice,
  type TextDraft,
  type TextStep,
} from '../documentSteps';
import { Queue } from '../Queue';
import { stamp, stampDay } from '../stamp';
import { diffCounts, textDiff } from '../textDiff';
import type { TowerActions } from '../useTowerApp';
import { Done, someOf } from './PartnerMoneyAccount';
import { SentenceChange, TextChanges } from './TextChanges';
import { Fact, NotYet, OnFoot, WhyNot } from './countryStepCtx';

/**
 * 2027-01-01 — ONE TEXT PUBLISHED STEP BY STEP (the owner: "after the push continue with publishing terms"). Six steps that do the work, in
 * place of an editor and a row of buttons under a long list: where it stands and what to begin from; the text, and what stands out in it; what
 * people read about it; who agrees again and from which day; the second person, who reads it against where it comes from; and in use.
 *
 * What walking it as the one who writes, as the second and as whoever has to agree found is held here and in documentSteps.ts: nobody was made
 * to read what they published; "everybody must agree" was a small tick at the foot of a long form, and stops a driver at a door; a figure the
 * system does not keep to went unseen; nobody asked where a text came from; who can be the second person was not said; a version could only
 * start the moment it was published, where the law of the European Union wants people told ahead; and whoever wrote it never heard of it again.
 */
const NAMES: Record<TextStep, MessageKey> = { look: 'tower.dt.look', text: 'tower.dt.text', say: 'tower.dt.say', ask: 'tower.dt.ask', second: 'tower.dt.second', use: 'tower.dt.use' };
const LOOKS: Partial<Record<TextStep, LookupKey>> = { look: 'sysText', text: 'textFrom', ask: 'askAgain', second: 'textSecond' };

type Api = NonNullable<ReturnType<TowerActions['client']>>['api'];

interface TextCtx {
  e: DocEntry;
  /** What it is called in a sentence: the document, and the country where it is one's own. */
  name: string;
  where?: string;
  companies: NamedCompany[];
  seconds: string[] | null;
  /** Whether the reader could publish or take back a text at all: that is for whoever works in every country. */
  may: boolean;
  draft: TextDraft | null;
  setDraft: (d: TextDraft | null) => void;
  busy: boolean;
  /** One act: refused, it is said above the step and false comes back; else everything is read again, and the steps are at `to`. */
  act: (call: Promise<Result<unknown>>, message: string, to?: TextStep) => Promise<boolean>;
  goTo: (step: TextStep) => void;
  api: Api;
  by?: string;
}

export function DocumentSteps({ e, companies, seconds, may = true, openAt, api, by, reload, onLeave }: { e: DocEntry; companies: NamedCompany[]; seconds: string[] | null; may?: boolean; openAt?: TextStep; api: Api; by?: string; reload: () => Promise<void>; onLeave: () => void }) {
  const t = useT();
  const locale = useLocale();
  const [draft, keep] = useState<TextDraft | null>(() => (e.pending || e.next ? null : readDraft(e.key)));
  const [at, setAt] = useState<TextStep>(() => openAt ?? textStepToOpen(e, draft, companies));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const setDraft = (d: TextDraft | null) => {
    keepDraft(e.key, d);
    keep(d);
  };
  const goTo = (step: TextStep) => {
    setError(null);
    setDone(null);
    setAt(step);
  };
  const act: TextCtx['act'] = async (call, message, to) => {
    setBusy(true);
    setError(null);
    setDone(null);
    const r = await call;
    // Read again after a refusal too: what stood in the way is often what somebody else did meanwhile.
    await reload();
    setBusy(false);
    if (r.error) {
      setError(refusalSentence(r.error));
      return false;
    }
    if (to) setAt(to);
    setDone(message);
    return true;
  };
  const where = e.country ? countryNameIn(e.country, locale) : undefined;
  const kind = t(`tower.docs.kind.${e.kind}` as const);
  const name = where ? t('tower.dt.nameIn', { text: kind, country: where }) : kind;
  const ctx: TextCtx = { e, name, where, companies, seconds, may, draft, setDraft, busy, act, goTo, api, by };
  return (
    <GuidedSteps title={name} steps={textSteps(e, draft, companies).map((s) => ({ ...s, open: true, name: t(NAMES[s.key]), ...(s.key === 'use' && e.next && !e.pending ? { said: t('tower.docs.status.announced') } : {}) }))} at={at} onAt={goTo} onLeave={onLeave} lookup={LOOKS[at] ? <Lookup of={LOOKS[at]!} /> : undefined}>
      {done ? (
        <p class="twr-done" role="status">
          <Icon name="check" size={16} />
          {done}
        </p>
      ) : null}
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      {at === 'look' ? <LookPart {...ctx} /> : at === 'text' ? <TextPart {...ctx} /> : at === 'say' ? <SayPart {...ctx} /> : at === 'ask' ? <AskPart {...ctx} /> : at === 'second' ? <SecondPart key={e.pending?.versionId} {...ctx} /> : <UsePart {...ctx} />}
    </GuidedSteps>
  );
}

type T = ReturnType<typeof useT>;
/** Whom it is for, with how many people that is now. */
function forWhom(t: T, { e, where }: Pick<TextCtx, 'e' | 'where'>): string {
  const n = e.people;
  if (e.kind === 'conduct') return where ? t('tower.dt.for.agentsIn', { country: where }) : t('tower.dt.for.agents');
  if (where) return n === undefined ? t('tower.dt.for.country', { country: where }) : t('tower.dt.for.countryN', { country: where, n });
  return n === undefined ? t('tower.dt.for.all') : t('tower.dt.for.allN', { n });
}
const nextNumber = (e: DocEntry): number => (e.current?.number ?? 0) + 1;
/** What takes the place of what. */
const whatSaid = (t: T, { e, where }: Pick<TextCtx, 'e' | 'where'>): string => (e.current ? t('tower.dt.b.what', { number: nextNumber(e), current: e.current.number ?? 0 }) : where ? t('tower.dt.b.first', { country: where }) : t('tower.dt.b.firstAll'));
/** Whom it stops, and who is only told. */
const askedSaid = (t: T, e: DocEntry, asks: boolean): string => (!asks ? t('tower.dt.b.noAsk') : e.current ? t('tower.dt.b.asks', { n: e.agreedEver ?? 0 }) : t('tower.dt.b.asksAll'));

/** Who can be the second person, said before the first part is done; or that nobody can, which would leave it waiting for good. */
function WhoSecond({ names }: { names: string[] | null }) {
  const t = useT();
  if (!names) return null;
  return names.length ? <p>{t('tower.pm.seconds', { names: someOf(t, names) })}</p> : <p class="cerr">{t('tower.dt.nobody')}</p>;
}

/** Nothing is written while one waits for a second person, or for its day: said, with the way to where it goes on. */
function Elsewhere({ e, goTo }: Pick<TextCtx, 'e' | 'goTo'>) {
  const t = useT();
  return e.pending ? (
    <NotYet said={t(e.pending.mine ? 'tower.dt.mineWaits' : 'tower.dt.waits', { by: e.pending.writtenBy })} go={t('tower.dt.second')} onGo={() => goTo('second')} />
  ) : (
    <NotYet said={t('tower.dt.comes', { number: e.next!.number ?? 0, day: stampDay(e.next!.startsOn) })} go={t('tower.dt.use')} onGo={() => goTo('use')} />
  );
}

/** Where it is read by everybody. */
function PageLink({ e }: Pick<TextCtx, 'e'>) {
  const t = useT();
  return (
    <a class="twr-link" href={sitePage(e.path)} target="_blank" rel="noopener noreferrer">
      <Icon name="globe" size={16} />
      <span>{t('tower.dt.page')}</span>
    </a>
  );
}

/* ------------------------------------------------------------------------------------------ 1. where it stands -- */

/** One way to begin: what it is, and its button. */
function Begin({ name, is, go, primary, onGo, children }: { name: string; is: string; go: string; primary?: boolean; onGo: () => void; children?: ComponentChildren }) {
  return (
    <div class={`twr-before${children ? ' twr-before--wide' : ''}`}>
      <p class="twr-clear__t">{name}</p>
      <p>{is}</p>
      {children}
      <button type="button" class={`cbtn ${primary ? 'cbtn--primary' : 'cbtn--ghost'}`} onClick={onGo}>
        {go}
      </button>
    </div>
  );
}

function LookPart(p: TextCtx) {
  const { e, where, draft, setDraft, goTo, companies, api } = p;
  const t = useT();
  const { current, system } = e;
  const waits = Boolean(e.pending || e.next);
  const back = waits ? undefined : givenBack(e);
  // A country's first terms start from the record of its company of ours, where there is one: who people there agree with.
  const [record, setRecord] = useState<{ title: string; body: string; note: string; company: string } | null>(null);
  const first = !current && Boolean(e.country);
  useEffect(() => {
    if (!first || waits || e.kind !== 'terms') return undefined;
    let live = true;
    void api.termsDraft(e.country!).then((r) => {
      const d = narrow<{ title?: string; body?: string; changeNote?: string; company?: string }>(r.data);
      if (live && d?.body) setRecord({ title: d.title ?? '', body: d.body, note: d.changeNote ?? '', company: d.company ?? '' });
    });
    return () => {
      live = false;
    };
  }, [e.key, first, waits]);
  const begin = (d: Partial<TextDraft>, to: TextStep = 'text') => {
    setDraft(draftText({ ...(current ? { basedOn: current.versionId } : {}), ...d }));
    goTo(to);
  };
  const title = (kind: string) => t('tower.docs.titleFor', { title: kind, country: where ?? '' });
  const asItIs = system?.reads && system.news ? system : undefined;
  return (
    <>
      <dl class="cons__facts">
        <Fact k={t('tower.dt.f.use')}>{current ? t('tower.dt.since', { number: current.number ?? 0, day: stampDay(current.publishedAt ?? current.writtenAt) }) : t('tower.docs.notPublished')}</Fact>
        {current ? <Fact k={t('tower.dt.f.by')}>{current.source === 'seed' ? t('tower.dt.by.system') : t('tower.dt.by.two', { writer: current.writtenBy, publisher: current.decidedBy ?? '' })}</Fact> : null}
        <Fact k={t('tower.dt.f.for')}>{forWhom(t, p)}</Fact>
        {current ? <Fact k={t('tower.dt.f.agreed')}>{t('tower.dt.agreed', { n: e.agreedEver ?? 0, now: current.agreed ?? 0 })}</Fact> : null}
        {e.country ? null : <Fact k={t('tower.dt.f.system')}>{system ? (system.since ? t('tower.dt.system.since', { day: stampDay(system.since) }) : t('tower.dt.system.other')) : t('tower.dt.system.same')}</Fact>}
      </dl>
      {current ? <PageLink e={e} /> : null}
      {waits ? (
        <>
          <Elsewhere e={e} goTo={goTo} />
          <OnFoot onNext={() => goTo(e.pending ? 'second' : 'use')} next={t(e.pending ? 'tower.dt.second' : 'tower.dt.use')} primary />
        </>
      ) : draft ? (
        <Kept {...p} draft={draft} onGo={() => goTo(textReady(draft, e, companies) ? (noteReady(draft, e) ? 'ask' : 'say') : 'text')} />
      ) : (
        <>
          {!system && current ? <Done>{t(e.country ? 'tower.dt.fineOwn' : 'tower.dt.fine')}</Done> : null}
          <p>{t('tower.dt.begin')}</p>
          <div class="twr-choices">
            {asItIs ? (
              <Begin name={t('tower.dt.as.system')} is={t('tower.dt.as.system.is')} go={t('tower.dt.as.system.go')} primary onGo={() => begin({ system: asItIs.reads })}>
                <p class="docs__note" dir="auto">{asItIs.news!.changeNote}</p>
              </Begin>
            ) : null}
            {back ? (
              <Begin
                name={t('tower.dt.as.back')}
                is={t('tower.dt.as.back.is', { by: back.decidedBy ?? '', day: stampDay(back.decidedAt), reason: back.reason ?? '' })}
                go={t('tower.dt.as.back.go')}
                primary={!asItIs}
                onGo={() => begin({ title: back.title, body: back.body, note: back.changeNote, from: back.from ?? '', link: back.link ?? '', ...(back.basedOn ? { basedOn: back.basedOn } : {}) })}
              />
            ) : null}
            {current ? <Begin name={t('tower.dt.as.own')} is={t('tower.dt.as.own.is', { number: current.number ?? 0 })} go={t('tower.dt.as.own.go', { number: current.number ?? 0 })} onGo={() => begin({ title: current.title, body: current.body })} /> : null}
            {system ? <Begin name={t('tower.dt.as.from')} is={t('tower.dt.as.from.is')} go={t('tower.dt.as.from.go')} onGo={() => begin({ title: system.title, body: system.body, note: system.news?.changeNote ?? '' })} /> : null}
            {record ? <Begin name={t('tower.dt.as.record')} is={t('tower.dt.as.record.is', { company: record.company })} go={t('tower.dt.as.record.go')} primary onGo={() => begin({ title: record.title, body: record.body, note: record.note })} /> : null}
            {first ? <Begin name={t('tower.dt.as.empty')} is={t('tower.dt.as.empty.is', { country: where ?? '' })} go={t('tower.dt.as.empty.go')} onGo={() => begin({ title: title(t(`tower.docs.kind.${e.kind}` as const)) })} /> : null}
          </div>
        </>
      )}
    </>
  );
}

/** A text begun here and not sent: gone on with, or thrown away after one more question. Never dropped by starting another. */
function Kept({ draft, setDraft, onGo }: TextCtx & { draft: TextDraft; onGo: () => void }) {
  const t = useT();
  const [sure, setSure] = useState(false);
  return (
    <div class="twr-before">
      <p class="twr-clear__t">{t('tower.dt.kept')}</p>
      <p>{t(draft.system ? 'tower.dt.kept.system' : 'tower.dt.kept.is')}</p>
      <div class="twr-before__act">
        {sure ? (
          <>
            <button type="button" class="cbtn cbtn--danger" onClick={() => setDraft(null)}>
              {t('tower.dt.kept.sure')}
            </button>
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setSure(false)}>
              {t('tower.dt.kept.keep')}
            </button>
          </>
        ) : (
          <>
            <button type="button" class="cbtn cbtn--primary" onClick={onGo}>
              {t('tower.zp.goOn')}
            </button>
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setSure(true)}>
              {t('tower.dt.kept.drop')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ 2. the text -- */

/** What stands out in a text, each with what to do about it. */
function FoundList({ found, e, where, onMend }: { found: Found[]; e: DocEntry; where?: string; onMend?: () => void }) {
  const t = useT();
  const locale = useLocale();
  const number = e.current?.number ?? 0;
  const said = (f: Found): { line: string; more?: ComponentChildren } => {
    switch (f.kind) {
      case 'open':
        return { line: t('tower.dt.found.open'), more: <List of={f.said} /> };
      case 'link':
        return { line: t('tower.dt.found.link'), more: <List of={f.said} /> };
      case 'lists':
        return {
          line: t('tower.dt.found.lists', { n: f.n }),
          more: onMend ? (
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onMend}>
              {t('tower.dt.found.lists.go')}
            </button>
          ) : null,
        };
      case 'headings':
        return { line: t('tower.dt.found.headings', { number, n: f.n }) };
      case 'overtaken':
        return { line: t('tower.dt.found.overtaken', { number }) };
      case 'figure':
        return { line: t('tower.dt.found.figure'), more: f.pairs.map((p) => <SentenceChange key={p.is} {...p} />) };
      case 'fresh':
        return { line: t(e.country ? 'tower.dt.found.figures' : 'tower.dt.found.fresh'), more: <List of={f.said} /> };
      case 'company':
        return { line: t(where ? 'tower.dt.found.company' : 'tower.dt.found.companyAll', { company: f.name, country: countryNameIn(f.country, locale), where: where ?? '' }) };
      case 'noCompany':
        return { line: t('tower.dt.found.noCompany', { country: where ?? '', names: f.names.join(', ') }) };
      default:
        return { line: t('tower.dt.found.parts', { number }), more: <List of={f.names} /> };
    }
  };
  return (
    <ul class="twr-found">
      {found.map((f) => {
        const { line, more } = said(f);
        return (
          <li key={f.kind + (f.kind === 'company' ? f.country : '')} data-found={f.kind}>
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
const List = ({ of }: { of: string[] }) => (
  <ul class="twr-found__said">
    {of.map((s) => (
      <li key={s} dir="auto">{s}</li>
    ))}
  </ul>
);

type Tab = 'write' | 'preview' | 'changes';

function TextPart(p: TextCtx) {
  const { e, where, companies, setDraft, goTo } = p;
  const t = useT();
  const d = p.draft;
  const [tab, setTab] = useState<Tab>(d?.system ? 'changes' : 'write');
  const words = d ? wordsOf(d, e) : null;
  const gone = Boolean(d && overtaken(d, e));
  const found = useMemo(() => (words ? findIn(words, e, companies, gone) : []), [words?.title, words?.body, e, companies, gone]);
  if (e.pending || e.next) return <Elsewhere e={e} goTo={goTo} />;
  if (!d || !words) return <NotYet said={t('tower.dt.text.first')} go={t('tower.dt.look')} onGo={() => goTo('look')} />;
  if (systemMoved(d, e)) {
    const again = () => {
      if (e.system?.reads) return setDraft({ ...d, system: e.system.reads, looked: undefined });
      setDraft(null);
      goTo('look');
    };
    return <NotYet said={t(e.system?.reads ? 'tower.dt.system.moved' : 'tower.dt.system.done')} go={t(e.system?.reads ? 'tower.dt.system.again' : 'tower.dt.look')} onGo={again} />;
  }
  const set = (over: Partial<TextDraft>) => setDraft({ ...d, ...over });
  const { current } = e;
  const same = sameAsNow(words, e);
  const mend = mustMend(found);
  const looked = found.length > 0 && d.looked === foundKey(found);
  const own = !d.system;
  const tabs: Tab[] = [...(own ? (['write'] as const) : []), 'preview', ...(current ? (['changes'] as const) : [])];
  const shown = tabs.includes(tab) ? tab : tabs[0];
  // One thing at a time, in the order of the page: what still has to be done before it goes on.
  const wants: MessageKey | null = !words.title.trim()
    ? 'tower.docs.needTitle'
    : !words.body.trim()
      ? 'tower.docs.needText'
      : same
        ? 'tower.docs.nothingChanged'
        : mend
          ? 'tower.dt.wants.mend'
          : found.length && !looked
            ? 'tower.dt.wants.look'
            : own && d.from.trim().length < 2
              ? 'tower.dt.wants.from'
              : null;
  return (
    <>
      <p>{own ? t('tower.dt.text.lede') : t('tower.dt.text.system', { number: current?.number ?? 0 })}</p>
      {own ? (
        <label class="cfield">
          <span class="cfield__label">{t('tower.docs.f.title')}</span>
          <input id="dt-title" dir="auto" class="cinput" value={d.title} maxLength={120} onInput={(x) => set({ title: x.currentTarget.value })} />
        </label>
      ) : null}
      <div class="docs__tabs" role="tablist">
        {tabs.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={shown === k} class={`cbtn cbtn--sm ${shown === k ? 'cbtn--primary' : 'cbtn--ghost'}`} onClick={() => setTab(k)}>
            {t(`tower.docs.tab.${k}` as const)}
          </button>
        ))}
      </div>
      {shown === 'write' ? (
        <label class="cfield">
          <span class="cfield__label">{t('tower.docs.f.body')}</span>
          <textarea id="dt-body" dir="auto" class="cinput docs__text" rows={20} value={d.body} onInput={(x) => set({ body: x.currentTarget.value })} />
          <span class="chint">{t('tower.docs.f.bodyHint')}</span>
        </label>
      ) : shown === 'preview' ? (
        <div class="docs__view">
          <Markdown text={words.body} class="md docs__md" page={sitePage} />
        </div>
      ) : current ? (
        <>
          <p class="chint">{t('tower.dt.key', { number: current.number ?? 0 })}</p>
          <TextChanges before={current} after={words} />
        </>
      ) : null}
      {own ? null : (
        <div>
          <button type="button" class="cbtn cbtn--ghost" onClick={() => (set({ title: words.title, body: words.body, note: words.note, system: undefined, looked: undefined }), setTab('write'))}>
            {t('tower.dt.text.change')}
          </button>
        </div>
      )}
      {words.body.trim() && !same ? (
        found.length ? (
          <section class="twr-before" data-check>
            <p class="twr-clear__t">{t('tower.dt.found')}</p>
            <FoundList found={found} e={e} where={where} onMend={own ? () => set({ body: mendLists(d.body) }) : undefined} />
            {mend ? null : (
              <label class="checkline">
                <input id="dt-looked" type="checkbox" checked={looked} onChange={(x) => set({ looked: x.currentTarget.checked ? foundKey(found) : undefined })} />
                <span>{t('tower.dt.looked')}</span>
              </label>
            )}
          </section>
        ) : (
          <Done>{t('tower.dt.found.none')}</Done>
        )
      ) : null}
      {own ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t('tower.dt.from')}</span>
            <input id="dt-from" class="cinput" maxLength={200} value={d.from} onInput={(x) => set({ from: x.currentTarget.value })} />
          </label>
          <p class="chint">{t('tower.dt.from.hint')}</p>
          <label class="cfield">
            <span class="cfield__label">{t('tower.fx.link')}</span>
            <input id="dt-link" class="cinput" type="url" inputMode="url" autoComplete="off" maxLength={500} placeholder="https://" value={d.link} onInput={(x) => set({ link: x.currentTarget.value })} />
          </label>
          {linkFits(d.link) ? null : <p class="cerr">{t('tower.fx.link.bad')}</p>}
        </>
      ) : null}
      {wants ? <p class="chint">{t(wants)}</p> : null}
      <OnFoot onBack={() => goTo('look')} onNext={() => goTo('say')} primary disabled={!textReady(d, e, companies)} />
    </>
  );
}

/* ------------------------------------------------------------------------------------- 3. what people read -- */

/** What changed, folded under how much it is: read by whoever writes the note beside it. */
function ChangesFold({ before, after, open }: { before: DocVersion; after: { title: string; body: string }; open?: boolean }) {
  const t = useT();
  return (
    <details open={open}>
      <summary>{t('tower.dt.changes', diffCounts(textDiff(before.body, after.body)))}</summary>
      <p class="chint">{t('tower.dt.key', { number: before.number ?? 0 })}</p>
      <TextChanges before={before} after={after} />
    </details>
  );
}

function SayPart(p: TextCtx) {
  const { e, name, companies, draft: d, setDraft, goTo } = p;
  const t = useT();
  if (e.pending || e.next) return <Elsewhere e={e} goTo={goTo} />;
  if (!d || !textReady(d, e, companies)) return <NotYet said={t('tower.dt.say.first')} go={t('tower.dt.text')} onGo={() => goTo('text')} />;
  const words = wordsOf(d, e);
  const unsaid = e.current ? unsaidFigures(e.current.body, words.body, words.note) : [];
  return (
    <>
      <p>{t(d.system ? 'tower.dt.say.system' : 'tower.dt.say.lede')}</p>
      {e.current ? <ChangesFold before={e.current} after={words} /> : null}
      {d.system ? null : (
        <label class="cfield">
          <span class="cfield__label">{t('tower.docs.f.note')}</span>
          <textarea id="dt-note" dir="auto" class="cinput" rows={4} maxLength={1000} value={d.note} onInput={(x) => setDraft({ ...d, note: x.currentTarget.value })} />
        </label>
      )}
      {unsaid.length && words.note.trim() && !d.system ? (
        <div class="twr-fxwarn" data-unsaid>
          <p>{t('tower.dt.unsaid')}</p>
          {unsaid.map((u) => (
            <SentenceChange key={u.is} {...u} />
          ))}
        </div>
      ) : null}
      {words.note.trim() ? (
        <div class="docs__view">
          <p class="chint">{t('tower.dt.reads')}</p>
          <p class="docs__note">
            <b>{t(e.current ? 'tower.dt.bell.new' : 'tower.dt.bell.first', { text: name })}</b>
          </p>
          <p class="docs__note" dir="auto">{words.note}</p>
        </div>
      ) : null}
      <OnFoot onBack={() => goTo('text')} onNext={() => goTo('ask')} primary disabled={!noteReady(d, e)} />
    </>
  );
}

/* --------------------------------------------------------------------------- 4. who agrees, and from when -- */

const WHEN: Record<Notice, MessageKey> = { 0: 'tower.dt.when.now', 15: 'tower.dt.when.ahead', 30: 'tower.dt.when.ahead' };

function AskPart(p: TextCtx) {
  const { e, name, where, companies, seconds, draft: d, setDraft, busy, act, goTo, api, by } = p;
  const t = useT();
  if (e.pending || e.next) return <Elsewhere e={e} goTo={goTo} />;
  if (!d || !textReady(d, e, companies)) return <NotYet said={t('tower.dt.say.first')} go={t('tower.dt.text')} onGo={() => goTo('text')} />;
  if (!noteReady(d, e)) return <NotYet said={t('tower.dt.ask.first')} go={t('tower.dt.say')} onGo={() => goTo('say')} />;
  const words = wordsOf(d, e);
  const fixed = Boolean(d.system) || !e.current;
  const asks = e.current ? words.asks : true;
  const doubts = doubtsOf(e, words.body, asks, d.notice, Boolean(d.system));
  const set = (over: Partial<TextDraft>) => setDraft({ ...d, ...over });
  const send = () => {
    const ahead = d.notice ? { noticeDays: d.notice } : {};
    const call = d.system
      ? api.proposeSystemText(e.kind, d.system, by, d.notice || undefined)
      : api.proposeDocument(e.kind, { title: d.title.trim(), body: d.body, changeNote: d.note.trim(), askAgain: asks ?? true, from: d.from.trim(), ...(d.link.trim() ? { link: d.link.trim() } : {}), ...ahead, ...(e.country ? { country: e.country } : {}), ...(by ? { by } : {}) });
    void act(call, t('tower.dt.sent'), 'second').then((ok) => ok && setDraft(null));
  };
  return (
    <>
      {fixed ? (
        <p>{e.current ? t(asks ? 'tower.docs.systemPublishAsks' : 'tower.docs.systemPublishNoAsk') : t('tower.docs.firstAsks', { country: where ?? '' })}</p>
      ) : (
        <>
          <p>{t('tower.dt.asks')}</p>
          <div class="twr-choices" role="radiogroup" aria-label={t('tower.dt.asks')}>
            <Choice on={d.asks === true} name={t('tower.dt.asks.yes')} is={t('tower.dt.asks.yes.is', { n: e.agreedEver ?? 0 })} onPick={() => set({ asks: true })} />
            <Choice on={d.asks === false} name={t('tower.dt.asks.no')} is={t('tower.dt.asks.no.is')} onPick={() => set({ asks: false })} />
          </div>
        </>
      )}
      {doubts.map((x) =>
        x.kind === 'figures' ? (
          <div key="figures" class="twr-fxwarn" data-doubt="figures">
            <p>{t('tower.dt.doubt.figures')}</p>
            {x.pairs.map((u) => (
              <SentenceChange key={u.is} {...u} />
            ))}
          </div>
        ) : x.kind === 'few' ? (
          <p key="few" class="twr-fxwarn" data-doubt="few">
            {t('tower.dt.doubt.few', { n: x.n })}
          </p>
        ) : null,
      )}
      <p>
        {t('tower.dt.when')} <Lookup of="ahead" />
      </p>
      <div class="twr-choices" role="radiogroup" aria-label={t('tower.dt.when')}>
        {NOTICE.map((n) => (
          <Choice key={n} on={d.notice === n} name={t(WHEN[n], { n })} is={n ? t('tower.dt.when.ahead.is', { day: stampDay(startsOnAfter(n)) }) : t('tower.dt.when.now.is')} onPick={() => set({ notice: n })} />
        ))}
      </div>
      {doubts.some((x) => x.kind === 'early') ? <NotYet said={t('tower.dt.doubt.early')} go={t('tower.dt.when.ahead', { n: 15 })} onGo={() => set({ notice: 15 })} /> : null}
      {seconds && !seconds.length ? <WhoSecond names={[]} /> : null}
      <BeforeItHappens
        said={{
          what: `${name}. ${whatSaid(t, p)}`,
          who: forWhom(t, p),
          when: `${t('tower.dt.b.notYet')} ${d.notice === undefined ? '' : d.notice ? t('tower.dt.b.ahead', { n: d.notice }) : t('tower.dt.b.now')}`.trim(),
          told: `${seconds?.length ? t('tower.dt.b.toldSecond', { names: someOf(t, seconds) }) : t('tower.dt.b.toldAny')} ${t('tower.dt.b.told')} ${asks === undefined ? '' : askedSaid(t, e, asks)}`.trim(),
          undo: t('tower.dt.b.undoAsk'),
        }}
      >
        <button type="button" class="cbtn cbtn--primary" disabled={busy || !askReady(d, e)} onClick={send}>
          {t('tower.docs.systemSend')}
        </button>
        {askReady(d, e) ? null : <p class="chint">{t(asks === undefined ? 'tower.dt.wants.asks' : 'tower.dt.wants.when')}</p>}
      </BeforeItHappens>
      <OnFoot onBack={() => goTo('say')} />
    </>
  );
}

/* ------------------------------------------------------------------------------------ 5. the second person -- */

/** What was sent, whole: what is said of it, where it comes from, who agrees, from when, what stands out, and every change. */
function SentText({ e, where, companies, v }: Pick<TextCtx, 'e' | 'where' | 'companies'> & { v: DocVersion }) {
  const t = useT();
  const found = useMemo(() => findIn(v, e, companies, v.basedOn !== e.current?.versionId), [v, e, companies]);
  const doubts = doubtsOf(e, v.body, v.askAgain, v.noticeDays ?? 0, Boolean(v.system));
  return (
    <>
      <dl class="cons__facts">
        <Fact k={t('tower.dt.f.from')}>
          {v.system ? t('tower.dt.from.system') : (v.from ?? t('tower.dt.from.none'))}
          {v.link ? (
            <>
              {' '}
              <a class="twr-link" href={v.link} target="_blank" rel="noopener noreferrer">
                <Icon name="globe" size={16} />
                <span>{t('tower.fx.open')}</span>
              </a>
            </>
          ) : null}
        </Fact>
        <Fact k={t('tower.dt.f.note')}>
          <p dir="auto">{v.changeNote}</p>
        </Fact>
        <Fact k={t('tower.dt.f.asks')}>{askedSaid(t, e, v.askAgain)}</Fact>
        <Fact k={t('tower.dt.f.starts')}>{e.heldFor ? t('tower.dt.starts.held', { company: e.heldFor.company }) : v.noticeDays ? t('tower.dt.starts.ahead', { n: v.noticeDays, day: stampDay(startsOnAfter(v.noticeDays)) }) : t('tower.dt.starts.now')}</Fact>
      </dl>
      {v.outdated ? <p class="twr-fxwarn">{t('tower.dt.outdated')}</p> : null}
      {doubts.map((x) => (
        <p key={x.kind} class="twr-fxwarn" data-doubt={x.kind}>
          {x.kind === 'figures' ? t('tower.dt.doubt.figures') : x.kind === 'few' ? t('tower.dt.doubt.few', { n: x.n }) : t('tower.dt.doubt.early')}
        </p>
      ))}
      {found.length ? (
        <section class="twr-before" data-check>
          <p class="twr-clear__t">{t('tower.dt.found')}</p>
          <FoundList found={found} e={e} where={where} />
        </section>
      ) : (
        <Done>{t('tower.dt.found.none')}</Done>
      )}
      {e.current ? (
        <ChangesFold before={e.current} after={v} open />
      ) : (
        <div class="docs__view">
          <p class="chint">{t('tower.docs.firstVersion')}</p>
          <Markdown text={v.body} class="md docs__md" page={sitePage} />
        </div>
      )}
      <details>
        <summary>{t('tower.dt.whole')}</summary>
        <div class="docs__view">
          <Markdown text={v.body} class="md docs__md" page={sitePage} />
        </div>
      </details>
    </>
  );
}

function SecondPart(p: TextCtx) {
  const { e, name, seconds, may, busy, act, goTo, api, by } = p;
  const t = useT();
  const [read, setRead] = useState(false);
  const [held, setHeld] = useState(false);
  const [no, setNo] = useState(false);
  const v = e.pending;
  if (!v) {
    return (
      <>
        {e.next ? <Done>{t('tower.dt.saidYes', { by: e.next.decidedBy ?? '', date: stamp(e.next.decidedAt) })}</Done> : <NotYet said={t('tower.dt.second.none')} go={t('tower.dt.look')} onGo={() => goTo('look')} />}
        <OnFoot onBack={() => goTo('ask')} onNext={() => goTo('use')} primary={Boolean(e.next)} />
      </>
    );
  }
  const number = nextNumber(e);
  const decline = (why: string) =>
    void act(
      api.declineDocument(v.versionId, why, by).then((r) => {
        // Taken back by whoever wrote it, it is theirs again as they sent it; the system's own is chosen again with one press.
        if (!r.error && v.mine && !v.system) p.setDraft(draftText({ title: v.title, body: v.body, note: v.changeNote, from: v.from ?? '', link: v.link ?? '', asks: v.askAgain, notice: (v.noticeDays ?? 0) as Notice, ...(v.basedOn ? { basedOn: v.basedOn } : {}) }));
        return r;
      }),
      v.mine ? t('tower.dt.tookBack') : t('tower.dt.gaveBack', { by: v.writtenBy }),
      v.mine && !v.system ? 'text' : 'look',
    );
  const whyNot = <WhyNot label={t(v.mine ? 'tower.docs.withdrawWhy' : 'tower.dt.why.back')} hint={v.mine ? undefined : t('tower.fx.why.reads', { by: v.writtenBy })} go={t(v.mine ? 'tower.docs.withdraw' : 'tower.dt.giveBack')} busy={busy} onGo={decline} onClose={() => setNo(false)} />;
  if (v.mine) {
    return (
      <>
        <p>{e.heldFor ? t('tower.docs.held', { company: e.heldFor.company, country: p.where ?? '' }) : t('tower.dt.second.mine')}</p>
        {e.heldFor ? null : <WhoSecond names={seconds} />}
        <SentText {...p} v={v} />
        {no ? (
          whyNot
        ) : (
          <div>
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setNo(true)}>
              {t('tower.docs.withdraw')}
            </button>
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <p>{t('tower.dt.second.lede', { by: v.writtenBy, date: stamp(v.writtenAt) })}</p>
      <SentText {...p} v={v} />
      {e.heldFor ? (
        <p>{t('tower.docs.held', { company: e.heldFor.company, country: p.where ?? '' })}</p>
      ) : !may ? (
        <p>{t('tower.dt.notYours')}</p>
      ) : (
        <>
          <label class="checkline">
            <input id="dt-read" type="checkbox" checked={read} onChange={(x) => setRead(x.currentTarget.checked)} />
            <span>{t(e.current ? 'tower.dt.tick.read' : 'tower.dt.tick.readFirst')}</span>
          </label>
          {v.system ? null : (
            <label class="checkline">
              <input id="dt-held" type="checkbox" checked={held} onChange={(x) => setHeld(x.currentTarget.checked)} />
              <span>{v.from ? t('tower.dt.tick.held', { from: v.from }) : t('tower.dt.tick.heldNone')}</span>
            </label>
          )}
          <BeforeItHappens
            said={{
              what: `${name}. ${whatSaid(t, p)}`,
              who: forWhom(t, p),
              when: v.noticeDays ? t('tower.dt.starts.ahead', { n: v.noticeDays, day: stampDay(startsOnAfter(v.noticeDays)) }) : `${t('tower.zp.now')}.`,
              told: `${t('tower.dt.b.toldNow')} ${askedSaid(t, e, v.askAgain)} ${t('tower.dt.b.toldWriter', { by: v.writtenBy })}`,
              undo: t(v.noticeDays ? 'tower.dt.b.undoAhead' : 'tower.dt.b.undoNow'),
            }}
          >
            <button type="button" class="cbtn cbtn--primary" disabled={busy || !read || (!v.system && !held) || no} onClick={() => void act(api.publishDocument(v.versionId, by), t(v.noticeDays ? 'tower.dt.announced' : 'tower.dt.published', { number }), 'use')}>
              {t(v.noticeDays ? 'tower.dt.announce' : 'tower.docs.publish', { number })}
            </button>
            {no ? null : (
              <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setNo(true)}>
                {t('tower.dt.giveBack')}
              </button>
            )}
          </BeforeItHappens>
        </>
      )}
      {no || (e.heldFor && may) ? whyNot : null}
    </>
  );
}

/* --------------------------------------------------------------------------------------------- 6. in use -- */

function UsePart(p: TextCtx) {
  const { e, may, busy, act, goTo, api, by } = p;
  const t = useT();
  const [no, setNo] = useState(false);
  const { next, current } = e;
  return (
    <>
      {next ? (
        <>
          <p class="twr-line">
            <Icon name="clock" size={16} />
            <span>{t(current ? 'tower.dt.comes.until' : 'tower.dt.comes', { number: next.number ?? 0, day: stampDay(next.startsOn), current: current?.number ?? 0 })}</span>
          </p>
          <dl class="cons__facts">
            <Fact k={t('tower.dt.f.note')}>
              <p dir="auto">{next.changeNote}</p>
            </Fact>
            <Fact k={t('tower.dt.f.asks')}>{askedSaid(t, e, next.askAgain)}</Fact>
            <Fact k={t('tower.dt.f.by')}>{t('tower.dt.by.two', { writer: next.writtenBy, publisher: next.decidedBy ?? '' })}</Fact>
          </dl>
          {current ? <ChangesFold before={current} after={next} /> : null}
          {!may ? null : no ? (
            <WhyNot label={t('tower.docs.withdrawWhy')} hint={t('tower.dt.why.coming')} go={t('tower.dt.takeBack')} busy={busy} onGo={(why) => void act(api.declineDocument(next.versionId, why, by), t('tower.dt.notComing'), 'look')} onClose={() => setNo(false)} />
          ) : (
            <div>
              <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setNo(true)}>
                {t('tower.dt.takeBack')}
              </button>
            </div>
          )}
        </>
      ) : null}
      {current ? (
        <>
          <Done>{t('tower.dt.inUse', { number: current.number ?? 0, day: stampDay(current.publishedAt ?? current.writtenAt) })}</Done>
          <dl class="cons__facts">
            <Fact k={t('tower.dt.f.agreed')}>{t('tower.dt.agreed', { n: e.agreedEver ?? 0, now: current.agreed ?? 0 })}</Fact>
            <Fact k={t('tower.dt.f.for')}>{forWhom(t, p)}</Fact>
          </dl>
          <PageLink e={e} />
        </>
      ) : next ? null : (
        <NotYet said={t('tower.docs.notPublished')} go={t('tower.dt.look')} onGo={() => goTo('look')} />
      )}
      {e.versions.length ? <Versions e={e} /> : null}
      <OnFoot onBack={() => goTo('second')} />
    </>
  );
}

const STATE_TAG: Record<DocVersion['status'], string> = { published: 'ctag--ok', proposed: 'ctag--warn', announced: 'ctag--info', declined: 'ctag--quiet' };

/** Every version there ever was, the ones that were not published too: read, and compared with the one before it. */
function Versions({ e }: Pick<TextCtx, 'e'>) {
  const t = useT();
  const [view, setView] = useState<{ versionId: string; mode: 'read' | 'compare' } | null>(null);
  const published = e.versions.filter((v) => v.status === 'published');
  const previousOf = (v: DocVersion): DocVersion | undefined => (v.status === 'proposed' || v.status === 'announced' ? e.current : v.number ? published.find((x) => x.number === v.number! - 1) : undefined);
  const opened = view ? e.versions.find((v) => v.versionId === view.versionId) : undefined;
  const before = opened && previousOf(opened);
  const show = (versionId: string, mode: 'read' | 'compare') => setView(view?.versionId === versionId && view.mode === mode ? null : { versionId, mode });
  return (
    <section class="docs__versions">
      <h3 class="cons__panelt">{t('tower.docs.history', { n: e.versions.length })}</h3>
      <Listing rows={e.versions} words={(v) => [v.number, v.status, v.writtenBy, v.decidedBy, v.changeNote, v.reason]}>
        {(shown) => (
          <Queue
            rows={shown}
            rowKey={(v) => v.versionId}
            cols={[
              {
                head: t('tower.col.state'),
                cell: (v) => (
                  <>
                    <span class={`ctag ${STATE_TAG[v.status]}`}>{t(`tower.docs.status.${v.status}` as const)}</span>
                    {v.askAgain ? <span class="ctag ctag--info">{t('tower.docs.asksAgain')}</span> : null}
                  </>
                ),
              },
              { head: t('tower.col.name'), lead: true, cell: (v) => (v.number ? t('tower.docs.version', { number: v.number }) : t('tower.docs.unnumbered')), sub: (v) => (v.number ? t('tower.docs.agreed', { n: v.agreed ?? 0 }) : null) },
              {
                head: t('tower.col.details'),
                words: true,
                cell: (v) => v.changeNote,
                sub: (v) => {
                  const was = previousOf(v);
                  return (
                    <>
                      {t('tower.docs.writtenBy', { writer: v.writtenBy, when: stampDay(v.writtenAt) })}
                      {v.decidedBy ? ` · ${t(v.status === 'declined' ? 'tower.docs.declinedOn' : 'tower.docs.publishedOn', { who: v.decidedBy, when: stampDay(v.decidedAt ?? '') })}` : ''}
                      {was ? ` · ${t('tower.docs.counts', diffCounts(textDiff(was.body, v.body)))}` : ''}
                      {v.reason ? ` · ${t('tower.docs.why', { reason: v.reason })}` : ''}
                    </>
                  );
                },
              },
              {
                head: t('tower.col.act'),
                cell: (v) => (
                  <span class="docs__rowacts">
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-pressed={view?.versionId === v.versionId && view.mode === 'read'} onClick={() => show(v.versionId, 'read')}>
                      {t('tower.docs.read')}
                    </button>
                    {previousOf(v) ? (
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-pressed={view?.versionId === v.versionId && view.mode === 'compare'} onClick={() => show(v.versionId, 'compare')}>
                        {t('tower.docs.compare')}
                      </button>
                    ) : null}
                  </span>
                ),
              },
            ]}
          />
        )}
      </Listing>
      {opened ? (
        <div class="docs__view">
          <p class="docs__line">
            <span class="ctag ctag--quiet">{opened.number ? t('tower.docs.version', { number: opened.number }) : t('tower.docs.unnumbered')}</span> {opened.title}
          </p>
          {view?.mode === 'compare' && before ? <TextChanges before={before} after={opened} /> : <Markdown text={opened.body} class="md docs__md" page={sitePage} />}
        </div>
      ) : null}
    </section>
  );
}
