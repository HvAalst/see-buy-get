import { useEffect, useMemo, useState } from 'preact/hooks';
import { Icon } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { BeforeItHappens, Lookup, StepFoot } from '../GuidedSteps';
import { ConsoleFold } from '../ConsoleFold';
import { Queue } from '../Queue';
import { stampDay } from '../stamp';
import { approveFrom, earliestDay, type PriceCardView } from '../priceCards';
import { changesFrom, comingCard, idleCard, madeBy } from '../pricingSteps';
import { TablePart, useStepLabel } from './PriceCardParts';
import { Examples, StartFigures } from './PriceSteps';
import { Fact, kindNow, money, today, untilThen, wayKey, type CardCtx, type StepCtx } from './pricingStepCtx';

/**
 * The last step of zones and prices (ZonesAndPricesSteps.tsx): somebody else looks at the same card, sees what differs from the one in force and
 * from when it prices, and approves it or gives it back with what to change. Its maker reads that it waits, and who can approve it. Done, it
 * says so; and a card that was approved the old way and prices nothing is switched to from here.
 */
export function ApproveStep(p: StepCtx & { card?: PriceCardView }) {
  const { view, card, busy, run, goTo, leaveTo, api, entityId, country } = p;
  const t = useT();
  if (card) return card.status === 'draft' ? <p class="chint">{t('tower.zp.noCard')}</p> : <DecideCard {...p} card={card} />;
  const idle = idleCard(view);
  const coming = comingCard(view);
  if (idle) {
    return (
      <>
        <p class="cerr">{t('tower.zp.idle', { version: idle.version, way: t(wayKey(kindNow(view))) })}</p>
        <BeforeItHappens
          said={{
            what: t('tower.zp.idle.b.what', { country, version: idle.version, way: t(wayKey(idle.kind)) }),
            who: t('tower.zp.approve.b.who', { country }),
            when: t('tower.zp.now'),
            told: t('tower.zp.approve.b.told'),
            undo: t('tower.zp.idle.b.undo'),
          }}
        >
          <button type="button" class="cbtn cbtn--primary" disabled={busy !== null} onClick={() => void run('mode', () => api.setPricingMode(entityId, idle.kind === 'zones' ? 'factors' : 'fixed'), t('tower.zp.idle.done', { version: idle.version }))}>
            {t('tower.zp.idle.go', { version: idle.version })}
          </button>
        </BeforeItHappens>
      </>
    );
  }
  if (!view.inForce && !coming) return <p class="chint">{t('tower.zp.noCard')}</p>;
  return (
    <>
      <p class="twr-done">
        <Icon name="check" size={16} />
        {coming ? t('tower.zp.said.coming', { version: coming.version, date: stampDay(coming.effectiveFrom ?? '') }) : t('tower.zp.said.done', { version: view.inForce!.version, date: stampDay(view.inForce!.effectiveFrom ?? '') })}
      </p>
      {coming ? <p>{t('tower.zp.over.until', { until: untilThen(t, view) })}</p> : null}
      <p>{t('tower.zp.over.week')}</p>
      {coming ? (
        <div>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => void run('withdraw', () => api.withdrawPriceCard(entityId, coming.version), t('tower.prices.withdrawn'))}>
            {t('tower.prices.withdraw')}
          </button>
        </div>
      ) : null}
      <StepFoot>
        <button type="button" class="cbtn cbtn--ghost" onClick={() => void goTo('way')}>
          {t('tower.zp.over.again')}
        </button>
        <button type="button" class="cbtn cbtn--primary" onClick={() => void leaveTo('zoneprices')}>
          {t('tower.zp.over.page')}
        </button>
      </StepFoot>
    </>
  );
}

