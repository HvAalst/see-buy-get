import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type SbgClient, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT } from '../../../shared/i18n';
import { HUB_WEEK } from '../../../shared/hubReach';
import { weekDayName } from '../../../shared/shopWeek';
import { Button, Card, ErrorNote, Icon, Note, refusalSentence, Sheet } from '../../../shared/ui';
import { CutOffsGuideSheet } from './SettingsGuides';
import { clockName, clockPlace, cutOffBody, cutOffDaysLine, stopName, cutOffForm, cutOffFormOk, nextCutOffLine, type CutOffForm, type HubClockChoice, type HubCutOffStop, type HubCutOffsView } from '../outOnTime';

/**
 * 2026-12-08 — CUT-OFF TIMES (hub plan part 5; the owner, D9: "a"): for each next stop, the time on each weekday by which its bags
 * leave, on the hub's own clock. Half an hour before, the hub is told to close them; at it they go to drivers, full or not.
 * Required at a sort centre; below, its owner's choice. Its people read them; its owner sets them.
 * 2026-12-10 — where the hub's country keeps several clocks, its owner chooses the hub's (the coordinator: as a device asks its time
 * zone; a company keeps its own record): one tap from the card, and from the last step of its "Learn more" while none is known.
 * `owner` the hub's own sign-in; `staff` its people who do not run the floor. `clockAsk` the notice that the clock its owner chose
 * is no longer its country's (`?go=clock`): once the card has read, the choice opens for its owner, then the ask is let go.
 */
