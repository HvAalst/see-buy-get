import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { Button, CodeCard, Icon, Note, RefusalNote } from '../ui';
import { usePageCamera } from '../ui/usePageCamera';
import { OpenInMaps } from '../ui/OpenInMaps';
import { useT } from '../i18n';
import type { Result, SbgError } from '../../lib/sbg';
import { downscaleImage } from '../media';
import { uploadFailureSentence } from '../ui/ErrorNote';
import { BsnCoverNote, IdNumberNote } from '../ui/IdNumberNote';
import { slotLabel } from '../visitHours';
import { DISPUTE_PHOTOS, appointmentDays, bringLines, dayChoices, dayLabel, hoursOn, idActions, idStatusSays, readyToAppoint, reminderLine, ticketLines, visitingWords, type DisputePhoto, type DisputeStatus, type IdDisputeApi } from './idDispute';

export interface IdDisputeCaseProps {
  api: IdDisputeApi;
  /** The reader's OWN reference: it is what everything here is read and done with. */
  reference: string;
  /** What the server just answered, where the caller already has it — spares a second asking. */
  initial?: DisputeStatus;
  /**
   * "The number on my record is not mine — this one is." Only a signed-in holder can say it, so only Settings hands
   * this in; at a sign-in screen the reader is told where it is instead.
   */
  ownId?: (nationalId: string, opts?: { foreignDocument?: boolean }) => Promise<Result<{ saved: boolean }>>;
  /** Something changed that the caller's own view should read again (the account, in Settings). */
  onChanged?: () => void;
}

/**
 * ONE PERSON'S SIDE OF A DISPUTE OVER A NATIONAL ID — the same sheet for the one who was refused at registration and
 * for the one who holds the number, each with a reference of their own.
 *
 * The user, 2026-10-08: "keep your ID visible under your chin and take a selfie"; front and back; "someone can take
 * the pic of it to get a stable quality"; still disputed, "an appointment in person" with "a ticket with
 * instructions and what they need to bring".
 *
 * It leads with where things stand and what to do next, then offers only what the server says is still open to
 * this reader: the photographs, taking it back, a day to come in, the ticket.
 */
