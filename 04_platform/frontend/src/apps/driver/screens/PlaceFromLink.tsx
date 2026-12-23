import { useEffect, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { Button, ErrorNote, Note, Sheet, StaticMap } from '../../../shared/ui';
import type { DriverActions, LinkPlace } from '../useDriverApp';
import type { GivenPlace } from './Routes';

/**
 * 2026-12-21 — A PLACE FROM GOOGLE MAPS (the owner: "is it possible as an extra option to select a destination in Google
 * maps (it opens the app) and then import that to our app? Since we can't write into our app and only drop a pin").
 *
 * The driver finds the place in Google Maps and shares it to the Driver app; the share sheet offers "Use this place" and
 * this sheet asks the server where the link points (backend maps-link.ts). The place is shown on a map, with its name, and
 * one tap makes it where to, or where from, on the routes' own sheet — saved there, so it is offered at Start shift.
 * A place found only by its name says so, to be checked on the map. A link holding no place says why, and offers the
 * routes' sheet to drop the pin by hand: never a guessed position.
 */
export function PlaceFromLinkSheet({ link, name, actions, onChoose, onClose }: { link: string; name: string; actions: Pick<DriverActions, 'placeFromLink'>; onChoose: (given: GivenPlace | null) => void; onClose: () => void }) {
  const t = useT();
  const [place, setPlace] = useState<LinkPlace | null>(null);
  const [failed, setFailed] = useState<SbgError | null>(null);
  const [asking, setAsking] = useState(true);

  const ask = async () => {
    setAsking(true);
    setFailed(null);
    const r = await actions.placeFromLink(link);
    setAsking(false);
    if (r.place) return setPlace(r.place);
    if (r.failed) setFailed(r.failed);
  };

  useEffect(() => {
    void ask();
  }, [link]);

  // The words shared beside the link name the place where the link itself does not.
  const label = (place?.label ?? '').trim() || name.trim();
  const choose = (as: GivenPlace['as']) => place && onChoose({ as, label, lat: place.lat, lng: place.lng });

  return (
    // 2026-12-21 — quick to act on (the owner, from a phone): the place's name is the title, the map large enough to know
    // the place by, and the two answers side by side.
    <Sheet open onClose={onClose} title={label || t('driver.linkPlace.title')}>
      <div class="parts" data-link-place={asking ? 'asking' : place ? 'found' : 'none'}>
        {asking ? (
          <p class="hint" role="status">
            {t('driver.linkPlace.reading')}
          </p>
        ) : null}
        {!asking && failed ? (
          <>
            <ErrorNote error={failed} onRetry={() => void ask()} />
            <Button variant="outline" chevron={false} onClick={() => onChoose(null)}>
              {t('driver.linkPlace.pinInstead')}
            </Button>
          </>
        ) : null}
        {!asking && place ? (
          <>
            {place.found === 'name' ? <Note tone="info" icon="pin" title={t('driver.linkPlace.byName')} /> : null}
            <StaticMap point={{ lat: place.lat, lng: place.lng }} label={label || t('driver.linkPlace.title')} zoom={14} tall />
            <p class="hint linkplace__ask">{t('driver.linkPlace.ask')}</p>
            <div class="linkplace__acts">
              <Button chevron={false} onClick={() => choose('to')}>
                {t('driver.linkPlace.asTo')}
              </Button>
              <Button variant="outline" chevron={false} onClick={() => choose('from')}>
                {t('driver.linkPlace.asFrom')}
              </Button>
            </div>
          </>
        ) : null}
        <Button variant="link" icon="close" onClick={onClose}>
          {t('driver.trips.keep')}
        </Button>
      </div>
    </Sheet>
  );
}