export function HubCutOffsCard({ sbg, mdpId, staff, owner = false, clockAsk = null, onClockShown }: { sbg: SbgClient | null; mdpId: string | undefined; staff: boolean; owner?: boolean; clockAsk?: number | null; onClockShown?: () => void }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<HubCutOffsView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [editing, setEditing] = useState<HubCutOffStop | null>(null);
  const [saved, setSaved] = useState(false);
  const [learning, setLearning] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [clockSaved, setClockSaved] = useState(false);

  const load = useCallback(async () => {
    if (!api || !mdpId) return;
    const r = await api.cutOffs(mdpId);
    if (r.error) return setError(r.error);
    setError(null);
    setView(narrow<HubCutOffsView>(r.data));
  }, [api, mdpId]);

  useEffect(() => {
    void load();
  }, [load]);

  // 2026-12-10 — the notice "Choose your hub's clock again": one tap opens the choice, for its owner only, once the card has read.
  useEffect(() => {
    if (clockAsk == null || !view) return;
    if (owner && (view.clocks ?? []).length > 0 && api && mdpId) {
      setLearning(false);
      setChoosing(true);
    }
    onClockShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clockAsk, view]);

  if (!view) return error ? <ErrorNote error={error} onRetry={() => void load()} /> : null;
  // 2026-12-10 — the clocks of the hub's country, where it keeps several: its owner chooses one; everyone else is told who does.
  const clocks = view.clocks ?? [];
  const mayChoose = owner && clocks.length > 0 && Boolean(api && mdpId);
  const openChoice = () => {
    setLearning(false);
    setChoosing(true);
  };

  return (
    <>
      <Card title={t('mdp.cutOffs.title')}>
        {view.zoneName ? <p class="hint">{t('mdp.cutOffs.clock', { zone: view.zoneName })}</p> : <p class="hint">{t('mdp.cutOffs.noClock')}</p>}
        {view.zoneName && view.clockFrom === 'owner' ? <p class="hint">{t('mdp.cutOffs.clockFrom.owner')}</p> : null}
        {view.zoneName && view.clockFrom === 'pin' ? <p class="hint">{t('mdp.cutOffs.clockFrom.pin')}</p> : null}
        {clockSaved ? <Note tone="ok" icon="check" title={t('mdp.hubClock.saved')} /> : null}
        {mayChoose && !view.zone ? (
          <div class="btnrow">
            <Button variant="outline" full={false} chevron={false} onClick={openChoice}>
              {t('mdp.cutOffs.chooseClock')}
            </Button>
          </div>
        ) : null}
        {!owner && !view.zone && clocks.length ? <p class="hint">{t('mdp.cutOffs.clockOwnerChooses')}</p> : null}
        {view.missing ? <Note tone="warn" icon="clock" title={t('mdp.cutOffs.missingTitle')} detail={t(staff ? 'mdp.cutOffs.missingStaff' : 'mdp.cutOffs.missingBody')} /> : null}
        {saved ? <Note tone="ok" icon="check" title={t('mdp.cutOffs.saved')} /> : null}
        {view.stops.length ? (
          <div class="rows" role="list">
            {view.stops.map((s) => (staff || !view.zone ? <CutOffRow key={s.nextStopId} stop={s} /> : <CutOffRow key={s.nextStopId} stop={s} onOpen={() => setEditing(s)} />))}
          </div>
        ) : (
          <p class="t-body">{t('mdp.cutOffs.none')}</p>
        )}
        {staff ? <p class="hint">{t('mdp.cutOffs.ownerSets')}</p> : null}
        {/* 2026-12-10 — the owner: in place of the explaining text, "learn more"; its last step opens a stop's week. */}
        <div class="btnrow">
          {mayChoose && view.zone ? (
            <Button variant="link" icon="clock" full={false} chevron={false} onClick={openChoice}>
              {t('mdp.cutOffs.changeClock')}
            </Button>
          ) : null}
          <Button variant="link" icon="help" full={false} chevron={false} onClick={() => setLearning(true)}>
            {t('mdp.cutOffsGuide.learnMore')}
          </Button>
        </div>
      </Card>
      {learning ? (
        <CutOffsGuideSheet
          canSet={!staff && Boolean(view.zone) && view.stops.length > 0 && Boolean(api && mdpId)}
          note={t(staff ? 'mdp.cutOffs.ownerSets' : !view.zone ? (clocks.length ? 'mdp.cutOffs.clockOwnerChooses' : 'mdp.cutOffs.noClock') : 'mdp.cutOffs.none')}
          {...(mayChoose && !view.zone ? { chooseClock: openChoice } : {})}
          {...(view.zoneName ? { zoneName: view.zoneName } : {})}
          required={Boolean(view.required)}
          onClose={() => setLearning(false)}
          onSetNow={() => {
            setLearning(false);
            setEditing(view.stops.find((s) => !Object.keys(s.days).length) ?? view.stops[0] ?? null);
          }}
        />
      ) : null}
      {choosing && api && mdpId ? (
        <ClockSheet
          clocks={clocks}
          {...(view.clockFrom === 'owner' && view.zone ? { current: view.zone } : {})}
          save={(zone) => api.setHubClock(mdpId, zone)}
          onClose={() => setChoosing(false)}
          onSaved={(next) => {
            setView(next);
            setChoosing(false);
            setClockSaved(true);
          }}
        />
      ) : null}
      {editing && api && mdpId ? (
        <CutOffSheet
          stop={editing}
          save={(form) => api.setCutOffs(mdpId, editing.nextStopId, cutOffBody(form))}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            setView(next);
            setEditing(null);
            setSaved(true);
          }}
        />
      ) : null}
    </>
  );
}

/** One next stop: its name, its cut-offs, the next one, its bags filling here. Its owner opens it to set the week. */
function CutOffRow({ stop, onOpen }: { stop: HubCutOffStop; onOpen?: () => void }) {
  const t = useT();
  const next = nextCutOffLine(stop, t);
  const body = (
    <>
      <span class="row__ic">
        <Icon name="clock" size={24} />
      </span>
      <span class="row__body">
        <span class="row__t">{stopName(stop)}</span>
        <span class="row__s">{cutOffDaysLine(stop, t)}</span>
        {next ? <span class="row__s">{next}</span> : null}
        <span class="row__s">{t('mdp.cutOffs.filling', { bags: stop.bags, parcels: stop.parcels })}</span>
      </span>
    </>
  );
  return onOpen ? (
    <div role="listitem">
      <button type="button" class="row" onClick={onOpen}>
        {body}
        <span class="row__end">
          <Icon name="chevronRight" size={22} />
        </span>
      </button>
    </div>
  ) : (
    <div class="row row--static" role="listitem">
      {body}
    </div>
  );
}

