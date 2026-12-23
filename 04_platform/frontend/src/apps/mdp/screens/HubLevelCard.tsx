import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type components, type SbgClient, type SbgError } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { Button, Card, ErrorNote, Note, refusalSentence, Sheet } from '../../../shared/ui';
import { bagPlaces } from '../hubRules';
import { LevelGuideSheet } from './HubGuides';

type HubLevelView = components['schemas']['HubLevelView'];

const LEVEL_WORD = { thin: 'mdp.level.is.thin', standard: 'mdp.level.is.standard', sort_centre: 'mdp.level.is.sort_centre' } as const;

// How many of a vehicle's bag places a bag of this size takes: the app's one rule (hubRules.ts), held to the server's by its test.
export { bagPlaces };

/**
 * 2026-12-08 — ITS LEVEL (hub plan part 3, D1 as recommended): small hub, standard hub or sort centre, worked out from what the
 * hub says — parcels a day, doors — and the people working its floor; never chosen. Beside it, how big its bags are: a bigger
 * bag (a roll cage) holds more and takes the places of the standard bags it holds on a vehicle. Its people read it; its owner
 * says its doors and bag size, within what its country allows.
 */
export function HubLevelCard({ sbg, mdpId, staff }: { sbg: SbgClient | null; mdpId: string | undefined; staff: boolean }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<HubLevelView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [learning, setLearning] = useState(false);

  const load = useCallback(async () => {
    if (!api || !mdpId) return;
    const r = await api.level(mdpId);
    if (r.error) return setError(r.error);
    setError(null);
    setView(narrow<HubLevelView>(r.data));
  }, [api, mdpId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!view) return error ? <ErrorNote error={error} onRetry={() => void load()} /> : null;
  const facts = [
    view.sortPerDay != null ? t('mdp.level.perDay', { count: view.sortPerDay }) : t('mdp.level.perDayNone'),
    t('mdp.level.people', { count: view.people }),
    t('mdp.level.doors', { count: view.doors }),
  ].join(' · ');

  return (
    <>
      <Card title={t('mdp.level.title')} aside={<b>{t(LEVEL_WORD[view.level])}</b>}>
        {saved ? <Note tone="ok" icon="check" title={t('mdp.level.saved')} /> : null}
        <p class="t-body">{facts}</p>
        <p class="hint">{t('mdp.level.rule')}</p>
        {/* 2026-12-08 — how many people it may add at this level (hub plan part 7, D7). */}
        {view.peopleMost ? <p class="t-body">{t('mdp.level.peopleMost', { most: view.peopleMost })}</p> : null}
        <p class="t-body">{view.bagUnits > view.bagUnitsMin ? t('mdp.level.bagBig', { units: view.bagUnits, places: bagPlaces(view.bagUnits) }) : t('mdp.level.bagStandard', { units: view.bagUnitsMin })}</p>
        {/* 2026-12-08 — the checks its floor makes (hub plan part 4, D4 + D5): said in words, on or off, never by a colour. */}
        <p class="t-body">
          {t(view.checkIn ? 'mdp.level.checkInOn' : 'mdp.level.checkInOff')}
          {view.checkInRequired ? ` ${t('mdp.level.required')}` : ''}
        </p>
        <p class="t-body">
          {t(view.putToBag ? 'mdp.level.putOn' : 'mdp.level.putOff')}
          {view.putToBagRequired ? ` ${t('mdp.level.required')}` : ''}
        </p>
        {/* 2026-12-09 — the owner: in place of the explaining text, "learn more" beside the way to change them. */}
        {staff ? <p class="hint">{t('mdp.level.ownerSays')}</p> : null}
        <div class="btnrow">
          {!staff ? (
            <Button variant="outline" full={false} chevron={false} onClick={() => setOpen(true)}>
              {t('mdp.level.change')}
            </Button>
          ) : null}
          <Button variant="link" icon="help" full={false} chevron={false} onClick={() => setLearning(true)}>
            {t('mdp.levelGuide.learnMore')}
          </Button>
        </div>
      </Card>
      {learning ? (
        <LevelGuideSheet
          view={view}
          canChange={!staff && Boolean(api && mdpId)}
          onClose={() => setLearning(false)}
          onChangeNow={() => {
            setLearning(false);
            setOpen(true);
          }}
        />
      ) : null}
      {open && api && mdpId ? (
        <LevelSheet
          view={view}
          onClose={() => setOpen(false)}
          save={(doors, bagUnits, checks) => api.setLevel(mdpId, doors, bagUnits, checks)}
          onSaved={(next) => {
            setView(next);
            setOpen(false);
            setSaved(true);
          }}
        />
      ) : null}
    </>
  );
}

type SaveResult = ReturnType<ReturnType<typeof createMdpApi>['setLevel']>;

/**
 * Its owner says its doors and how many medium parcels its bags hold. Bags already open keep their size. 2026-12-08 — and,
 * below a sort centre, whether its floor checks each bag in and confirms each sort; at a sort centre both are required.
 */
function LevelSheet({ view, onClose, save, onSaved }: { view: HubLevelView; onClose: () => void; save: (doors: number, bagUnits: number, checks: { checkIn?: boolean; putToBag?: boolean }) => SaveResult; onSaved: (next: HubLevelView) => void }) {
  const t = useT();
  const [doors, setDoors] = useState(String(view.doors));
  const [units, setUnits] = useState(String(view.bagUnits));
  const [checkIn, setCheckIn] = useState(view.checkIn);
  const [putToBag, setPutToBag] = useState(view.putToBag);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const doorsN = Number(doors);
  const unitsN = Number(units);
  const fine = Number.isInteger(doorsN) && doorsN >= 1 && doorsN <= 50 && Number.isInteger(unitsN) && unitsN >= view.bagUnitsMin && unitsN <= view.bagUnitsMax;

  const send = async () => {
    setProblem(null);
    setBusy(true);
    // A check its level requires is not the owner's to say: sent only where it is.
    const r = await save(doorsN, unitsN, { ...(view.checkInRequired ? {} : { checkIn }), ...(view.putToBagRequired ? {} : { putToBag }) });
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    onSaved(narrow<HubLevelView>(r.data));
  };

  return (
    <Sheet open onClose={onClose} title={t('mdp.level.sheetTitle')}>
      <p class="t-body">{t('mdp.level.sheetBody')}</p>
      <div class="field">
        <label class="field__label" for="hub-doors">
          {t('mdp.level.doorsLabel')}
        </label>
        <input id="hub-doors" class="input" type="number" inputMode="numeric" min="1" max="50" step="1" value={doors} onInput={(e) => setDoors(e.currentTarget.value)} />
        <p class="hint">{t('mdp.level.doorsHint', { min: 1, max: 50 })}</p>
      </div>
      <div class="field">
        <label class="field__label" for="hub-bag-units">
          {t('mdp.level.bagLabel')}
        </label>
        <input id="hub-bag-units" class="input" type="number" inputMode="numeric" min={view.bagUnitsMin} max={view.bagUnitsMax} step="1" value={units} onInput={(e) => setUnits(e.currentTarget.value)} />
        <p class="hint">{t('mdp.level.bagHint', { min: view.bagUnitsMin, max: view.bagUnitsMax })}</p>
        {Number.isInteger(unitsN) && unitsN > view.bagUnitsMin ? <p class="hint">{t('mdp.level.bagPlaces', { places: bagPlaces(unitsN) })}</p> : null}
      </div>
      <label class="checkline">
        <input type="checkbox" checked={view.checkInRequired || checkIn} disabled={view.checkInRequired} onChange={(e) => setCheckIn(e.currentTarget.checked)} />
        <span>{t('mdp.level.checkInLabel')}</span>
      </label>
      <p class="hint">{view.checkInRequired ? t('mdp.level.requiredHint') : t('mdp.level.checkInHint')}</p>
      <label class="checkline">
        <input type="checkbox" checked={view.putToBagRequired || putToBag} disabled={view.putToBagRequired} onChange={(e) => setPutToBag(e.currentTarget.checked)} />
        <span>{t('mdp.level.putLabel')}</span>
      </label>
      <p class="hint">{view.putToBagRequired ? t('mdp.level.requiredHint') : t('mdp.level.putHint')}</p>
      {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
      <Button chevron={false} busy={busy} disabled={!fine} onClick={() => void send()}>
        {t('mdp.level.save')}
      </Button>
      <Button variant="link" icon="close" onClick={onClose}>
        {t('mdp.level.keep')}
      </Button>
    </Sheet>
  );
}
