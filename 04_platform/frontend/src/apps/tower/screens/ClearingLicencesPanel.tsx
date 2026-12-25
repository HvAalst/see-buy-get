import { useCallback, useEffect, useState } from 'preact/hooks';
import { readerLocale, useT } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Listing } from '../../../shared/ui/Listing';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { countryNameIn } from '../../../shared/documents/documents';
import type { SbgError, components } from '../../../lib/sbg';
import { licenceParts, licenceStateKey } from '../../business/screens/LicenceParts';
import type { TowerActions } from '../useTowerApp';
import { stampDay } from '../stamp';
import { Queue } from '../Queue';

/*
 * 2026-12-11 — CLEARING LICENCES, AS STAFF CHECK THEM (the clearing-agent plan, part 3; D1, D4). A licence an agent recorded is
 * checked against the authority's own list by two different members of staff, each saying where they looked; one is enough to say
 * it is not there. Staff record a suspension the authority made, and its lifting, each with its source. Each row and each act is
 * for staff of the licence's own country (staff-country-sources).
 */

type StaffRow = components['schemas']['ClearingLicenceStaffRow'];
type View = components['schemas']['ClearingLicenceView'];
type Client = ReturnType<TowerActions['client']>;
type Result<T> = Promise<{ data?: T; error?: SbgError | null }>;

const dayOf = (v: string) => stampDay(v);

/** The licences waiting on a check, those checked once first named by who: tap one to open its company. */
export function LicencesWaitingPanel({ client, rev, onOpen }: { client: Client; rev: number; onOpen: (entityId: string) => void }) {
  const t = useT();
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  useEffect(() => {
    if (!client) return;
    void (client.api.clearingLicences() as unknown as Result<{ items: StaffRow[] }>).then((r) => setRows(r.error ? null : (r.data?.items ?? [])));
  }, [client, rev]);
  if (!rows) return null;
  // 2026-12-11 — a licence, or the renewal recorded beside a running one, waiting on a check (part 3's weaknesses).
  const waiting = rows.filter((r) => Boolean(r.waiting));
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.licence.waitingTitle')}</span>
        <span class="chint">{t('tower.biz.waitingCount', { n: waiting.length })}</span>
      </div>
      <p class="chint">{t('tower.licence.waitingLede')}</p>
      {waiting.length ? (
        <Listing rows={waiting} words={(r) => [r.name, r.country, r.number, r.authority]}>
          {(shown) => (
            <Queue
              rows={shown}
              rowKey={(r) => r.licenceId}
              onOpen={(r) => onOpen(r.entityId)}
              cols={[
                { head: t('tower.col.state'), cell: (r) => <span class={ctag(r.waiting === 'checking' ? 'info' : 'warn')}>{t(licenceStateKey({ state: r.waiting ?? r.state }))}</span> },
                { head: t('tower.col.company'), lead: true, cell: (r) => r.name },
                { head: t('tower.col.country'), cell: (r) => countryNameIn(r.country, readerLocale() ?? 'en') },
                { head: t('tower.company.f.authority'), cell: (r) => r.authority },
                {
                  head: t('tower.col.number'),
                  cell: (r) => (r.renewal && r.waiting ? r.renewal.number : r.number),
                  sub: (r) => (r.renewal && r.waiting ? t('tower.licence.renewalWaits', { number: r.number }) : null),
                },
                { head: t('tower.col.who'), words: true, cell: (r) => (r.firstBy ? t('tower.licence.firstBy', { who: r.firstBy }) : null) },
              ]}
            />
          )}
        </Listing>
      ) : (
        <p class="cons__empty">{t('tower.licence.waitingNone')}</p>
      )}
    </section>
  );
}

type Act = { licence: View; kind: 'check' | 'suspend' | 'lift'; outcome: 'matches' | 'not_found'; source: string; reason: string; note: string };

