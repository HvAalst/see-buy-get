import { useEffect, useState } from 'preact/hooks';
import { Icon } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { BeforeItHappens, StepFoot } from '../GuidedSteps';
import { ConsoleFold } from '../ConsoleFold';
import { stampDay } from '../stamp';
import { publishFrom, workingMap } from '../zones';
import type { PriceCardView } from '../priceCards';
import { Fact, kindNow, today, wayKey, type StepCtx } from './pricingStepCtx';
import { ZonesDrawn } from './ZonesDrawn';

/** Steps 1 and 2 of zones and prices (ZonesAndPricesSteps.tsx): the zones published, and the way of pricing chosen, which starts the card. */

export function ZonesStep({ zones, shapes, country, busy, run, goTo, leaveTo, api, entityId }: StepCtx) {
  const t = useT();
  const [day, setDay] = useState(today());
  const map = workingMap(zones);
  const draft = zones.draft;
  const count = (of: 'shops' | 'hubs') => map?.zones.reduce((n, z) => n + (z[of] ?? 0), 0) ?? 0;
  const drawn = map && shapes ? <ZonesDrawn setup={zones} map={map} shapes={shapes} /> : null;
  // Which zone is in which group, in words: the map tells them apart by their fill alone, and a phone has no pointer to rest on one.
  const grouped = map ? zones.groups.map((g) => ({ ...g, names: map.zones.filter((z) => z.group === g.key).map((z) => z.name).sort((a, b) => a.localeCompare(b)) })) : [];
  const facts = map ? (
    <>
    <ConsoleFold title={t('tower.zp.zones.byGroup')} hint={grouped.map((g) => `${g.name} (${g.names.length})`).join(' · ')}>
      <dl class="cons__facts">
        {grouped.map((g) => (
          <Fact key={g.key} k={`${g.name} (${g.names.length})`}>
            {g.names.join(', ') || '—'}
          </Fact>
        ))}
      </dl>
    </ConsoleFold>
    <dl class="cons__facts">
      <Fact k={t('tower.zones.versions.col.zones')}>{map.zones.length}</Fact>
      <Fact k={t('tower.zones.col.places')}>{t('tower.zones.places', { shops: count('shops'), hubs: count('hubs') })}</Fact>
      {zones.outside.length ? <Fact k={t('tower.zp.zones.outside')}>{zones.outside.join(', ')}</Fact> : null}
    </dl>
    </>
  ) : null;
  const next = (
    <button type="button" class="cbtn cbtn--primary" onClick={() => void goTo('way')}>
      {t('common.next')}
    </button>
  );
  const full = (
    <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void leaveTo('zones')}>
      {t('tower.zp.zones.full')}
    </button>
  );

  if (draft) {
    const from = publishFrom(day, today());
    return (
      <>
        <p>{t('tower.zp.zones.look', { version: draft.version })}</p>
        <ol class="twr-steps__checks">
          <li>{t('tower.zp.zones.look1', { country })}</li>
          <li>{t('tower.zp.zones.look2')}</li>
          <li>{t('tower.zp.zones.look3')}</li>
        </ol>
        {drawn}
        {facts}
        <div>{full}</div>
        <label class="cfield twr-steps__date">
          <span class="cfield__label">{t('tower.zones.draft.from')}</span>
          <input id="zp-publish-from" class="cinput" type="date" min={today()} value={day} onInput={(e) => setDay((e.target as HTMLInputElement).value)} />
        </label>
        <BeforeItHappens
          said={{
            what: t(zones.inForce ? 'tower.zp.zones.b.whatNew' : 'tower.zp.zones.b.what', { version: draft.version, n: draft.zones.length, old: zones.inForce?.version ?? 0 }),
            who: t('tower.zp.zones.b.who', { country }),
            when: from ? stampDay(day) : t('tower.zp.now'),
            told: t('tower.zp.zones.b.told'),
            undo: t('tower.zp.zones.b.undo'),
          }}
        >
          <button type="button" class="cbtn cbtn--primary" disabled={busy !== null} onClick={() => void run('publish', () => api.publishZones(entityId, from), t('tower.zones.draft.published', { version: draft.version }), true)}>
            {t('tower.zp.zones.publish')}
          </button>
        </BeforeItHappens>
        {zones.inForce ? <StepFoot>{next}</StepFoot> : null}
      </>
    );
  }
  if (map || zones.scheduled.length) {
    const coming = zones.scheduled[0];
    return (
      <>
        <p>
          {zones.inForce?.effectiveFrom ? t('tower.zones.status.inForce', { version: zones.inForce.version, date: stampDay(zones.inForce.effectiveFrom) }) : t('tower.zones.status.scheduled', { version: coming?.version ?? 0, date: stampDay(coming?.effectiveFrom ?? '') })} {t('tower.zp.zones.doneNote')}
        </p>
        {drawn}
        {facts}
        <div>{full}</div>
        <StepFoot>{next}</StepFoot>
      </>
    );
  }
  return (
    <>
      <p>{t('tower.zp.zones.none', { country })}</p>
      {zones.proposal ? (
        <>
          <p>{t('tower.zones.proposal.lede', { label: zones.proposal.label, areas: zones.proposal.areas, zones: zones.proposal.zones })}</p>
          <p class="chint">{t('tower.zones.proposal.credit', { source: zones.proposal.source, credit: zones.proposal.attribution, licence: zones.proposal.licence })}</p>
        </>
      ) : (
        <p>{t('tower.zp.zones.noProposal', { country })}</p>
      )}
      <StepFoot>
        <button type="button" class={`cbtn ${zones.proposal ? 'cbtn--ghost' : 'cbtn--primary'}`} onClick={() => void goTo('way')}>
          {t('tower.zp.zones.later')}
        </button>
        {zones.proposal ? (
          <button type="button" class="cbtn cbtn--primary" disabled={busy !== null} onClick={() => void run('proposal', () => api.startZoneProposal(entityId), t('tower.zones.proposal.started'), true)}>
            {t('tower.zones.proposal.start')}
          </button>
        ) : (
          full
        )}
      </StepFoot>
    </>
  );
}

