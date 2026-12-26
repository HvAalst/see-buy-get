import { Button, Card, GlanceNumber, Icon, Note } from '../../../shared/ui';
import { Choice } from '../../../shared/ui/Choice';
import { useT } from '../../../shared/i18n';
import { carrierOf, cashStopSaid, isNear, paidHow, priceOf } from '../carrier';
import { money, type AcceptForm } from '../logic';
import type { BookedCarrier, CarrierChoice, CarrierMoney, ParcelSize } from '../types';
import type { GeoPoint } from '../../../shared/geo';

/**
 * 2026-12-26 — WHO CARRIES IT, AND WHAT THE SENDER PAYS (the owner: "the partner app should handle this"). One carrier with our
 * permission: its name and its price, nothing to choose. Several: each with its price for this very parcel, and what this shop earns.
 * Cash is the carrier's money, kept here until it is handed over; paid straight, the reference is asked for instead.
 */
export function CarrierCard({ carriers, form, size, from, to, price, onForm, onEarnings }: {
  carriers: CarrierChoice[];
  form: AcceptForm;
  /** Null until it is measured, and its shop chosen. */
  size: ParcelSize | null;
  from?: GeoPoint;
  to?: GeoPoint;
  /** What the sender pays the one that carries it, as this counter says it. */
  price: number | null;
  onForm: (p: Partial<AcceptForm>) => void;
  /** Earnings, where the cash is handed over — not for a counter that may not see it. */
  onEarnings?: () => void;
}) {
  const t = useT();
  const c = carrierOf(carriers, form.carrierEntityId);
  const ready = Boolean(size && form.destPudoDid);
  return (
    <Card label={t('agent.carrier.title')}>
      {carriers.length > 1 ? (
        <div class="rows" role="group" aria-label={t('agent.carrier.title')}>
          {carriers.map((x) => {
            const on = c?.entityId === x.entityId;
            return (
              <button key={x.entityId} type="button" class="row" aria-pressed={on} onClick={() => onForm({ carrierEntityId: x.entityId })}>
                <span class="row__ic">
                  <Icon name={on ? 'check' : 'truck'} size={24} />
                </span>
                <span class="row__body">
                  <span class="row__t">{x.name}</span>
                  <span class="row__meta">{t('agent.carrier.youEarn', { amount: money(x.youEarn, x.currency) })}</span>
                </span>
                {ready ? <span class="row__end">{money(priceOf(x, size!, isNear(from, to, x.nearKm)), x.currency)}</span> : null}
              </button>
            );
          })}
        </div>
      ) : c ? (
        <p class="t-body">
          <b>{c.name}</b> · {t('agent.carrier.youEarn', { amount: money(c.youEarn, c.currency) })}
        </p>
      ) : null}
      {!ready ? <p class="card__note">{t('agent.carrier.priceAfter')}</p> : null}
      {c && ready ? <HowPaid c={c} price={price} sub={t(isNear(from, to, c.nearKm) ? 'agent.carrier.priceNear' : 'agent.carrier.priceFar', { carrier: c.name, km: c.nearKm })} form={form} onForm={onForm} onEarnings={onEarnings} /> : null}
    </Card>
  );
}

/**
 * 2026-12-26 — THE MONEY FOR A CARRIER, at the counter: its price, whether the shop may still hold its cash, and how the sender pays — in
 * cash, or straight to the carrier with the reference. The same for a parcel measured here and for one booked in the Send app.
 */
function HowPaid({ c, price, sub, form, onForm, onEarnings }: { c: CarrierMoney; price: number | null; sub: string; form: AcceptForm; onForm: (p: Partial<AcceptForm>) => void; onEarnings?: () => void }) {
  const t = useT();
  const direct = paidHow(c, form) === 'direct';
  const stop = cashStopSaid(c, t);
  return (
    <>
      {price != null ? <GlanceNumber label={t(direct ? 'agent.accept.pay.amount' : 'agent.accept.collectCash')} value={money(price, c.currency)} sub={sub} /> : null}
      {stop ? <Note tone="warn" icon="wallet" title={stop} detail={c.payTo ? t('agent.carrier.stopDirect', { carrier: c.name }) : ''} /> : null}
      {stop && onEarnings ? (
        <div class="linkcol">
          <Button variant="link" icon="wallet" full={false} onClick={onEarnings}>
            {t('agent.carrier.toEarnings')}
          </Button>
        </div>
      ) : null}
      {c.payTo && !stop ? (
        <Choice
          id="carrier-paid"
          label={t('agent.carrier.how')}
          options={[
            { value: 'cash', label: t('agent.carrier.cash') },
            { value: 'direct', label: t('agent.carrier.direct', { carrier: c.name }) },
          ]}
          value={direct ? 'direct' : 'cash'}
          onChange={(v) => onForm({ carrierPaid: v as AcceptForm['carrierPaid'] })}
        />
      ) : null}
      {direct ? (
        <>
          <p class="t-body" style="margin-top:12px">
            {t('agent.carrier.payTo')} <b>{c.payTo}</b>
          </p>
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="carrier-ref">
              {t('agent.carrier.reference')}
            </label>
            <input id="carrier-ref" class="input" maxLength={80} autoComplete="off" autoCapitalize="characters" value={form.carrierReference} onInput={(e) => onForm({ carrierReference: e.currentTarget.value })} />
            <p class="hint">{t('agent.carrier.referenceHint')}</p>
          </div>
        </>
      ) : !stop ? (
        <p class="card__note">{t('agent.carrier.cashNote', { carrier: c.name })}</p>
      ) : null}
    </>
  );
}

/**
 * 2026-12-26 — A TRIP THE SENDER BOOKED WITH A CARRIER, at the counter: who carries it, what this shop earns, and its price as booked — or,
 * where the carrier takes no new parcels now, that it is not taken in and what the sender does instead, said before anything is asked.
 */
export function BookedCarrierCard({ c, sub, form, onForm, onEarnings }: { c: BookedCarrier; /** What is said under the price: as booked, or at the weight found here. */ sub: string; form: AcceptForm; onForm: (p: Partial<AcceptForm>) => void; onEarnings?: () => void }) {
  const t = useT();
  if (!c.sells) return <Note tone="warn" icon="warning" title={t('agent.carrier.stoppedTitle', { carrier: c.name })} detail={t('agent.carrier.stopped')} />;
  return (
    <Card label={t('agent.carrier.title')}>
      <p class="t-body">
        <b>{c.name}</b> · {t('agent.carrier.youEarn', { amount: money(c.youEarn, c.currency) })}
      </p>
      <HowPaid c={c} price={c.price} sub={sub} form={form} onForm={onForm} onEarnings={onEarnings} />
    </Card>
  );
}
