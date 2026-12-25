import { useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import type { BoxType } from './YardGate';
import { ConsolePick } from '../ConsolePick';
import { clockStamp, outsideVisitHours, type VisitDates } from '../../../shared/visitHours';
import { Queue } from '../Queue';
import { stamp } from '../stamp';

/**
 * 2026-12-02 — A PROFESSIONAL YARD, part 3 (the owner: "professionalise the yard"): RELEASE AND VISIT.
 *
 * A haulier announces a visit before driving — to collect or to return, which kind of container or which release
 * reference, the truck, the driver, the time. The yard sees who is coming, accepts or declines, and its gate ticks the
 * visit off. We assign no time and no place: the yard only says yes or no to the time the haulier named.
 */
export interface Arrival {
  id: string;
  yardId: string;
  yardLabel: string;
  byId: string;
  byName: string;
  purpose: 'collect' | 'return';
  typeCode?: string;
  typeLabel?: string;
  releaseRef?: string;
  truckPlate: string;
  driverName?: string;
  at: string;
  note?: string;
  state: 'asked' | 'accepted' | 'declined' | 'done' | 'cancelled';
  reason?: string;
  missed?: boolean;
}

export interface ArrivalBody {
  purpose: 'collect' | 'return';
  typeCode?: string;
  releaseRef?: string;
  truckPlate: string;
  driverName?: string;
  at: string;
  note?: string;
}

/** The time as the reader's own clock shows it: the haulier typed it on theirs. */
export function whenSaid(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : stamp(d);
}

/** Where a visit stands, in words: a missed one says so before its state. */
export function arrivalState(a: Pick<Arrival, 'state' | 'missed'>): 'asked' | 'accepted' | 'declined' | 'done' | 'cancelled' | 'missed' {
  return a.missed ? 'missed' : a.state;
}

function Facts({ a, who }: { a: Arrival; who: boolean }) {
  const t = useT();
  return (
    <span class="cons__factv">
      {t(`tower.depots.arr.purpose.${a.purpose}` as never)} · {t('tower.depots.arr.line', { d: whenSaid(a.at), plate: a.truckPlate })}
      <span class="chint">
        {[who ? a.byName : a.yardLabel, a.typeCode ? `${a.typeCode}${a.typeLabel ? ` · ${a.typeLabel}` : ''}` : '', a.releaseRef ? t('tower.depots.arr.ref', { ref: a.releaseRef }) : '', a.driverName, a.note ? `“${a.note}”` : '']
          .filter(Boolean)
          .join(' · ')}
      </span>
      {a.reason ? <span class="chint">{t('tower.depots.arr.reason', { reason: a.reason })}</span> : null}
    </span>
  );
}

function StateTag({ a }: { a: Arrival }) {
  const t = useT();
  const s = arrivalState(a);
  return <span class={`ctag ${s === 'accepted' || s === 'done' ? 'ctag--quiet' : 'ctag--warn'}`}>{t(`tower.depots.arr.state.${s}` as never)}</span>;
}

/** THE YARD'S LIST: who is coming. A visit still asked gets a yes or a no; an accepted one is ticked off at the gate. */
export function YardArrivalsPanel({
  items,
  hours,
  onAnswer,
  onDone,
  onGate,
}: {
  items: Arrival[];
  /** The yard's own days and hours: a visit still ahead whose time falls outside them is marked, so the answer is a knowing one. */
  hours?: VisitDates | null;
  onAnswer: (id: string, accept: boolean, reason?: string) => Promise<string | null>;
  onDone: (id: string) => Promise<string | null>;
  /** Gate the container in or out for this visit: the truck and driver travel into the gate form, and the move ticks the visit off. */
  onGate?: (a: Arrival) => void;
}) {
  const t = useT();
  const [declining, setDeclining] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const act = async (id: string, what: () => Promise<string | null>) => {
    setBusy(id);
    setError(null);
    const why = await what();
    setBusy(null);
    if (why) return setError(why);
    setDeclining(null);
    setReason('');
  };

  if (!items.length) return <p class="chint">{t('tower.depots.arr.none')}</p>;
  return (
    <div data-yard-arrivals>
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      <Queue
        rows={items}
        rowKey={(a) => a.id}
        rowProps={(a) => ({ 'data-arrival': a.id })}
        cols={[
          {
            head: t('tower.col.state'),
            cell: (a) => (
              <>
                <StateTag a={a} />
                {(a.state === 'asked' || a.state === 'accepted') && !a.missed && outsideVisitHours(hours, clockStamp(a.at)) ? (
                  <span class="ctag ctag--warn" data-arrival-outside>
                    {t('tower.depots.arr.outsideYours')}
                  </span>
                ) : null}
              </>
            ),
          },
          { head: t('tower.col.who'), lead: true, cell: (a) => a.byName },
          { head: t('tower.col.details'), words: true, cell: (a) => <Facts a={a} who={false} /> },
          {
            head: t('tower.col.act'),
            cell: (a) => (
              <>
            {a.state === 'asked' && declining !== a.id ? (
              <>
                <button type="button" class="cbtn cbtn--primary" data-arrival-accept disabled={busy === a.id} onClick={() => void act(a.id, () => onAnswer(a.id, true))}>
                  {t('tower.depots.arr.accept')}
                </button>
                <button type="button" class="cbtn cbtn--ghost" data-arrival-decline disabled={busy === a.id} onClick={() => setDeclining(a.id)}>
                  {t('tower.depots.arr.decline')}
                </button>
              </>
            ) : null}
            {a.state === 'asked' && declining === a.id ? (
              <>
                <label class="cfield">
                  <span class="cfield__label">{t('tower.depots.arr.f.reason')}</span>
                  <input class="cinput" data-arrival-reason maxLength={200} value={reason} onInput={(e) => setReason((e.target as HTMLInputElement).value)} />
                </label>
                <button type="button" class="cbtn cbtn--primary" data-arrival-decline-save disabled={busy === a.id} onClick={() => void act(a.id, () => onAnswer(a.id, false, reason.trim() || undefined))}>
                  {t('tower.depots.arr.declineSave')}
                </button>
              </>
            ) : null}
            {a.state === 'accepted' && onGate ? (
              <button type="button" class="cbtn cbtn--primary" data-arrival-gate disabled={busy === a.id} onClick={() => onGate(a)}>
                {t(a.purpose === 'return' ? 'tower.depots.arr.gateIn' : 'tower.depots.arr.gateOut')}
              </button>
            ) : null}
            {a.state === 'accepted' ? (
              <button type="button" class="cbtn cbtn--ghost" data-arrival-done disabled={busy === a.id} onClick={() => void act(a.id, () => onDone(a.id))}>
                {t('tower.depots.arr.done')}
              </button>
            ) : null}
              </>
            ),
          },
        ]}
      />
    </div>
  );
}

/** THE HAULIER'S SIDE, on a yard it opened: announce a visit, and see what it announced here, with the yard's answer. */
export function VisitorArrivals({
  types,
  mine,
  hours,
  onAnnounce,
  onCancel,
}: {
  types: BoxType[];
  /** The days and hours the yard gave, to say so where the time typed falls outside them. Never a refusal. */
  hours?: VisitDates | null;
  mine: Arrival[];
  onAnnounce: (body: ArrivalBody) => Promise<string | null>;
  onCancel: (id: string) => Promise<string | null>;
}) {
  const t = useT();
  const [purpose, setPurpose] = useState<'collect' | 'return' | null>(null);
  const [f, setF] = useState({ typeCode: '', releaseRef: '', truckPlate: '', driverName: '', at: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const set = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });
  const when = f.at ? new Date(f.at) : null;
  const ready = Boolean(purpose && f.truckPlate.trim() && when && !Number.isNaN(when.getTime()));
  const outside = outsideVisitHours(hours, f.at);

  const go = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    setSent(false);
    const text = (v: string) => (v.trim() ? v.trim() : undefined);
    const why = await onAnnounce({
      purpose: purpose!,
      ...(f.typeCode ? { typeCode: f.typeCode } : {}),
      ...(text(f.releaseRef) ? { releaseRef: text(f.releaseRef) } : {}),
      truckPlate: f.truckPlate.trim(),
      ...(text(f.driverName) ? { driverName: text(f.driverName) } : {}),
      at: when!.toISOString(),
      ...(text(f.note) ? { note: text(f.note) } : {}),
    });
    setBusy(false);
    if (why) return setError(why);
    setSent(true);
    setPurpose(null);
    setF({ typeCode: '', releaseRef: '', truckPlate: '', driverName: '', at: '', note: '' });
  };

  return (
    <div class="cons__gate" data-yard-announce>
      <div class="cons__gatehead">
        <span class="cons__gatet">{t('tower.depots.arr.announce')}</span>
      </div>
      {mine.length ? (
        <Queue
          data-my-arrivals
          rows={mine}
          rowKey={(a) => a.id}
          rowProps={(a) => ({ 'data-arrival': a.id })}
          cols={[
            { head: t('tower.col.state'), cell: (a) => <StateTag a={a} /> },
            { head: t('tower.col.details'), lead: true, words: true, cell: (a) => <Facts a={a} who={false} /> },
            {
              head: t('tower.col.act'),
              cell: (a) =>
                (a.state === 'asked' || a.state === 'accepted') && !a.missed ? (
                  <button
                    type="button"
                    class="cbtn cbtn--ghost"
                    data-arrival-cancel
                    onClick={async () => {
                      setError(null);
                      const why = await onCancel(a.id);
                      if (why) setError(why);
                    }}
                  >
                    {t('tower.depots.arr.cancel')}
                  </button>
                ) : null,
            },
          ]}
        />
      ) : null}
      <p class="chint">{t('tower.depots.arr.announceHint')}</p>
      <p class="cfield__label" id="arr-purpose">
        {t('tower.depots.arr.f.purpose')}
      </p>
      <div class="twr-panelend" role="group" aria-labelledby="arr-purpose">
        {(['collect', 'return'] as const).map((p) => (
          <button key={p} type="button" class={`cbtn ${purpose === p ? 'cbtn--primary' : 'cbtn--ghost'}`} aria-pressed={purpose === p} data-purpose={p} onClick={() => setPurpose(p)}>
            {t(`tower.depots.arr.purpose.${p}` as never)}
          </button>
        ))}
      </div>
      <div data-arr="typeCode">
        <ConsolePick
          label={t('tower.depots.f.type')}
          value={f.typeCode}
          onChange={(typeCode) => setF({ ...f, typeCode })}
          options={[{ value: '', label: t('tower.depots.anyType') }, ...types.map((b) => ({ value: b.code, label: b.code, sub: b.label }))]}
        />
      </div>
      <label class="cfield">
        <span class="cfield__label">{t('tower.depots.arr.f.release')}</span>
        <input class="cinput" data-arr="releaseRef" maxLength={40} value={f.releaseRef} onInput={set('releaseRef')} />
      </label>
      <label class="cfield">
        <span class="cfield__label">{t('tower.depots.f.truck')}</span>
        <input class="cinput" data-arr="truckPlate" maxLength={20} value={f.truckPlate} onInput={set('truckPlate')} />
      </label>
      <label class="cfield">
        <span class="cfield__label">{t('tower.depots.f.driver')}</span>
        <input class="cinput" data-arr="driverName" maxLength={80} value={f.driverName} onInput={set('driverName')} />
      </label>
      <label class="cfield">
        <span class="cfield__label">{t('tower.depots.arr.f.when')}</span>
        <input class="cinput" type="datetime-local" data-arr="at" value={f.at} onInput={set('at')} />
      </label>
      {/* The yard’s own hours, said before the visit is sent. It may still be announced: the yard answers. */}
      {outside ? (
        <p class="chint" role="status" data-arr-outside>
          {'closed' in outside ? t('tower.depots.arr.outside.closed') : t('tower.depots.arr.outside.hours', { from: outside.from, to: outside.to })}
        </p>
      ) : null}
      <label class="cfield">
        <span class="cfield__label">{t('tower.depots.f.visitNote')}</span>
        <input class="cinput" data-arr="note" maxLength={300} value={f.note} onInput={set('note')} />
      </label>
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      {sent ? (
        <p class="cons__lede" role="status">
          {t('tower.depots.arr.sent')}
        </p>
      ) : null}
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary" data-arr-send disabled={busy || !ready} onClick={() => void go()}>
          {t('tower.depots.arr.send')}
        </button>
      </div>
    </div>
  );
}
