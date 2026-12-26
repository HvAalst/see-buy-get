import { useEffect, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { codeInPicture } from '../../../shared/codePicture';
import { formatDate, useT, type Translate } from '../../../shared/i18n';
import { Icon, QrBlock } from '../../../shared/ui';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Scanner } from '../../../shared/ui/Scanner';
import { payWayChange, payWayForm, type CarrierPayWay, type PayWayForm } from '../carrier';
import type { PartnerActions, PartnerState } from '../usePartnerApp';

/**
 * 2026-12-26 — WHERE A SENDER PAYS THE CARRIER ITSELF (the owner: "this requires a country by country solution"): its own till or account
 * number, and its own payment code, which a shop's screen shows for the sender to scan. The code is read with the camera — or out of a
 * picture, because a bank's app often shows it on this very phone. A change is shown at the counters a day later, and that is said before
 * it is saved: whoever changes this changes who is paid.
 */
export interface PayWayActs {
  onForm: (f: PayWayForm) => void;
  onScan: () => void;
  onPicture: (file: File) => void;
  onSave: () => void;
}

/** The panel, from what the server keeps and what is typed — pure, for the test. */
export function PayWayBody({ kept, form, busy, problem, saved, acts, t }: { kept: CarrierPayWay; form: PayWayForm; busy: boolean; problem: string | null; saved: boolean; acts: PayWayActs; t: Translate }) {
  const change = payWayChange(kept, form);
  const asKept = form.code === (kept.code ?? '');
  const had = Boolean(kept.payTo || kept.code);
  return (
    <section class="cons__panel pa-payway" data-payway>
      <p class="cfield__label">{t('partner.sell.payWay.title')}</p>
      <p class="chint">{t('partner.sell.payWay.lede')}</p>
      {kept.pausedUntil ? (
        <p class="cerr" role="status">
          {t('partner.sell.payWay.waits', { when: formatDate(kept.pausedUntil, { dateStyle: 'medium', timeStyle: 'short' }) })}
        </p>
      ) : null}
      <label class="cfield" for="carrier-payto">
        <span class="cfield__label">{t('partner.sell.payWay.number')}</span>
        <input id="carrier-payto" class="cinput" maxLength={120} autoComplete="off" value={form.payTo} onInput={(e) => acts.onForm({ ...form, payTo: e.currentTarget.value })} />
        <span class="chint">{t('partner.sell.payWay.numberHint')}</span>
      </label>
      <p class="cfield__label">{t('partner.sell.payWay.code')}</p>
      {form.code ? (
        <div class="pa-paycode">
          <QrBlock value={form.code} size={200} ecc="M" label={t('partner.sell.payWay.codeLabel')} />
          <p class="chint">{asKept && kept.payee ? t('partner.sell.payWay.payee', { name: kept.payee }) : t('partner.sell.payWay.tryIt')}</p>
        </div>
      ) : (
        <p class="chint">{t('partner.sell.payWay.codeHint')}</p>
      )}
      <div class="pa-choose__acts">
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={acts.onScan}>
          <Icon name="camera" size={16} /> {t('partner.sell.payWay.scan')}
        </button>
        <label class="cbtn cbtn--ghost cbtn--sm twr-quote__file">
          <Icon name="image" size={16} /> {t('partner.sell.payWay.picture')}
          <input
            id="carrier-paycode-picture"
            type="file"
            data-upload="photo"
            accept="image/*"
            disabled={busy}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (file) acts.onPicture(file);
            }}
          />
        </label>
        {form.code ? (
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => acts.onForm({ ...form, code: '' })}>
            <Icon name="close" size={16} /> {t('partner.sell.payWay.takeOff')}
          </button>
        ) : null}
      </div>
      {problem ? (
        <p class="cerr" role="alert">
          {problem}
        </p>
      ) : null}
      {change && had ? <p class="chint">{t('partner.sell.payWay.dayLater')}</p> : null}
      <button type="button" class="cbtn cbtn--primary" disabled={busy || !change} onClick={acts.onSave}>
        {t('partner.sell.payWay.save')}
      </button>
      {saved && !change ? (
        <p class="chint" role="status">
          {t(kept.pausedUntil ? 'partner.sell.payWay.savedLater' : 'partner.sell.payWay.saved')}
        </p>
      ) : null}
      {kept.setAt ? <p class="chint">{t('partner.sell.prices.setBy', { name: kept.setBy ?? '', date: formatDate(kept.setAt) })}</p> : null}
    </section>
  );
}

export function PayWayPanel({ state, actions }: { state: PartnerState; actions: PartnerActions }) {
  const t = useT();
  const kept: CarrierPayWay = state.prices?.payWay ?? {};
  const [form, setForm] = useState<PayWayForm>(() => payWayForm(kept));
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // A colleague's change comes in with the live view: it is shown, unless something is being typed here.
  const [base, setBase] = useState(kept);
  useEffect(() => {
    if (!payWayChange(base, form)) setForm(payWayForm(kept));
    setBase(kept);
  }, [kept.payTo, kept.code, kept.setAt]);
  const edit = (f: PayWayForm) => {
    setForm(f);
    setSaved(false);
    setProblem(null);
  };
  const picture = async (file: File) => {
    setBusy(true);
    setProblem(null);
    const code = await codeInPicture(file).catch(() => null);
    setBusy(false);
    if (code) edit({ ...form, code });
    else setProblem(t('partner.sell.payWay.noneInPicture'));
  };
  const save = async () => {
    const body = payWayChange(kept, form);
    if (!body) return;
    setBusy(true);
    setProblem(null);
    const r = await actions.partnerClient()?.setPayWay(body);
    if (r?.data) {
      setBase(r.data.payWay);
      setForm(payWayForm(r.data.payWay));
    }
    await actions.refresh();
    setBusy(false);
    setSaved(Boolean(r?.data));
    setProblem(r?.error ? refusalSentence(r.error as SbgError) : null);
  };
  return (
    <>
      <PayWayBody kept={kept} form={form} busy={busy} problem={problem} saved={saved} acts={{ onForm: edit, onScan: () => setScanning(true), onPicture: (f) => void picture(f), onSave: () => void save() }} t={t} />
      <Scanner open={scanning} expect="paycode" title={t('partner.sell.payWay.scan')} instead={t('partner.sell.payWay.other')} onResult={(code) => edit({ ...form, code })} onClose={() => setScanning(false)} />
    </>
  );
}
