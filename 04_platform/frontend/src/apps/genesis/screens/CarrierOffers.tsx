import { Card, Icon, Note } from '../../../shared/ui';
import { useT, type Translate } from '../../../shared/i18n';
import { carrierChosen, money } from '../logic';
import type { CarrierOffer, CarrierQuoteView, ConsumerParcelView } from '../types';

/**
 * 2026-12-26 — WHERE WE ONLY MATCH, THE CARRIERS THAT TAKE THIS PARCEL (the weakness named with the last release: "A sender cannot book
 * such a trip in the Send app, only at a shop"). One carrier: its name and its price, nothing to choose. Several: each with its own price,
 * the lowest first, and none chosen for the sender — we bring them together, and the choice is theirs. The one that sells it is named as
 * the one that answers for the parcel before anybody books, and how it is paid is said with it.
 */
export const howPaid = (c: Pick<CarrierOffer, 'name' | 'straight'>, t: Translate): string => t(c.straight ? 'send.carrier.either' : 'send.carrier.cash', { carrier: c.name });

export function CarrierOffers({ q, chosen, onPick }: { q: CarrierQuoteView; chosen: string | null; onPick: (entityId: string) => void }) {
  const t = useT();
  const c = carrierChosen(q, chosen);
  const one = q.carriers.length === 1;
  return (
    <>
      {one && c ? (
        <div class="prices">
          <div class="price price--lead">
            <span class="price__title">{t('send.carried.title', { carrier: c.name })}</span>
            <span class="price__total">{money(c.price, c.currency)}</span>
            <span class="price__sub">{howPaid(c, t)}</span>
          </div>
        </div>
      ) : (
        <Card title={t('send.carrier.choose')}>
          <div class="rows" role="group" aria-label={t('send.carrier.choose')}>
            {q.carriers.map((x) => {
              const on = c?.entityId === x.entityId;
              return (
                <button key={x.entityId} type="button" class="row" aria-pressed={on} onClick={() => onPick(x.entityId)}>
                  <span class="row__ic">
                    <Icon name={on ? 'check' : 'truck'} size={24} />
                  </span>
                  <span class="row__body">
                    <span class="row__t">{x.name}</span>
                    <span class="row__s">{howPaid(x, t)}</span>
                  </span>
                  <span class="row__end">{money(x.price, x.currency)}</span>
                </button>
              );
            })}
          </div>
        </Card>
      )}
      {c ? <Note tone="info" icon="truck" title={t('send.carrier.answersTitle', { carrier: c.name })} detail={t('send.carrier.answers')} /> : null}
    </>
  );
}

/** The price step read aloud: the one carrier, or each of them with its price. */
export const offersAloud = (q: CarrierQuoteView, t: Translate): string =>
  q.carriers.map((c) => `${t('send.carried.title', { carrier: c.name })}: ${money(c.price, c.currency)}. ${howPaid(c, t)}`).join(' ');

/**
 * Booked with a carrier that takes no new parcels now: said where the parcel is, before the sender walks to the shop with it. Nothing was
 * paid, so calling it off and booking again costs nothing.
 */
export function CarrierStopped({ parcel }: { parcel: ConsumerParcelView }) {
  const t = useT();
  const c = parcel.dropOff?.carrier;
  if (!c || c.sells) return null;
  return <Note tone="warn" icon="warning" title={t('send.carrier.stoppedTitle', { carrier: c.name })} detail={t('send.carrier.stopped')} />;
}