export function WayStep({ zones, view, card, busy, run, goTo, api, entityId }: StepCtx & { card?: PriceCardView }) {
  const t = useT();
  const [kind, setKind] = useState<'zones' | 'fixed'>(card?.kind ?? kindNow(view));
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (card) setKind(card.kind);
  }, [card?.version]);
  const needsZones = kind === 'zones' && !view.zoneMaps.length;
  const other = card && card.kind !== kind ? card : undefined;
  const start = async () => {
    if (await run('start', () => api.startPriceCard(entityId, undefined, kind))) await goTo('prices', t('tower.prices.started'));
  };
  const WAYS = [
    ['fixed', 'tower.zp.way.fixed.is', 'tower.zp.way.fixed.when'],
    ['zones', 'tower.zp.way.zones.is', 'tower.zp.way.zones.when'],
  ] as const;
  return (
    <>
      <p>{t('tower.zp.way.lede')}</p>
      <div class="twr-choices" role="radiogroup" aria-label={t('tower.zp.way')}>
        {WAYS.map(([k, is, when]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} class={`twr-choice${kind === k ? ' twr-choice--on' : ''}`} disabled={Boolean(card && card.status !== 'draft')} onClick={() => setKind(k)}>
            <span class="twr-choice__t">
              {kind === k ? <Icon name="check" size={18} /> : null}
              {t(wayKey(k))}
            </span>
            <span>{t(is)}</span>
            <span class="chint">{t(when)}</span>
          </button>
        ))}
      </div>
      <p class="chint">
        {view.inForce ? t('tower.zp.way.now', { way: t(wayKey(view.inForce.kind)), version: view.inForce.version }) : t('tower.zp.way.nowNone')} {t('tower.zp.way.nothingYet')}
      </p>
      {other?.status === 'draft' ? (
        <div class="twr-before">
          <p>{t('tower.zp.way.other', { version: other.version, way: t(wayKey(other.kind)) })}</p>
          <button
            type="button"
            class={`cbtn ${sure ? 'cbtn--danger' : 'cbtn--ghost'}`}
            disabled={busy !== null}
            onClick={async () => {
              if (!sure) return setSure(true);
              if (await run('discard', () => api.discardPriceCard(entityId), t('tower.prices.discarded'))) setSure(false);
            }}
          >
            {t(sure ? 'tower.zp.way.otherSure' : 'tower.zp.way.otherGo', { version: other.version })}
          </button>
        </div>
      ) : null}
      {needsZones ? <p class="cerr">{t(zones.scheduled.length || zones.draft ? 'tower.zp.way.zonesFirst' : 'tower.zp.way.zonesNone')}</p> : null}
      <StepFoot onBack={() => void goTo('zones')}>
        {card ? (
          <button type="button" class="cbtn cbtn--primary" disabled={Boolean(other)} onClick={() => void goTo('prices')}>
            {t('common.next')}
          </button>
        ) : (
          <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || needsZones} onClick={() => void start()}>
            {t(view.inForce?.kind === kind ? 'tower.zp.way.startFrom' : 'tower.zp.way.start', { version: view.inForce?.version ?? 0 })}
          </button>
        )}
      </StepFoot>
    </>
  );
}
