import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type SbgClient, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT } from '../../../shared/i18n';
import { Button, Card, ErrorNote, Icon, Note, refusalSentence, Sheet } from '../../../shared/ui';
import { BAY_NAME_MOST, bayCardsPage, bayLine, type HubBayView, type HubBaysView } from '../bays';
import { BaysGuideSheet } from './SettingsGuides';

/**
 * 2026-12-08 — ITS BAYS (hub plan part 1): each next stop it sends bags to, and the place on its floor where those bags stand,
 * by the name its owner gives it ("Bay 4", "Door 2") — said in the sort answer, and printed on a card to hang there. Numbers
 * and words, never a colour. Its people read them; its owner names them.
 */
export function HubBaysCard({ sbg, mdpId, hubName, staff, onPrint }: { sbg: SbgClient | null; mdpId: string | undefined; hubName: string; staff: boolean; onPrint: (title: string, html: string) => void }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<HubBaysView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [editing, setEditing] = useState<HubBayView | null>(null);
  const [saved, setSaved] = useState(false);
  const [learning, setLearning] = useState(false);

  const load = useCallback(async () => {
    if (!api || !mdpId) return;
    const r = await api.bays(mdpId);
    if (r.error) return setError(r.error);
    setError(null);
    setView(narrow<HubBaysView>(r.data));
  }, [api, mdpId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!view) return error ? <ErrorNote error={error} onRetry={() => void load()} /> : null;
  const page = bayCardsPage(view.stops, hubName, t, readerLocale() ?? 'en');

  return (
    <>
      <Card title={t('mdp.bays.title')}>
        {saved ? <Note tone="ok" icon="check" title={t('mdp.bays.saved')} /> : null}
        {view.stops.length ? (
          <div class="rows" role="list">
            {view.stops.map((s) => (staff ? <BayRow key={s.nextStopId} stop={s} /> : <BayRow key={s.nextStopId} stop={s} onOpen={() => setEditing(s)} />))}
          </div>
        ) : (
          <p class="t-body">{t('mdp.bays.none')}</p>
        )}
        {staff ? <p class="hint">{t('mdp.bays.ownerNames')}</p> : null}
        {/* 2026-12-10 — the owner: in place of the explaining text, "learn more" beside the card's own action. */}
        <div class="btnrow">
          {page ? (
            <Button variant="outline" full={false} chevron={false} onClick={() => onPrint(t('mdp.bays.cardsTitle', { hub: hubName }), page)}>
              {t('mdp.bays.print')}
            </Button>
          ) : null}
          <Button variant="link" icon="help" full={false} chevron={false} onClick={() => setLearning(true)}>
            {t('mdp.baysGuide.learnMore')}
          </Button>
        </div>
      </Card>
      {learning ? (
        <BaysGuideSheet
          canName={!staff && view.stops.length > 0 && Boolean(api && mdpId)}
          note={t(staff ? 'mdp.bays.ownerNames' : 'mdp.bays.none')}
          onClose={() => setLearning(false)}
          onNameNow={() => {
            setLearning(false);
            setEditing(view.stops.find((s) => !s.bay) ?? view.stops[0] ?? null);
          }}
        />
      ) : null}
      {editing && api && mdpId ? (
        <BaySheet
          stop={editing}
          onClose={() => setEditing(null)}
          save={(name) => api.setBay(mdpId, editing.nextStopId, name)}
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

/** One next stop: its name, its bags here, its bay. Its owner opens it to name the bay; its people only read it. */
function BayRow({ stop, onOpen }: { stop: HubBayView; onOpen?: () => void }) {
  const t = useT();
  const body = (
    <>
      <span class="row__ic">
        <Icon name={stop.kind === 'mdp' ? 'truck' : 'home'} size={24} />
      </span>
      <span class="row__body">
        <span class="row__t">{stop.label}</span>
        <span class="row__s">{bayLine(stop, t)}</span>
      </span>
    </>
  );
  // A list's item holds the button, so the button stays a button to a screen reader.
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

type SaveResult = ReturnType<ReturnType<typeof createMdpApi>['setBay']>;

/** Its owner names the bay for one next stop — or takes the name away. */
function BaySheet({ stop, onClose, save, onSaved }: { stop: HubBayView; onClose: () => void; save: (name: string) => SaveResult; onSaved: (next: HubBaysView) => void }) {
  const t = useT();
  const [name, setName] = useState(stop.bay ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const send = async (value: string) => {
    setProblem(null);
    setBusy(true);
    const r = await save(value);
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    onSaved(narrow<HubBaysView>(r.data));
  };

  return (
    <Sheet open onClose={onClose} title={t('mdp.bays.sheetTitle', { stop: stop.label })}>
      <p class="t-body">{t('mdp.bays.sheetBody')}</p>
      <div class="field">
        <label class="field__label" for="bay-name">
          {t('mdp.bays.nameLabel')}
        </label>
        <input id="bay-name" class="input" maxLength={BAY_NAME_MOST} autoComplete="off" value={name} onInput={(e) => setName(e.currentTarget.value)} />
        <p class="hint">{t('mdp.bays.nameHint', { most: BAY_NAME_MOST })}</p>
      </div>
      {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
      <Button chevron={false} busy={busy} disabled={!name.trim()} onClick={() => void send(name)}>
        {t('mdp.bays.save')}
      </Button>
      {stop.bay ? (
        <Button variant="link" icon="trash" disabled={busy} onClick={() => void send('')}>
          {t('mdp.bays.remove')}
        </Button>
      ) : null}
      <Button variant="link" icon="close" onClick={onClose}>
        {t('mdp.bays.keep')}
      </Button>
    </Sheet>
  );
}
