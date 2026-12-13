import { Card, Icon, Note } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import type { PublicWay, WayStop } from '../types';

/** Each kind of stop's own picture, as the front page's journey draws it: the shop, the hub's sorting grid, the store's box. */
const KIND_ICON = { shop: 'home', hub: 'grid', dock: 'box' } as const;

/** A hub's town, unless its name says it already ("Nakuru Hub" in Nakuru is not said "…, Nakuru" twice). */
export function hubTownSaid(s: WayStop): string | undefined {
  const town = s.town?.trim();
  return town && !s.label.toLocaleLowerCase().includes(town.toLocaleLowerCase()) ? town : undefined;
}

/**
 * 2026-12-13 — THE WAY IT GOES, STOP BY STOP (the owner: "when a parcel is minted, it will calculate and list the route it is
 * going to take … Build both"). The shops and hubs a parcel goes through, as the server says them (parcel-way.ts) — the same on
 * the public tracking page and in the sender's and the receiver's own parcel. Its place never rests on colour: a stop passed
 * carries a tick and says "Passed", where it is says "Here now", the stop it is driven to "On its way here", the next "Next".
 * Before it is taken in, the stops are said as the route planned now, not yet a promise.
 */
export function WayCard({ way }: { way: PublicWay }) {
  const t = useT();
  const nameOf = (s: WayStop) => {
    if (s.kind === 'dock') return t('send.track.way.dock');
    if (s.kind === 'shop') return s.label;
    // A hub by its name and the town it stands in: its business name alone tells a reader nothing of where the parcel is.
    const town = hubTownSaid(s);
    return town ? t('send.track.way.hubIn', { name: s.label, town }) : t('send.track.way.hub', { name: s.label });
  };
  const saidOf = (s: WayStop) =>
    s.state === 'passed' ? t('send.track.way.passed') : s.state === 'here' ? t('send.track.way.here') : s.state === 'next' ? t(way.moving ? 'send.track.way.coming' : 'send.track.way.next') : '';
  return (
    <Card label={t('send.track.way.title')}>
      <p class="card__note">{t(way.kept ? 'send.track.way.kept' : 'send.track.way.planned')}</p>
      {way.headingTo ? <Note tone="warn" icon="route" title={t('send.track.way.heading', { to: way.headingTo })} /> : null}
      <ol class="ladder">
        {way.stops.map((s, i) => {
          const now = s.state === 'here' || (s.state === 'next' && way.moving);
          const said = saidOf(s);
          return (
            <li key={i} class={`ladder__rung${s.state === 'passed' ? ' ladder__rung--done' : ''}${now ? ' ladder__rung--now' : ''}`} aria-current={now ? 'step' : undefined}>
              <span class="ladder__ic" aria-hidden="true">
                <Icon name={s.state === 'passed' ? 'check' : KIND_ICON[s.kind]} size={20} />
              </span>
              <span class="ladder__body">
                <span class="ladder__word">{nameOf(s)}</span>
                {said ? <span class="ladder__time">{said}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
