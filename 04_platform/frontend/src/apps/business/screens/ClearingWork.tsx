import { useCallback, useEffect, useState } from 'preact/hooks';
import { PLACE_ICON } from '../../../shared/clearancePlaces';
import { countryNameIn } from '../../../shared/documents/documents';
import { readerLocale, useT } from '../../../shared/i18n';
import { cash } from '../../../shared/money';
import { Icon, Sheet } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { CurrencySelect } from '../../tower/screens/CurrencySelect';
import type { BusinessClient } from '../api';
import { offerBody, workNearAndFar, type ClearingWorkRow } from '../clearingJobs';
import { jobDay } from './ClearingJobParts';

/** The work a notice names, and which ask it is: the same one tapped twice opens twice. */
export interface WorkAsked {
  id: string;
  seq: number;
}

/**
 * 2026-12-28 — WORK TO TAKE, on a clearing agent's desk (the owner: "shouldn't we advertise it for registered clearance agents to take the
 * clearance job? now we post loads but we neglect clearance as an opportunity to take"). What traders put out where this agent works,
 * the newest first; one tap opens it with the fee to fill in. What is in other countries stands behind a line of its own.
 *
 * An agent reads the goods, the place and the trader's country — not its name, and never what another offered. Where it may not offer
 * yet (its company not checked, the code of conduct not agreed, no licence there), it is said why and where that is put right.
 */
