import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type components, type SbgClient, type SbgError } from '../../../lib/sbg';
import { formatDate, useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { Card, ErrorNote, Listing } from '../../../shared/ui';

type HubComingView = components['schemas']['HubComingView'];
type HubComingBag = components['schemas']['HubComingBag'];

/** 2026-12-17 — why a bag stayed aboard when its driver's shift ended (E13), in words. */
const LEFT_ABOARD_WHY: Record<string, MessageKey> = {
  several_days: 'mdp.leftAboard.why.several_days',
  breakdown: 'mdp.leftAboard.why.breakdown',
  closed: 'mdp.leftAboard.why.closed',
  other: 'mdp.leftAboard.why.other',
  staff: 'mdp.leftAboard.why.staff',
  system: 'mdp.leftAboard.why.system',
};

const STATUS_WORD = { available: 'mdp.coming.waiting', claimed: 'mdp.coming.claimed', in_transit: 'mdp.coming.onWay' } as const;

/** One bag on its way, in words: where it stands, how many parcels, where it was closed, who carries it. */
export function comingLines(b: HubComingBag, t: Translate): string[] {
  const status = STATUS_WORD[b.status as keyof typeof STATUS_WORD];
  return [
    status ? `${t(status)} · ${t('mdp.coming.parcels', { count: b.parcels })}` : t('mdp.coming.parcels', { count: b.parcels }),
    ...(b.fromPlace ? [t('mdp.coming.from', { place: b.fromPlace })] : []),
    ...(b.driver ? [t('mdp.coming.driver', { name: b.driver })] : []),
    ...(b.plate ? [t('mdp.coming.plate', { plate: b.plate })] : []),
    ...(b.fromCountry ? [t('mdp.coming.abroad')] : []),
    ...(b.passesOn ? [t('mdp.coming.passesOn')] : []),
    // 2026-12-17 — kept aboard its vehicle when the driver's shift ended (E13): since when, and why. It comes on a later shift.
    ...(b.leftAboard
      ? [t('mdp.coming.leftAboard', { when: formatDate(b.leftAboard.at, { dateStyle: 'medium', timeStyle: 'short' }), reason: t(Object.prototype.hasOwnProperty.call(LEFT_ABOARD_WHY, b.leftAboard.why) ? LEFT_ABOARD_WHY[b.leftAboard.why] : LEFT_ABOARD_WHY.other) })]
      : []),
  ];
}

/**
 * 2026-12-08 — COMING IN (hub plan part 4): the bags on their way to this hub, the oldest first — waiting for a driver, taken
 * by one, or aboard — with where each was closed, how many parcels, and the driver and vehicle carrying it. Read by the hub
 * and its people; nothing is done here.
 */
export function ComingCard({ sbg, mdpId }: { sbg: SbgClient | null; mdpId: string | undefined }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<HubComingView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);

  const load = useCallback(async () => {
    if (!api || !mdpId) return;
    const r = await api.coming(mdpId);
    if (r.error) return setError(r.error);
    setError(null);
    setView(narrow<HubComingView>(r.data));
  }, [api, mdpId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!view) return error ? <ErrorNote error={error} onRetry={() => void load()} /> : null;
  return (
    <Card title={t('mdp.coming.title')} tone="soft">
      <p class="hint">{view.items.length ? t('mdp.coming.lede') : t('mdp.coming.none')}</p>
      {view.items.length ? (
        <Listing rows={view.items} words={(b) => [b.code, b.fromPlace ?? '', b.driver ?? '', b.plate ?? '']}>
          {(shown) => (
            <ul class="moves">
              {shown.map((b) => (
                <li key={b.code} class="moves__row">
                  <span class="moves__body">
                    <span class="moves__what mono">{b.code}</span>
                    {comingLines(b, t).map((line) => (
                      <span key={line} class="hint">
                        {line}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Listing>
      ) : null}
      {view.cut ? <p class="hint">{t('mdp.coming.cut', { count: view.items.length })}</p> : null}
    </Card>
  );
}
