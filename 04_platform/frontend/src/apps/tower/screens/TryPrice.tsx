import { useState } from 'preact/hooks';
import { refusalSentence } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { useT, readerLocale } from '../../../shared/i18n';
import { ConsoleFold } from '../ConsoleFold';
import { ConsolePick } from '../ConsolePick';
import { Queue } from '../Queue';
import type { TowerActions } from '../useTowerApp';
import type { ZonePrice } from '../priceCards';

/**
 * A price tried on a card, line by line, before anybody is charged it. Lifted out of ZonePricesScreen.tsx (2026-12-31) so the steps for zones
 * and prices try the same way. `version`: the card tried, where it is one card's own; without it the one in force, else the one worked on.
 */
export function TryPrice({ entityId, actions, zoneList, fixed, version, defaultOpen }: { entityId: string; actions: Pick<TowerActions, 'client'>; zoneList: Array<{ code: string; name: string }>; fixed?: boolean; version?: number; defaultOpen?: boolean }) {
  const t = useT();
  const client = actions.client();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [kg, setKg] = useState('1');
  const [dims, setDims] = useState({ l: '', w: '', h: '' });
  const [door, setDoor] = useState(false);
  const [fragile, setFragile] = useState(false);
  const [answer, setAnswer] = useState<ZonePrice | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const options = zoneList.map((z) => ({ value: z.code, label: z.name, tag: z.code }));
  const ask = async () => {
    if (!client || (!fixed && (!from || !to))) return;
    setErr(null);
    const r = await client.api.tryZonePrice(entityId, { from: fixed ? '' : from, to: fixed ? '' : to, version, kg, l: dims.l, w: dims.w, h: dims.h, door, fragile });
    if (r.error) {
      setErr(refusalSentence(r.error));
      setAnswer(null);
      return;
    }
    setAnswer(r.data as unknown as ZonePrice);
  };
  return (
    <ConsoleFold title={t('tower.prices.try')} hint={version ? t('tower.prices.card', { version }) : t('tower.prices.tryHint')} defaultOpen={defaultOpen}>
      <div class="twr-zonechosen">
        {fixed ? null : (
          <div class="twr-zonechosen__row">
            <ConsolePick label={t('tower.prices.tryFrom')} value={from} onChange={setFrom} small options={options} />
            <ConsolePick label={t('tower.prices.tryTo')} value={to} onChange={setTo} small options={options} />
          </div>
        )}
        <div class="twr-zonechosen__row">
          <label class="cfield">
            <span class="cfield__label">{t('tower.prices.tryKg')}</span>
            <input id="try-kg" class="cinput" inputMode="decimal" value={kg} onInput={(e) => setKg((e.target as HTMLInputElement).value)} />
          </label>
          {(['l', 'w', 'h'] as const).map((k) => (
            <label key={k} class="cfield">
              <span class="cfield__label">{t(`tower.prices.try.${k}` as never)}</span>
              <input id={`try-${k}`} class="cinput" inputMode="decimal" value={dims[k]} onInput={(e) => setDims({ ...dims, [k]: (e.target as HTMLInputElement).value })} />
            </label>
          ))}
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-pressed={door} onClick={() => setDoor(!door)}>
            {t('tower.prices.tryDoor')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-pressed={fragile} onClick={() => setFragile(!fragile)}>
            {t('tower.prices.tryFragile')}
          </button>
          <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={!fixed && (!from || !to)} onClick={() => void ask()}>
            {t('tower.prices.tryGo')}
          </button>
        </div>
        {err ? (
          <p class="cerr">
            <Abbreviated text={err} />
          </p>
        ) : null}
        {answer ? (
          <div class="cons__panel">
            <p class="twr-clear__t">{fixed ? t('tower.prices.tryAnswerFixed', { kg: answer.billableKg }) : t('tower.prices.tryAnswer', { from: answer.fromName, to: answer.toName, band: answer.bandName, zones: answer.zonesCrossed, km: Math.round(answer.km).toLocaleString(readerLocale()), kg: answer.billableKg })}</p>
            <Queue
              rows={answer.lines}
              rowKey={(l) => l.key}
              cols={[
                { head: t('tower.col.what'), lead: true, cell: (l) => l.label },
                { head: t('tower.col.amount'), num: true, cell: (l) => `${answer.currency} ${l.amount.toLocaleString(readerLocale())}` },
              ]}
            />
            <p class="ctbl__strong">{t('tower.prices.tryTotal', { amount: `${answer.currency} ${answer.amount.toLocaleString(readerLocale())}` })}</p>
            <p class="chint">{t('tower.prices.tryNote')}</p>
          </div>
        ) : null}
      </div>
    </ConsoleFold>
  );
}