export function IdDisputeCase({ api, reference, initial, ownId, onChanged }: IdDisputeCaseProps) {
  const t = useT();
  const [status, setStatus] = useState<DisputeStatus | null>(initial ?? null);
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [date, setDate] = useState('');
  const [at, setAt] = useState('');
  const [number, setNumber] = useState('');
  // 2026-12-05 — the number is a card's or passport's from another country (said after the server took it for a BSN).
  const [foreign, setForeign] = useState(false);
  const [correcting, setCorrecting] = useState(false);

  const take = useCallback(
    (r: Result<DisputeStatus>) => {
      setError(r.error ?? null);
      if (!r.error && r.data) setStatus(r.data);
      return !r.error;
    },
    [setStatus],
  );
  const load = useCallback(async () => take(await api.status(reference)), [api, reference, take]);
  useEffect(() => {
    if (!initial) void load();
  }, [reference]);

  const act = async (key: string, fn: () => Promise<Result<DisputeStatus>>) => {
    setBusy(key);
    const ok = take(await fn());
    setBusy(null);
    if (ok) onChanged?.();
    return ok;
  };

  if (!status) return error ? <RefusalNote error={error} /> : <p class="hint">{t('account.id.loading')}</p>;

  const says = idStatusSays(status, t as never);
  const can = idActions(status);
  const days = appointmentDays();
  // The days — and hours — the SERVER says there are: the company's visiting days, without the dates it is closed
  // and the hours that are full. Offered as they are, and nothing else is.
  const choices = dayChoices(status);
  const hours = date ? hoursOn(status, date) : null;
  const ticket = status.ticket;

  return (
    <div class="idcase">
      <Note tone={says.tone} icon={says.icon} title={says.title} detail={says.lines.join(' ')} />

      {can.photos ? (
        <>
          {/* Written by hand and held in the picture: it is what makes the photograph one taken for THIS. */}
          <CodeCard label={t('account.id.reference')} code={status.reference} sayLabel={t('account.move.hear')} long />
          <ol class="idsteps">
            <li>{t('account.id.step.write')}</li>
            <li>{t('account.id.step.face')}</li>
            <li>{t('account.id.step.card')}</li>
          </ol>
          <p class="hint">{t('account.id.step.helper')}</p>
          <BsnCoverNote plain country={status.idCountry} />
          {DISPUTE_PHOTOS.map((which) => (
            <Shot
              key={which}
              which={which}
              done={status.photos.includes(which)}
              disabled={busy !== null}
              upload={async (file) => {
                // Why it did not go, said under the photograph (2026-11-02): it was "that did not go through", whatever
                // the reason — a photo this phone could not open read the same as no signal.
                let img: { dataUrl: string; thumbDataUrl: string };
                try {
                  img = await downscaleImage(file, { maxEdge: 1600, quality: 0.8 });
                } catch (e) {
                  return { failed: uploadFailureSentence(e, 'photo') };
                }
                const r = await api.photo(status.reference, which, img.dataUrl, img.thumbDataUrl);
                return take(r) ? true : { failed: uploadFailureSentence(r.error, 'photo') };
              }}
            />
          ))}
          <p class="hint">{t('account.id.privacy')}</p>
          <Button chevron={false} disabled={status.photos.length < DISPUTE_PHOTOS.length} busy={busy === 'send'} onClick={() => void act('send', () => api.send(status.reference))}>
            {t('account.id.sendCta')}
          </Button>
        </>
      ) : null}

      {ticket ? (
        <section class="idticket" aria-label={t('account.id.ticket.title')}>
          <div class="idticket__head">
            <Icon name="clock" size={20} />
            <span>{t('account.id.ticket.title')}</span>
          </div>
          <CodeCard label={t('account.id.reference')} code={ticket.reference} sayLabel={t('account.move.hear')} long />
          <dl class="idticket__facts">
            <dt>{t('account.id.ticket.when')}</dt>
            <dd>{ticketLines(ticket, t as never).when}</dd>
            <dt>{t('account.id.ticket.where')}</dt>
            <dd>
              {ticketLines(ticket, t as never).where.map((line) => (
                <span class="idticket__line" key={line}>
                  {line}
                </span>
              ))}
              {/* 2026-12-29 — the way there, where the office put a pin at its door. */}
              <OpenInMaps point={ticket.place?.location} label={t('common.shop.navigate')} />
            </dd>
            <dt>{t('account.id.ticket.bring')}</dt>
            <dd>
              <ul class="idticket__bring">
                {bringLines(ticket, status.register, t as never).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </dd>
          </dl>
          {ticket.offDay ? <Note tone="warn" icon="warning" title={t('account.id.ticket.offDay')} detail={t(ticket.yours ? 'account.id.ticket.offDayYours' : 'account.id.ticket.offDayTheirs')} /> : null}
          <p class="hint">{t(ticket.yours ? 'account.id.ticket.noShow' : 'account.id.ticket.mayCome')}</p>
          {/* The day before, a reminder with all of this — or, with no account to reach, that none can come. */}
          <p class="hint">{reminderLine(ticket, t as never)}</p>
        </section>
      ) : null}

      {can.appoint || can.changeDay ? (
        <div class="field">
          <label class="field__label" for="id-day">
            {t(can.changeDay ? 'account.id.changeDay' : 'account.id.chooseDay')}
          </label>
          {choices ? (
            <>
              <p class="hint">{t('account.id.chooseDayFrom', { when: visitingWords(status.support, t as never) ?? '' })}</p>
              {choices.length ? (
                <div id="id-day" class="tapset" role="group">
                  {choices.map((c) => (
                    <button
                      type="button"
                      key={c.date}
                      class={`tapset__btn${date === c.date ? ' tapset__btn--on' : ''}`}
                      aria-pressed={date === c.date}
                      disabled={busy !== null}
                      onClick={() => {
                        setDate(c.date);
                        setAt('');
                      }}
                    >
                      {dayLabel(c.date)}
                    </button>
                  ))}
                </div>
              ) : (
                <Note tone="warn" icon="warning" title={t('account.id.noDayFree')} detail={t('account.id.noDayFreeDetail')} />
              )}
              {/* Where the office counts its visitors by the hour: the hours of that day, and which are full. */}
              {hours ? (
                <>
                  <p class="hint">{t('account.id.chooseHour')}</p>
                  <div id="id-hour" class="tapset" role="group">
                    {hours.map((h) => (
                      <button type="button" key={h.at} class={`tapset__btn${at === h.at ? ' tapset__btn--on' : ''}`} aria-pressed={at === h.at} disabled={busy !== null || h.free < 1} onClick={() => setAt(h.at)}>
                        {h.free < 1 ? t('account.id.hourFull', { at: slotLabel(h.at, h.until) }) : slotLabel(h.at, h.until)}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <>
              <input id="id-day" class="input" type="date" min={days.min} max={days.max} value={date} onInput={(e) => setDate(e.currentTarget.value)} disabled={busy !== null} />
              <p class="hint">{t('account.id.chooseDayNoDays')}</p>
            </>
          )}
          <p class="hint">{can.changeDay ? t('account.id.changeDayHint', { n: ticket?.changesLeft ?? 0 }) : t('account.id.chooseDayHint')}</p>
          <Button
            variant={can.changeDay ? 'outline' : undefined}
            chevron={false}
            disabled={!readyToAppoint(status, date, at)}
            busy={busy === 'day'}
            onClick={async () => {
              if (await act('day', () => api.appoint(status.reference, date, at || undefined))) {
                setDate('');
                setAt('');
              }
            }}
          >
            {t(can.changeDay ? 'account.id.changeDayCta' : 'account.id.chooseDayCta')}
          </Button>
        </div>
      ) : null}

      {/* The one thing only the holder can say — and what ends a hold. Offered where they are signed in. */}
      {can.ownId && ownId ? (
        correcting ? (
          <div class="field">
            <label class="field__label" for="id-own">
              {t('account.id.own.label')}
            </label>
            <input id="id-own" class="input input--mono" value={number} onInput={(e) => setNumber(e.currentTarget.value)} spellcheck={false} disabled={busy !== null} />
            <p class="hint">{t(status.held ? 'account.id.own.hintHeld' : 'account.id.own.hint')}</p>
            <IdNumberNote plain country={status.idCountry} typed={number} error={error} foreign={foreign} onForeign={setForeign} />
            <Button
              chevron={false}
              disabled={number.trim().length < 3}
              busy={busy === 'own'}
              onClick={async () => {
                setBusy('own');
                const r = await ownId(number.trim(), foreign ? { foreignDocument: true } : {});
                setBusy(null);
                setError(r.error ?? null);
                if (r.error) return;
                setCorrecting(false);
                setNumber('');
                setForeign(false);
                await load();
                onChanged?.();
              }}
            >
              {t('account.id.own.cta')}
            </Button>
          </div>
        ) : (
          <Button variant="outline" chevron={false} onClick={() => setCorrecting(true)}>
            {t(status.held ? 'account.id.own.openHeld' : 'account.id.own.open')}
          </Button>
        )
      ) : null}
      {can.ownId && !ownId && status.side === 'holder' ? <p class="hint">{t('account.id.own.signIn')}</p> : null}

      {error ? <RefusalNote error={error} /> : null}

      {can.withdraw ? (
        <Button variant="link" icon="close" busy={busy === 'withdraw'} onClick={() => void act('withdraw', () => api.withdraw(status.reference))}>
          {t('account.id.withdraw')}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * ONE OF THE THREE PHOTOGRAPHS. The face goes to the front camera, the card to the back one — a hint the phone may
 * ignore, and that somebody taking the picture FOR them simply flips. What was just taken is shown, large enough
 * to see whether the number can be read: that is the check the person is asked to make before sending.
 */
function Shot({ which, done, disabled, upload }: { which: DisputePhoto; done: boolean; disabled: boolean; upload: (file: File) => Promise<true | { failed: string }> }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = async (file: File) => {
    setFailed(null);
    setBusy(true);
    setPreview(URL.createObjectURL(file));
    const out = await upload(file).catch((e: unknown) => ({ failed: uploadFailureSentence(e, 'photo') }));
    setBusy(false);
    if (out !== true) {
      setFailed(out.failed);
      setPreview(null);
    }
  };
  const taken = done && !busy && failed === null;
  const camera = usePageCamera((file) => void pick(file), { title: t(`account.id.shot.${which}` as never), ...(which === 'face' ? { facing: 'user' as const } : {}) });

  return (
    <div class="idshot">
      {camera.view}
      <input
        ref={input}
        id={`id-shot-${which}`}
        class="idshot__input"
        type="file"
        data-upload="photo"
        accept="image/*"
        capture={which === 'face' ? 'user' : 'environment'}
        disabled={disabled || busy}
        onClick={camera.tap}
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (f) void pick(f);
        }}
      />
      {preview ? <img class="idshot__preview" src={preview} alt="" /> : null}
      <button type="button" class={`idshot__btn${taken ? ' idshot__btn--done' : ''}`} disabled={disabled || busy} onClick={() => input.current?.click()}>
        <Icon name={busy ? 'clock' : taken ? 'check' : 'camera'} size={24} />
        <span class="idshot__words">
          <span class="idshot__t">{t(`account.id.shot.${which}` as never)}</span>
          <span class="idshot__s">{t(busy ? 'account.id.shot.sending' : failed !== null ? 'account.id.shot.failed' : taken ? 'account.id.shot.retake' : (`account.id.shot.${which}Hint` as never))}</span>
        </span>
      </button>
      {failed ? <Note tone="warn" icon="camera" title={failed} /> : null}
    </div>
  );
}
