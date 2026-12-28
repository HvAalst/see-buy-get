import { ctag } from '../../../shared/ui/ctag';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Listing } from '../../../shared/ui/Listing';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { useT, type MessageKey } from '../../../shared/i18n';
import { ConsoleDetail } from '../ConsoleDetail';
import { DOCUMENT_LABEL, type CompanyDocument } from '../company';
import { approveBlock, stateTone, type BusinessRow } from '../businesses';
import { Gs1DisputesPanel } from './Gs1DisputesPanel';
import type { TowerActions, TowerState } from '../useTowerApp';
import { tabAtTheTap } from '../../../shared/openPage';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { quoteWho } from '../../../shared/quote';
import type { SbgError } from '../../../lib/sbg';
import type { components } from '../../../lib/sbg';
import { mandateWords } from '../../business/screens/MandateParts';
import { LicencesWaitingPanel, StaffLicences } from './ClearingLicencesPanel';
import { PaymentReportsPanel } from './PaymentReportsPanel';
import { ClearingJobsPanel } from './ClearingJobsPanel';
import { Queue } from '../Queue';
import { stampDay } from '../stamp';
import type { MandateView } from '../../business/clearing';
type DeskView = components['schemas']['DeskView'];

const STATE_LABEL: Record<BusinessRow['state'], MessageKey> = {
  unverified: 'tower.biz.state.unverified',
  asked: 'tower.biz.state.asked',
  checking: 'tower.biz.state.checking',
  verified: 'tower.biz.state.verified',
  refused: 'tower.biz.state.refused',
};
const BLOCK: Record<Exclude<ReturnType<typeof approveBlock>, null>, MessageKey> = {
  papers: 'tower.biz.block.papers',
  same: 'tower.biz.block.same',
  notAsked: 'tower.biz.block.notAsked',
  done: 'tower.biz.block.done',
};
const CHECK_PAPERS = ['certificate_of_incorporation', 'representative_id'] as const;

/**
 * B1 — CUSTOMERS' BUSINESSES, AND THE CHECK THAT TAKES TWO OF US.
 *
 * A business signs itself up and works straight away; what waits here is being shown to strangers — a public page, a
 * place in the agent finder. It is checked from two papers: the registration certificate, against the name and number
 * it gave, and the ID of the person speaking for it. Verify each paper, then approve; a second member of staff
 * approves after you. A refusal always carries a reason, which the business reads in its app and by email.
 */
/** 2026-12-21 — a record the console's bar asked a screen to open (ConsoleBar.tsx), by its id; `seq` asks again for the same one. */
export function BusinessesScreen({ state, actions, asked }: { state: TowerState; actions: TowerActions; asked?: { id: string; seq: number } | null }) {
  const t = useT();
  const rows = state.businesses;
  const [open, setOpen] = useState<BusinessRow | null>(null);
  // 2026-12-11 — read again after a licence is checked, suspended or lifted on a company's page (part 3).
  const [licenceRev, setLicenceRev] = useState(0);
  const waiting = rows?.filter((r) => r.state === 'asked' || r.state === 'checking') ?? [];
  const rest = rows?.filter((r) => r.state !== 'asked' && r.state !== 'checking') ?? [];

  // Keep the open detail in step with the list after a decision re-reads it.
  useEffect(() => {
    if (open) setOpen(rows?.find((r) => r.entityId === open.entityId) ?? null);
  }, [rows]);
  // The business the bar found: opened once the list holds it.
  useEffect(() => {
    const row = asked ? rows?.find((r) => r.entityId === asked.id) : undefined;
    if (row) setOpen(row);
  }, [asked?.seq, rows]);

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.biz.title')}</h1>
        <p class="cons__lede">{t('tower.biz.lede')}</p>
      </header>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.biz.waitingTitle')}</span>
          {rows ? <span class="chint">{t('tower.biz.waitingCount', { n: waiting.length })}</span> : null}
        </div>
        {rows === null ? <p class="cons__empty">{t('tower.imports.loading')}</p> : waiting.length === 0 ? <p class="cons__empty">{t('tower.biz.waitingNone')}</p> : <Rows rows={waiting} onOpen={setOpen} />}
      </section>

      {/* 2026-12-11 — clearing licences waiting on a check against the authority's list (the clearing-agent plan, part 3). */}
      <LicencesWaitingPanel client={actions.client()} rev={licenceRev} onOpen={(entityId) => setOpen(rows?.find((r) => r.entityId === entityId) ?? null)} />

      {/* 2026-12-11 — payments asked for with no receipt, reported on a clearance file (the clearing-agent plan, part 6). */}
      <PaymentReportsPanel client={actions.client()} onOpen={(entityId) => setOpen(rows?.find((r) => r.entityId === entityId) ?? null)} />

      {/* 2026-12-28 — clearing work traders put out, and where no agent works yet to take it. */}
      <ClearingJobsPanel client={actions.client()} onOpen={(entityId) => setOpen(rows?.find((r) => r.entityId === entityId) ?? null)} />

      {/* Round 18 — a GS1 prefix two businesses say is theirs: shown while there is one to read. */}
      <Gs1DisputesPanel state={state} actions={actions} />

      {rest.length ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.biz.allTitle')}</span>
            <span class="chint">{t('tower.biz.allCount', { n: rest.length })}</span>
          </div>
          <Rows rows={rest} onOpen={setOpen} />
        </section>
      ) : null}

      {open ? <BusinessDetail row={open} state={state} actions={actions} onClose={() => setOpen(null)} onLicence={() => setLicenceRev((n) => n + 1)} /> : null}
    </>
  );
}