/** One company's licences on its page: what each says, who checked it, and the acts staff may take. */
export function StaffLicences({ entityId, client, onChanged }: { entityId: string; client: Client; onChanged: () => void }) {
  const t = useT();
  const [items, setItems] = useState<View[] | null>(null);
  const [act, setAct] = useState<Act | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!client) return;
    const r = await (client.api.clearingLicencesOf(entityId) as unknown as Result<{ items: View[] }>);
    setItems(r.error ? null : (r.data?.items ?? []));
  }, [client, entityId]);
  useEffect(() => void load(), [load]);
  if (!client || !items || !items.length) return null;
  const open = (licence: View, kind: Act['kind'], outcome: Act['outcome'] = 'matches') => {
    setError(null);
    setAct({ licence, kind, outcome, source: licence.list && kind === 'check' ? licence.list : '', reason: '', note: '' });
  };
  // What each licence says, in the words the agent reads and the console's own notation for a day.
  const said = (l: View) => licenceParts(l, t, dayOf);
  const ready = act ? act.source.trim().length >= 3 && (act.kind === 'check' || act.reason.trim().length >= 3) : false;
  const send = async () => {
    if (!act || !ready) return;
    setBusy(true);
    setError(null);
    const { licence: l } = act;
    const call =
      act.kind === 'check'
        ? client.api.checkClearingLicence(entityId, l.country, { outcome: act.outcome, source: act.source.trim(), ...(act.note.trim() ? { note: act.note.trim() } : {}) })
        : act.kind === 'suspend'
          ? client.api.suspendClearingLicence(entityId, l.country, { source: act.source.trim(), reason: act.reason.trim() })
          : client.api.liftClearingLicence(entityId, l.country, { source: act.source.trim(), reason: act.reason.trim() });
    const r = (await call) as unknown as { error?: SbgError | null };
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    setAct(null);
    await load();
    onChanged();
  };
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.licence.title')}</span>
      </div>
      {/* The same words the agent reads on its card (licenceParts), a fact a column; who checked it and where they looked under them. */}
      <Queue
        rows={items}
        rowKey={(l) => l.licenceId}
        cols={[
          { head: t('tower.col.state'), cell: (l) => <span class={ctag(said(l).tone)}>{said(l).state}</span> },
          { head: t('tower.col.country'), lead: true, cell: (l) => said(l).country },
          { head: t('tower.company.f.authority'), cell: (l) => l.authority },
          { head: t('tower.col.number'), cell: (l) => <span class="ctbl__mono">{said(l).number}</span> },
          {
            head: t('tower.col.details'),
            words: true,
            cell: (l) => {
              const w = said(l);
              return (
                <span class="ctbl__lines">
                  {w.outcome ? <span>{w.outcome}</span> : null}
                  <span>{w.may}</span>
                  {w.runsOut ? (
                    <span>
                      <span class={ctag('warn')}>{t('business.licence.runsOutTag')}</span> {w.runsOut}
                    </span>
                  ) : null}
                  {w.renewal ? (
                    <span>
                      <span class={ctag(w.renewal.tone)}>{w.renewal.state}</span> {w.renewal.line}
                    </span>
                  ) : null}
                </span>
              );
            },
            sub: (l) =>
              l.checks.length || l.renewal?.checks.length || l.suspended ? (
                <span class="ctbl__lines">
                  {l.checks.map((k) => (
                    <span key={k.at + (k.by ?? '')}>
                      {t(k.outcome === 'matches' ? 'tower.licence.checkedFound' : 'tower.licence.checkedNotFound', { who: k.by ?? '', date: dayOf(k.at), source: k.source })}
                    </span>
                  ))}
                  {l.renewal?.checks.map((k) => (
                    <span key={'r' + k.at + (k.by ?? '')}>
                      {t(k.outcome === 'matches' ? 'tower.licence.renewalFound' : 'tower.licence.renewalNotFound', { number: l.renewal!.number, who: k.by ?? '', date: dayOf(k.at), source: k.source })}
                    </span>
                  ))}
                  {l.suspended ? <span>{t('tower.licence.suspendedBy', { who: l.suspended.by ?? '', date: dayOf(l.suspended.at), reason: l.suspended.reason, source: l.suspended.source })}</span> : null}
                </span>
              ) : null,
          },
          {
            head: t('tower.col.act'),
            cell: (l) =>
              act?.licence.licenceId !== l.licenceId ? (
              <span class="twr-panelend">
                {l.list ? (
                  <a class="cbtn cbtn--ghost cbtn--sm" href={l.list} target="_blank" rel="noopener noreferrer">
                    {t('tower.licence.openList')}
                  </a>
                ) : null}
                {l.waiting ? (
                  <>
                    <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => open(l, 'check', 'matches')}>
                      {t('tower.licence.matches')}
                    </button>
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => open(l, 'check', 'not_found')}>
                      {t('tower.licence.notFound')}
                    </button>
                  </>
                ) : null}
                {l.state !== 'suspended' ? (
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => open(l, 'suspend')}>
                    {t('tower.licence.suspend')}
                  </button>
                ) : (
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => open(l, 'lift')}>
                    {t('tower.licence.lift')}
                  </button>
                )}
              </span>
              ) : null,
          },
        ]}
        under={(l) =>
          act && act.licence.licenceId === l.licenceId ? (
              <div class="twr-knobs__row">
                {!l.list && act.kind === 'check' ? <p class="chint">{t('tower.licence.noList')}</p> : null}
                <label class="cfield">
                  <span class="cfield__label">{t('tower.licence.source')}</span>
                  <input class="cinput" value={act.source} maxLength={300} onInput={(e) => setAct({ ...act, source: (e.target as HTMLInputElement).value })} />
                  <span class="chint">{t('tower.licence.sourceHint')}</span>
                </label>
                {act.kind === 'check' ? (
                  <label class="cfield">
                    <span class="cfield__label">{t('tower.licence.note')}</span>
                    <input class="cinput" value={act.note} maxLength={300} onInput={(e) => setAct({ ...act, note: (e.target as HTMLInputElement).value })} />
                  </label>
                ) : (
                  <label class="cfield">
                    <span class="cfield__label">{t('tower.licence.reason')}</span>
                    <input class="cinput" value={act.reason} maxLength={300} onInput={(e) => setAct({ ...act, reason: (e.target as HTMLInputElement).value })} />
                  </label>
                )}
                {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
                <div class="twr-panelend">
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setAct(null)}>
                    {t('tower.licence.cancel')}
                  </button>
                  <button type="button" class={`cbtn cbtn--sm ${act.kind === 'suspend' || act.outcome === 'not_found' ? 'cbtn--danger' : 'cbtn--primary'}`} disabled={busy || !ready} onClick={() => void send()}>
                    {t(act.kind === 'check' ? (act.outcome === 'matches' ? 'tower.licence.matches' : 'tower.licence.notFound') : act.kind === 'suspend' ? 'tower.licence.suspend' : 'tower.licence.lift')}
                  </button>
                </div>
              </div>
          ) : null
        }
      />
    </section>
  );
}
