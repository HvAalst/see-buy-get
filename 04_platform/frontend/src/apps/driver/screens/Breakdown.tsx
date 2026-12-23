import { useEffect, useState } from 'preact/hooks';
import { BadgeHolder, Button, ErrorNote, Icon, Note, PhotoField, QrBlock, ScanField, Sheet, passWhole } from '../../../shared/ui';
import { qrPayload } from '../../../shared/qr';
import { stickerScanned } from '../../../shared/sticker';
import { useT, type MessageKey, readerLocale } from '../../../shared/i18n';
import type { SbgError } from '../../../lib/sbg';
import type { components } from '../../../lib/sbg/schema';
import type { DriverActions } from '../useDriverApp';

export type BreakdownView = components['schemas']['VehicleBreakdown'];
export type TakeOverView = components['schemas']['BreakdownToTakeOver'];
export type TakenOverView = components['schemas']['TakeOverResult'];
export type TakersBadgeView = components['schemas']['TakersBadgeView'];
export type HandOverWaitingView = components['schemas']['HandOverWaiting'];
/** This driver's own badge as the phone shows it (logic.ts badgeToShow): the pass and its QR code's text. */
export type OwnBadge = { pass: string; qr: string } | null;
type Cause = BreakdownView['cause'];

/** What broke, for the driver: a word, never a code. In the order a driver meets it. */
export const CAUSE_WORD: Record<Cause, MessageKey> = {
  engine: 'driver.brk.cause.engine',
  tyre: 'driver.brk.cause.tyre',
  electrical: 'driver.brk.cause.electrical',
  brakes: 'driver.brk.cause.brakes',
  fuel: 'driver.brk.cause.fuel',
  accident: 'driver.brk.cause.accident',
  other: 'driver.brk.cause.other',
};
const CAUSES = Object.keys(CAUSE_WORD) as Cause[];

/** How many couriers near a broken-down courier were told, in words: one, several, or nobody (and what that means). */
export function couriersToldLine(n: number, t: (key: MessageKey, vars?: Record<string, string | number>) => string): string {
  if (n === 0) return t('driver.brk.couriersNone');
  return n === 1 ? t('driver.brk.couriersToldOne') : t('driver.brk.couriersToldMany', { n });
}

/**
 * THE VEHICLE HAS BROKEN DOWN, from the driver out in it: what happened, a photo if they can, and where they are — the
 * phone is asked as the sheet opens, and if it cannot say, the office gets the last known position. What comes back
 * says the office knows, and whether the shippers of what is aboard were told. The shift is the driver's to end.
 *
 * A COURIER has no office: theirs says it is reported, and — with bags or parcels aboard — how many couriers near them
 * were told, so that one can come and take them on (the user, 2026-10-25: "Split by the road").
 */
