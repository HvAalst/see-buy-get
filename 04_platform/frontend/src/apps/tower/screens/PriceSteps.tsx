import { useState } from 'preact/hooks';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Icon } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { useT, type MessageKey } from '../../../shared/i18n';
import { BeforeItHappens, Lookup, StepFoot } from '../GuidedSteps';
import { ConsoleFold } from '../ConsoleFold';
import { Queue } from '../Queue';
import { stampDay } from '../stamp';
import { earliestDay, figure, workingCard, type CostFigure, type PriceCardTerms, type PriceCardView, type PriceCardsView } from '../priceCards';
import { comingCard, examplesOf, fillFromCosts } from '../pricingSteps';
import { BandsPart, EndsPart, SurchargesPart, TablePart, WeighingPart, useStepLabel } from './PriceCardParts';
import { CardSettingsForm } from './CardSettingsForm';
import { TryPrice } from './TryPrice';
import { money, today, type CardCtx, type StepCtx, type TermsCtx } from './pricingStepCtx';

/** Steps 3, 4 and 5 of zones and prices (ZonesAndPricesSteps.tsx): the prices, what they leave, and from when; the last one asks for approval. */

/** The costs shown rest on figures this company never set: said wherever they are read, with the way to where they are set. */
export function StartFigures({ view, goTo }: { view: PriceCardsView; goTo?: StepCtx['goTo'] }) {
  const t = useT();
  if (!view.startFigures.length) return null;
  return (
    <div class="cnote twr-nudge">
      <span>{t('tower.zp.prices.startFigures')}</span>
      {goTo ? (
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void goTo('prices')}>
          {t('tower.zp.prices.toFigures')}
        </button>
      ) : null}
    </div>
  );
}

/**
 * THE THREE FIGURES THE COSTS REST ON, set here where they still stand at what every country starts with: those are small amounts that say
 * nothing in a money whose unit is small, and prices filled in from them would be next to nothing. The same figures as under Rates & tax.
 */
function OwnFigures({ view, card, busy, run, api, entityId }: CardCtx) {
  const t = useT();
  const [typed, setTyped] = useState<Partial<Record<CostFigure, string>>>({});
  if (!view.startFigures.length) return null;
  const ready = view.startFigures.every((k) => (typed[k] ?? '').trim() !== '' && figure(typed[k]!) > 0);
  const save = () => void run('figures', () => api.setAmounts(entityId, Object.fromEntries(view.startFigures.map((k) => [k, figure(typed[k]!)]))), t('tower.zp.own.saved'));
  return (
    <div class="twr-before">
      <div class="twr-steps__head">
        <p class="twr-clear__t">{t('tower.zp.own')}</p>
        <Lookup of="perKm" />
      </div>
      <p>{t('tower.zp.own.lede', { currency: card.currency })}</p>
      {view.startFigures.map((k) => (
        <label key={k} class="cfield">
          <span class="cfield__label">{t(`tower.zp.figure.${k}` as MessageKey, { currency: card.currency })}</span>
          <input id={`zp-figure-${k}`} class="cinput twr-pricein" inputMode="decimal" value={typed[k] ?? ''} onInput={(e) => setTyped({ ...typed, [k]: (e.target as HTMLInputElement).value })} />
        </label>
      ))}
      <p class="chint">{t('tower.zp.own.also')}</p>
      <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || !ready} onClick={save}>
        {t('tower.zp.own.save')}
      </button>
    </div>
  );
}

