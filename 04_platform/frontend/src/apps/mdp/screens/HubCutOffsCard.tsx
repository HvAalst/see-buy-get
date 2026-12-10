import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type SbgClient, type SbgError } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { dayName, HUB_WEEK } from '../../../shared/hubReach';
import { Button, Card, ErrorNote, Icon, Note, refusalSentence, Sheet } from '../../../shared/ui';
import { CutOffsGuideSheet } from './SettingsGuides';
import { cutOffBody, cutOffDaysLine, stopName, cutOffForm, cutOffFormOk, nextCutOffLine, type CutOffForm, type HubCutOffStop, type HubCutOffsView } from '../outOnTime';

/**
 * 2026-12-08 — CUT-OFF TIMES (hub plan part 5; the owner, D9: "a"): for each next stop, the time on each weekday by which its bags
 * leave, on the hub's own clock. Half an hour before, the hub is told to close them; at it they go to drivers, full or not.
 * Required at a sort centre; below, its owner's choice. Its people read them; its owner sets them.
 */
export function HubCutOffsCard({ sbg, mdpId, staff }: { sbg: SbgClient | null; mdpId: string | undefined; staff: boolean }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<HubCutOffsView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [editing, setEditing] = useState<HubCutOffStop | null>(null);
  const [saved, setSaved] = useState(false);
  const [learning, setLearning] = useState(false);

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

  if (!view) return error ? <ErrorNote error={error} onRetry={() => void load()} /> : null;

  return (
    <>
      <Card title={t('mdp.cutOffs.title')}>
        {view.zoneName ? <p class="hint">{t('mdp.cutOffs.clock', { zone: view.zoneName })}</p> : <p class="hint">{t('mdp.cutOffs.noClock')}</p>}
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
          <Button variant="link" full={false} chevron={false} onClick={() => setLearning(true)}>
            {t('mdp.cutOffsGuide.learnMore')}
          </Button>
        </div>
      </Card>
      {learning ? (
        <CutOffsGuideSheet
          canSet={!staff && Boolean(view.zone) && view.stops.length > 0 && Boolean(api && mdpId)}
          note={t(staff ? 'mdp.cutOffs.ownerSets' : !view.zone ? 'mdp.cutOffs.noClock' : 'mdp.cutOffs.none')}
          {...(view.zoneName ? { zoneName: view.zoneName } : {})}
          required={Boolean(view.required)}
          onClose={() => setLearning(false)}
          onSetNow={() => {
            setLearning(false);
            setEditing(view.stops.find((s) => !Object.keys(s.days).length) ?? view.stops[0] ?? null);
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
              {dayName(d, 'long')}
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
        <Button variant="link" disabled={busy} onClick={() => void send(cutOffForm(undefined))}>
          {t('mdp.cutOffs.remove')}
        </Button>
      ) : null}
      <Button variant="link" onClick={onClose}>
        {t('mdp.cutOffs.keep')}
      </Button>
    </Sheet>
  );
}
