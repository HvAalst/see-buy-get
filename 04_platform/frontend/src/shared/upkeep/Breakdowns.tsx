import { useState } from 'preact/hooks';
import { AuthImage, Button, ErrorNote, Pill, PlaceMap } from '../ui';
import { formatDate, useT, readerLocale } from '../i18n';
import type { Result } from '../../lib/sbg';
import { BREAKDOWN_CAUSES, CAUSE_WORD, whereWords, type BreakdownCause, type BreakdownTaker, type CareApi, type VehicleCare } from './care';

/**
 * A VEHICLE BROKEN DOWN, on its upkeep sheet: what happened, who was out in it, where (on a map), what was aboard and
 * which of today's trips were held — and the office's word on how it ended: back on the road, or into the workshop,
 * always with what was done.
 */
export function OpenBreakdown({ care, api, act, busy, office = true }: { care: VehicleCare; api: CareApi; act: (call: () => Promise<Result<VehicleCare>>) => Promise<void>; busy: boolean; /** A fleet's office: it may move the loads to another of its drivers. A courier's own vehicle has no office (2026-10-25). */ office?: boolean }) {
  const t = useT();
  // Open — or resolved, with loads still waiting with the driver it broke down under, or with a hand-over the office made
  // whose badge is not read yet (2026-12-09, w4-console gap 2: it stays in sight until it is confirmed).
  const open = care.breakdowns.find((b) => b.status === 'open' || b.stillAboard.length > 0 || b.handovers.some((h) => h.badgeAwaited));
  const [outcome, setOutcome] = useState<'back_on_road' | 'workshop' | null>(null);
  const [note, setNote] = useState('');
  const [untilDay, setUntilDay] = useState('');
  const [takers, setTakers] = useState<BreakdownTaker[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  // 2026-12-09 (round 3) — the office hand-over (by its moment) the office is saying was confirmed by phone: asked once more first.
  const [phoning, setPhoning] = useState<string | null>(null);
  if (!open) return null;
  const byPhone = (at: string) =>
    act(async () => {
      const r = await api.handOverByPhone(care.vehicleId, open.breakdownId, at);
      if (!r.error) setPhoning(null);
      return r;
    });
  const waiting = office ? open.handovers.filter((h) => h.badgeAwaited) : [];
  const findTakers = async () => {
    setError(null);
    const r = await api.takers(care.vehicleId, open.breakdownId);
    if (r.error || !r.data) return setError(r.error);
    setTakers(r.data);
  };
  const moveTo = (driverDid: string) =>
    act(async () => {
      const r = await api.handOver(care.vehicleId, open.breakdownId, driverDid);
      if (!r.error) setTakers(null);
      return r;
    });
  const resolve = () =>
    act(async () => {
      const r = await api.resolveBreakdown(care.vehicleId, open.breakdownId, { outcome: outcome!, note: note.trim(), ...(outcome === 'workshop' && untilDay ? { untilDay } : {}) });
      if (!r.error) {
        setOutcome(null);
        setNote('');
        setUntilDay('');
      }
      return r;
    });

  return (
    <>
      <p class="field__label" style="margin-top:16px">
        {t('fleet.brk.title')}
      </p>
      <div class="row row--static">
        <span class="row__body">
          <span class="row__t">
            {t(CAUSE_WORD[open.cause])}: “{open.note}”
          </span>
          <span class="row__s">{t('fleet.brk.reported', { who: open.reportedBy, when: formatDate(open.reportedAt, { dateStyle: 'medium', timeStyle: 'short' }) })}</span>
          {open.driverName && open.driverName !== open.reportedBy ? <span class="row__s">{t('fleet.brk.driver', { who: open.driverName })}</span> : null}
          <span class="row__s">{whereWords(open, t)}</span>
          <span class="row__s">{open.aboard.length ? t('fleet.brk.aboard', { n: open.aboard.length, list: open.aboard.map((l) => l.label).join(', ') }) : t('fleet.brk.nothingAboard')}</span>
          {open.held.length ? <span class="row__s row__s--warn">{t('fleet.brk.held', { n: open.held.length, codes: open.held.join(', ') })}</span> : null}
          {open.handovers.map((h) => (
            <span key={h.at} class={h.badgeAwaited ? 'row__s row__s--warn' : 'row__s'}>
              {t(h.proof === 'pass' ? 'fleet.brk.handedByPass' : 'fleet.brk.handedByOffice', { who: h.toDriverName, plate: h.toPlate, when: formatDate(h.at, { dateStyle: 'medium', timeStyle: 'short' }), by: h.by, loads: h.loads.join(', ') })}
              {/* 2026-12-09 — loads the office moved: whether the badge was read when the two drivers met (F7, w4-console 1), in words.
                  Each office hand-over keeps its own meeting; the server says which still waits for a read (badgeAwaited). */}
              {h.badgeReadAt
                ? ` · ${t('fleet.brk.badgeRead', { when: formatDate(h.badgeReadAt, { dateStyle: 'medium', timeStyle: 'short' }) })}`
                : h.phonedAt
                  ? // 2026-12-09 (round 3) — confirmed by phone: its own kind of proof, with who of the office said so and when.
                    ` · ${t('fleet.brk.phoned', { by: h.phonedBy ?? '', when: formatDate(h.phonedAt, { dateStyle: 'medium', timeStyle: 'short' }) })}`
                  : h.closedUnconfirmedAt
                    ? // 2026-12-09 (round 4) — told, never confirmed, and closed (30 days on, or its breakdown ended): said, with when.
                      ` · ${t('fleet.brk.closedUnconfirmed', { when: formatDate(h.closedUnconfirmedAt, { dateStyle: 'medium', timeStyle: 'short' }) })}`
                    : h.badgeAwaited
                      ? ` · ${t('fleet.brk.badgeNotRead', { who: h.toDriverName })}`
                      : null}
            </span>
          ))}
          {open.stillAboard.length && open.handovers.length ? <span class="row__s row__s--warn">{t('fleet.brk.stillAboard', { list: open.stillAboard.join(', ') })}</span> : null}
          {open.hasPhoto ? <AuthImage mediaId={`${care.vehicleId}|${open.breakdownId}`} load={api.breakdownPhoto} alt={t('fleet.brk.photoAlt', { plate: care.plate })} class="photos__thumb photos__thumb--sm" /> : null}
        </span>
        <span class="row__end">
          <Pill tone={open.status === 'open' ? 'danger' : 'warn'} dot>
            {t(open.status === 'open' ? 'fleet.brk.pill' : open.stillAboard.length ? 'fleet.brk.pillWaiting' : 'fleet.brk.pillUnconfirmed')}
          </Pill>
        </span>
      </div>
      {open.location ? <PlaceMap pins={[{ id: open.breakdownId, label: care.plate, point: open.location, tone: 'warn' }]} label={t('fleet.brk.mapAria', { plate: care.plate })} /> : null}
      {error ? <ErrorNote error={error as never} showDetail /> : null}
      {/* 2026-12-09 (w4-console round 3) — CONFIRMED BY PHONE: the office rang both drivers and they say the loads changed hands,
          though no badge was read. A manual word that leaves a trail — who of the office said so, and when — asked once more first. */}
      {waiting.map((h) =>
        phoning === h.at ? (
          <div key={h.at} data-by-phone={h.at}>
            <p class="hint">{t('fleet.brk.byPhoneHint')}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <Button full={false} chevron={false} busy={busy} disabled={busy} onClick={() => void byPhone(h.at)}>
                {t('fleet.brk.byPhoneYes')}
              </Button>
              <Button variant="link" icon="close" full={false} onClick={() => setPhoning(null)}>
                {t('fleet.care.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <Button key={h.at} variant="link" icon="phone" full={false} onClick={() => setPhoning(h.at)}>
            {waiting.length > 1 ? `${t('fleet.brk.byPhone')} · ${h.toDriverName}` : t('fleet.brk.byPhone')}
          </Button>
        ),
      )}
      {/* ITS LOADS, to another of the fleet's vehicles: usually the drivers do it between them, with the code; the office when they cannot. */}
      {open.stillAboard.length && office ? (
        takers ? (
          <>
            <p class="field__label" style="margin-top:12px">
              {t('fleet.brk.moveTitle')}
            </p>
            {takers.length === 0 ? <p class="hint">{t('fleet.brk.noTakers')}</p> : null}
            <ul class="rows">
              {takers.map((k) => (
                <li key={k.driverDid} class="row row--static">
                  <span class="row__body">
                    <span class="row__t">
                      {k.plate} · {k.driverName}
                    </span>
                    <span class="row__s">{t('fleet.brk.room', { kg: k.roomKg.toLocaleString(readerLocale()) })}</span>
                  </span>
                  <span class="row__end">
                    <Button variant="link" icon="pin" full={false} disabled={busy} onClick={() => void moveTo(k.driverDid)}>
                      {t('fleet.brk.moveHere')}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
            <p class="hint">{t('fleet.brk.moveHint')}</p>
            <Button variant="link" icon="close" full={false} onClick={() => setTakers(null)}>
              {t('fleet.care.cancel')}
            </Button>
          </>
        ) : (
          <>
            <p class="hint">{t('fleet.brk.takeOverHint')}</p>
            <Button variant="link" icon="repeat" full={false} onClick={() => void findTakers()}>
              {t('fleet.brk.move')}
            </Button>
          </>
        )
      ) : null}
      {open.status !== 'open' ? null : outcome ? (
        <>
          <div class="field" style="margin-top:10px">
            <label class="field__label" for="brk-note">
              {t(outcome === 'workshop' ? 'fleet.brk.workshopNote' : 'fleet.brk.backNote')}
            </label>
            <input id="brk-note" class="input" maxLength={300} value={note} placeholder={t(outcome === 'workshop' ? 'fleet.brk.workshopPh' : 'fleet.brk.backPh')} onInput={(e) => setNote(e.currentTarget.value)} />
          </div>
          {outcome === 'workshop' ? (
            <div class="field">
              <label class="field__label" for="brk-until">
                {t('fleet.care.until')}
              </label>
              <input id="brk-until" class="input" type="date" min={care.today} value={untilDay} onInput={(e) => setUntilDay(e.currentTarget.value)} />
            </div>
          ) : null}
          <p class="hint">{t(outcome === 'workshop' ? 'fleet.brk.workshopHint' : 'fleet.brk.backHint')}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <Button full={false} chevron={false} busy={busy} disabled={busy || !note.trim()} onClick={() => void resolve()}>
              {t(outcome === 'workshop' ? 'fleet.brk.saveWorkshop' : 'fleet.brk.saveBack')}
            </Button>
            <Button variant="link" icon="close" full={false} onClick={() => setOutcome(null)}>
              {t('fleet.care.cancel')}
            </Button>
          </div>
        </>
      ) : (
        <span style="display:flex;gap:2px 16px;flex-wrap:wrap">
          <Button variant="link" icon="check" full={false} onClick={() => { setOutcome('back_on_road'); setNote(''); }}>
            {t('fleet.brk.back')}
          </Button>
          <Button variant="link" icon="settings" full={false} onClick={() => { setOutcome('workshop'); setNote(''); }}>
            {t('fleet.brk.workshop')}
          </Button>
        </span>
      )}
    </>
  );
}

/**
 * RECORD A BREAKDOWN the office heard of by telephone — the shippers of what is aboard are told, and today's trips for
 * it held, as when the driver reports it — and the breakdowns of the last month, with how each ended.
 */
export function RecordBreakdown({ care, api, act, busy }: { care: VehicleCare; api: CareApi; act: (call: () => Promise<Result<VehicleCare>>) => Promise<void>; busy: boolean }) {
  const t = useT();
  const [recording, setRecording] = useState(false);
  const [cause, setCause] = useState<BreakdownCause | null>(null);
  const [note, setNote] = useState('');
  const open = care.breakdowns.some((b) => b.status === 'open');
  const past = care.breakdowns.filter((b) => b.status === 'resolved');
  const record = () =>
    act(async () => {
      const r = await api.recordBreakdown(care.vehicleId, { cause: cause!, note: note.trim() });
      if (!r.error) {
        setRecording(false);
        setCause(null);
        setNote('');
      }
      return r;
    });

  return (
    <>
      {past.length ? (
        <p class="hint">
          {past
            .map((b) => t(b.outcome === 'workshop' ? 'fleet.brk.wasWorkshop' : 'fleet.brk.wasBack', { day: formatDate(b.reportedAt, { dateStyle: 'medium' }), cause: t(CAUSE_WORD[b.cause]), why: b.resolutionNote ?? '' }))
            .join(' · ')}
        </p>
      ) : null}
      {open ? null : recording ? (
        <>
          <div class="chips" role="radiogroup" aria-label={t('fleet.brk.whatBroke')}>
            {BREAKDOWN_CAUSES.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={cause === c} class={'chip chip--tap' + (cause === c ? ' chip--on' : '')} onClick={() => setCause(c)}>
                {t(CAUSE_WORD[c])}
              </button>
            ))}
          </div>
          <div class="field" style="margin-top:10px">
            <label class="field__label" for="brk-what">
              {t('fleet.brk.whatHappened')}
            </label>
            <input id="brk-what" class="input" maxLength={300} value={note} placeholder={t('fleet.brk.whatPh')} onInput={(e) => setNote(e.currentTarget.value)} />
          </div>
          <p class="hint">{t('fleet.brk.recordHint')}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <Button full={false} chevron={false} busy={busy} disabled={busy || !cause || !note.trim()} onClick={() => void record()}>
              {t('fleet.brk.recordSave')}
            </Button>
            <Button variant="link" icon="close" full={false} onClick={() => setRecording(false)}>
              {t('fleet.care.cancel')}
            </Button>
          </div>
        </>
      ) : (
        <Button variant="link" icon="warning" full={false} onClick={() => setRecording(true)}>
          {t('fleet.brk.record')}
        </Button>
      )}
    </>
  );
}
