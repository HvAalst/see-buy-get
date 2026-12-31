import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { useT, readerLocale } from '../../../shared/i18n';
import { ConsolePick } from '../ConsolePick';
import { Queue } from '../Queue';
import { addStep, belowCost, cellCost, figure, removeStep, setCell, sizeOfStep, type PriceCardTerms, type PriceCardView, type PriceCardsView } from '../priceCards';

/**
 * 2026-12-31 — THE PARTS OF A PRICE CARD, each on its own: how far apart (bands), the prices, each end's charge, pairs with a band of their
 * own, how a parcel is weighed, and the surcharges. The Prices screen draws them all under each other; the steps for zones and prices draw
 * the ones a step is about. Lifted out of ZonePricesScreen.tsx as they were, so a price is typed in the same box in both places.
 */
export interface PriceCardPart {
  terms: PriceCardTerms;
  card: Pick<PriceCardView, 'kind' | 'currency'>;
  editable: boolean;
  onChange: (t: PriceCardTerms) => void;
}
type Zoned = PriceCardPart & { groups: Array<{ key: string; name: string }>; zoneList: Array<{ code: string; name: string }>; zoneName: (code: string) => string };

export function Money({ id, value, editable, onChange, label }: { id: string; value: number; editable: boolean; onChange: (n: number) => void; label: string }) {
  return editable ? <input id={id} class="cinput twr-pricein" inputMode="decimal" aria-label={label} value={String(value)} onInput={(e) => onChange(figure((e.target as HTMLInputElement).value))} /> : <span class="ctbl__num">{value.toLocaleString(readerLocale())}</span>;
}

/** A weight on the card, in words: a fixed card says it as the size it stands for. */
export function useStepLabel(card: Pick<PriceCardView, 'kind'>, terms: Pick<PriceCardTerms, 'steps'>): (kg: number, i: number) => string {
  const t = useT();
  return (kg, i) => {
    const size = card.kind === 'fixed' ? sizeOfStep(kg, i === terms.steps.length - 1) : null;
    return size ? t('tower.prices.kgSize', { kg, size: t(`tower.prices.size.${size}` as never) }) : t('tower.prices.kg', { kg });
  };
}