type ClockResult = ReturnType<ReturnType<typeof createMdpApi>['setHubClock']>;

/**
 * 2026-12-10 — THE HUB'S CLOCK, CHOSEN BY ITS OWNER from its country's, as a device lists time zones: each by its place, its name in
 * the reader's language and the time there now. One tap keeps it; the one chosen is marked in words, never by a colour alone.
 */
function ClockSheet({ clocks, current, save, onClose, onSaved }: { clocks: HubClockChoice[]; current?: string; save: (zone: string) => ClockResult; onClose: () => void; onSaved: (next: HubCutOffsView) => void }) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const locale = readerLocale();

  const send = async (zone: string) => {
    setProblem(null);
    setBusy(zone);
    const r = await save(zone);
    setBusy(null);
    if (r.error) return setProblem(refusalSentence(r.error));
    onSaved(narrow<HubCutOffsView>(r.data));
  };

  return (
    <Sheet open onClose={onClose} title={t('mdp.hubClock.title')}>
      <p class="t-body">{t('mdp.hubClock.body')}</p>
      {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
      <div class="rows" role="list" aria-label={t('mdp.hubClock.listLabel')}>
        {clocks.map((c) => (
          <div role="listitem" key={c.zone}>
            <button type="button" class="row" aria-current={c.zone === current ? 'true' : undefined} disabled={busy !== null} onClick={() => void send(c.zone)}>
              <span class="row__ic">
                <Icon name={c.zone === current ? 'check' : 'clock'} size={24} />
              </span>
              <span class="row__body">
                <span class="row__t">{c.zone === current ? `✓ ${clockPlace(c.zone)}` : clockPlace(c.zone)}</span>
                <span class="row__s">{t('mdp.hubClock.option', { name: clockName(c.zone, locale), now: c.now })}</span>
              </span>
            </button>
          </div>
        ))}
      </div>
      <Button variant="link" icon="close" disabled={busy !== null} onClick={onClose}>
        {t('mdp.cutOffs.keep')}
      </Button>
    </Sheet>
  );
}

type SaveResult = ReturnType<ReturnType<typeof createMdpApi>['setCutOffs']>;

/** Its owner sets one stop's week: a time on each day its bags leave by, a day left empty has none. Sunday first. */
function CutOffSheet({ stop, save, onClose, onSaved }: { stop: HubCutOffStop; save: (form: CutOffForm) => SaveResult; onClose: () => void; onSaved: (next: HubCutOffsView) => void }) {
  const t = useT();
  const [form, setForm] = useState<CutOffForm>(() => cutOffForm(stop.days));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const any = HUB_WEEK.some((d) => form[d].trim());

  const send = async (next: CutOffForm) => {
    setProblem(null);
    setBusy(true);
    const r = await save(next);
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    onSaved(narrow<HubCutOffsView>(r.data));
  };

  return (
    <Sheet open onClose={onClose} title={t('mdp.cutOffs.sheetTitle', { stop: stop.label })}>
      <p class="t-body">{t('mdp.cutOffs.sheetBody')}</p>
      <div class="days">
        {HUB_WEEK.map((d) => (
          <div class="dayrow" key={d}>
            <label class="dayrow__day" for={`cut-off-${d}`}>
              {weekDayName(d, readerLocale())}
            </label>
            <input id={`cut-off-${d}`} class="input" type="time" value={form[d]} onChange={(e) => setForm({ ...form, [d]: e.currentTarget.value })} />
          </div>
        ))}
      </div>
      <p class="hint">{t('mdp.cutOffs.sheetHint')}</p>
      {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
      <Button chevron={false} busy={busy} disabled={!cutOffFormOk(form)} onClick={() => void send(form)}>
        {t('mdp.cutOffs.save')}
      </Button>
      {any ? (
        <Button variant="link" icon="trash" disabled={busy} onClick={() => void send(cutOffForm(undefined))}>
          {t('mdp.cutOffs.remove')}
        </Button>
      ) : null}
      <Button variant="link" icon="close" onClick={onClose}>
        {t('mdp.cutOffs.keep')}
      </Button>
    </Sheet>
  );
}