export function BreakdownSheet({ open, actions, onClose, courier = false, onHandOver }: { open: boolean; actions: DriverActions; onClose: () => void; courier?: boolean; onHandOver?: () => void }) {
  const t = useT();
  const [cause, setCause] = useState<Cause | null>(null);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState('');
  const [where, setWhere] = useState<{ lat: number; lng: number } | null>(null);
  const [finding, setFinding] = useState<'asking' | 'found' | 'none'>('asking');
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<BreakdownView | null>(null);
  const [queued, setQueued] = useState(false);

  // Where the phone is now, asked once as the sheet opens.
  useEffect(() => {
    if (!open) return;
    setWhere(null);
    setFinding('asking');
    if (typeof navigator === 'undefined' || !navigator.geolocation) return setFinding('none');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setWhere({ lat: p.coords.latitude, lng: p.coords.longitude });
        setFinding('found');
      },
      () => setFinding('none'),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  }, [open]);

  const close = () => {
    setCause(null);
    setNote('');
    setPhoto('');
    setError(null);
    setDone(null);
    setQueued(false);
    onClose();
  };
  const send = async () => {
    if (!cause) return;
    setBusy(true);
    setError(null);
    const r = await actions.sendBreakdown({ cause, note: note.trim(), ...(photo ? { photoRef: photo } : {}), ...(where ? { lat: where.lat, lng: where.lng } : {}) });
    setBusy(false);
    if (r.error) return setError(r.error);
    // With no signal it waits on this phone: there is nothing back yet to say who was told.
    if (r.queued) return setQueued(true);
    setDone(r.data ?? null);
  };
  const told = done ? done.aboard.filter((l) => l.shipperTold).length : 0;

  return (
    <Sheet open={open} onClose={close} title={t('driver.brk.title')}>
      {queued ? (
        <>
          <Note tone="warn" icon="offline" title={t('driver.brk.queuedTitle')} detail={t('driver.brk.queuedDetail')} />
          <Button chevron={false} onClick={close}>
            {t('driver.close')}
          </Button>
        </>
      ) : done ? (
        <>
          <Note tone="warn" icon="warning" title={t(courier ? 'driver.brk.toldTitleCourier' : 'driver.brk.toldTitle')} detail={t(courier ? 'driver.brk.toldDetailCourier' : 'driver.brk.toldDetail')} />
          {told ? <p class="t-body">{t('driver.brk.shippersTold', { n: told })}</p> : null}
          {done.couriersTold !== undefined ? <p class="t-body">{couriersToldLine(done.couriersTold, t)}</p> : null}
          {done.aboard.length ? <p class="hint">{t(courier ? 'driver.brk.keepShiftCourier' : 'driver.brk.keepShift')}</p> : null}
          {/* 2026-12-09 — when the other driver comes, their badge is read here first (F7): one tap on from what was reported. */}
          {done.aboard.length && onHandOver ? (
            <Button
              variant="link"
              icon="repeat"
              onClick={() => {
                close();
                onHandOver();
              }}
            >
              {t('driver.hov.open')}
            </Button>
          ) : null}
          <Button chevron={false} onClick={close}>
            {t('driver.close')}
          </Button>
        </>
      ) : (
        <>
          {error ? <ErrorNote error={error as never} showDetail /> : null}
          <p class="t-body">{t('driver.brk.what')}</p>
          <div class="chips">
            {CAUSES.map((c) => (
              <button key={c} type="button" class={'chip chip--tap' + (cause === c ? ' chip--on' : '')} aria-pressed={cause === c} onClick={() => setCause(c)}>
                {t(CAUSE_WORD[c])}
              </button>
            ))}
          </div>
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="brk-note">
              {t('driver.brk.noteLabel')}
            </label>
            <input id="brk-note" class="input" maxLength={300} value={note} placeholder={t('driver.brk.notePh')} onInput={(e) => setNote(e.currentTarget.value)} />
          </div>
          <div class="field">
            <span class="field__label">{t('driver.defect.photoLabel')}</span>
            <PhotoField id="brk-photo" value={photo} upload={(f) => actions.uploadPhoto('defect', f)} onCapture={setPhoto} label={t('driver.defect.photoLabel')} disabled={busy} />
          </div>
          <p class="hint">{t(finding === 'found' ? 'driver.brk.whereFound' : finding === 'none' ? 'driver.brk.whereNone' : 'driver.brk.whereAsking')}</p>
          <Note tone="danger" icon="warning" title={t('driver.brk.safety')} />
          <Button chevron={false} busy={busy} disabled={busy || !cause || !note.trim()} onClick={() => void send()}>
            {t(courier ? 'driver.brk.sendCourier' : 'driver.brk.send')}
          </Button>
          <Button variant="link" icon="close" onClick={close}>
            {t('driver.close')}
          </Button>
        </>
      )}
    </Sheet>
  );
}

/**
 * TAKE THE LOADS OVER from a broken-down vehicle of the driver's own fleet — shown only while there is one. The driver
 * picks it, sees what it carries, and types the six digits the other driver reads out from "Show my badge" (or scans
 * that badge): the two of them, at the vehicle together. Every load moves, or none does.
 *
 * A COURIER sees another courier's, broken down near them, with bags or parcels to take on — how far, nearest first — and
 * is told that the road left on each bag is theirs when they hand it in (the user, 2026-10-25: "Split by the road").
 */
export function TakeOverLink({ actions, courier = false, badge = null }: { actions: DriverActions; courier?: boolean; badge?: OwnBadge }) {
  const t = useT();
  const [list, setList] = useState<TakeOverView[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    const look = () => void actions.loadTakeOvers().then((l) => live && setList(l));
    look();
    const every = setInterval(look, 60_000);
    return () => {
      live = false;
      clearInterval(every);
    };
  }, [actions.loadTakeOvers]);
  if (!list.length && !open) return null;
  return (
    <>
      <Button variant="link" icon="repeat" full={false} onClick={() => setOpen(true)}>
        {t(courier ? 'driver.tko.openCourier' : 'driver.tko.open')}
      </Button>
      <TakeOverSheet
        open={open}
        list={list}
        actions={actions}
        courier={courier}
        badge={badge}
        onClose={() => {
          setOpen(false);
          void actions.loadTakeOvers().then(setList);
        }}
      />
    </>
  );
}