export function PricesStep(p: TermsCtx & { change: (t: PriceCardTerms) => void }) {
  const { view, card, terms, change, busy, run, goTo, leaveTo, api, entityId, zones, zoneList } = p;
  const t = useT();
  const [pct, setPct] = useState('25');
  const [filled, setFilled] = useState(false);
  // What is missing is said once somebody wanted to go on, or came back to a card they had begun; and no more once a price is typed.
  const [tried, setTried] = useState<'no' | 'before' | 'now'>('before');
  const editable = card.status === 'draft';
  const empty = Object.values(terms.table).every((row) => row.every((n) => !n));
  const edited = (next: PriceCardTerms) => {
    setTried('no');
    change(next);
  };
  const part = { terms, card, editable, onChange: edited };
  const zoned = { ...part, groups: zones.groups, zoneList, zoneName: (code: string) => zoneList.find((z) => z.code === code)?.name ?? code };
  const someOrNone = (some: unknown) => t(some ? 'tower.zp.prices.some' : 'tower.zp.prices.zero');
  const next = async () => {
    const r = await run('save', () => api.savePriceCard(entityId, terms));
    setTried('now');
    // What is still missing keeps this step open, said above the prices.
    if (r && !workingCard(r.cards)?.problems.length) await goTo('try');
  };
  return (
    <>
      <p>{t(editable ? 'tower.zp.prices.lede' : 'tower.zp.prices.fixed', { version: card.version })}</p>
      {editable && card.backWhy ? <p class="cnote">{t('tower.zp.prices.back', { who: card.backBy ?? '', version: card.version, why: card.backWhy })}</p> : null}
      {editable ? <OwnFigures {...p} /> : <StartFigures view={view} />}
      {editable && card.problems.length && (tried === 'now' || (tried === 'before' && !empty)) ? (
        <div class="cerr">
          <b>{t('tower.prices.problems')}</b>
          <ul>
            {card.problems.map((x) => (
              <li key={x}>
                <Abbreviated text={x} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {editable && !view.startFigures.length ? (
        <div class="twr-before">
          <p class="twr-clear__t">{t('tower.zp.prices.fill')}</p>
          <p class="chint">{t('tower.zp.prices.fillLede')}</p>
          <div class="twr-zonepublish">
            <label class="cfield">
              <span class="cfield__label">{t('tower.zp.prices.fillPct')}</span>
              <input id="zp-fill-pct" class="cinput twr-pricein" inputMode="decimal" value={pct} onInput={(e) => setPct((e.target as HTMLInputElement).value)} />
            </label>
            <button
              type="button"
              class={`cbtn ${empty ? 'cbtn--primary' : 'cbtn--ghost'}`}
              onClick={() => {
                edited(fillFromCosts(terms, view.costs, figure(pct)));
                setFilled(true);
              }}
            >
              {t(empty ? 'tower.zp.prices.fillGo' : 'tower.zp.prices.fillAgain')}
            </button>
          </div>
          {filled ? <p role="status">{t('tower.zp.prices.filled')}</p> : null}
        </div>
      ) : null}
      <TablePart {...part} costs={view.costs} />
      {card.kind === 'zones' ? (
        <>
          <ConsoleFold title={t('tower.prices.bands')} hint={terms.bands.map((b) => b.name).join(' · ')}>
            <BandsPart {...part} />
          </ConsoleFold>
          <ConsoleFold title={t('tower.prices.ends')} hint={someOrNone(Object.values({ ...terms.groupCharges, ...terms.zoneCharges }).some((c) => c.perParcel || c.perKg))}>
            <EndsPart {...zoned} />
          </ConsoleFold>
        </>
      ) : null}
      <ConsoleFold title={t('tower.zp.prices.extra')} hint={someOrNone(terms.surcharges.door || terms.surcharges.fragile || terms.surcharges.oversize || terms.minimum)}>
        <SurchargesPart {...part} />
      </ConsoleFold>
      <ConsoleFold title={t('tower.zp.prices.weigh')} hint={t('tower.zp.prices.weighHint', { kg: terms.weight.maxKg })}>
        <div class="twr-steps__head">
          <p class="chint">{t('tower.zp.prices.weighLede')}</p>
          <Lookup of="weigh" />
        </div>
        <WeighingPart {...part} />
      </ConsoleFold>
      {card.kind === 'zones' ? (
        <div>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void leaveTo('zoneprices')}>
            {t('tower.zp.prices.full')}
          </button>
        </div>
      ) : null}
      <StepFoot onBack={() => void goTo('way')}>
        {editable ? (
          <button type="button" class="cbtn cbtn--primary" disabled={busy !== null} onClick={() => void next()}>
            {t('tower.zp.saveNext')}
          </button>
        ) : (
          <button type="button" class="cbtn cbtn--primary" onClick={() => void goTo('try')}>
            {t('common.next')}
          </button>
        )}
      </StepFoot>
    </>
  );
}

/** What small, medium and large leave at every distance: in a full bag, and alone in one. A loss is said in words, with its mark. */
export function Examples({ view, card, terms }: { view: PriceCardsView; card: PriceCardView; terms: PriceCardTerms }) {
  const t = useT();
  const label = useStepLabel(card, terms);
  // In a full bag a loss is wrong; alone in one it is what the first weeks are like.
  const left = (n: number, tone: 'danger' | 'warn') => (n < 0 ? <span class={ctag(tone)}>{t('tower.zp.try.loses', { amount: money(-n) })}</span> : money(n));
  return (
    <Queue
      rows={examplesOf(terms, view.costs)}
      rowKey={(r) => `${r.band}-${r.kg}`}
      cols={[
        { head: t('tower.zp.try.parcel'), lead: true, cell: (r) => (card.kind === 'fixed' ? label(r.kg, r.at) : `${label(r.kg, r.at)}, ${r.bandName}`) },
        { head: t('tower.zp.try.price', { currency: card.currency }), num: true, cell: (r) => money(r.price) },
        { head: t('tower.zp.try.cost'), num: true, cell: (r) => money(r.cost) },
        { head: t('tower.zp.try.left'), num: true, cell: (r) => left(r.left, 'danger') },
        { head: t('tower.zp.try.alone'), num: true, cell: (r) => money(r.alone) },
        { head: t('tower.zp.try.leftAlone'), num: true, cell: (r) => left(r.leftAlone, 'warn') },
      ]}
    />
  );
}

export function TryStep(p: TermsCtx) {
  const { view, card, terms, goTo, entityId, actions, zoneList } = p;
  const t = useT();
  const rows = examplesOf(terms, view.costs);
  const below = rows.filter((r) => r.left < 0).length;
  const alone = rows.filter((r) => r.leftAlone < 0).length;
  return (
    <>
      <p>{t('tower.zp.try.lede')}</p>
      <StartFigures view={view} goTo={card.status === 'draft' ? goTo : undefined} />
      {below ? (
        <p class="cerr">{t('tower.zp.try.below', { n: below, of: rows.length })}</p>
      ) : view.startFigures.length ? null : (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {t('tower.zp.try.fine')}
        </p>
      )}
      <Examples view={view} card={card} terms={terms} />
      <p>{alone ? t('tower.zp.try.aloneSome', { n: alone, of: rows.length }) : t('tower.zp.try.aloneNone')}</p>
      <p class="chint">{t('tower.prices.tryNote')}</p>
      <TryPrice entityId={entityId} actions={actions} zoneList={zoneList} fixed={card.kind === 'fixed'} version={card.version} />
      <StepFoot onBack={() => void goTo('prices')}>
        <button type="button" class="cbtn cbtn--primary" onClick={() => void goTo('start')}>
          {t('common.next')}
        </button>
      </StepFoot>
    </>
  );
}

export function StartStep({ view, card, busy, run, goTo, api, entityId, country, people, leaveTo }: CardCtx) {
  const t = useT();
  const { noticeDays } = view.settings;
  const earliest = earliestDay(today(), noticeDays);
  if (card.status !== 'draft') {
    return (
      <>
        <p>{t('tower.zp.start.asked', { version: card.version, who: card.readyBy ?? '' })}</p>
        <StepFoot onBack={() => void goTo('try')}>
          <button type="button" class="cbtn cbtn--primary" onClick={() => void goTo('approve')}>
            {t('common.next')}
          </button>
        </StepFoot>
      </>
    );
  }
  // Nobody here is used to the prices of an earlier card: thirty days' notice of a first one tells nobody anything.
  const first = !view.inForce && !view.inForceOther && !comingCard(view) && !view.history.some((c) => c.status === 'past');
  const saveSettings = (s: { filingRequired?: boolean; noticeDays?: number }) => void run('settings', () => api.setPriceCardSettings(entityId, s), t('tower.prices.settings.saved'));
  const ask = async () => {
    if (await run('ready', () => api.readyPriceCard(entityId))) await goTo('approve', t('tower.zp.start.askedNow', { version: card.version }));
  };
  return (
    <>
      <p>{t(noticeDays ? 'tower.zp.start.earliest' : 'tower.zp.start.today', { days: noticeDays, date: stampDay(earliest) })}</p>
      {first && noticeDays > 0 ? (
        <div class="cnote twr-nudge">
          <span>{t('tower.zp.start.first', { country })}</span>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => saveSettings({ noticeDays: 0 })}>
            {t('tower.zp.start.firstGo')}
          </button>
        </div>
      ) : null}
      <CardSettingsForm view={view} writer busy={busy === 'settings'} onSave={saveSettings} />
      {people && !people.length ? (
        <div class="cerr">
          {t('tower.zp.start.nobody')}{' '}
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void leaveTo('copeople')}>
            {t('tower.nav.copeople')}
          </button>
        </div>
      ) : null}
      {people?.length ? <p>{t('tower.zp.approve.names', { names: people.slice(0, 6).join(', ') })}</p> : null}
      <BeforeItHappens
        said={{
          what: t('tower.zp.start.b.what', { version: card.version }),
          who: t('tower.zp.start.b.who'),
          when: t(noticeDays ? 'tower.zp.start.b.when' : 'tower.zp.start.b.whenNow', { date: stampDay(earliest) }),
          told: t('tower.zp.start.b.told', { country }),
          undo: t('tower.zp.start.b.undo'),
        }}
      >
        <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || card.problems.length > 0} onClick={() => void ask()}>
          {t('tower.zp.start.ask')}
        </button>
      </BeforeItHappens>
      <StepFoot onBack={() => void goTo('try')} />
    </>
  );
}
