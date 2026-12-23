import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type components, type SbgClient, type SbgError } from '../../../lib/sbg';
import { useT, type Translate } from '../../../shared/i18n';
import { signal } from '../../../shared/feedback';
import { Button, Card, ErrorNote, Listing, Note, refusalSentence, ScanField, Sheet } from '../../../shared/ui';

type HubCheckInView = components['schemas']['HubCheckInView'];
type HubCheckInsView = components['schemas']['HubCheckInsView'];
type HubCheckInScanView = components['schemas']['HubCheckInScanView'];
type MdpApi = ReturnType<typeof createMdpApi>;

const FOUND_WORD = { listed: 'mdp.checkIn.listed', again: 'mdp.checkIn.again', extra: 'mdp.checkIn.extra' } as const;

/** What a closed check-in found, in words: every parcel there, or what was not found and what was not on its list. */
export function checkInFound(c: Pick<HubCheckInView, 'short' | 'extra' | 'complete'>, t: Translate): string[] {
  const short = c.short ?? [];
  if (!short.length && !c.extra.length) return [t('mdp.checkIn.closedAll')];
  return [...(short.length ? [t('mdp.checkIn.closedShort', { list: short.join(', ') })] : []), ...(c.extra.length ? [t('mdp.checkIn.closedExtra', { list: c.extra.join(', ') })] : [])];
}

/**
 * 2026-12-08 — BAGS BEING CHECKED IN (hub plan part 4, D4 as recommended: "required at a sort centre, optional below"). A bag
 * received at a hub that checks bags in is listed here with how many of its parcels are out; each parcel is scanned as it is
 * taken out, and a sort counts too. Closed with parcels not found: recorded as not in that bag, and whoever closed the bag is
 * told — reported, never judged (L82). The day's closed check-ins below, with what each found.
 */