/** Given back to be changed, with what to change: every price is kept. Its maker takes it back the same way. */
function GiveBack({ card, mine, busy, run, goTo, api, entityId }: CardCtx & { mine: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState('');
  if (!open) {
    return (
      <button type="button" class="cbtn cbtn--ghost" onClick={() => setOpen(true)}>
        {t(mine ? 'tower.zp.back.takeBack' : 'tower.zp.back.open')}
      </button>
    );
  }
  const send = async () => {
    if (await run('back', () => api.giveBackPriceCard(entityId, card.version, why.trim()))) await goTo('prices', t('tower.zp.back.done', { version: card.version }));
  };
  return (
    <div class="twr-before twr-before--wide">
      <label class="cfield">
        <span class="cfield__label">{t('tower.zp.back.why')}</span>
        <textarea id="zp-back-why" class="cinput" rows={3} maxLength={300} value={why} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
      </label>
      <p class="chint">{mine ? t('tower.zp.back.mine') : t('tower.zp.back.tell', { who: card.readyBy ?? '' })}</p>
      <button type="button" class="cbtn cbtn--ghost" disabled={busy !== null || why.trim().length < 3} onClick={() => void send()}>
        {t('tower.zp.back.go')}
      </button>
    </div>
  );
}

function DecideCard(p: CardCtx) {
  const { view, card, busy, run, goTo, api, entityId, country, people, me } = p;
  const t = useT();
  const earliest = earliestDay(today(), view.settings.noticeDays);
  const [day, setDay] = useState(earliest);
  const [ref, setRef] = useState('');
  useEffect(() => setDay(earliest), [earliest]);
  const changes = useMemo(() => changesFrom(view.inForce, card), [view, card]);
  const label = useStepLabel(card, card);
  const mine = madeBy(card, me);
  const parcel = (kg: number, bandName: string) => (card.kind === 'fixed' ? label(kg, card.steps.indexOf(kg)) : `${label(kg, card.steps.indexOf(kg))}, ${bandName}`);
  const giveBack = card.status === 'ready' ? <GiveBack {...p} mine={mine} /> : null;
  const foot = <StepFoot onBack={() => void goTo('start')} />;

  // First the regulator, where the country says so.
  if ((card.status === 'ready' && view.settings.filingRequired) || card.status === 'filed') {
    const file = card.status === 'ready';
    const send = async () => {
      const r = file ? await run('filed', () => api.filePriceCard(entityId, card.version, ref.trim()), t('tower.prices.filedDone')) : await run('cleared', () => api.clearPriceCard(entityId, card.version, ref.trim()), t('tower.prices.clearedDone'));
      if (r) setRef('');
    };
    return (
      <>
        <p>{t(file ? 'tower.zp.file.first' : 'tower.zp.file.wait', { version: card.version, ref: card.filedRef ?? '' })}</p>
        <div class="twr-zonepublish">
          <label class="cfield">
            <span class="cfield__label">{t(file ? 'tower.prices.filedRef' : 'tower.prices.clearedRef')}</span>
            <input id="zp-card-ref" class="cinput" value={ref} maxLength={120} onInput={(e) => setRef((e.target as HTMLInputElement).value)} />
          </label>
          <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || !ref.trim()} onClick={() => void send()}>
            {t(file ? 'tower.prices.filed' : 'tower.prices.cleared')}
          </button>
          <Lookup of="regulator" />
        </div>
        {giveBack ? <div>{giveBack}</div> : null}
        {foot}
      </>
    );
  }

  if (mine) {
    return (
      <>
        <p>
          <span class="ctag ctag--info">{t('tower.steps.st.waits')}</span> {t('tower.zp.approve.mine', { version: card.version })}
        </p>
        {people?.length ? <p>{t('tower.zp.approve.names', { names: people.slice(0, 6).join(', ') })}</p> : null}
        {people && !people.length ? <p class="cerr">{t('tower.zp.start.nobody')}</p> : null}
        {giveBack ? <div>{giveBack}</div> : null}
        {foot}
      </>
    );
  }

  const from = approveFrom(day, earliest);
  const later = Boolean(from) || view.settings.noticeDays > 0;
  const brings = card.kind !== kindNow(view);
  return (
    <>
      <p>{t('tower.zp.approve.lede', { who: card.readyBy ?? '', version: card.version })}</p>
      <dl class="cons__facts">
        <Fact k={t('tower.zp.way')}>{t(wayKey(card.kind))}</Fact>
        {card.kind === 'zones' ? <Fact k={t('tower.zones.title')}>{t('tower.prices.zoneMapN', { version: card.zoneMapVersion })}</Fact> : null}
        <Fact k={t('tower.prices.door')}>{`${card.currency} ${money(card.surcharges.door)}`}</Fact>
        <Fact k={t('tower.prices.fragile')}>{`${card.currency} ${money(card.surcharges.fragile)}`}</Fact>
        {card.clearedRef ? <Fact k={t('tower.prices.clearedRef')}>{card.clearedRef}</Fact> : null}
      </dl>
      <StartFigures view={view} />
      <TablePart terms={card} card={card} costs={view.costs} editable={false} onChange={() => undefined} />
      {changes && view.inForce ? (
        <ConsoleFold title={t('tower.zp.changes', { version: view.inForce.version })} hint={t('tower.zp.changes.n', { n: changes.length })}>
          {changes.length ? (
            <Queue
              rows={changes}
              rowKey={(c) => `${c.bandName}-${c.kg}`}
              cols={[
                { head: t('tower.zp.try.parcel'), lead: true, cell: (c) => parcel(c.kg, c.bandName) },
                { head: t('tower.zp.changes.was', { currency: card.currency }), num: true, cell: (c) => money(c.was) },
                { head: t('tower.zp.changes.is', { currency: card.currency }), num: true, cell: (c) => money(c.is) },
              ]}
            />
          ) : (
            <p class="chint">{t('tower.zp.changes.none')}</p>
          )}
        </ConsoleFold>
      ) : null}
      <ConsoleFold title={t('tower.zp.try')} hint={t('tower.zp.try.hint')}>
        <Examples view={view} card={card} terms={card} />
      </ConsoleFold>
      {card.distances === 'measuring' ? <p class="cnote">{t('tower.prices.distances.measuring')}</p> : null}
      <label class="cfield twr-steps__date">
        <span class="cfield__label">{t('tower.prices.from')}</span>
        <input id="zp-card-from" class="cinput" type="date" min={earliest} value={day} onInput={(e) => setDay((e.target as HTMLInputElement).value)} />
      </label>
      <BeforeItHappens
        said={{
          what: `${t(brings ? 'tower.zp.approve.b.whatWay' : 'tower.zp.approve.b.what', { country, version: card.version, way: t(wayKey(card.kind)) })}${later ? ` ${t('tower.zp.over.until', { until: untilThen(t, view) })}` : ''}`,
          who: t('tower.zp.approve.b.who', { country }),
          when: later ? stampDay(from ? day : earliest) : t('tower.zp.now'),
          told: t('tower.zp.approve.b.told'),
          undo: t('tower.zp.approve.b.undo'),
        }}
      >
        <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || card.problems.length > 0} onClick={() => void run('approve', () => api.approvePriceCard(entityId, card.version, from, true), t('tower.prices.approved'))}>
          {t('tower.zp.approve.go', { version: card.version })}
        </button>
        {giveBack}
      </BeforeItHappens>
      {foot}
    </>
  );
}
