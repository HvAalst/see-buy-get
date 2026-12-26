import { useState } from 'preact/hooks';
import { Button, ErrorNote, Sheet } from '../../../shared/ui';
import { formatDate, useT } from '../../../shared/i18n';
import { mapsLinkOf } from '../../../shared/conversation/sharedInLogic';
import type { SbgError } from '../../../lib/sbg';
import type { DriverState, DriverActions } from '../useDriverApp';

/*
 * 2026-12-26 — THE TRIP, FOLLOWED BY THE OFFICE IN GOOGLE MAPS (the owner: "Maybe we can derive it from Google maps with the driver
 * permission"). A page of the web gets no position while Google Maps is over it, and Google gives nobody else a way to read where
 * somebody is. What Google Maps does have is a link that follows one trip and ends with it: the driver makes it there and hands it to
 * their office here, for this shift, and takes it back when they want.
 *
 * Quiet, in the shift's own card: that the office sees where they are, and this under it.
 */
export function TripForOffice({ state, actions }: { state: DriverState; actions: DriverActions }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  if (!state.session.officeSees) return null;
  const trip = state.session.assignment?.tripLink;
  const office = state.driver?.fleetName ?? t('driver.trip.office');
  const takeBack = async () => setError(await actions.shareTrip());
  return (
    <>
      <p class="card__note">{t('driver.trip.sees', { office })}</p>
      {trip ? <p class="card__note">{t('driver.trip.follows', { office, time: formatDate(trip.at, { hour: '2-digit', minute: '2-digit' }) })}</p> : null}
      <Button variant="link" icon={trip ? 'close' : 'send'} full={false} busy={state.busy === 'share-trip'} onClick={() => (trip ? void takeBack() : setOpen(true))}>
        {t(trip ? 'driver.trip.stop' : 'driver.trip.open')}
      </Button>
      {error && trip ? <ErrorNote error={error} asSaid onRetry={() => void takeBack()} /> : null}
      {open ? <TripSheet office={office} onClose={() => setOpen(false)} share={actions.shareTrip} busy={state.busy === 'share-trip'} /> : null}
    </>
  );
}

/** How the link is made, and where it goes: pasted — or shared to this app from Google Maps, where the phone's share list has it (SharedIn). */
export function TripSheet({ office, onClose, share, busy }: { office: string; onClose: () => void; share: (url?: string) => Promise<SbgError | null>; busy: boolean }) {
  const t = useT();
  const [text, setText] = useState('');
  const [error, setError] = useState<SbgError | null>(null);
  const link = mapsLinkOf({ text });
  const send = async (url: string) => {
    setError(null);
    const e = await share(url);
    if (e) setError(e);
    else onClose();
  };
  // Tapped, the phone hands over what was copied in Google Maps: nothing to type.
  const paste = async () => {
    try {
      const copied = await navigator.clipboard.readText();
      setText(copied);
      const found = mapsLinkOf({ text: copied });
      if (found) await send(found);
    } catch {
      /* refused: the box below takes it by hand */
    }
  };
  return (
    <Sheet open onClose={onClose} title={t('driver.trip.title')}>
      <div class="parts" data-trip-sheet>
        <p class="t-body">{t('driver.trip.why', { office })}</p>
        <ol class="idsteps">
          <li>{t('driver.trip.step1')}</li>
          <li>{t('driver.trip.step2')}</li>
          <li>{t('driver.trip.step3')}</li>
        </ol>
        {error ? <ErrorNote error={error} asSaid /> : null}
        <div class="field">
          <label class="field__label" for="trip-link">
            {t('driver.trip.label')}
          </label>
          <input id="trip-link" class="input" type="url" inputMode="url" autoComplete="off" value={text} onInput={(e) => setText(e.currentTarget.value)} />
        </div>
        {text.trim() && !link ? (
          <p class="hint" role="alert">
            {t('driver.trip.notALink')}
          </p>
        ) : null}
        <Button busy={busy} onClick={() => void (link ? send(link) : paste())}>
          {t(link ? 'driver.trip.send' : 'driver.trip.paste')}
        </Button>
        <p class="hint">{t('driver.trip.ends')}</p>
      </div>
    </Sheet>
  );
}
