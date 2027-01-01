import { useCallback, useEffect, useState } from 'preact/hooks';
import { useLocale, useT } from '../../../shared/i18n';
import { ErrorNote, Icon, Listing } from '../../../shared/ui';
import { countryNameIn } from '../../../shared/documents/documents';
import { sitePage } from '../../../shared/frontDoor';
import { narrow, type SbgError } from '../../../lib/sbg';
import { ConsolePick } from '../ConsolePick';
import { Queue } from '../Queue';
import { emptyEntry, kindAndCountry, readDraft, textKey, KINDS, type DocEntry, type DocumentKind, type NamedCompany, type TextStep } from '../documentSteps';
import { stampDay } from '../stamp';
import { holdsEvery } from '../staffCountries';
import type { TowerActions, TowerState } from '../useTowerApp';
import { CountrySelect, useCountryAtlas } from './CountrySelect';
import { DocumentSteps } from './DocumentSteps';

/**
 * THE TERMS OF USE, YOUR DATA, AND COOKIES — written here, published by two, every version kept (the user, 2026-10-25:
 * "the text can be drafted and inserted but need cms from the staff console and it's usual track of changes
 * timestamped etc.").
 *
 * A document is never edited in place. A change is a new version: written by one member of staff with a note saying
 * what changed, published by a DIFFERENT one, or given back with a reason. Each version says who wrote it and when, who
 * published it and when, how many people agreed to it — and can be read, and compared with the one before it, line by
 * line and word by word.
 *
 * GENERAL, AND EACH COUNTRY'S OWN (the user, 2026-10-25: "every country needs it's specific adjustments, so there will
 * be the general terms of use, global, and specific terms of use"): the general texts first, which everybody agrees to;
 * then each country's own, which everybody there agrees to as well.
 *
 * 2027-01-01 — what is DONE with a text is done step by step (DocumentSteps.tsx), one text at a time; this page says how each stands, and its
 * one button says what waits there. `asked`: the text a staff notice opened (`?go=documents&doc=terms@KE`).
 */

interface Texts {
  items: DocEntry[] | null;
  companies: NamedCompany[];
  error: SbgError | null;
  load: () => Promise<void>;
}

/** Every text as it stands, read again when somebody comes back to it: a page left open over a release showed the text of the release before. */
function useTexts(actions: TowerActions): Texts {
  const client = actions.client();
  const [read, setRead] = useState<{ items: DocEntry[]; companies: NamedCompany[] } | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const load = useCallback(async () => {
    if (!client) return;
    const r = await client.api.documents();
    if (r.error) return setError(r.error);
    setError(null);
    const d = narrow<{ items: DocEntry[]; companies?: NamedCompany[] }>(r.data);
    setRead({ items: d?.items ?? [], companies: d?.companies ?? [] });
  }, [client]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [load]);
  return { items: read?.items ?? null, companies: read?.companies ?? [], error, load };
}

/** The line of a text, or the one it will have: a country's before anything was written on it. Nothing where no such text is read here. */
function lineOf(items: DocEntry[], key: string): DocEntry | undefined {
  const found = items.find((e) => e.key === key);
  const named = found ? null : kindAndCountry(key);
  return found ?? (named?.country ? emptyEntry(named.kind, named.country) : undefined);
}
/** A text is published and taken back by whoever works in every country (the server holds to it): said before they press, not after. */
const mayPublish = (who: TowerState['who']): boolean => !who?.roles || (who.roles.includes('admin') && holdsEvery(who.countries));

/** The same steps from a country being opened: read by themselves, and left again to that country. */
export function CountryTextSteps({ state, actions, country, onLeave }: { state: TowerState; actions: TowerActions; country: string; onLeave: () => void }) {
  const t = useT();
  const client = actions.client();
  const { items, companies, error, load } = useTexts(actions);
  const e = items && lineOf(items, textKey('terms', country));
  if (client && items && e) return <DocumentSteps key={e.key} e={e} companies={companies} seconds={items.find((i) => i.seconds)?.seconds ?? null} may={mayPublish(state.who)} api={client.api} by={state.who?.name} reload={load} onLeave={onLeave} />;
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.docs.kind.terms')}</h1>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onLeave}>
          <Icon name="arrowLeft" size={16} />
          {t('tower.steps.leave')}
        </button>
      </header>
      {error ? <ErrorNote error={error} onRetry={() => void load()} showDetail /> : <p class="cons__empty">{t('tower.imports.loading')}</p>}
    </>
  );
}