/** How far apart two zones are: the bands of a zones card. */
export function BandsPart({ terms, editable, onChange }: PriceCardPart) {
  const t = useT();
  const set = (patch: Partial<PriceCardTerms>) => onChange({ ...terms, ...patch });
  return (
    <>
      <p class="twr-clear__t">{t('tower.prices.bands')}</p>
      <p class="chint">{t('tower.prices.bandsLede')}</p>
      <table class="ctbl ctbl--stack">
        <thead>
          <tr>
            <th>{t('tower.prices.col.band')}</th>
            <th>{t('tower.prices.col.zones')}</th>
            <th>{t('tower.prices.col.km')}</th>
          </tr>
        </thead>
        <tbody>
          {terms.bands.map((b, i) => {
            const last = i === terms.bands.length - 1;
            const patch = (p: Partial<typeof b>) => set({ bands: terms.bands.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <tr key={b.key}>
                <td class="ctbl__strong">{editable ? <input id={`band-name-${b.key}`} class="cinput" value={b.name} maxLength={40} aria-label={t('tower.prices.col.band')} onInput={(e) => patch({ name: (e.target as HTMLInputElement).value })} /> : b.name}</td>
                <td>
                  <span class="ctbl__lbl">{t('tower.prices.col.zones')}</span>
                  {last ? t('tower.prices.further') : <Money id={`band-zones-${b.key}`} value={b.maxZones ?? 0} editable={editable} label={t('tower.prices.col.zones')} onChange={(n) => patch({ maxZones: Math.round(n) })} />}
                </td>
                <td>
                  <span class="ctbl__lbl">{t('tower.prices.col.km')}</span>
                  {last ? t('tower.prices.further') : <Money id={`band-km-${b.key}`} value={b.maxKm ?? 0} editable={editable} label={t('tower.prices.col.km')} onChange={(n) => patch({ maxKm: n })} />}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

/** The prices: a row for each weight, a column for each band, and what each may cost us under it. */
export function TablePart({ terms, card, costs, editable, onChange, look }: PriceCardPart & { costs: PriceCardsView['costs']; look?: ComponentChildren }) {
  const t = useT();
  const set = (patch: Partial<PriceCardTerms>) => onChange({ ...terms, ...patch });
  const [newStep, setNewStep] = useState('');
  const fixed = card.kind === 'fixed';
  // Nothing may weigh more than the last weight on the card: then there is no price for each kg above it to set, or to read.
  const above = terms.weight.maxKg > (terms.steps[terms.steps.length - 1] ?? 0);
  const stepLabel = useStepLabel(card, terms);
  return (
    <>
      <p class="twr-clear__t">{fixed ? t('tower.prices.fixedTable', { currency: card.currency }) : t('tower.prices.table', { currency: card.currency })}</p>
      <p class="chint">{fixed ? t('tower.prices.fixedTableLede') : t('tower.prices.tableLede')}</p>
      <div class="twr-pricegrid">
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.prices.col.upTo')}</th>
              {terms.bands.map((b) => (
                <th key={b.key}>{fixed ? t('tower.prices.fixedCol') : b.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {terms.steps.map((kg, i) => (
              <tr key={kg}>
                <td class="ctbl__strong">
                  {stepLabel(kg, i)}
                  {editable && terms.steps.length > 1 ? (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => onChange(removeStep(terms, i))}>
                      {t('tower.prices.removeStep')}
                    </button>
                  ) : null}
                </td>
                {terms.bands.map((b) => {
                  const price = terms.table[b.key]?.[i] ?? 0;
                  const cost = cellCost(costs, b.key, kg);
                  return (
                    <td key={b.key}>
                      <span class="ctbl__lbl">{b.name}</span>
                      <Money id={`cell-${b.key}-${kg}`} value={price} editable={editable} label={`${b.name} ${kg}`} onChange={(n) => onChange(setCell(terms, b.key, i, n))} />
                      {cost ? <span class={belowCost(price, cost.cost) ? 'cerr twr-pricecost' : 'chint twr-pricecost'}>{t(belowCost(price, cost.cost) ? 'tower.prices.belowCost' : 'tower.prices.cost', { cost: cost.cost.toLocaleString(readerLocale()) })}</span> : null}
                    </td>
                  );
                })}
              </tr>
            ))}
            {above ? (
              <tr>
                <td class="ctbl__strong">{t('tower.prices.perExtraKg')}</td>
                {terms.bands.map((b) => (
                  <td key={b.key}>
                    <span class="ctbl__lbl">{b.name}</span>
                    <Money id={`extra-${b.key}`} value={terms.perExtraKg[b.key] ?? 0} editable={editable} label={`${b.name} ${t('tower.prices.perExtraKg')}`} onChange={(n) => set({ perExtraKg: { ...terms.perExtraKg, [b.key]: n } })} />
                  </td>
                ))}
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {editable ? (
        <div class="twr-zonechosen__row">
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.addStep')}</span>
            <input id="price-new-step" class="cinput" inputMode="decimal" value={newStep} onInput={(e) => setNewStep((e.target as HTMLInputElement).value)} />
          </label>
          <button
            type="button"
            class="cbtn cbtn--ghost cbtn--sm"
            disabled={!(figure(newStep) > 0)}
            onClick={() => {
              onChange(addStep(terms, figure(newStep)));
              setNewStep('');
            }}
          >
            {t('tower.prices.addStepGo')}
          </button>
        </div>
      ) : null}
      <p class="chint">
        {t('tower.prices.costNote')} {look}
      </p>
    </>
  );
}

/** What each end adds, by the price group of its zone, or for one zone on its own. */
export function EndsPart({ terms, groups, zoneList, zoneName, editable, onChange }: Zoned) {
  const t = useT();
  const set = (patch: Partial<PriceCardTerms>) => onChange({ ...terms, ...patch });
  const zoneOptions = zoneList.map((z) => ({ value: z.code, label: z.name, tag: z.code }));
  const [zonePick, setZonePick] = useState('');
  return (
    <>
      <p class="twr-clear__t">{t('tower.prices.ends')}</p>
      <p class="chint">{t('tower.prices.endsLede')}</p>
      <table class="ctbl ctbl--stack">
        <thead>
          <tr>
            <th>{t('tower.prices.col.group')}</th>
            <th>{t('tower.prices.col.perParcel')}</th>
            <th>{t('tower.prices.col.perKg')}</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => {
            const c = terms.groupCharges[g.key] ?? { perParcel: 0, perKg: 0 };
            const patch = (p: Partial<typeof c>) => set({ groupCharges: { ...terms.groupCharges, [g.key]: { ...c, ...p } } });
            return (
              <tr key={g.key}>
                <td class="ctbl__strong">{g.name}</td>
                <td>
                  <span class="ctbl__lbl">{t('tower.prices.col.perParcel')}</span>
                  <Money id={`group-parcel-${g.key}`} value={c.perParcel} editable={editable} label={`${g.name} ${t('tower.prices.col.perParcel')}`} onChange={(n) => patch({ perParcel: n })} />
                </td>
                <td>
                  <span class="ctbl__lbl">{t('tower.prices.col.perKg')}</span>
                  <Money id={`group-kg-${g.key}`} value={c.perKg} editable={editable} label={`${g.name} ${t('tower.prices.col.perKg')}`} onChange={(n) => patch({ perKg: n })} />
                </td>
              </tr>
            );
          })}
          {Object.entries(terms.zoneCharges).map(([code, c]) => (
            <tr key={code}>
              <td class="ctbl__strong">
                {t('tower.prices.ownPrice', { zone: zoneName(code) })}
                {editable ? (
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => set({ zoneCharges: Object.fromEntries(Object.entries(terms.zoneCharges).filter(([k]) => k !== code)) })}>
                    {t('tower.prices.remove')}
                  </button>
                ) : null}
              </td>
              <td>
                <span class="ctbl__lbl">{t('tower.prices.col.perParcel')}</span>
                <Money id={`zone-parcel-${code}`} value={c.perParcel} editable={editable} label={t('tower.prices.col.perParcel')} onChange={(n) => set({ zoneCharges: { ...terms.zoneCharges, [code]: { ...c, perParcel: n } } })} />
              </td>
              <td>
                <span class="ctbl__lbl">{t('tower.prices.col.perKg')}</span>
                <Money id={`zone-kg-${code}`} value={c.perKg} editable={editable} label={t('tower.prices.col.perKg')} onChange={(n) => set({ zoneCharges: { ...terms.zoneCharges, [code]: { ...c, perKg: n } } })} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {editable && zoneOptions.length ? (
        <div class="twr-zonechosen__row">
          <ConsolePick label={t('tower.prices.ownPriceFor')} value={zonePick} onChange={setZonePick} small options={zoneOptions.filter((o) => !terms.zoneCharges[o.value])} />
          <button
            type="button"
            class="cbtn cbtn--ghost cbtn--sm"
            disabled={!zonePick}
            onClick={() => {
              set({ zoneCharges: { ...terms.zoneCharges, [zonePick]: { perParcel: 0, perKg: 0 } } });
              setZonePick('');
            }}
          >
            {t('tower.prices.ownPriceAdd')}
          </button>
        </div>
      ) : null}
    </>
  );
}

/** Two zones always in the band chosen for them. */
export function PairsPart({ terms, zoneList, zoneName, editable, onChange }: Zoned) {
  const t = useT();
  const set = (patch: Partial<PriceCardTerms>) => onChange({ ...terms, ...patch });
  const zoneOptions = zoneList.map((z) => ({ value: z.code, label: z.name, tag: z.code }));
  const [pairA, setPairA] = useState('');
  const [pairB, setPairB] = useState('');
  const [pairBand, setPairBand] = useState('');
  return (
    <>
      <p class="twr-clear__t">{t('tower.prices.pairs')}</p>
      <p class="chint">{t('tower.prices.pairsLede')}</p>
      {terms.pairs.length ? (
        <Queue
          rows={terms.pairs}
          rowKey={(p) => `${p.a}-${p.b}`}
          cols={[
            { head: t('tower.prices.pairA'), lead: true, cell: (p) => zoneName(p.a) },
            { head: t('tower.prices.pairB'), cell: (p) => zoneName(p.b) },
            { head: t('tower.prices.col.band'), cell: (p) => terms.bands.find((b) => b.key === p.band)?.name ?? p.band },
            editable && {
              head: t('tower.col.act'),
              cell: (p) => (
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => set({ pairs: terms.pairs.filter((_, j) => j !== terms.pairs.indexOf(p)) })}>
                  {t('tower.prices.remove')}
                </button>
              ),
            },
          ]}
        />
      ) : (
        <p class="cons__empty">{t('tower.prices.pairsNone')}</p>
      )}
      {editable && zoneOptions.length ? (
        <div class="twr-zonechosen__row">
          <ConsolePick label={t('tower.prices.pairA')} value={pairA} onChange={setPairA} small options={zoneOptions} />
          <ConsolePick label={t('tower.prices.pairB')} value={pairB} onChange={setPairB} small options={zoneOptions.filter((o) => o.value !== pairA)} />
          <ConsolePick label={t('tower.prices.col.band')} value={pairBand} onChange={setPairBand} small options={terms.bands.map((b) => ({ value: b.key, label: b.name }))} />
          <button
            type="button"
            class="cbtn cbtn--ghost cbtn--sm"
            disabled={!pairA || !pairB || !pairBand || pairA === pairB}
            onClick={() => {
              set({ pairs: [...terms.pairs.filter((p) => !((p.a === pairA && p.b === pairB) || (p.a === pairB && p.b === pairA))), { a: pairA, b: pairB, band: pairBand }] });
              setPairA('');
              setPairB('');
              setPairBand('');
            }}
          >
            {t('tower.prices.pairAdd')}
          </button>
        </div>
      ) : null}
    </>
  );
}

/** How a parcel is weighed: by its size too, rounded up, and the most it may weigh. */
export function WeighingPart({ terms, editable, onChange }: PriceCardPart) {
  const t = useT();
  const set = (patch: Partial<PriceCardTerms>) => onChange({ ...terms, ...patch });
  return (
    <>
        <div class="twr-knobs__row">
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.divisorShop')}</span>
            <Money id="divisor-shop" value={terms.weight.divisorShop} editable={editable} label={t('tower.prices.divisorShop')} onChange={(n) => set({ weight: { ...terms.weight, divisorShop: n } })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.divisorDoor')}</span>
            <Money id="divisor-door" value={terms.weight.divisorDoor} editable={editable} label={t('tower.prices.divisorDoor')} onChange={(n) => set({ weight: { ...terms.weight, divisorDoor: n } })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.stepKg')}</span>
            <Money id="step-kg" value={terms.weight.stepKg} editable={editable} label={t('tower.prices.stepKg')} onChange={(n) => set({ weight: { ...terms.weight, stepKg: n } })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.maxKg')}</span>
            <Money id="max-kg" value={terms.weight.maxKg} editable={editable} label={t('tower.prices.maxKg')} onChange={(n) => set({ weight: { ...terms.weight, maxKg: n } })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.volumeFrom')}</span>
            <Money id="volume-from" value={terms.weight.volumeFromKg} editable={editable} label={t('tower.prices.volumeFrom')} onChange={(n) => set({ weight: { ...terms.weight, volumeFromKg: n } })} />
          </label>
        </div>
        <p class="chint">{t('tower.prices.rulesLede')}</p>
    </>
  );
}

/** What is added for a door, a long parcel, a fragile one; the least a parcel costs; and the step a consumer’s price is rounded to. */
export function SurchargesPart({ terms, editable, onChange }: PriceCardPart) {
  const t = useT();
  const set = (patch: Partial<PriceCardTerms>) => onChange({ ...terms, ...patch });
  return (
    <>
        <div class="twr-knobs__row">
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.door')}</span>
            <Money id="surcharge-door" value={terms.surcharges.door} editable={editable} label={t('tower.prices.door')} onChange={(n) => set({ surcharges: { ...terms.surcharges, door: n } })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.oversize', { cm: terms.surcharges.oversizeCm })}</span>
            <Money id="surcharge-oversize" value={terms.surcharges.oversize} editable={editable} label={t('tower.prices.oversize', { cm: terms.surcharges.oversizeCm })} onChange={(n) => set({ surcharges: { ...terms.surcharges, oversize: n } })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.oversizeCm')}</span>
            <Money id="surcharge-oversize-cm" value={terms.surcharges.oversizeCm} editable={editable} label={t('tower.prices.oversizeCm')} onChange={(n) => set({ surcharges: { ...terms.surcharges, oversizeCm: n } })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.fragile')}</span>
            <Money id="surcharge-fragile" value={terms.surcharges.fragile} editable={editable} label={t('tower.prices.fragile')} onChange={(n) => set({ surcharges: { ...terms.surcharges, fragile: n } })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.minimum')}</span>
            <Money id="price-minimum" value={terms.minimum} editable={editable} label={t('tower.prices.minimum')} onChange={(n) => set({ minimum: n })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.cashStep')}</span>
            <Money id="price-cash-step" value={terms.cashStep} editable={editable} label={t('tower.prices.cashStep')} onChange={(n) => set({ cashStep: n })} />
          </label>
        </div>
        <p class="chint">{t('tower.prices.cashStepLede')}</p>
    </>
  );
}
