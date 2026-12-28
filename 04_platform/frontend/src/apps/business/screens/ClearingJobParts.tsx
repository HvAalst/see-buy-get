import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { publicPageUrl } from '../../../lib/sbg/config';
import { PLACE_ICON } from '../../../shared/clearancePlaces';
import { countryNameIn } from '../../../shared/documents/documents';
import { readerLocale, useT, type MessageKey } from '../../../shared/i18n';
import { cash } from '../../../shared/money';
import { Icon, Sheet } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ClearancePlaceSheet } from '../../../shared/ui/ClearancePlaceSheet';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { ConsoleSelect } from '../../tower/ConsoleSelect';
import { agentRow } from '../../tower/directoryChoice';
import { CLEARANCE_SPECIALISMS } from '../../tower/imports';
import type { ClearingApi, ReportFileKind } from '../clearing';
import { jobBody, jobForm, type ClearingJobFileView, type ClearingJobMine, type ClearingJobOffer, type JobForm } from '../clearingJobs';
import { AuthoriseStep } from './MandateParts';

/*
 * 2026-12-28 — THE TRADER'S SIDE OF CLEARING WORK PUT OUT (the owner: "if there is no clearance agent yet, should they not just be told,
 * but also shouldn't we advertise it for registered clearance agents to take the clearance job?"). It stands beside "Choose a clearing
 * agent" on an import, an export and each side of a road load at a border: ask the agents for an offer, read what they offer in the
 * order it came, choose one. Choosing is the appointment that was always there, with the signed authorisation asked at that moment; the
 * agent's offer is then its agreed fee. No ranking, no money through us, and no name of the trader's in what the agents read.
 */

export const jobDay = (iso: string) => new Date(iso).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short', year: 'numeric', ...(iso.length === 10 ? { timeZone: 'UTC' } : {}) });

const WHY_NOT: Record<NonNullable<ClearingJobOffer['whyNot']>, MessageKey> = {
  company: 'business.clearjob.cannot.company',
  conduct: 'business.clearjob.cannot.conduct',
  licence: 'business.clearjob.cannot.licence',
};

/** One of the trader's files as the clearing jobs know it. Nothing is asked while there is no file, or where the app has no such calls. */
export function useClearingJob(clearing: ClearingApi | null | undefined, fileKind: ReportFileKind, fileId: string | null) {
  const [view, setView] = useState<ClearingJobFileView | null>(null);
  const read = useCallback(async () => {
    if (!clearing || !fileId) return setView(null);
    const r = await clearing.jobFile(fileKind, fileId);
    setView(r.error ? null : (r.data ?? null));
  }, [clearing, fileKind, fileId]);
  useEffect(() => void read(), [read]);
  return { view, read };
}

/** The file's own clearing work, read by itself: for a page that says nothing of it elsewhere. */
export function FileClearingJob(p: { clearing: ClearingApi; fileKind: ReportFileKind; fileId: string; act: boolean; onTaken: (said: string) => void }) {
  const { view, read } = useClearingJob(p.clearing, p.fileKind, p.fileId);
  return <ClearingJobPanel {...p} view={view} read={read} />;
}