function Rows({ rows, onOpen }: { rows: BusinessRow[]; onOpen: (r: BusinessRow) => void }) {
  const t = useT();
  return (
    <Listing rows={rows} words={(r) => [r.name, r.country, r.registrationNo, r.createdBy, r.state, t(STATE_LABEL[r.state])]}>
      {(shown) => (
        <Queue
          rows={shown}
          rowKey={(r) => r.entityId}
          onOpen={onOpen}
          cols={[
            {
              head: t('tower.col.state'),
              cell: (r) => <span class={ctag(stateTone(r.state))}>{t(STATE_LABEL[r.state])}</span>,
              sub: (r) => (r.state === 'checking' && r.firstBy ? t('tower.biz.firstBy', { who: r.firstBy }) : null),
            },
            { head: t('tower.col.name'), lead: true, cell: (r) => r.name },
            { head: t('tower.col.country'), cell: (r) => r.country },
            { head: t('tower.biz.fact.reg'), cell: (r) => r.registrationNo },
            { head: t('tower.col.byWhom'), cell: (r) => r.createdBy },
            { head: t('tower.col.since'), num: true, cell: (r) => stampDay(r.createdAt) },
          ]}
        />
      )}
    </Listing>
  );
}

function BusinessDetail({ row, state, actions, onClose, onLicence }: { row: BusinessRow; state: TowerState; actions: TowerActions; onClose: () => void; onLicence: () => void }) {
  const t = useT();
  const client = actions.client();
  const [papers, setPapers] = useState<CompanyDocument[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [rejectWhy, setRejectWhy] = useState('');

  const load = useCallback(async () => {
    if (!client) return;
    const r = (await client.api.companyRecord(row.entityId)) as unknown as { data?: { documents?: CompanyDocument[] }; error?: unknown };
    setPapers(r.error ? [] : (r.data?.documents ?? []));
  }, [client, row.entityId]);

  useEffect(() => {
    void load();
  }, [load]);

  const current = (kind: string) => (papers ?? []).find((d) => d.kind === kind && d.status !== 'superseded');
  const papersVerified = CHECK_PAPERS.every((k) => current(k)?.status === 'verified');
  const me = state.who?.name;
  const block = approveBlock(row, me, papersVerified);

  const act = async (key: string, fn: () => Promise<{ error?: SbgError | null }>) => {
    setBusy(key);
    setError(null);
    const r = await fn();
    setBusy(null);
    if (r.error) {
      setError(refusalSentence(r.error));
      return false;
    }
    await load();
    await actions.refresh();
    return true;
  };

  const openFile = async (doc: CompanyDocument) => {
    if (!client) return;
    const tab = tabAtTheTap();
    try {
      const r = (await client.api.companyDocumentFile(row.entityId, doc.documentId)) as unknown as { data?: Blob; error?: unknown };
      if (r.error || !r.data) return setError(t('tower.biz.fileGone'));
      tab.show(r.data);
    } finally {
      tab.cancel();
    }
  };

  return (
    <ConsoleDetail openKey={row.entityId} title={row.name} onClose={onClose}>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{row.name}</span>
          <span class={ctag(stateTone(row.state))}>{t(STATE_LABEL[row.state])}</span>
        </div>
        <dl class="cons__facts">
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.biz.fact.reg')}</dt>
            <dd class="cons__factv">{row.registrationNo}</dd>
          </div>
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.biz.fact.country')}</dt>
            <dd class="cons__factv">{row.country}</dd>
          </div>
          {row.taxNo ? (
            <div class="cons__fact">
              <dt class="cons__factk">{t('tower.biz.fact.tax')}</dt>
              <dd class="cons__factv">{row.taxNo}</dd>
            </div>
          ) : null}
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.biz.fact.setUp')}</dt>
            <dd class="cons__factv">{t('tower.biz.fact.setUpBy', { who: row.createdBy, when: row.createdAt.slice(0, 10), n: row.members })}</dd>
          </div>
          {row.system ? (
            <div class="cons__fact">
              <dt class="cons__factk">{t('tower.biz.fact.system')}</dt>
              <dd class="cons__factv">{row.system.hasAddress ? t('tower.biz.fact.systemCounts', { delivered: row.system.delivered, waiting: row.system.waiting, givenUp: row.system.givenUp }) : t('tower.biz.fact.systemNone')}</dd>
            </div>
          ) : null}
          {/* Round 12 — its keys for its own systems, counted. Staff read them; they make and take away none. */}
          {row.system?.keys ? (
            <div class="cons__fact">
              <dt class="cons__factk">{t('tower.biz.fact.keys')}</dt>
              <dd class="cons__factv">{t('tower.keys.counts', { live: row.system.keys.live, test: row.system.keys.test })}</dd>
            </div>
          ) : null}
          {row.askedAt ? (
            <div class="cons__fact">
              <dt class="cons__factk">{t('tower.biz.fact.asked')}</dt>
              <dd class="cons__factv">{t('tower.biz.fact.askedBy', { who: row.askedBy ?? '—', when: row.askedAt.slice(0, 10) })}</dd>
            </div>
          ) : null}
          {row.firstBy ? (
            <div class="cons__fact">
              <dt class="cons__factk">{t('tower.biz.fact.first')}</dt>
              <dd class="cons__factv">{t('tower.biz.fact.byOn', { who: row.firstBy, when: (row.firstAt ?? '').slice(0, 10) })}</dd>
            </div>
          ) : null}
          {row.verifiedBy ? (
            <div class="cons__fact">
              <dt class="cons__factk">{t('tower.biz.fact.second')}</dt>
              <dd class="cons__factv">{t('tower.biz.fact.byOn', { who: row.verifiedBy, when: (row.verifiedAt ?? '').slice(0, 10) })}</dd>
            </div>
          ) : null}
          {row.refusedBy ? (
            <div class="cons__fact">
              <dt class="cons__factk">{t('tower.biz.fact.refused')}</dt>
              <dd class="cons__factv">{t('tower.biz.fact.refusedBy', { who: row.refusedBy, reason: row.reason ?? '' })}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.biz.papersTitle')}</span>
        </div>
        <p class="cons__lede">{t('tower.biz.papersLede', { name: row.name, reg: row.registrationNo })}</p>
        {papers === null ? (
          <p class="cons__empty">{t('tower.imports.loading')}</p>
        ) : (
          <div class="cdocs">
            {CHECK_PAPERS.map((kind) => {
              const doc = current(kind);
              return (
                <div class="cdoc" key={kind}>
                  <span class="cdoc__tile" aria-hidden="true">
                    {doc ? 'PDF' : '—'}
                  </span>
                  <span class="cdoc__body">
                    <span class="cdoc__name">{t(DOCUMENT_LABEL[kind])}</span>
                    <span class="cdoc__meta">
                      {doc
                        ? doc.status === 'verified'
                          ? t('tower.biz.paper.verified', { who: doc.verifiedBy ?? '—' })
                          : doc.status === 'rejected'
                            ? t('tower.biz.paper.rejected', { reason: doc.rejectionReason ?? '' })
                            : t('tower.biz.paper.waiting', { who: quoteWho(doc.uploadedBy, doc.uploadedByStaff, t), when: doc.uploadedAt.slice(0, 10) })
                        : t('tower.biz.paper.none')}
                    </span>
                  </span>
                  {doc ? (
                    <span class="cdoc__acts">
                      {/* A photo of a person's ID is deleted when it is checked (2026-11-01): said, not offered. */}
                      {doc.fileDeletedAt ? (
                        <span class="chint">{t(doc.kind === 'representative_id' ? 'tower.company.doc.deleted' : 'tower.company.doc.deletedRefused', { date: doc.fileDeletedAt.slice(0, 10) })}</span>
                      ) : (
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void openFile(doc)}>
                          {t('tower.imports.paper.open')}
                        </button>
                      )}
                      {doc.status === 'awaiting_verification' ? (
                        <>
                          <button
                            type="button"
                            class="cbtn cbtn--primary cbtn--sm"
                            disabled={busy !== null}
                            onClick={() => void act(`v-${doc.documentId}`, () => client!.api.verifyCompanyDocument(row.entityId, doc.documentId, me) as never)}
                          >
                            {t('tower.biz.paper.verify')}
                          </button>
                          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => setRejecting(doc.documentId)}>
                            {t('tower.biz.paper.reject')}
                          </button>
                        </>
                      ) : null}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
        {rejecting ? (
          <div class="twr-panelend">
            <input class="cinput" value={rejectWhy} placeholder={t('tower.biz.paper.rejectWhy')} onInput={(e) => setRejectWhy((e.target as HTMLInputElement).value)} />
            <button
              type="button"
              class="cbtn cbtn--danger"
              disabled={busy !== null || !rejectWhy.trim()}
              onClick={async () => {
                const ok = await act('reject', () => client!.api.rejectCompanyDocument(row.entityId, rejecting, rejectWhy.trim(), me) as never);
                if (ok) {
                  setRejecting(null);
                  setRejectWhy('');
                }
              }}
            >
              {t('tower.biz.paper.reject')}
            </button>
          </div>
        ) : null}
      </section>

      {row.activities.includes('clearing_agent') ? <StaffDesk entityId={row.entityId} client={client} /> : null}
      <StaffMandates entityId={row.entityId} client={client} />
      <StaffLicences entityId={row.entityId} client={client} onChanged={onLicence} />

      {row.state === 'asked' || row.state === 'checking' ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.biz.decideTitle')}</span>
          </div>
          {/* The one who gave the first approval is told only that the second is somebody else's — not invited to give it. */}
          {block === 'same' ? null : <p class="cons__lede">{t(row.state === 'checking' ? 'tower.biz.decideSecond' : 'tower.biz.decideFirst')}</p>}
          {block ? <p class="cons__caveat">{t(BLOCK[block])}</p> : null}
          {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || block !== null} onClick={() => void act('approve', () => client!.api.approveBusiness(row.entityId, me) as never)}>
              {t(row.state === 'checking' ? 'tower.biz.approveSecond' : 'tower.biz.approveFirst')}
            </button>
          </div>
          <label class="cfield" style="margin-top:12px">
            <span class="cfield__label">{t('tower.biz.refuseWhy')}</span>
            <input class="cinput" value={reason} onInput={(e) => setReason((e.target as HTMLInputElement).value)} />
            <span class="chint">{t('tower.biz.refuseHint')}</span>
          </label>
          <div class="twr-panelend">
            <button
              type="button"
              class="cbtn cbtn--danger"
              disabled={busy !== null || !reason.trim()}
              onClick={async () => {
                if (await act('refuse', () => client!.api.refuseBusiness(row.entityId, reason.trim(), me) as never)) setReason('');
              }}
            >
              {t('tower.biz.refuse')}
            </button>
          </div>
        </section>
      ) : error ? (
        <p class="cerr"><Abbreviated text={error} /></p>
      ) : null}
    </ConsoleDetail>
  );
}

/**
 * 2026-12-11 — A CLEARING AGENT'S DESK, AS STAFF READ IT (the clearing-agent plan, part 1: "staff see: read only"): the same list its
 * own people see, by whose move each file waits — nothing to tap, nothing to do. Staff never act for a company (S5, 2026-12-09).
 */
function StaffDesk({ entityId, client }: { entityId: string; client: ReturnType<TowerActions['client']> }) {
  const t = useT();
  const [desk, setDesk] = useState<DeskView | null>(null);
  useEffect(() => {
    if (!client) return;
    void (client.api.clearingDesk(entityId) as unknown as Promise<{ data?: DeskView; error?: unknown }>).then((r) => setDesk(r.error ? null : (r.data ?? null)));
  }, [client, entityId]);
  if (!desk) return null;
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('business.desk.title')}</span>
      </div>
      {desk.rows.length ? (
        <Listing rows={desk.rows} words={(r) => [r.code, r.title, r.party, r.place, r.country, r.step]}>
          {(shown) => (
            <Queue
              rows={shown}
              rowKey={(r) => `${r.kind}:${r.id}`}
              cols={[
                { head: t('tower.col.state'), cell: (r) => <span class={ctag(r.waiting === 'you' ? 'warn' : r.waiting === 'done' ? 'ok' : 'quiet')}>{t(`business.desk.group.${r.waiting}` as MessageKey)}</span> },
                { head: t('tower.col.code'), lead: true, cell: (r) => <span class="ctbl__mono">{r.code}</span> },
                { head: t('tower.col.kind'), cell: (r) => t(`business.desk.kind.${r.kind}` as MessageKey) },
                { head: t('tower.col.what'), words: true, cell: (r) => t(`business.desk.step.${r.step}` as MessageKey, { count: r.count ?? 0 }) },
                { head: t('tower.col.who'), cell: (r) => r.party },
                { head: t('tower.col.place'), cell: (r) => r.place },
              ]}
            />
          )}
        </Listing>
      ) : (
        <p class="chint">{t('tower.biz.deskEmpty')}</p>
      )}
    </section>
  );
}

/**
 * 2026-12-11 — THE AUTHORISATIONS A COMPANY GAVE, OR HOLDS AS CLEARING AGENT, AS STAFF READ THEM (the clearing-agent plan, part 2):
 * the same lines the two companies see — terms, who signed, the fingerprint, how it ended. Nothing to tap: staff never sign, accept
 * or end one for a company (S5, 2026-12-09).
 */
function StaffMandates({ entityId, client }: { entityId: string; client: ReturnType<TowerActions['client']> }) {
  const t = useT();
  const [items, setItems] = useState<MandateView[] | null>(null);
  useEffect(() => {
    if (!client) return;
    void (client.api.clearingMandates(entityId) as unknown as Promise<{ data?: { items: MandateView[] }; error?: unknown }>).then((r) =>
      setItems(r.error ? null : (r.data?.items ?? [])),
    );
  }, [client, entityId]);
  if (!items) return null;
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('business.mandate.title')}</span>
      </div>
      {items.length ? (
        <Listing rows={items} words={(m) => [m.code, m.traderName, m.agentName, ...m.countries]}>
          {(shown) => (
            // The same words the two companies read on their card (mandateWords), a fact a column; a day in the console's notation.
            <Queue
              rows={shown.map((m) => ({ m, w: mandateWords(m, t, (v) => stampDay(v.slice(0, 10))) }))}
              rowKey={(r) => r.m.mandateId}
              cols={[
                { head: t('tower.col.state'), cell: (r) => <span class={ctag(r.w.tone)}>{r.w.state}</span>, sub: (r) => r.w.ended },
                { head: t('tower.col.code'), lead: true, cell: (r) => <span class="ctbl__mono">{r.m.code}</span> },
                { head: t('tower.col.company'), cell: (r) => r.w.party },
                { head: t('tower.col.details'), words: true, cell: (r) => r.w.terms, sub: (r) => r.w.fingerprint },
                { head: t('tower.col.byWhom'), words: true, cell: (r) => r.w.signed },
              ]}
            />
          )}
        </Listing>
      ) : (
        <p class="chint">{t('tower.biz.mandatesEmpty')}</p>
      )}
    </section>
  );
}
