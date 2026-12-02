import { useState } from 'preact/hooks';
import { Button, ErrorNote, Note, Pill } from '../../../shared/ui';
import { useT, readerLocale, type MessageKey } from '../../../shared/i18n';
import type { Yard, YardArrival, YardArrivalBody } from '../yards';
import { outsideVisitHours } from '../../../shared/visitHours';

/**
 * 2026-12-02 — A FLEET ANNOUNCES A VISIT TO A YARD (the owner: "professionalise the yard", part 3).
 *
 * Before the truck leaves: to collect or to return, which kind of container, the line's release reference, the truck,
 * the driver and the time. The yard accepts or declines, and the answer shows here and in the bell. The kinds offered
 * are the ones this yard says it holds — a fleet asking for a kind the yard never listed is a wasted question.
 */
export function whenSaid(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });
}

export function YardVisitPlan({
  yard,
  mine,
  onAnnounce,
  onCancel,
}: {
  yard: Yard;
  /** What this fleet announced at this yard, with the yard's answer. */
  mine: YardArrival[];
  onAnnounce: (body: YardArrivalBody) => Promise<unknown>;
  onCancel: (id: string) => Promise<unknown>;
}) {
  const t = useT();
  const [purpose, setPurpose] = useState<'collect' | 'return' | null>(null);
  const [f, setF] = useState({ typeCode: '', releaseRef: '', truckPlate: '', driverName: '', at: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);
  const [sent, setSent] = useState(false);
  const set = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });
  const when = f.at ? new Date(f.at) : null;
  const ready = Boolean(purpose && f.truckPlate.trim() && when && !Number.isNaN(when.getTime()));
  const outside = outsideVisitHours(yard.contact, f.at);
  const kinds = [...new Map((yard.stock ?? []).filter((s) => s.typeCode).map((s) => [s.typeCode!, s.typeLabel ?? ''])).entries()];
  const text = (v: string) => (v.trim() ? v.trim() : undefined);

  return (
    <div data-yard-announce>
      <p class="field__label">{t('fleet.yards.arr.announce')}</p>
      {mine.length ? (
        <ul class="rows" data-my-arrivals>
          {mine.map((a) => {
            const state = a.missed ? 'missed' : a.state;
            return (
              <li key={a.id} class="row row--static" data-arrival={a.id}>
                <span class="row__body">
                  <span class="row__t">
                    {t(`fleet.yards.arr.purpose.${a.purpose}` as MessageKey)} · {t('fleet.yards.arr.line', { d: whenSaid(a.at), plate: a.truckPlate })}
                  </span>
                  {a.reason ? <span class="row__s">{t('fleet.yards.arr.reason', { reason: a.reason })}</span> : null}
                </span>
                <span class="row__tail">
                  <Pill tone={state === 'accepted' || state === 'done' ? 'ok' : 'warn'}>{t(`fleet.yards.arr.state.${state}` as MessageKey)}</Pill>
                  {(a.state === 'asked' || a.state === 'accepted') && !a.missed ? (
                    <button
                      type="button"
                      class="chip chip--tap"
                      data-arrival-cancel
                      onClick={async () => {
                        setFailed(null);
                        const why = await onCancel(a.id);
                        if (why) setFailed(why);
                      }}
                    >
                      {t('fleet.yards.arr.cancel')}
                    </button>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p class="hint">{t('fleet.yards.arr.announceHint')}</p>
      <div class="chips" role="group" aria-label={t('fleet.yards.arr.f.purpose')}>
        {(['collect', 'return'] as const).map((p) => (
          <button key={p} type="button" class={`chip chip--tap${purpose === p ? ' chip--on' : ''}`} aria-pressed={purpose === p} data-purpose={p} onClick={() => setPurpose(p)}>
            {t(`fleet.yards.arr.purpose.${p}` as MessageKey)}
          </button>
        ))}
      </div>
      {kinds.length ? (
        <label class="field">
          <span class="field__label">{t('fleet.yards.arr.f.type')}</span>
          <select class="input" data-arr="typeCode" value={f.typeCode} onChange={set('typeCode')}>
            <option value="">{t('fleet.yards.arr.typeAny')}</option>
            {kinds.map(([code, label]) => (
              <option key={code} value={code}>
                {code}
                {label ? ` · ${label}` : ''}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label class="field">
        <span class="field__label">{t('fleet.yards.arr.f.release')}</span>
        <input class="input" data-arr="releaseRef" maxLength={40} value={f.releaseRef} onInput={set('releaseRef')} />
      </label>
      <label class="field">
        <span class="field__label">{t('fleet.yards.arr.f.truck')}</span>
        <input class="input" data-arr="truckPlate" maxLength={20} value={f.truckPlate} onInput={set('truckPlate')} />
      </label>
      <label class="field">
        <span class="field__label">{t('fleet.yards.arr.f.driver')}</span>
        <input class="input" data-arr="driverName" maxLength={80} value={f.driverName} onInput={set('driverName')} />
      </label>
      <label class="field">
        <span class="field__label">{t('fleet.yards.arr.f.when')}</span>
        <input class="input" type="datetime-local" data-arr="at" value={f.at} onInput={set('at')} />
      </label>
      {/* The yard’s own hours, said before the visit is sent. It may still be announced: the yard answers. */}
      {outside ? (
        <p class="hint" role="status" data-arr-outside>
          {'closed' in outside ? t('fleet.yards.arr.outside.closed') : t('fleet.yards.arr.outside.hours', { from: outside.from, to: outside.to })}
        </p>
      ) : null}
      {/* The server says why in the reader's own language: shown, not replaced by a general sentence. */}
      {failed ? <ErrorNote error={failed as never} showDetail /> : null}
      {sent ? <Note tone="ok" icon="check" title={t('fleet.yards.arr.sent')} /> : null}
      <div data-arr-send>
      <Button
        chevron={false}
        busy={busy}
        disabled={!ready}
        onClick={async () => {
          if (!ready) return;
          setBusy(true);
          setFailed(null);
          setSent(false);
          const why = await onAnnounce({
            purpose: purpose!,
            ...(f.typeCode ? { typeCode: f.typeCode } : {}),
            ...(text(f.releaseRef) ? { releaseRef: text(f.releaseRef) } : {}),
            truckPlate: f.truckPlate.trim(),
            ...(text(f.driverName) ? { driverName: text(f.driverName) } : {}),
            at: when!.toISOString(),
          });
          setBusy(false);
          if (why) return setFailed(why);
          setSent(true);
          setPurpose(null);
          setF({ typeCode: '', releaseRef: '', truckPlate: '', driverName: '', at: '', note: '' });
        }}
      >
        {t('fleet.yards.arr.send')}
      </Button>
      </div>
    </div>
  );
}