export function ClearingJobPanel({ clearing, fileKind, fileId, act, view, read, onTaken }: { clearing: ClearingApi; fileKind: ReportFileKind; fileId: string; act: boolean; view: ClearingJobFileView | null; read: () => Promise<void>; onTaken: (said: string) => void }) {
  const t = useT();
  const [form, setForm] = useState<JobForm | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [choosing, setChoosing] = useState<ClearingJobOffer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  if (!view) return null;
  const job = view.job?.state === 'open' ? view.job : undefined;
  if (!job && !(view.mayPut && act)) return null;

  const run = async (write: () => Promise<{ error?: unknown }>, note: string, after?: () => void) => {
    setBusy(true);
    setError(null);
    setSaid(null);
    const r = await write();
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error as never));
    setSaid(note);
    after?.();
    await read();
  };
  const body = form ? jobBody(form, fileKind, fileId) : undefined;
  const failed = error ? (
    <p class={form ? 'cerr' : 'cerr crows__in'} role="alert">
      <Abbreviated text={error} />
    </p>
  ) : null;

  return (
    <div class="crows crows--full" data-clearing-job={job ? 'open' : 'none'}>
      {job ? (
        <OpenJob
          job={job}
          country={view.country}
          act={act}
          busy={busy}
          choosing={choosing}
          onChoose={(offer) => {
            setError(null);
            setChoosing(offer);
          }}
          onOff={() => void run(() => clearing.withdrawJob(job.jobId), t('business.clearjob.isOff'))}
        >
          {choosing ? (
            <AuthoriseStep
              clearing={clearing}
              agent={{ id: choosing.entityId, name: choosing.name }}
              country={view.country}
              inline
              busy={busy}
              onCancel={() => setChoosing(null)}
              onSign={(authorise) => {
                const o = choosing;
                void run(
                  () => clearing.chooseOffer(job.jobId, { offerId: o.offerId, ...(authorise ? { authorise } : {}) }),
                  '',
                  () => {
                    setChoosing(null);
                    onTaken(t('business.clearjob.chosen', { name: o.name, amount: cash(o.amount, o.currency) }));
                  },
                );
              }}
            />
          ) : null}
        </OpenJob>
      ) : (
        <button type="button" class="crow" aria-haspopup="dialog" onClick={() => setForm(jobForm(view))}>
          <span class="crow__body">
            <span class="crow__name">{t('business.clearjob.ask')}</span>
            <span class="crow__sub">{t(view.job?.why === 'over' ? 'business.clearjob.again' : 'business.clearjob.askHint')}</span>
          </span>
          <Icon name="chevronRight" size={16} />
        </button>
      )}
      {said ? (
        <p class="chint crows__in" role="status">
          {said}
        </p>
      ) : null}
      {form ? null : failed}

      {form ? (
        <Sheet open onClose={() => setForm(null)} title={t('business.clearjob.ask')}>
          <div class="cfield">
            <span class="cfield__label">{t('business.clearjob.f.where')}</span>
            {form.at || form.place ? (
              <div class="cselect__chosen">
                <span class="cselect__chip">
                  <Icon name={form.at ? PLACE_ICON[form.at.kind] : 'pin'} size={16} /> <bdi>{form.at?.name ?? form.place}</bdi>
                </span>
              </div>
            ) : null}
            <button type="button" class="cbtn" onClick={() => setMapOpen(true)}>
              <Icon name="pin" size={16} /> {t(form.at || form.place ? 'business.clearjob.f.otherPlace' : 'tower.imports.offerPlacesMap')}
            </button>
            <ClearancePlaceSheet
              open={mapOpen}
              onClose={() => setMapOpen(false)}
              title={t('business.clearjob.f.where')}
              searchId={`clearjob-place-${fileId}`}
              chosen={form.at ? [form.at.placeId] : []}
              countries={[view.country]}
              onChoose={(p) => setForm((f) => f && { ...f, at: { placeId: p.placeId, kind: p.kind, name: p.name }, place: '' })}
              onWords={(place) => setForm((f) => f && { ...f, at: null, place })}
            />
          </div>
          <label class="cfield">
            <span class="cfield__label">{t('business.clearjob.f.goods')}</span>
            <input class="cinput" maxLength={200} value={form.goods} onInput={(e) => setForm({ ...form, goods: e.currentTarget.value })} />
          </label>
          <div class="cfield">
            <span class="cfield__label">{t('business.clearjob.f.kinds')}</span>
            <ConsoleSelect
              label={t('business.clearjob.f.kinds')}
              options={CLEARANCE_SPECIALISMS.map((sp) => ({ value: sp, label: t(`home.agents.spec.${sp}` as never) }))}
              chosen={form.kinds}
              onChange={(kinds) => setForm({ ...form, kinds })}
              placeholder={t('business.clearjob.ordinary')}
              summary={t('tower.imports.offerChosen', { n: form.kinds.length, all: CLEARANCE_SPECIALISMS.length })}
              removeLabel={(what) => t('tower.imports.offerRemove', { what })}
            />
          </div>
          <label class="cfield">
            <span class="cfield__label">{t('business.clearjob.f.by')}</span>
            <input class="cinput" type="date" min={new Date().toISOString().slice(0, 10)} value={form.wantedBy} onInput={(e) => setForm({ ...form, wantedBy: e.currentTarget.value })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('business.clearjob.f.words')}</span>
            <textarea class="cinput" rows={3} maxLength={600} value={form.words} onInput={(e) => setForm({ ...form, words: e.currentTarget.value })} />
            <span class="chint">{t('business.clearjob.f.wordsHint')}</span>
          </label>
          <p class="chint">{t('business.clearjob.f.read')}</p>
          {failed}
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary" disabled={busy || !body} onClick={() => body && void run(() => clearing.putJob(body), t('business.clearjob.asked'), () => setForm(null))}>
              {t('business.clearjob.f.send')}
            </button>
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}

/** What was put out, how many heard of it, and what they offer. */
function OpenJob({ job, country, act, busy, choosing, onChoose, onOff, children }: { job: ClearingJobMine; country: string; act: boolean; busy: boolean; choosing: ClearingJobOffer | null; onChoose: (offer: ClearingJobOffer) => void; onOff: () => void; children?: ComponentChildren }) {
  const t = useT();
  return (
    <>
      <div class="crow">
        <span class="crow__body">
          <span class="crow__top">
            <span class="crow__name">{t('business.clearjob.open')}</span>
            <span class={ctag(job.offers.length ? 'warn' : 'quiet')}>{t('business.clearjob.offers', { n: job.offers.length })}</span>
          </span>
          <span class="crow__sub">
            <bdi>{job.place}</bdi> · <bdi>{job.goods}</bdi>
            {job.wantedBy ? ` · ${t('business.clearjob.by', { date: jobDay(job.wantedBy) })}` : ''}
          </span>
          <span class="crow__sub">{t('business.clearjob.since', { date: jobDay(job.putAt), until: jobDay(job.until) })}</span>
          {/* Nobody there yet is said, and that somebody knows of it. How many heard is a fact of the day it was put out. */}
          <span class="crow__sub">{t(job.told ? 'business.clearjob.told' : 'business.clearjob.toldNone', { n: job.told })}</span>
        </span>
        {act ? (
          <span class="crow__tail">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={onOff}>
              {t('business.clearjob.off')}
            </button>
          </span>
        ) : null}
      </div>
      {job.offers.length ? <p class="chint crows__in">{t('business.clearjob.order')}</p> : null}
      {job.offers.map((o) => {
        const firm = o.firm ? agentRow(o.firm, t, { seen: 'business.exports.agent.seen', fresh: 'business.exports.agent.new' }) : undefined;
        const page = o.firm ? publicPageUrl(o.firm.handle) : null;
        return (
          <div key={o.offerId}>
            <div class="crow">
              <span class="crow__body">
                <span class="crow__top">
                  <span class="crow__name">
                    {page ? (
                      <a href={page} target="_blank" rel="noopener noreferrer">
                        {o.name}
                      </a>
                    ) : (
                      o.name
                    )}
                  </span>
                  <strong>{cash(o.amount, o.currency)}</strong>
                </span>
                {o.words ? <span class="crow__sub">“<bdi>{o.words}</bdi>”</span> : null}
                {firm?.licence ? <span class="crow__sub">{firm.licence}</span> : null}
                {firm ? <span class="crow__sub">{firm.seen}</span> : null}
                {firm?.checked ? <span class="crow__sub">{firm.checked}</span> : null}
                <span class="crow__sub">{o.changedAt ? t('business.clearjob.changedOn', { date: jobDay(o.changedAt) }) : t('business.clearjob.offeredOn', { date: jobDay(o.at) })}</span>
                {o.whyNot ? <span class="crow__sub">{t(WHY_NOT[o.whyNot], { country: countryNameIn(country, readerLocale() ?? 'en') })}</span> : null}
              </span>
              {act && !o.whyNot && choosing?.offerId !== o.offerId ? (
                <span class="crow__tail">
                  <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => onChoose(o)}>
                    {t('business.clearjob.choose')}
                  </button>
                </span>
              ) : null}
            </div>
            {/* The authorisation, under the offer it is for. */}
            {choosing?.offerId === o.offerId ? <div class="crows__in">{children}</div> : null}
          </div>
        );
      })}
    </>
  );
}