export function DocumentsScreen({ state, actions, asked }: { state: TowerState; actions: TowerActions; asked?: { key: string; seq: number } | null }) {
  const t = useT();
  const locale = useLocale();
  const client = actions.client();
  const { items, companies, error, load } = useTexts(actions);
  const [open, setOpen] = useState<{ key: string; step?: TextStep; seq: number } | null>(null);
  const openSteps = (key: string, step?: TextStep) => setOpen((was) => ({ key, step, seq: (was?.seq ?? 0) + 1 }));
  useEffect(() => {
    if (asked) openSteps(asked.key);
  }, [asked?.seq]);

  const entry = open && items ? lineOf(items, open.key) : undefined;
  if (client && items && open && entry) {
    return (
      <DocumentSteps
        key={`${open.key}:${open.seq}`}
        e={entry}
        companies={companies}
        // Who could be the second person is the same for every text: a line not written yet has none of its own.
        seconds={items.find((i) => i.seconds)?.seconds ?? null}
        may={mayPublish(state.who)}
        openAt={open.step}
        api={client.api}
        by={state.who?.name}
        reload={load}
        onLeave={() => setOpen(null)}
      />
    );
  }

  const nameOf = (code: string) => countryNameIn(code, locale);
  const kindOf = (kind: DocumentKind) => t(`tower.docs.kind.${kind}` as const);
  const general = items?.filter((e) => !e.country) ?? [];
  const own = (items?.filter((e) => e.country) ?? []).sort((a, b) => nameOf(a.country!).localeCompare(nameOf(b.country!), locale) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.docs.title')}</h1>
        <p class="cons__lede">{t('tower.docs.lede')}</p>
      </header>
      {error ? <ErrorNote error={error} onRetry={() => void load()} showDetail /> : null}
      {items === null ? (
        error ? null : <p class="cons__empty">{t('tower.imports.loading')}</p>
      ) : (
        <>
          {/* 2026-12-28 — a colleague of one country is not handed the general texts: no heading then, never one over nothing. */}
          {general.length ? (
            <section class="cons__panel">
              <h2 class="cons__panelt">{t('tower.docs.generalTitle')}</h2>
              <p class="chint">{t('tower.docs.generalLede')}</p>
              <TextTable rows={general} who={state.who} lead={(e) => kindOf(e.kind)} onSteps={openSteps} />
            </section>
          ) : null}
          <section class="cons__panel">
            <h2 class="cons__panelt">{t('tower.docs.countriesTitle')}</h2>
            <p class="chint">{t('tower.docs.countriesLede')}</p>
            {own.length ? (
              <Listing rows={own} words={(e) => [e.country, nameOf(e.country!), kindOf(e.kind)]}>
                {(shown) => <TextTable rows={shown} who={state.who} lead={(e) => nameOf(e.country!)} sub={(e) => kindOf(e.kind)} onSteps={openSteps} />}
              </Listing>
            ) : null}
            <NewCountryText client={client} onSteps={openSteps} />
          </section>
        </>
      )}
    </>
  );
}