/**
 * 2026-12-09 (w4-console round 3) — "READ {taker}'S BADGE WHEN YOU MEET", on Home: the office moved this driver's loads to another
 * driver and the badge is not read yet. One line for each, each opening "Hand my loads over" in one tap (`onOpen`) — nothing typed
 * at the wheel. Shown only while one waits; looked at again every minute and when the sheet closes, so a read clears it.
 */
export function HandOverWaitingLine({ actions, onOpen, again = 0 }: { actions: DriverActions; onOpen: () => void; again?: number }) {
  const t = useT();
  const [list, setList] = useState<HandOverWaitingView[]>([]);
  useEffect(() => {
    let live = true;
    const look = () => void actions.loadHandOversWaiting().then((l) => live && setList(l));
    look();
    const every = setInterval(look, 60_000);
    return () => {
      live = false;
      clearInterval(every);
    };
  }, [actions.loadHandOversWaiting, again]);
  if (!list.length) return null;
  return (
    <>
      {list.map((w) => (
        <Button key={`${w.breakdownId}|${w.at}`} variant="link" icon="badge" full={false} onClick={onOpen}>
          {t('driver.hov.waitLine', { taker: w.takerName })}
        </Button>
      ))}
    </>
  );
}

function TakeOverSheet({ open, list, actions, onClose, courier, badge }: { open: boolean; list: TakeOverView[]; actions: DriverActions; onClose: () => void; courier: boolean; badge: OwnBadge }) {
  const t = useT();
  const [pick, setPick] = useState<string | null>(null);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const [done, setDone] = useState<TakenOverView | null>(null);
  const chosen = list.find((b) => b.breakdownId === pick) ?? (list.length === 1 ? list[0] : undefined);
  const passShown = stickerScanned(pass);
  const close = () => {
    setPick(null);
    setPass('');
    setError(null);
    setDone(null);
    onClose();
  };
  const send = async () => {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    // 2026-12-03 — where this phone is, how sure and when, goes with it (sendTakeOver): typed digits need it near the vehicle.
    const r = await actions.sendTakeOver({ breakdownId: chosen.breakdownId, pass: pass.trim() });
    setBusy(false);
    if (r.error) return setError(r.error);
    setDone(r.data ?? null);
  };

  return (
    <Sheet open={open} onClose={close} title={t(courier ? 'driver.tko.titleCourier' : 'driver.tko.title')}>
      {done ? (
        <>
          <Note tone="ok" icon="check" title={t('driver.tko.doneTitle', { plate: done.toPlate })} detail={t(courier ? 'driver.tko.doneDetailCourier' : 'driver.tko.doneDetail', { list: done.moved.join(', '), from: done.fromPlate })} />
          <Button chevron={false} onClick={close}>
            {t('driver.close')}
          </Button>
        </>
      ) : (
        <>
          {error ? <ErrorNote error={error as never} showDetail /> : null}
          {list.length > 1 ? (
            <div class="chips">
              {list.map((b) => (
                <button key={b.breakdownId} type="button" class={'chip chip--tap' + (chosen?.breakdownId === b.breakdownId ? ' chip--on' : '')} aria-pressed={chosen?.breakdownId === b.breakdownId} onClick={() => setPick(b.breakdownId)}>
                  {b.plate}
                </button>
              ))}
            </div>
          ) : null}
          {chosen ? (
            <>
              <p class="t-body">
                {chosen.km !== undefined
                  ? t('driver.tko.whatNear', { who: chosen.driverName ?? chosen.plate, km: chosen.km.toLocaleString(readerLocale()) })
                  : t('driver.tko.what', { plate: chosen.plate })}
              </p>
              <ul class="rows">
                {chosen.loads.map((l) => (
                  <li key={l.label} class="row row--static">
                    <span class="row__body">
                      <span class="row__t">{l.label}</span>
                      <span class="row__s">{t(l.state === 'aboard' ? 'driver.tko.aboard' : 'driver.tko.toCollect', { kg: l.weightKg.toLocaleString(readerLocale()) })}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {/* 2026-12-09 — FIRST, THE DRIVER HANDING OVER READS THIS DRIVER'S BADGE (F7): shown right here, so neither has to look
                  for it; then this driver reads theirs below. */}
              <p class="t-body">{t('driver.tko.showFirst', { who: chosen.driverName ?? chosen.plate })}</p>
              {badge ? <QrBlock value={qrPayload('badge', badge.qr)} size={168} caption={badge.pass} label={t('driver.home.badgeQrLabel', { id: badge.pass })} /> : <p class="hint">{t('driver.tko.noBadge')}</p>}
              {/* 2026-12-03 — the pass's QR code carries this shift's secret: scanned, the box shows the pass only. */}
              <ScanField id="tko-pass" expect="badge" label={t('driver.tko.passLabel', { who: chosen.driverName ?? '' })} value={passShown.code} onValue={(v) => setPass(stickerScanned(v).qr ?? v)} placeholder="123456" />
              {passShown.qr ? (
                <p class="hint">
                  <Icon name="check" size={16} /> {t('common.sticker.scanned')}
                </p>
              ) : (
                <p class="hint">{t('driver.tko.passHint')}</p>
              )}
              {chosen.loads.some((l) => l.kind === 'bag') ? <p class="hint">{t('driver.tko.payRoad')}</p> : null}
              <Button chevron={false} busy={busy} disabled={busy || pass.replace(/\s/g, '').length < 6} onClick={() => void send()}>
                {t('driver.tko.send', { kg: chosen.totalKg.toLocaleString(readerLocale()) })}
              </Button>
            </>
          ) : null}
          <Button variant="link" icon="close" onClick={close}>
            {t('driver.close')}
          </Button>
        </>
      )}
    </Sheet>
  );
}

/**
 * 2026-12-09 — HAND MY LOADS OVER: THE DRIVER HANDING OVER READS THE OTHER DRIVER'S BADGE FIRST (F7; settled by common practice:
 * chain of custody checked at every hand, as at hubs and counters). The badge on the phone of the driver come for the loads is
 * scanned (or its number and six digits typed), and who it is shows under it as a counter is shown it — their badge photo,
 * name and plate — to compare with the face in front of them. "It is them" lets that driver take the loads over in the next
 * fifteen minutes; this phone then shows its own badge for them to scan. Needs signal, as every hand-over to a driver does:
 * with none it says so, and nothing is kept on the phone.
 */
export function HandOverSheet({ open, actions, onClose, badge }: { open: boolean; actions: DriverActions; onClose: () => void; badge: OwnBadge }) {
  const t = useT();
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const [done, setDone] = useState<TakersBadgeView | null>(null);
  const passShown = stickerScanned(pass);
  const close = () => {
    setPass('');
    setError(null);
    setDone(null);
    onClose();
  };
  const confirm = async () => {
    setBusy(true);
    setError(null);
    const r = await actions.readTakersBadge(pass.trim(), true);
    setBusy(false);
    if (!r) return;
    if (r.error) return setError(r.error);
    setDone(r.data as TakersBadgeView);
  };

  return (
    <Sheet open={open} onClose={close} title={t('driver.hov.title')}>
      {done?.office ? (
        <>
          {/* 2026-12-09 — the office moved the loads already: the read is the hand as they meet; nothing more to scan (F7). */}
          <Note tone="ok" icon="check" title={t('driver.hov.officeDoneTitle', { name: done.name })} detail={t('driver.hov.officeDoneDetail', { name: done.name })} />
          <Button chevron={false} onClick={close}>
            {t('driver.close')}
          </Button>
        </>
      ) : done ? (
        <>
          <Note tone="ok" icon="check" title={t('driver.hov.doneTitle', { name: done.name })} detail={t('driver.hov.doneDetail', { name: done.name })} />
          {badge ? <QrBlock value={qrPayload('badge', badge.qr)} size={188} caption={badge.pass} label={t('driver.home.badgeQrLabel', { id: badge.pass })} /> : <p class="hint">{t('driver.hov.noBadge')}</p>}
          <Button chevron={false} onClick={close}>
            {t('driver.close')}
          </Button>
        </>
      ) : (
        <>
          {error ? <ErrorNote error={error as never} showDetail /> : null}
          <p class="t-body">{t('driver.hov.lede')}</p>
          <ScanField id="hov-pass" expect="badge" label={t('driver.hov.passLabel')} value={passShown.code} onValue={(v) => setPass(stickerScanned(v).qr ?? v)} placeholder="AB12-123456" />
          {passShown.qr ? (
            <p class="hint">
              <Icon name="check" size={16} /> {t('common.sticker.scanned')}
            </p>
          ) : (
            <p class="hint">{t('driver.hov.passHint')}</p>
          )}
          {/* Who it is, as a counter is shown it: the face to compare before anything is handed. */}
          <BadgeHolder shown={pass} read={(shown) => actions.readTakersBadge(shown)} />
          <Button chevron={false} busy={busy} disabled={busy || !passWhole(pass)} onClick={() => void confirm()}>
            {t('driver.hov.confirm')}
          </Button>
          <Button variant="link" icon="close" onClick={close}>
            {t('driver.close')}
          </Button>
        </>
      )}
    </Sheet>
  );
}
