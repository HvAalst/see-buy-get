import { useEffect, useState } from 'preact/hooks';
import { narrow, type Result } from '../../../lib/sbg';
import { useT, type Translate } from '../../../shared/i18n';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { missingSaid, pausesSaid, payWaySaid, permitStateOf, stepSaid, termsBody, termsForm, termsReady, type CarrierPermit, type TermsForm } from '../carriers';
import { ConsoleFold } from '../ConsoleFold';
import { ConsolePick } from '../ConsolePick';
import { Facts, Moments } from '../Queue';
import { stamp } from '../stamp';

/**
 * 2026-12-26 — THE PERMISSION TO SELL TRIPS, ON THE COMPANY'S OWN RECORD (the owner: "the permission runs via staff console"). What is
 * still missing; then one member of staff puts it forward with the terms, a different one confirms, and one alone takes it back at once.
 * Everything else — its prices, collecting, paying — is the carrier's own work in the Partner app.
 */
export interface PermitActs {
  onForward: (f: TermsForm) => void;
  onDecide: (give: boolean, note?: string) => void;
  onEnd: (reason: string) => void;
}

export interface FeeCompany {
  entityId: string;
  name: string;
}

/** The fold's inside, from what the server said — pure, for the test. `may`: this member of staff decides on it. */
export function CarrierPermitBody({ v, companies, may, busy = false, acts, t }: { v: CarrierPermit; companies: readonly FeeCompany[]; may: boolean; busy?: boolean; acts: PermitActs; t: Translate }) {
  const [form, setForm] = useState<TermsForm>(() => termsForm(v));
  const [open, setOpen] = useState<'terms' | 'no' | 'end' | null>(null);
  const [note, setNote] = useState('');
  // Read again after an act: what was typed for the step before is not carried into the next.
  useEffect(() => {
    setForm(termsForm(v));
    setOpen(null);
    setNote('');
  }, [v.state, v.pendingAt, v.givenAt, v.endedAt]);
  const toggle = (what: 'terms' | 'no' | 'end') => {
    setNote('');
    setOpen(open === what ? null : what);
  };
  const terms = v.pending ?? v.terms;
  const asksTerms = may && v.possible && !v.pending && !v.missing.length && (v.state !== 'given' || open === 'terms');
  return (
    <>
      <p class="chint">{t('tower.sells.lede')}</p>
      {!v.possible ? <p class="cerr">{t('tower.sells.notHere')}</p> : null}
      {v.pauses.length ? <p class="cerr">{pausesSaid(v.pauses, t)}</p> : null}
      <Facts
        rows={[
          v.agreedAt ? [t('tower.sells.f.agreed'), t('tower.sells.byAt', { by: v.agreedBy ?? '', at: stamp(v.agreedAt) })] : null,
          terms ? [t('tower.sells.f.fee'), `${terms.feePct}%`] : null,
          terms ? [t('tower.sells.f.invoiced'), terms.feeEntityName ?? t('tower.sells.f.nobody')] : null,
          terms ? [t('tower.sells.f.arrivals'), t(terms.arrivals ? 'tower.sells.arrivals.yes' : 'tower.sells.arrivals.no')] : null,
          [t('tower.sells.f.payWay'), payWaySaid(v, t)],
          v.endedReason ? [t('tower.sells.f.ended'), v.endedReason] : null,
        ]}
      />
      {v.missing.length && v.state !== 'given' ? (
        <>
          <p class="cfield__label">{t('tower.sells.missing')}</p>
          <ul class="chint" data-permit-missing>
            {missingSaid(v.missing, t).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      ) : null}

      {v.pending ? (
        <div data-permit-pending>
          <p class="chint">
            <b>{t('tower.sells.forwarded', { by: v.pendingBy ?? '', at: stamp(v.pendingAt) })}</b> {t(v.pendingMine ? 'tower.sells.another' : 'tower.sells.checkFirst')}
          </p>
          {may ? (
            <div class="twr-panelend">
              {v.pendingMine ? null : (
                <button type="button" class="cbtn cbtn--primary" disabled={busy || v.missing.length > 0} onClick={() => acts.onDecide(true)}>
                  {t('tower.sells.confirm')}
                </button>
              )}
              <button type="button" class="cbtn cbtn--ghost" disabled={busy} aria-expanded={open === 'no'} onClick={() => toggle('no')}>
                {t(v.pendingMine ? 'tower.sells.takeBackMine' : 'tower.sells.notGiven')}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {open === 'no' && v.pending ? (
        <div class="twr-corridorform">
          <label class="cfield">
            <span class="cfield__label">{t('tower.sells.f.why')}</span>
            <input class="cinput" maxLength={400} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
          </label>
          <button type="button" class="cbtn cbtn--primary" disabled={busy || !note.trim()} onClick={() => acts.onDecide(false, note.trim())}>
            {t('tower.sells.sendNo')}
          </button>
        </div>
      ) : null}

      {asksTerms ? (
        <div data-permit-terms>
          <div class="twr-corridorform">
            <label class="cfield">
              <span class="cfield__label">{t('tower.sells.f.feePct')}</span>
              <input class="cinput" inputMode="decimal" value={form.feePct} onInput={(e) => setForm({ ...form, feePct: e.currentTarget.value })} />
              <span class="chint">{t('tower.sells.f.feeHint')}</span>
            </label>
            <ConsolePick
              label={t('tower.sells.f.invoicedBy')}
              value={form.feeEntityId}
              onChange={(feeEntityId) => setForm({ ...form, feeEntityId })}
              options={[{ value: '', label: t('tower.sells.f.nobody') }, ...companies.map((c) => ({ value: c.entityId, label: c.name }))]}
            />
          </div>
          <label class="docs__check">
            <input type="checkbox" checked={form.arrivals} onChange={(e) => setForm({ ...form, arrivals: e.currentTarget.checked })} />
            <span>{t('tower.sells.f.arrivalsTick')}</span>
          </label>
          <p class="chint">{t('tower.sells.f.arrivalsHint')}</p>
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary" disabled={busy || !termsReady(form)} onClick={() => acts.onForward(form)}>
              {t(v.state === 'given' ? 'tower.sells.forwardChange' : 'tower.sells.forward')}
            </button>
            <span class="chint">{t('tower.sells.another')}</span>
          </div>
        </div>
      ) : null}

      {may && v.state === 'given' ? (
        <div class="twr-panelend">
          {v.pending || !v.possible ? null : (
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-expanded={open === 'terms'} onClick={() => toggle('terms')}>
              {t('tower.sells.changeTerms')}
            </button>
          )}
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-expanded={open === 'end'} onClick={() => toggle('end')}>
            {t('tower.sells.end')}
          </button>
        </div>
      ) : null}
      {open === 'end' && v.state === 'given' ? (
        <div data-permit-end>
          <p class="chint">{t('tower.sells.endHint')}</p>
          <div class="twr-corridorform">
            <label class="cfield">
              <span class="cfield__label">{t('tower.sells.f.endWhy')}</span>
              <input class="cinput" maxLength={400} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
            </label>
            <button type="button" class="cbtn cbtn--primary" disabled={busy || note.trim().length < 10} onClick={() => acts.onEnd(note.trim())}>
              {t('tower.sells.endSend')}
            </button>
          </div>
        </div>
      ) : null}

      {v.history?.length ? (
        <>
          <p class="cfield__label">{t('tower.sells.history')}</p>
          <Moments rows={v.history.map((h) => ({ at: h.at, what: [`${stepSaid(h.what, t)} — ${h.by}`, h.note].filter(Boolean).join(': ') }))} />
        </>
      ) : null}
    </>
  );
}

export interface PermitApi {
  carrierPermit: (entityId: string) => Promise<Result<unknown>>;
  carrierPermitForward: (entityId: string, body: ReturnType<typeof termsBody> & { by?: string }) => Promise<Result<unknown>>;
  carrierPermitDecide: (entityId: string, body: { give: boolean; note?: string; by?: string }) => Promise<Result<unknown>>;
  carrierPermitEnd: (entityId: string, body: { reason: string; by?: string }) => Promise<Result<unknown>>;
}

/** On a local partner's record, for our staff: read as it opens and after each step; nothing where the company never can and never asked. */
export function CarrierPermitFold({ entityId, api, companies, may, by, onChanged }: { entityId: string; api: PermitApi; companies: readonly FeeCompany[]; may: boolean; by?: string; onChanged?: () => void }) {
  const t = useT();
  const [v, setV] = useState<CarrierPermit | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    setV(null);
    setProblem(null);
    void api.carrierPermit(entityId).then((r) => setV(r.error || !r.data ? null : narrow<CarrierPermit>(r.data)));
  }, [entityId]);
  if (!v || (!v.possible && v.state === 'none')) return null;
  const say = async (call: () => Promise<Result<unknown>>) => {
    setBusy(true);
    setProblem(null);
    const r = await call();
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    if (r.data) setV(narrow<CarrierPermit>(r.data));
    onChanged?.();
  };
  const who = by ? { by } : {};
  return (
    <ConsoleFold title={t('tower.sells.title')} hint={t(permitStateOf(v).word)} defaultOpen={Boolean(v.pending) || v.state === 'asked' || v.pauses.length > 0}>
      {problem ? <p class="cerr">{problem}</p> : null}
      <CarrierPermitBody
        v={v}
        companies={companies}
        may={may}
        busy={busy}
        t={t}
        acts={{
          onForward: (f) => void say(() => api.carrierPermitForward(entityId, { ...termsBody(f), ...who })),
          onDecide: (give, note) => void say(() => api.carrierPermitDecide(entityId, { give, ...(note ? { note } : {}), ...who })),
          onEnd: (reason) => void say(() => api.carrierPermitEnd(entityId, { reason, ...who })),
        }}
      />
    </ConsoleFold>
  );
}