export function ClearingWork({ client, act, asked, onAsked, onGo }: { client: BusinessClient | null; act: boolean; asked?: WorkAsked | null; onAsked?: () => void; onGo: (where: 'details' | 'licences') => void }) {
  const t = useT();
  const [rows, setRows] = useState<ClearingWorkRow[] | null>(null);
  const [far, setFar] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState({ amount: '', currency: '', words: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const read = useCallback(async () => {
    if (!client) return;
    const r = await client.clearing.work();
    setRows(r.error ? null : (r.data?.items ?? []));
  }, [client]);
  useEffect(() => void read(), [read]);

  const show = (r: ClearingWorkRow) => {
    setError(null);
    setSaid(null);
    setForm({ amount: r.mine ? String(r.mine.amount) : '', currency: r.mine?.currency ?? r.currency, words: r.mine?.words ?? '' });
    setOpen(r.jobId);
  };
  // A notice's link: opened at once, or said that it is over — the trader chose, or took it off.
  useEffect(() => {
    if (!asked || !rows) return;
    const row = rows.find((r) => r.jobId === asked.id);
    if (row) show(row);
    else setSaid(t('business.clearwork.gone'));
    onAsked?.();
  }, [asked?.seq, rows]);

  if (!rows) return null;
  const where = (code: string) => countryNameIn(code, readerLocale() ?? 'en');
  const parts = workNearAndFar(rows);
  const row = rows.find((r) => r.jobId === open);
  const kinds = (r: ClearingWorkRow) => (r.kinds.length ? r.kinds.map((k) => t(`home.agents.spec.${k}` as never)).join(', ') : t('business.clearjob.ordinary'));
  const trader = (r: ClearingWorkRow) => (r.traderCountry ? t(r.traderChecked ? 'business.clearwork.traderChecked' : 'business.clearwork.trader', { country: where(r.traderCountry) }) : '');
  // The company and the code of conduct are the same for every line: said once above them. A licence is the country's.
  const once = rows.find((r) => r.whyNot === 'company' || r.whyNot === 'conduct')?.whyNot;

  const run = async (write: () => Promise<{ error?: unknown }>, note: string) => {
    setBusy(true);
    setError(null);
    const r = await write();
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error as never));
    setOpen(null);
    setSaid(note);
    await read();
  };
  const body = offerBody(form);

  const list = (items: ClearingWorkRow[]) => (
    <Listing rows={items} words={(r) => [r.place, where(r.country), r.goods, kinds(r), r.code]}>
      {(shown) => (
        <div class="crows crows--full">
          {shown.map((r) => (
            <button type="button" class="crow" key={r.jobId} aria-haspopup="dialog" onClick={() => show(r)}>
              <Icon name={r.at ? PLACE_ICON[r.at.kind] : 'pin'} size={18} />
              <span class="crow__body">
                <span class="crow__top">
                  <span class="crow__name">
                    <bdi>{r.place}</bdi>, {where(r.country)}
                  </span>
                  <span class={ctag('quiet')}>{t(r.way === 'import' ? 'business.desk.kind.import' : 'business.desk.kind.export')}</span>
                  {r.mine ? <span class={ctag('ok')}>{t('business.clearwork.yours', { amount: cash(r.mine.amount, r.mine.currency) })}</span> : null}
                </span>
                <span class="crow__sub">
                  <bdi>{r.goods}</bdi> · {kinds(r)}
                </span>
                <span class="crow__sub">{[r.wantedBy ? t('business.clearjob.by', { date: jobDay(r.wantedBy) }) : '', trader(r)].filter(Boolean).join(' · ')}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </Listing>
  );

  return (
    <section class="cons__panel" id="clearing-work">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('business.clearwork.title')}</span>
      </div>
      <p class="chint">{t('business.clearwork.lede')}</p>
      {said ? (
        <p class="cnote" role="status">
          <Icon name="info" size={16} />
          <span>{said}</span>
        </p>
      ) : null}
      {once ? <WhyNot why={once} country="" onGo={onGo} /> : null}
      {parts.near.length ? list(parts.near) : <p class="cons__empty">{t('business.clearwork.none')}</p>}
      {parts.far.length ? (
        <>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-expanded={far} onClick={() => setFar(!far)}>
            <Icon name="globe" size={14} /> {t(far ? 'business.clearwork.farHide' : 'business.clearwork.far', { n: parts.far.length })}
          </button>
          {far ? list(parts.far) : null}
        </>
      ) : null}

      {row ? (
        <Sheet open onClose={() => setOpen(null)} title={`${row.place}, ${where(row.country)}`}>
          <p class="cons__lede">
            <bdi>{row.goods}</bdi>
          </p>
          <ul class="twr-checklist">
            <li>{t(row.way === 'import' ? 'business.clearwork.into' : 'business.clearwork.outOf', { country: where(row.country) })}</li>
            <li>{kinds(row)}</li>
            {row.mode ? <li>{t(`tower.journey.mode.${row.mode}` as never)}</li> : null}
            {row.wantedBy ? <li>{t('business.clearjob.by', { date: jobDay(row.wantedBy) })}</li> : null}
            {trader(row) ? <li>{trader(row)}</li> : null}
            <li>{t('business.clearjob.since', { date: jobDay(row.putAt), until: jobDay(row.until) })}</li>
          </ul>
          {row.words ? <p class="cons__lede">“<bdi>{row.words}</bdi>”</p> : null}
          {row.whyNot ? (
            <WhyNot why={row.whyNot} country={where(row.country)} onGo={onGo} />
          ) : act ? (
            <>
              <div class="biz-two">
                <label class="cfield">
                  <span class="cfield__label">{t('business.clearwork.f.fee')}</span>
                  <input class="cinput" inputMode="decimal" maxLength={14} value={form.amount} onInput={(e) => setForm({ ...form, amount: e.currentTarget.value })} />
                </label>
                <CurrencySelect api={(client?.api ?? null) as never} value={form.currency} onChange={(currency) => setForm({ ...form, currency })} label={t('business.exports.fee.currency')} near={[row.country, ...(row.traderCountry ? [row.traderCountry] : [])]} />
              </div>
              <p class="chint">{t('business.clearwork.f.feeHint')}</p>
              <label class="cfield">
                <span class="cfield__label">{t('business.clearwork.f.words')}</span>
                <textarea class="cinput" rows={3} maxLength={600} value={form.words} onInput={(e) => setForm({ ...form, words: e.currentTarget.value })} />
              </label>
              <p class="chint">{t('business.clearwork.f.binds')}</p>
              {error ? (
                <p class="cerr" role="alert">
                  <Abbreviated text={error} />
                </p>
              ) : null}
              <div class="twr-panelend">
                {row.mine ? (
                  <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => client && void run(() => client.clearing.takeOfferBack(row.jobId), t('business.clearwork.isBack'))}>
                    {t('business.clearwork.back')}
                  </button>
                ) : null}
                <button type="button" class="cbtn cbtn--primary" disabled={busy || !body} onClick={() => client && body && void run(() => client.clearing.offerOnWork(row.jobId, body), t('business.clearwork.sent'))}>
                  {t(row.mine ? 'business.clearwork.change' : 'business.clearwork.send')}
                </button>
              </div>
            </>
          ) : null}
        </Sheet>
      ) : null}
    </section>
  );
}

/** Why it may not say its fee yet, and the way to where that is put right. The code of conduct stands on this page itself. */
function WhyNot({ why, country, onGo }: { why: NonNullable<ClearingWorkRow['whyNot']>; country: string; onGo: (where: 'details' | 'licences') => void }) {
  const t = useT();
  return (
    <div class="cons__caveat">
      <span>{t(why === 'company' ? 'business.clearwork.why.company' : why === 'conduct' ? 'business.clearwork.why.conduct' : 'business.clearwork.why.licence', { country })}</span>
      {why === 'conduct' ? null : (
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => onGo(why === 'licence' ? 'licences' : 'details')}>
          <Icon name="badge" size={14} /> {t(why === 'licence' ? 'business.licence.title' : 'business.nav.details')}
        </button>
      )}
    </div>
  );
}
