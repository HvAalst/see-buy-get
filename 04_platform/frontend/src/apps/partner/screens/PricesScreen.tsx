import { useEffect, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { formatDate, useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { cash } from '../../../shared/money';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { leaves, PAYS, priceForm, pricesReady, SIZES, type CarrierPrices, type Pay, type PriceForm, type Size } from '../carrier';
import type { PartnerActions, PartnerState } from '../usePartnerApp';

/**
 * 2026-12-26 — A CARRIER'S PRICES (the owner: "the partner app should handle this"): what a sender pays by size, near or farther, what
 * each step pays whoever does it, where a sender may pay the carrier itself, and how much of its cash one shop may hold. What is
 * left of the lowest price is worked out as it is typed: a price that does not cover its own shops cannot be saved.
 */
export const SIZE_WORD: Record<Size, MessageKey> = { S: 'partner.sell.size.S', M: 'partner.sell.size.M', L: 'partner.sell.size.L', HEAVY: 'partner.sell.size.HEAVY' };
export const PAY_WORD: Record<Pay, MessageKey> = {
  takeIn: 'partner.owed.work.take_in',
  handover: 'partner.owed.work.handover',
  shelving: 'partner.owed.work.shelving',
  release: 'partner.owed.work.release',
  bagLoad: 'partner.owed.work.bag_load',
};
const NOT_YET: Record<'prices' | 'pays' | 'limit' | 'tooMuch', MessageKey> = {
  prices: 'partner.sell.prices.needPrices',
  pays: 'partner.sell.prices.needPays',
  limit: 'partner.sell.prices.needLimit',
  tooMuch: 'partner.sell.prices.tooMuch',
};

function Figure({ id, label, value, currency, onInput }: { id: string; label: string; value: string; currency: string; onInput: (v: string) => void }) {
  return (
    <label class="cfield" for={id}>
      <span class="cfield__label">{label}</span>
      <input id={id} class="cinput" inputMode="decimal" autoComplete="off" maxLength={12} value={value} aria-label={`${label}, ${currency}`} onInput={(e) => onInput(e.currentTarget.value)} />
    </label>
  );
}

/** The form, from what is typed — pure, for the test. */
export function PricesBody({ prices, form, onForm, busy, error, saved, onSave, t }: { prices: CarrierPrices; form: PriceForm; onForm: (f: PriceForm) => void; busy: boolean; error: SbgError | null; saved: boolean; onSave: () => void; t: Translate }) {
  const cur = prices.currency;
  const left = leaves(form);
  const ready = pricesReady(form);
  const missing = 'missing' in ready ? ready.missing : null;
  const said = left ? { least: cash(left.least, cur), shops: cash(left.shops, cur), left: cash(Math.max(0, left.left), cur) } : null;
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('partner.sell.nav.prices')}</h1>
        <p class="cons__lede">{t('partner.sell.prices.lede', { currency: cur })}</p>
      </header>
      {(['near', 'far'] as const).map((zone) => (
        <section class="cons__panel" key={zone}>
          <p class="cfield__label">{t(zone === 'near' ? 'partner.sell.prices.near' : 'partner.sell.prices.far', { km: prices.nearKm })}</p>
          <div class="pa-grid">
            {SIZES.map((s) => (
              <Figure key={s} id={`price-${zone}-${s}`} label={t(SIZE_WORD[s])} currency={cur} value={form[zone][s]} onInput={(v) => onForm({ ...form, [zone]: { ...form[zone], [s]: v } })} />
            ))}
          </div>
        </section>
      ))}
      <section class="cons__panel">
        <p class="cfield__label">{t('partner.sell.prices.pays')}</p>
        <div class="pa-grid">
          {PAYS.map((k) => (
            <Figure key={k} id={`pay-${k}`} label={t(PAY_WORD[k])} currency={cur} value={form.pays[k]} onInput={(v) => onForm({ ...form, pays: { ...form.pays, [k]: v } })} />
          ))}
        </div>
        <p class="chint">{t('partner.sell.prices.others')}</p>
        {said && left && left.left > 0 ? <p class="chint">{t('partner.sell.prices.left', said)}</p> : null}
        {said && left && left.left <= 0 ? <p class="cerr">{t('partner.sell.prices.shopsMore', { least: said.least, shops: said.shops })}</p> : null}
      </section>
      <section class="cons__panel">
        <label class="cfield" for="carrier-payto">
          <span class="cfield__label">{t('partner.sell.prices.payTo')}</span>
          <input id="carrier-payto" class="cinput" maxLength={120} autoComplete="off" value={form.payTo} onInput={(e) => onForm({ ...form, payTo: e.currentTarget.value })} />
        </label>
        <p class="chint">{t('partner.sell.prices.payToHint')}</p>
        <Figure id="carrier-limit" label={t('partner.sell.prices.limit')} currency={cur} value={form.cashLimit} onInput={(v) => onForm({ ...form, cashLimit: v })} />
        <p class="chint">{t('partner.sell.prices.limitHint')}</p>
      </section>
      {error ? <p class="cerr">{refusalSentence(error)}</p> : null}
      <button type="button" class="cbtn cbtn--primary" disabled={busy || Boolean(missing)} onClick={onSave}>
        {t('partner.sell.prices.save')}
      </button>
      {missing ? <p class="chint">{t(NOT_YET[missing])}</p> : saved ? <p class="chint" role="status">{t('partner.sell.prices.saved')}</p> : null}
      {prices.setAt ? <p class="chint">{t('partner.sell.prices.setBy', { name: prices.setBy ?? '', date: formatDate(prices.setAt) })}</p> : null}
    </>
  );
}

export function PricesScreen({ state, actions }: { state: PartnerState; actions: PartnerActions }) {
  const t = useT();
  const prices = state.prices;
  const [form, setForm] = useState<PriceForm | null>(() => (prices ? priceForm(prices) : null));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  // The first read fills the form; a later one (the live view reads again as steps are done) never takes back what is being typed.
  useEffect(() => {
    if (prices && !form) setForm(priceForm(prices));
  }, [prices]);
  if (!prices || !form) return <p class="cons__empty" aria-busy="true" />;
  const save = async () => {
    const ready = pricesReady(form);
    if (!('body' in ready)) return;
    setBusy(true);
    setError(null);
    const r = await actions.partnerClient()?.setPrices(ready.body);
    if (r?.data) setForm(priceForm(r.data));
    await actions.refresh();
    setBusy(false);
    setSaved(Boolean(r?.data));
    setError(r?.error ?? null);
  };
  return (
    <PricesBody
      prices={prices}
      form={form}
      onForm={(f) => {
        setForm(f);
        setSaved(false);
      }}
      busy={busy}
      error={error}
      saved={saved}
      onSave={() => void save()}
      t={t}
    />
  );
}