export function CheckInCard({ sbg, mdpId, refreshKey }: { sbg: SbgClient | null; mdpId: string | undefined; refreshKey?: number }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<HubCheckInsView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [open, setOpen] = useState<HubCheckInView | null>(null);
  const [done, setDone] = useState<HubCheckInView | null>(null);

  const load = useCallback(async () => {
    if (!api || !mdpId) return;
    const r = await api.checkIns(mdpId);
    if (r.error) return setError(r.error);
    setError(null);
    setView(narrow<HubCheckInsView>(r.data));
  }, [api, mdpId]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  if (!view) return error ? <ErrorNote error={error} onRetry={() => void load()} /> : null;
  if (!view.open.length && !view.closed.length) return null;
  const short = done?.short?.length ?? 0;

  return (
    <>
      {done ? <Note tone={short ? 'warn' : 'ok'} icon={short ? 'warning' : 'check'} title={t('mdp.checkIn.closedToast', { code: done.code })} detail={short ? t('mdp.checkIn.closedToastShort', { count: short }) : checkInFound(done, t).join(' ')} /> : null}
      {view.open.length ? (
        <Card title={t('mdp.checkIn.title')}>
          <p class="hint">{t('mdp.checkIn.lede')}</p>
          <Listing rows={view.open} words={(c) => [c.code, c.fromPlace ?? '', ...c.listed]}>
            {(shown) => (
              <ul class="moves">
                {shown.map((c) => (
                  <li key={c.checkInId} class="moves__row">
                    <span class="moves__body">
                      <span class="moves__what mono">{c.code}</span>
                      <span class="hint">{t('mdp.checkIn.out', { out: c.scanned.length, listed: c.listed.length })}</span>
                      {c.fromPlace ? <span class="hint">{t('mdp.checkIn.from', { place: c.fromPlace })}</span> : null}
                      {c.extra.length ? <span class="hint">{t('mdp.checkIn.extraCount', { count: c.extra.length })}</span> : null}
                    </span>
                    <Button variant="outline" full={false} chevron={false} onClick={() => setOpen(c)}>
                      {t('mdp.checkIn.open', { code: c.code })}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Listing>
        </Card>
      ) : null}
      {view.closed.length ? (
        <Card title={t('mdp.checkIn.closedTitle')} tone="soft">
          <Listing rows={view.closed} words={(c) => [c.code, ...(c.short ?? []), ...c.extra]}>
            {(shown) => (
              <ul class="hint" style="padding-inline-start:18px;margin:0">
                {shown.map((c) => (
                  <li key={c.checkInId}>
                    <b class="mono">{c.code}</b> — {checkInFound(c, t).join(' ')}
                  </li>
                ))}
              </ul>
            )}
          </Listing>
        </Card>
      ) : null}
      {open && api && mdpId ? (
        <CheckInSheet
          api={api}
          mdpId={mdpId}
          checkIn={open}
          onClose={() => {
            setOpen(null);
            void load();
          }}
          onClosed={(c) => {
            setOpen(null);
            setDone(c);
            void load();
          }}
        />
      ) : null}
    </>
  );
}

/** One bag being checked in: each parcel scanned as it comes out, what is still to come out, and closing it. */
function CheckInSheet({ api, mdpId, checkIn, onClose, onClosed }: { api: MdpApi; mdpId: string; checkIn: HubCheckInView; onClose: () => void; onClosed: (c: HubCheckInView) => void }) {
  const t = useT();
  const [current, setCurrent] = useState(checkIn);
  const [value, setValue] = useState('');
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const left = current.listed.filter((p) => !current.scanned.includes(p));

  const scan = async (raw: string) => {
    const id = raw.trim().toUpperCase();
    if (!id) return;
    setValue('');
    setProblem(null);
    const r = await api.checkInScan(mdpId, current.code, id);
    if (r.error) {
      signal('error');
      return setProblem(refusalSentence(r.error));
    }
    const v = narrow<HubCheckInScanView>(r.data);
    // Not on its list: a sound that makes the person look; counted or counted before, the usual one.
    signal(v.found === 'extra' ? 'error' : 'ok');
    setSaid(t(FOUND_WORD[v.found], { id }));
    setCurrent(v.checkIn);
    // Every parcel on its list out, nothing else in it: closed by itself.
    if (v.checkIn.checkedAt) onClosed(v.checkIn);
  };

  const close = async () => {
    setProblem(null);
    setBusy(true);
    const r = await api.checkInClose(mdpId, current.code);
    setBusy(false);
    if (r.error) {
      signal('error');
      return setProblem(refusalSentence(r.error));
    }
    signal('ok');
    onClosed(narrow<HubCheckInView>(r.data));
  };

  return (
    <Sheet open onClose={onClose} title={t('mdp.checkIn.sheetTitle', { code: current.code })}>
      <p class="t-body">{t('mdp.checkIn.out', { out: current.scanned.length, listed: current.listed.length })}</p>
      {current.fromPlace ? <p class="hint">{t('mdp.checkIn.from', { place: current.fromPlace })}</p> : null}
      <ScanField
        id="check-in-scan"
        label={t('mdp.checkIn.scanLabel', { code: current.code })}
        value={value}
        onValue={setValue}
        expect="parcel"
        upper
        enterKeyHint="go"
        onScan={(v) => void scan(v)}
        onEnter={(v) => void scan(v)}
        continuous
        {...(said ? { scanSaid: said } : {})}
      />
      {said ? (
        <p class="hint" aria-live="polite">
          {said}
        </p>
      ) : null}
      {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
      {current.extra.length ? <p class="hint">{t('mdp.checkIn.extraCount', { count: current.extra.length })}</p> : null}
      {left.length ? (
        <>
          <p class="t-body">{t('mdp.checkIn.left', { count: left.length })}</p>
          <Listing rows={left} words={(id) => [id]} pageSize={12}>
            {(shown) => (
              <div class="chips">
                {shown.map((id) => (
                  <span key={id} class="chip">
                    <span class="mono">{id}</span>
                  </span>
                ))}
              </div>
            )}
          </Listing>
        </>
      ) : null}
      <p class="hint">{t('mdp.checkIn.closeWarn')}</p>
      <Button variant="outline" chevron={false} busy={busy} onClick={() => void close()}>
        {left.length ? t('mdp.checkIn.closeShort', { count: left.length }) : t('mdp.checkIn.closeNone')}
      </Button>
      <Button variant="link" icon="clock" onClick={onClose}>
        {t('mdp.checkIn.later')}
      </Button>
    </Sheet>
  );
}