/** A country's first text, or its next one: which country and which document, and the steps open at it. */
function NewCountryText({ client, onSteps }: { client: ReturnType<TowerActions['client']>; onSteps: (key: string) => void }) {
  const t = useT();
  const atlas = useCountryAtlas(client?.api as never);
  const [adding, setAdding] = useState(false);
  const [country, setCountry] = useState('');
  const [kind, setKind] = useState<DocumentKind>('terms');
  if (!adding) {
    return (
      <div class="docs__rowacts">
        <button type="button" class="cbtn cbtn--ghost" onClick={() => setAdding(true)}>
          {t('tower.docs.addCountry')}
        </button>
      </div>
    );
  }
  return (
    <div class="twr-before twr-before--wide">
      <div class="docs__pick">
        <CountrySelect value={country} onChange={setCountry} label={t('tower.docs.f.country')} options={atlas} />
        <ConsolePick label={t('tower.docs.f.kind')} value={kind} onChange={(v) => setKind(v as DocumentKind)} options={KINDS.map((k) => ({ value: k, label: t(`tower.docs.kind.${k}` as const) }))} />
      </div>
      <span class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary" disabled={!country} onClick={() => onSteps(textKey(kind, country))}>
          {t('common.next')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" onClick={() => setAdding(false)}>
          {t('common.cancel')}
        </button>
      </span>
    </div>
  );
}

/** The texts, one a row: what is in use, what waits or comes, what a release changed, and the way in. */
function TextTable({ rows, who, lead, sub, onSteps }: { rows: DocEntry[]; who: TowerState['who']; lead: (e: DocEntry) => string; sub?: (e: DocEntry) => string; onSteps: (key: string, step?: TextStep) => void }) {
  const t = useT();
  return (
    <Queue
      rows={rows}
      rowKey={(e) => e.key}
      rowProps={(e) => ({ 'data-text': e.key })}
      cols={[
        {
          head: t('tower.col.state'),
          cell: (e) => (
            <>
              <span class={`ctag ${e.current ? 'ctag--ok' : 'ctag--quiet'}`}>{e.current ? t('tower.docs.version', { number: e.current.number ?? 0 }) : t('tower.docs.notPublished')}</span>
              {e.pending ? <span class="ctag ctag--warn">{t('tower.docs.waiting')}</span> : e.next ? <span class="ctag ctag--info">{t('tower.dt.row.comes', { day: stampDay(e.next.startsOn) })}</span> : null}
              {e.system && !e.pending && !e.next ? <span class="ctag ctag--warn">{t('tower.docs.systemTag')}</span> : null}
            </>
          ),
        },
        {
          head: t('tower.col.name'),
          lead: true,
          cell: lead,
          sub: (e) => (
            <>
              {sub ? `${sub(e)} · ` : ''}
              <a class="docs__path" href={sitePage(e.path)} target="_blank" rel="noopener noreferrer">
                {e.path}
              </a>
            </>
          ),
        },
        {
          head: t('tower.col.details'),
          words: true,
          cell: (e) => (e.current ? `${t('tower.dt.since', { number: e.current.number ?? 0, day: stampDay(e.current.publishedAt ?? e.current.writtenAt) })} · ${t('tower.docs.agreed', { n: e.current.agreed ?? 0 })}` : t('tower.dt.row.none')),
          sub: (e) =>
            e.pending || e.next ? t('tower.dt.row.by', { by: (e.pending ?? e.next)!.writtenBy, day: stampDay((e.pending ?? e.next)!.writtenAt) }) : e.system ? (e.system.since ? t('tower.dt.system.since', { day: stampDay(e.system.since) }) : t('tower.dt.system.other')) : null,
        },
        {
          head: t('tower.col.act'),
          cell: (e) => {
            const theirs = Boolean(e.pending && !e.pending.mine && !e.heldFor && mayPublish(who));
            const begun = !e.pending && !e.next && readDraft(e.key) !== null;
            const wrong = Boolean(e.system) && !e.pending && !e.next && !begun;
            // One button a row, that says what waits there; a text in order is written anew from it.
            const said = theirs ? 'tower.fx.row.decide' : e.pending || e.next ? 'tower.fx.row.see' : begun ? 'tower.zp.goOn' : wrong ? 'tower.dt.row.system' : 'tower.docs.write';
            return (
              <button type="button" class={`cbtn ${theirs || wrong || begun ? 'cbtn--primary' : 'cbtn--ghost'} cbtn--sm`} onClick={() => onSteps(e.key)}>
                {t(said)}
              </button>
            );
          },
        },
      ]}
    />
  );
}
