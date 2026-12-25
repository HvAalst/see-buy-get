import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Icon, Listing, refusalSentence } from '../../../shared/ui';
import { useT, readerLocale } from '../../../shared/i18n';
import { UPLOAD_LIMITS, limitWords, sizeWords, uploadHint } from '../../../shared/upload';
import { ConsolePick } from '../ConsolePick';
import { ConsoleFold } from '../ConsoleFold';
import { Queue } from '../Queue';
import { MAP_FILL } from '../../../shared/palette';
import { holds } from '../staffRoles';
import type { TowerActions, TowerState } from '../useTowerApp';
import { ZoneAreaMap } from './ZoneAreaMap';
import { MapKey } from './MapKey';
import type { MapLine, MapPin } from './ZoneAreaMapLeaflet';
import type { components, SbgError } from '../../../lib/sbg';
import {
  EMPTY_AREA_FORM,
  areaFormProblem,
  groupColour,
  groupName,
  groupsProblem,
  publishFrom,
  toggleFlag,
  workingMap,
  ZONE_FLAGS,
  zonesHint,
  type AreaForm,
  type Catchments,
  type ZoneFlag,
  type ZoneAreaShape,
  type ZoneRow,
  type ZoneSetup,
  type ZoneShapes,
} from '../zones';
import { stamp } from '../stamp';

type Write = () => Promise<{ error?: SbgError | null } | { error?: unknown; data?: unknown }>;

/**
 * A COUNTRY'S ZONES (2026-11-08 — zone pricing, step 1; the owner: "every country ... determine zones for the entire
 * country"). Its company brings in the country's official areas once, groups them into zones in a draft, gives each zone
 * one of its price groups, and publishes the draft from a date. Shops and hubs are never placed by hand: each takes the
 * zone its pin lies in. Nothing is priced by zone yet — the price card (step 2) names the map it was made with.
 *
 * Its own reads, as the company record's: the map's shapes are large and change only when areas move between zones, so a
 * rename or a new group re-reads the zones and not the shapes.
 */
export function ZonesScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  // 2026-11-24 — a partner running a country keeps its zones too (route plan part 9): Bulgaria's map, for the road route's ends.
  const sisters = (state.entities ?? []).filter((e) => e.kind === 'sister' || e.kind === 'partner');
  const own = state.who?.entityId && sisters.some((s) => s.entityId === state.who?.entityId) ? state.who.entityId : undefined;
  const [entityId, setEntityId] = useState<string | null>(own ?? sisters[0]?.entityId ?? null);
  useEffect(() => {
    if (!entityId && (own ?? sisters[0]?.entityId)) setEntityId(own ?? sisters[0].entityId);
  }, [own, sisters.length]);
  // A company keeps its own zones; among staff, administration does.
  const writer = state.who?.mode === 'company' || holds(state.who?.roles, 'admin');

  const [setup, setSetup] = useState<ZoneSetup | null>(null);
  const [shapes, setShapes] = useState<ZoneShapes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [chosenAreas, setChosenAreas] = useState<Set<string>>(new Set());
  const [chosenZones, setChosenZones] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState<string | undefined>();

  const loadShapes = useCallback(async (s: ZoneSetup | null) => {
    if (!client || !entityId || !(s?.draft || s?.inForce)) {
      setShapes(null);
      return;
    }
    const r = await client.api.zoneShapes(entityId);
    if (!r.error) setShapes(r.data as unknown as ZoneShapes);
  }, [client, entityId]);

  const load = useCallback(async (withShapes: boolean) => {
    if (!client || !entityId) return;
    const r = await client.api.zones(entityId);
    if (r.error) {
      setError(refusalSentence(r.error));
      return;
    }
    const s = r.data as unknown as ZoneSetup;
    setSetup(s);
    if (withShapes) await loadShapes(s);
  }, [client, entityId, loadShapes]);

  useEffect(() => {
    setSetup(null);
    setShapes(null);
    setError(null);
    setDone(null);
    setChosenAreas(new Set());
    setChosenZones(new Set());
    setFocus(undefined);
    void load(true);
  }, [load]);

  /** Every change: one busy flag, the refusal as the server said it, then the zones read again (and the shapes, when areas moved). */
  const run = async (key: string, write: Write, message: string, opts: { shapes?: boolean } = {}) => {
    setBusy(key);
    setError(null);
    setDone(null);
    const r = (await write()) as { error?: SbgError | null };
    setBusy(null);
    if (r.error) {
      setError(refusalSentence(r.error));
      return false;
    }
    setDone(message);
    setChosenAreas(new Set());
    setChosenZones(new Set());
    await load(Boolean(opts.shapes));
    return true;
  };

  const map = workingMap(setup);
  const editable = writer && Boolean(setup?.draft);
  const groups = setup?.groups ?? [];
  const zoneByCode = useMemo(() => new Map((map?.zones ?? []).map((z) => [z.code, z])), [map]);
  const fillOf = useCallback((a: ZoneAreaShape) => groupColour(groups, zoneByCode.get(a.zone)?.group ?? ''), [groups, zoneByCode]);
  const labelOf = useCallback(
    (a: ZoneAreaShape) => {
      const z = zoneByCode.get(a.zone);
      return t('tower.zones.map.area', { area: a.name, zone: z?.name ?? a.zone, group: z ? groupName(groups, z.group) : '' });
    },
    [zoneByCode, groups, t],
  );
  const toggleArea = (id: string) =>
    setChosenAreas((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.zones.title')}</h1>
        <p class="cons__lede">{t('tower.zones.lede')}</p>
      </header>

      {sisters.length > 1 ? (
        <section class="cons__panel">
          <div class="twr-corridorform">
            <ConsolePick label={t('tower.zones.choose')} value={entityId ?? ''} onChange={(v) => setEntityId(v || null)} options={sisters.map((c) => ({ value: c.entityId, label: c.name, tag: c.jurisdiction }))} />
          </div>
        </section>
      ) : null}

      {done ? (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {done}
        </p>
      ) : null}
      {error ? (
        <p class="cerr">
          <Abbreviated text={error} />
        </p>
      ) : null}

      {!entityId ? null : !setup ? (
        <p class="cons__empty">{t('tower.zones.loading')}</p>
      ) : (
        <>
          <GroupsFold setup={setup} writer={writer} busy={busy === 'groups'} onSave={(rows) => client && run('groups', () => client.api.setZoneGroups(entityId, rows), t('tower.zones.groups.saved'))} />

          <ConsoleFold title={t('tower.zones.map.title')} hint={zonesHint(setup, t)} defaultOpen>
            <div class="twr-zonestatus">
              {setup.inForce?.effectiveFrom ? <p>{t('tower.zones.status.inForce', { version: setup.inForce.version, date: stamp(setup.inForce.effectiveFrom) })}</p> : null}
              {setup.scheduled.map((m) => (
                <p key={m.version}>{t('tower.zones.status.scheduled', { version: m.version, date: stamp(m.effectiveFrom ?? '') })}</p>
              ))}
              {setup.draft ? <p>{t('tower.zones.status.draft', { version: setup.draft.version, who: setup.draft.createdBy })}</p> : null}
              {!setup.draft && !setup.inForce && !setup.scheduled.length ? <p>{t('tower.zones.status.none')}</p> : null}
            </div>

            {writer ? (
              <div class="twr-panelend twr-zoneacts">
                {!setup.draft && (setup.inForce || setup.scheduled.length) ? (
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => client && run('start', () => client.api.startZoneDraft(entityId), t('tower.zones.draft.started'), { shapes: true })}>
                    {t('tower.zones.draft.start')}
                  </button>
                ) : null}
                {setup.draft ? <PublishForm busy={busy === 'publish'} onPublish={(from) => client && run('publish', () => client.api.publishZones(entityId, from), t('tower.zones.draft.published', { version: setup.draft!.version }), { shapes: true })} /> : null}
                {setup.draft ? (
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy !== null} onClick={() => client && run('discard', () => client.api.discardZoneDraft(entityId), t('tower.zones.draft.discarded'), { shapes: true })}>
                    {t('tower.zones.draft.discard')}
                  </button>
                ) : null}
              </div>
            ) : null}

            {map && shapes ? (
              <div class="twr-zonemap">
                <ZoneAreaMap areas={shapes.areas} setId={shapes.setId} fillOf={fillOf} labelOf={labelOf} chosen={chosenAreas} focusZone={focus} onPick={editable ? toggleArea : undefined} />
                <p class="chint">
                  {t('tower.zones.map.legend')}{' '}
                  {groups.map((g) => (
                    <span key={g.key} class="twr-zonekey">
                      <span class="twr-zonekey__swatch" aria-hidden="true">
                        <i style={{ background: groupColour(groups, g.key), opacity: MAP_FILL.rest }} />
                      </span>
                      {g.name}
                    </span>
                  ))}
                </p>
                <p class="chint">{t('tower.zones.map.credit', { credit: map.areas.attribution, licence: map.areas.licence })}</p>
                {editable ? <p class="chint">{t('tower.zones.map.tip')}</p> : null}
              </div>
            ) : null}

            {editable && chosenAreas.size && map ? (
              <ChosenAreas
                count={chosenAreas.size}
                zones={map.zones}
                busy={busy === 'move'}
                onMove={(to) => client && run('move', () => client.api.moveZoneAreas(entityId, [...chosenAreas], to), t('tower.zones.moved'), { shapes: true })}
                onNew={(name) => client && run('move', () => client.api.moveZoneAreas(entityId, [...chosenAreas], undefined, name), t('tower.zones.moved'), { shapes: true })}
                onClear={() => setChosenAreas(new Set())}
              />
            ) : null}

            {setup.outside.length ? <p class="cerr">{t('tower.zones.outside', { names: setup.outside.join(', ') })}</p> : null}

            {map && editable ? <p class="chint">{t('tower.zones.flagsHint')}</p> : null}
            {map ? (
              <ZoneTable
                zones={map.zones}
                setup={setup}
                editable={editable}
                busy={busy}
                chosen={chosenZones}
                focus={focus}
                onFocus={(code) => setFocus((f) => (f === code ? undefined : code))}
                onChoose={(code) =>
                  setChosenZones((s) => {
                    const next = new Set(s);
                    if (next.has(code)) next.delete(code);
                    else next.add(code);
                    return next;
                  })
                }
                onGroup={(z, group) => client && run(`group:${z.code}`, () => client.api.changeZone(entityId, z.code, { group }), t('tower.zones.regrouped', { zone: z.name, group: groupName(groups, group) }))}
                onRename={(z, name) => client && run(`name:${z.code}`, () => client.api.changeZone(entityId, z.code, { name }), t('tower.zones.renamed'))}
                onFlags={(z, flags) => client && run(`flags:${z.code}`, () => client.api.changeZone(entityId, z.code, { flags }), t('tower.zones.flagged', { zone: z.name }))}
                onMerge={(name) => client && run('merge', () => client.api.mergeZones(entityId, [...chosenZones], name), t('tower.zones.merged'), { shapes: true })}
              />
            ) : null}
          </ConsoleFold>

          {writer && setup.proposal && !setup.draft ? (
            <section class="cons__panel twr-zonechosen">
              <p class="twr-clear__t">{t('tower.zones.proposal.title')}</p>
              <p class="chint">{t('tower.zones.proposal.lede', { label: setup.proposal.label, areas: setup.proposal.areas, zones: setup.proposal.zones })}</p>
              <p class="chint">{t('tower.zones.proposal.credit', { source: setup.proposal.source, credit: setup.proposal.attribution, licence: setup.proposal.licence })}</p>
              <div class="twr-panelend">
                <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy !== null} onClick={() => client && run('proposal', () => client.api.startZoneProposal(entityId), t('tower.zones.proposal.started'), { shapes: true })}>
                  {t('tower.zones.proposal.start')}
                </button>
              </div>
            </section>
          ) : null}

          {writer ? <ImportFold setup={setup} busy={busy === 'import'} onSend={(form) => client && run('import', () => client.api.importZoneAreas(entityId, { geojson: form.text, source: form.source.trim(), licence: form.licence.trim(), attribution: form.attribution.trim(), ...(form.level.trim() ? { level: form.level.trim() } : {}), ...(form.nameField.trim() ? { nameField: form.nameField.trim() } : {}) }), t('tower.zones.import.sent'), { shapes: true })} /> : null}

          {setup.inForce ? <CatchmentsFold entityId={entityId} writer={writer} actions={actions} /> : null}
          {/* 2026-11-12 — the road map of hubs (the plan "Hubs on the Road", step 2). */}
          <RoadMapFold entityId={entityId} writer={writer} actions={actions} />

          <VersionsFold setup={setup} />
        </>
      )}
    </>
  );
}

function GroupsFold({ setup, writer, busy, onSave }: { setup: ZoneSetup; writer: boolean; busy: boolean; onSave: (rows: Array<{ key?: string; name: string }>) => void }) {
  const t = useT();
  const [rows, setRows] = useState<Array<{ key?: string; name: string }>>(setup.groups);
  useEffect(() => setRows(setup.groups), [setup.groups]);
  const problem = groupsProblem(rows);
  const changed = JSON.stringify(rows.map((r) => ({ key: r.key, name: r.name.trim() }))) !== JSON.stringify(setup.groups.map((g) => ({ key: g.key, name: g.name })));
  return (
    <ConsoleFold title={t('tower.zones.groups.title')} hint={setup.groups.map((g) => g.name).join(' · ')}>
      <p class="chint">{t('tower.zones.groups.lede')}</p>
      <fieldset class="twr-zonegroups" disabled={!writer}>
        {rows.map((r, i) => (
          <div key={r.key ?? `new-${i}`} class="twr-zonegroups__row">
            <label class="cfield">
              <span class="cfield__label">{t('tower.zones.groups.name', { n: i + 1 })}</span>
              <input id={`zone-group-${r.key ?? `new-${i}`}`} class="cinput" value={r.name} maxLength={40} onInput={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: (e.target as HTMLInputElement).value } : x)))} />
            </label>
            {rows.length > 1 ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                {t('tower.zones.groups.remove')}
              </button>
            ) : null}
          </div>
        ))}
        {problem && changed ? <p class="cerr">{t(problem)}</p> : null}
        {writer ? (
          <div class="twr-panelend">
            {rows.length < 8 ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setRows([...rows, { name: '' }])}>
                {t('tower.zones.groups.add')}
              </button>
            ) : null}
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !changed || Boolean(problem)} onClick={() => onSave(rows.filter((r) => r.name.trim()).map((r) => ({ ...(r.key ? { key: r.key } : {}), name: r.name.trim() })))}>
              {t('tower.zones.groups.save')}
            </button>
          </div>
        ) : null}
      </fieldset>
    </ConsoleFold>
  );
}

function PublishForm({ busy, onPublish }: { busy: boolean; onPublish: (from?: string) => void }) {
  const t = useT();
  const today = new Date().toISOString().slice(0, 10);
  const [day, setDay] = useState(today);
  return (
    <div class="twr-zonepublish">
      <label class="cfield">
        <span class="cfield__label">{t('tower.zones.draft.from')}</span>
        <input id="zone-publish-from" class="cinput" type="date" min={today} value={day} onInput={(e) => setDay((e.target as HTMLInputElement).value)} />
      </label>
      <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => onPublish(publishFrom(day, today))}>
        {t('tower.zones.draft.publish')}
      </button>
      <p class="chint">{t('tower.zones.draft.fromHint')}</p>
    </div>
  );
}

function ChosenAreas({ count, zones, busy, onMove, onNew, onClear }: { count: number; zones: ZoneRow[]; busy: boolean; onMove: (to: string) => void; onNew: (name?: string) => void; onClear: () => void }) {
  const t = useT();
  const [to, setTo] = useState('');
  const [name, setName] = useState('');
  return (
    <section class="cons__panel twr-zonechosen">
      <p class="twr-clear__t">{t('tower.zones.chosen', { n: count })}</p>
      <div class="twr-zonechosen__row">
        <ConsolePick label={t('tower.zones.chosen.moveTo')} value={to} onChange={setTo} small options={zones.map((z) => ({ value: z.code, label: z.name, tag: z.code }))} />
        <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !to} onClick={() => onMove(to)}>
          {t('tower.zones.chosen.move')}
        </button>
      </div>
      <div class="twr-zonechosen__row">
        <label class="cfield">
          <span class="cfield__label">{t('tower.zones.chosen.newName')}</span>
          <input id="zone-new-name" class="cinput" value={name} maxLength={80} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
        </label>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => onNew(name.trim() || undefined)}>
          {t('tower.zones.chosen.newZone')}
        </button>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onClear}>
          {t('tower.zones.chosen.clear')}
        </button>
      </div>
    </section>
  );
}

function ZoneTable({
  zones,
  setup,
  editable,
  busy,
  chosen,
  focus,
  onFocus,
  onChoose,
  onGroup,
  onRename,
  onFlags,
  onMerge,
}: {
  zones: ZoneRow[];
  setup: ZoneSetup;
  editable: boolean;
  busy: string | null;
  chosen: ReadonlySet<string>;
  focus?: string;
  onFocus: (code: string) => void;
  onChoose: (code: string) => void;
  onGroup: (z: ZoneRow, group: string) => void;
  onRename: (z: ZoneRow, name: string) => void;
  onFlags: (z: ZoneRow, flags: ZoneFlag[]) => void;
  onMerge: (name?: string) => void;
}) {
  const t = useT();
  const [renaming, setRenaming] = useState<{ code: string; name: string } | null>(null);
  const [mergeName, setMergeName] = useState('');
  const counted = zones.some((z) => z.shops != null);
  return (
    <>
      {editable && chosen.size >= 2 ? (
        <section class="cons__panel twr-zonechosen">
          <div class="twr-zonechosen__row">
            <label class="cfield">
              <span class="cfield__label">{t('tower.zones.mergeName')}</span>
              <input id="zone-merge-name" class="cinput" value={mergeName} maxLength={80} onInput={(e) => setMergeName((e.target as HTMLInputElement).value)} />
            </label>
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy !== null} onClick={() => onMerge(mergeName.trim() || undefined)}>
              {t('tower.zones.merge', { n: chosen.size })}
            </button>
          </div>
        </section>
      ) : null}
      <Listing rows={zones} words={(z) => [z.name, z.code, groupName(setup.groups, z.group), ...(z.evidence ?? [])]}>
        {(shown) => (
      <table class="ctbl ctbl--stack">
        <thead>
          <tr>
            <th>{t('tower.zones.col.zone')}</th>
            <th>{t('tower.zones.col.group')}</th>
            <th>{t('tower.zones.col.areas')}</th>
            <th>{t('tower.zones.col.size')}</th>
            {counted ? <th>{t('tower.zones.col.places')}</th> : null}
          </tr>
        </thead>
        <tbody>
          {shown.map((z) => (
            <tr key={z.code} class={focus === z.code ? 'twr-zonerow--on' : undefined}>
              <td class="ctbl__strong">
                <span class="ctbl__lbl">{t('tower.zones.col.zone')}</span>
                {renaming?.code === z.code ? (
                  <span class="twr-zonerename">
                    <input id={`zone-rename-${z.code}`} class="cinput" value={renaming.name} maxLength={80} onInput={(e) => setRenaming({ code: z.code, name: (e.target as HTMLInputElement).value })} />
                    <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy !== null || !renaming.name.trim()} onClick={() => { onRename(z, renaming.name.trim()); setRenaming(null); }}>
                      {t('tower.zones.renameSave')}
                    </button>
                  </span>
                ) : (
                  <>
                    {z.name} <span class="ctbl__sub">{z.code}</span>
                  </>
                )}
                {z.evidence?.length ? <span class="chint twr-zoneevidence">{t('tower.zones.evidence')} {z.evidence.join(' · ')}</span> : null}
                {/* 2026-11-09 — its marks: an island, no door delivery, not served — set on a draft, said on every map. */}
                {editable ? (
                  <span class="twr-zonerowacts" role="group" aria-label={t('tower.zones.flagsLabel')}>
                    {ZONE_FLAGS.map((f) => (
                      <button key={f} type="button" class="cbtn cbtn--ghost cbtn--sm" aria-pressed={Boolean(z.flags?.includes(f))} disabled={busy !== null} onClick={() => onFlags(z, toggleFlag(z.flags, f))}>
                        {t(`tower.zones.flag.${f}` as const)}
                      </button>
                    ))}
                  </span>
                ) : z.flags?.length ? (
                  <span class="chint twr-zoneevidence">{z.flags.map((f) => t(`tower.zones.flag.${f}` as const)).join(' · ')}</span>
                ) : null}
                <span class="twr-zonerowacts">
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-pressed={focus === z.code} onClick={() => onFocus(z.code)}>
                    {t('tower.zones.show')}
                  </button>
                  {editable ? (
                    <>
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setRenaming({ code: z.code, name: z.name })}>
                        {t('tower.zones.rename')}
                      </button>
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-pressed={chosen.has(z.code)} onClick={() => onChoose(z.code)}>
                        {chosen.has(z.code) ? t('tower.zones.picked') : t('tower.zones.pick')}
                      </button>
                    </>
                  ) : null}
                </span>
              </td>
              <td>
                <span class="ctbl__lbl">{t('tower.zones.col.group')}</span>
                {editable ? (
                  <ConsolePick label={t('tower.zones.col.group')} value={z.group} onChange={(g) => g !== z.group && onGroup(z, g)} bare small disabled={busy !== null} options={setup.groups.map((g) => ({ value: g.key, label: g.name }))} />
                ) : (
                  groupName(setup.groups, z.group)
                )}
              </td>
              <td class="ctbl__num">
                <span class="ctbl__lbl">{t('tower.zones.col.areas')}</span>
                {z.areas}
              </td>
              <td class="ctbl__num">
                <span class="ctbl__lbl">{t('tower.zones.col.size')}</span>
                {t('tower.zones.km2', { n: Math.round(z.areaKm2).toLocaleString(readerLocale()) })}
              </td>
              {counted ? (
                <td class="ctbl__sub">
                  <span class="ctbl__lbl">{t('tower.zones.col.places')}</span>
                  {t('tower.zones.places', { shops: z.shops ?? 0, hubs: z.hubs ?? 0 })}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
        )}
      </Listing>
    </>
  );
}

function ImportFold({ setup, busy, onSend }: { setup: ZoneSetup; busy: boolean; onSend: (form: AreaForm) => void }) {
  const t = useT();
  const [form, setForm] = useState<AreaForm>(EMPTY_AREA_FORM);
  const [tried, setTried] = useState(false);
  const problem = areaFormProblem(form);
  const set = (k: keyof AreaForm) => (e: Event) => setForm({ ...form, [k]: (e.target as HTMLInputElement).value });
  const [tooBig, setTooBig] = useState<string | null>(null);
  const readFile = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    // Its size said and checked here, before it is read or sent (the owner: "if we put a filesize limit, it needs to show or tell").
    if (file.size > UPLOAD_LIMITS.zoneAreasText) {
      setTooBig(t('tower.zones.import.tooLargeSized', { size: sizeWords(file.size), limit: limitWords(UPLOAD_LIMITS.zoneAreasText) }));
      setForm({ ...form, text: '', fileName: '' });
      return;
    }
    setTooBig(null);
    setForm({ ...form, text: await file.text(), fileName: file.name });
  };
  return (
    <ConsoleFold title={t('tower.zones.import.title')} hint={setup.draft ? t('tower.zones.import.draftOpen') : t('tower.zones.import.hint')} defaultOpen={!setup.draft && !setup.inForce && !setup.scheduled.length}>
      <p class="chint">{t('tower.zones.import.lede')}</p>
      <fieldset class="twr-knobs" disabled={Boolean(setup.draft) || busy}>
        <label class="cfield">
          <span class="cfield__label">{t('tower.zones.import.file')}</span>
          <input id="zone-areas-file" class="cinput" type="file" data-upload="sheet" accept=".geojson,.json,application/geo+json,application/json" onChange={(e) => void readFile(e)} />
          <span class="chint">{uploadHint('boundary', UPLOAD_LIMITS.zoneAreasText)}</span>
          {form.fileName ? <span class="chint">{t('tower.zones.import.size', { name: form.fileName, kb: Math.ceil(form.text.length / 1024).toLocaleString(readerLocale()) })}</span> : null}
          {tooBig ? <span class="cerr">{tooBig}</span> : null}
        </label>
        <label class="cfield">
          <span class="cfield__label">{t('tower.zones.import.source')}</span>
          <input id="zone-areas-source" class="cinput" value={form.source} maxLength={300} onInput={set('source')} />
        </label>
        <label class="cfield">
          <span class="cfield__label">{t('tower.zones.import.licence')}</span>
          <input id="zone-areas-licence" class="cinput" value={form.licence} maxLength={300} onInput={set('licence')} />
        </label>
        <label class="cfield">
          <span class="cfield__label">{t('tower.zones.import.credit')}</span>
          <input id="zone-areas-credit" class="cinput" value={form.attribution} maxLength={300} onInput={set('attribution')} />
        </label>
        <label class="cfield">
          <span class="cfield__label">{t('tower.zones.import.level')}</span>
          <input id="zone-areas-level" class="cinput" value={form.level} maxLength={60} onInput={set('level')} />
          <span class="chint">{t('tower.zones.import.levelHint')}</span>
        </label>
        <label class="cfield">
          <span class="cfield__label">{t('tower.zones.import.nameField')}</span>
          <input id="zone-areas-namefield" class="cinput" value={form.nameField} maxLength={60} onInput={set('nameField')} />
        </label>
        {tried && problem ? <p class="cerr">{t(problem)}</p> : null}
        <div class="twr-panelend">
          <button
            type="button"
            class="cbtn cbtn--primary cbtn--sm"
            disabled={busy || Boolean(setup.draft)}
            onClick={() => {
              setTried(true);
              if (!problem) onSend(form);
            }}
          >
            {t('tower.zones.import.send')}
          </button>
        </div>
      </fieldset>
    </ConsoleFold>
  );
}

/**
 * WHICH HUB SERVES EACH ZONE (2026-11-09 — the catchments-and-runs plan, Part A, D1): each zone of the map in force with its
 * hub — proposed as the nearest by road, or chosen by a person — and the zones no hub serves yet, which are routed as before.
 */
function CatchmentsFold({ entityId, writer, actions }: { entityId: string; writer: boolean; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [view, setView] = useState<Catchments | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const take = (r: { error?: SbgError | null; data?: unknown }, message?: string) => {
    if (r.error) {
      setProblem(refusalSentence(r.error));
      return;
    }
    setProblem(null);
    setView(r.data as unknown as Catchments);
    if (message) setSaid(message);
  };
  useEffect(() => {
    if (!client) return;
    let live = true;
    void client.api.catchments(entityId).then((r) => live && take(r as never));
    return () => {
      live = false;
    };
  }, [client, entityId]);
  const act = async (write: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setSaid(null);
    take((await write()) as never, message);
    setBusy(false);
  };
  return (
    <ConsoleFold title={t('tower.catchments.title')} hint={view ? t('tower.catchments.hint', { hubs: view.hubs.length, unserved: view.unserved }) : ''}>
      <p class="chint">{t('tower.catchments.lede')}</p>
      {problem ? (
        <p class="cerr">
          <Abbreviated text={problem} />
        </p>
      ) : null}
      {said ? (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {said}
        </p>
      ) : null}
      {view && view.hubs.length ? <p class="chint">{view.hubs.map((h) => t('tower.catchments.hubLine', { hub: h.name, n: h.zones })).join(' · ')}</p> : null}
      {view && !view.hubs.length ? <p class="cons__empty">{t('tower.catchments.noHubs')}</p> : null}
      {writer && client && view && view.hubs.length && view.unserved ? (
        <div class="twr-zonepublish">
          <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => void act(() => client.api.proposeCatchments(entityId), t('tower.catchments.proposed'))}>
            {t('tower.catchments.propose', { n: view.unserved })}
          </button>
        </div>
      ) : null}
      {view && view.zones.length ? (
        <Listing rows={view.zones} words={(z) => [z.name, z.code, ...z.hubs.map((h) => h.hubName)]}>
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.zones.col.zone')}</th>
              <th>{t('tower.catchments.col.hubs')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((z) => {
              const nameOf = (id: string) => view.hubs.find((h) => h.mdpId === id)?.name ?? id;
              const addable = view.hubs.filter((h) => !z.hubs.some((x) => x.mdpId === h.mdpId));
              return (
                <tr key={z.code}>
                  <td class="ctbl__strong">
                    <span class="ctbl__lbl">{t('tower.zones.col.zone')}</span>
                    {z.name} <span class="ctbl__sub">{z.code}</span>
                  </td>
                  <td>
                    <span class="ctbl__lbl">{t('tower.catchments.col.hubs')}</span>
                    {z.hubs.length ? (
                      <ul class="twr-zonehubs">
                        {z.hubs.map((h) => (
                          <li key={h.mdpId}>
                            <span class="ctbl__strong">{h.hubName}</span>{' '}
                            <span class="ctbl__sub">
                              {h.km != null ? `${t('tower.catchments.km', { km: h.km.toLocaleString(readerLocale()) })} · ` : ''}
                              {t(`tower.catchments.how.${h.how}` as never)}
                            </span>
                            {writer && client ? (
                              <button
                                type="button"
                                class="cbtn cbtn--ghost cbtn--sm"
                                disabled={busy}
                                aria-label={t('tower.catchments.takeAway', { hub: h.hubName, zone: z.name })}
                                onClick={() => void act(() => client.api.assignCatchment(entityId, z.code, h.mdpId, false), t('tower.catchments.takenAway', { hub: h.hubName, zone: z.name }))}
                              >
                                {t('tower.catchments.takeAwayShort')}
                              </button>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span class="chint">{t('tower.catchments.none')}</span>
                    )}
                    {z.taken.length ? <p class="chint twr-zoneevidence">{t('tower.catchments.taken', { hubs: z.taken.map(nameOf).join(', ') })}</p> : null}
                    {writer && client && addable.length ? (
                      <ConsolePick
                        label={t('tower.catchments.add')}
                        value=""
                        placeholder={t('tower.catchments.add')}
                        onChange={(mdpId) => mdpId && void act(() => client.api.assignCatchment(entityId, z.code, mdpId, true), t('tower.catchments.added', { hub: nameOf(mdpId), zone: z.name }))}
                        bare
                        small
                        disabled={busy}
                        options={addable.map((h) => ({ value: h.mdpId, label: h.name }))}
                      />
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
          )}
        </Listing>
      ) : null}
    </ConsoleFold>
  );
}

type RoadMap = components['schemas']['RoadMapView'];
type RoadPlan = components['schemas']['RoadPlanView'];
const NO_AREAS: ZoneAreaShape[] = [];
const NONE_CHOSEN: ReadonlySet<string> = new Set();

/**
 * 2026-11-12 — A COUNTRY'S ROAD MAP OF HUBS (the plan "Hubs on the Road", step 2; the owner: "sbg staff to check that hubs sit
 * around strategic locations and not too close to each other"). The system proposes which hubs are stops and which local
 * only, and which stops are neighbours on the road; staff change what they know better and confirm it. Until it is
 * confirmed, parcels go as they always have.
 */
function RoadMapFold({ entityId, writer, actions }: { entityId: string; writer: boolean; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [view, setView] = useState<RoadMap | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [minKm, setMinKm] = useState('');
  const [linkA, setLinkA] = useState('');
  const [linkB, setLinkB] = useState('');
  const take = (r: { error?: SbgError | null; data?: unknown }, message?: string) => {
    if (r.error) return setProblem(refusalSentence(r.error));
    setProblem(null);
    const v = r.data as unknown as RoadMap;
    setView(v);
    setMinKm(String(v.minKm));
    if (message) setSaid(message);
  };
  useEffect(() => {
    if (!client) return;
    let live = true;
    void client.api.roadMap(entityId).then((r) => live && take(r as never));
    return () => {
      live = false;
    };
  }, [client, entityId]);
  const act = async (write: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setSaid(null);
    take((await write()) as never, message);
    setBusy(false);
  };
  const plan: RoadPlan | undefined = view?.draft ?? view?.confirmed ?? view?.proposal;
  const which = view?.draft ? 'draft' : view?.confirmed ? 'confirmed' : 'proposal';
  const at = useMemo(() => new Map((view?.hubs ?? []).map((h) => [h.mdpId, h])), [view]);
  const pins: MapPin[] = useMemo(() => {
    if (!plan || !view) return [];
    const stops = new Set(plan.stops.map((s) => s.mdpId));
    return view.hubs.map((h) => ({ id: h.mdpId, lat: h.location.lat, lng: h.location.lng, label: `${h.name} · ${t(h.down ? 'tower.roadMap.kind.down' : stops.has(h.mdpId) ? 'tower.roadMap.kind.stop' : 'tower.roadMap.kind.local')}`, kind: h.down ? 'down' : stops.has(h.mdpId) ? 'stop' : 'local' }));
  }, [plan, view, t]);
  const lines: MapLine[] = useMemo(() => {
    if (!plan) return [];
    const p = (id: string) => at.get(id)?.location;
    const out: MapLine[] = [];
    for (const l of plan.links) {
      const [a, b] = [p(l.a), p(l.b)];
      if (a && b) out.push({ from: [a.lat, a.lng], to: [b.lat, b.lng], kind: 'road' });
    }
    for (const l of plan.local) {
      const [a, b] = [p(l.mdpId), p(l.via)];
      if (a && b) out.push({ from: [a.lat, a.lng], to: [b.lat, b.lng], kind: 'via' });
    }
    return out;
  }, [plan, at]);
  const nameOf = (id: string) => at.get(id)?.name ?? id;
  const hint = view?.confirmed ? t('tower.roadMap.hintConfirmed', { stops: view.confirmed.stops.length, by: view.confirmed.confirmedBy ?? '' }) : t('tower.roadMap.hintNone');
  return (
    <ConsoleFold title={t('tower.roadMap.title')} hint={view ? hint : ''}>
      <p class="chint">{t('tower.roadMap.lede')}</p>
      {problem ? (
        <p class="cerr">
          <Abbreviated text={problem} />
        </p>
      ) : null}
      {said ? (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {said}
        </p>
      ) : null}
      {view && view.hubs.length < 2 ? <p class="cons__empty">{t('tower.roadMap.fewHubs')}</p> : null}
      {view && view.hubs.length >= 2 && plan ? (
        <>
          <p class="twr-clear__t">{t(`tower.roadMap.which.${which}` as never)}</p>
          {view.confirmed && (view.joined.length || view.left.length) ? (
            <p class="chint">{t('tower.roadMap.changedSince', { joined: view.joined.map(nameOf).join(', ') || '—', left: view.left.join(', ') || '—' })}</p>
          ) : null}
          {plan.pieces > 1 ? <p class="cerr">{t('tower.roadMap.pieces', { n: plan.pieces })}</p> : null}
          {plan.tooClose.length ? <p class="chint">{t('tower.roadMap.tooClose', { pairs: plan.tooClose.map((p) => `${p.aName} – ${p.bName} (${Math.round(p.km)} km)`).join(', '), min: plan.minKm })}</p> : null}
          <div class="twr-zonemap">
            <ZoneAreaMap areas={NO_AREAS} setId={`road:${entityId}`} fillOf={() => '#ffffff'} labelOf={() => ''} chosen={NONE_CHOSEN} pins={pins} lines={lines} />
            <MapKey items={(['stop', 'local', 'down'] as const).map((pin) => ({ kind: 'pin' as const, pin, label: t(`tower.roadMap.kind.${pin}`) }))} />
            <p class="chint">{t('tower.roadMap.key')}</p>
          </div>
          <Listing rows={plan.stops} words={(s) => [s.name, s.mdpId, ...s.neighbours.map((n) => n.name)]}>
            {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.roadMap.col.stop')}</th>
                <th>{t('tower.roadMap.col.neighbours')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.mdpId}>
                  <td class="ctbl__strong">
                    <span class="ctbl__lbl">{t('tower.roadMap.col.stop')}</span>
                    {s.name}
                    {at.get(s.mdpId)?.down ? <span class="ctbl__sub"> {t('tower.roadMap.kind.down')}</span> : null}
                    {writer && client ? (
                      <>
                        {' '}
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void act(() => client.api.setRoadMapRole(entityId, s.mdpId, 'local'), t('tower.roadMap.madeLocal', { hub: s.name }))}>
                          {t('tower.roadMap.makeLocal')}
                        </button>
                      </>
                    ) : null}
                  </td>
                  <td>
                    <span class="ctbl__lbl">{t('tower.roadMap.col.neighbours')}</span>
                    <ul class="twr-zonehubs">
                      {s.neighbours.map((n) => (
                        <li key={n.mdpId}>
                          <span class="ctbl__strong">{n.name}</span> <span class="ctbl__sub">{t('tower.catchments.km', { km: Math.round(n.km).toLocaleString(readerLocale()) })}</span>
                          {writer && client ? (
                            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-label={t('tower.roadMap.unlinkLabel', { a: s.name, b: n.name })} onClick={() => void act(() => client.api.setRoadMapLink(entityId, s.mdpId, n.mdpId, false), t('tower.roadMap.unlinked', { a: s.name, b: n.name }))}>
                              {t('tower.roadMap.unlink')}
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
            )}
          </Listing>
          {plan.local.length ? (
            <>
              <p class="twr-clear__t">{t('tower.roadMap.localTitle')}</p>
              <Listing rows={plan.local} words={(l) => [l.name, l.viaName, l.mdpId]}>
                {(shownLocal) => (
              <Queue
                rows={shownLocal}
                rowKey={(l) => l.mdpId}
                cols={[
                  { head: t('tower.col.hub'), lead: true, cell: (l) => l.name },
                  { head: t('tower.col.details'), words: true, cell: (l) => t('tower.roadMap.via', { hub: l.viaName, km: Math.round(l.km).toLocaleString(readerLocale()) }) },
                  writer &&
                    client && {
                      head: t('tower.col.act'),
                      cell: (l) => (
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void act(() => client.api.setRoadMapRole(entityId, l.mdpId, 'stop'), t('tower.roadMap.madeStop', { hub: l.name }))}>
                          {t('tower.roadMap.makeStop')}
                        </button>
                      ),
                    },
                ]}
              />
                )}
              </Listing>
            </>
          ) : null}
          {writer && client ? (
            <div class="twr-knobs">
              <div class="twr-knobs__row">
                <section class="twr-knob">
                  <p class="twr-clear__t">{t('tower.roadMap.addRoad')}</p>
                  <ConsolePick label={t('tower.roadMap.from')} value={linkA} onChange={(v) => setLinkA(v)} small options={plan.stops.map((s) => ({ value: s.mdpId, label: s.name }))} />
                  <ConsolePick label={t('tower.roadMap.to')} value={linkB} onChange={(v) => setLinkB(v)} small options={plan.stops.filter((s) => s.mdpId !== linkA).map((s) => ({ value: s.mdpId, label: s.name }))} />
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy || !linkA || !linkB || linkA === linkB} onClick={() => void act(() => client.api.setRoadMapLink(entityId, linkA, linkB, true), t('tower.roadMap.linked', { a: nameOf(linkA), b: nameOf(linkB) }))}>
                    {t('tower.roadMap.add')}
                  </button>
                </section>
                <section class="twr-knob">
                  <label class="cfield">
                    <span class="cfield__label">{t('tower.roadMap.minKm')}</span>
                    <input class="cinput" type="number" min={1} max={1000} inputMode="numeric" value={minKm} onInput={(e) => setMinKm(e.currentTarget.value)} />
                  </label>
                  <p class="chint">{t('tower.roadMap.minKmHint', { start: view.minKmStart })}</p>
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy || !Number(minKm) || Number(minKm) === view.minKm} onClick={() => void act(() => client.api.setRoadMapMinKm(entityId, Math.round(Number(minKm))), t('tower.roadMap.minKmSaved', { km: Math.round(Number(minKm)) }))}>
                    {t('tower.rates.save')}
                  </button>
                </section>
              </div>
              <div class="twr-panelend">
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void act(() => client.api.proposeRoadMap(entityId), t('tower.roadMap.proposed'))}>
                  {t(view.draft ? 'tower.roadMap.proposeAgain' : 'tower.roadMap.propose')}
                </button>
                {view.draft ? (
                  <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || plan.pieces > 1} onClick={() => void act(() => client.api.confirmRoadMap(entityId), t('tower.roadMap.confirmed'))}>
                    {t('tower.roadMap.confirm')}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </ConsoleFold>
  );
}

function VersionsFold({ setup }: { setup: ZoneSetup }) {
  const t = useT();
  return (
    <ConsoleFold title={t('tower.zones.versions.title')} hint={t('tower.zones.versions.hint', { n: setup.versions.length })}>
      {setup.versions.length ? (
        <Listing rows={setup.versions} words={(v) => [`v${v.version}`, v.version, v.status, t(`tower.zones.st.${v.status}` as never), v.publishedBy]}>
          {(shown) => (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th>{t('tower.zones.versions.col.version')}</th>
              <th>{t('tower.zones.versions.col.status')}</th>
              <th>{t('tower.zones.versions.col.from')}</th>
              <th>{t('tower.zones.versions.col.by')}</th>
              <th>{t('tower.zones.versions.col.zones')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((v) => (
              <tr key={v.version}>
                <td class="ctbl__strong">{v.version}</td>
                <td>
                  <span class="ctbl__lbl">{t('tower.zones.versions.col.status')}</span>
                  <span class={`ctag ${v.status === 'in_force' ? 'ctag--ok' : v.status === 'scheduled' ? 'ctag--info' : 'ctag--quiet'}`}>{t(`tower.zones.st.${v.status}` as never)}</span>
                </td>
                <td class="ctbl__sub">
                  <span class="ctbl__lbl">{t('tower.zones.versions.col.from')}</span>
                  {stamp(v.effectiveFrom)}
                </td>
                <td>
                  <span class="ctbl__lbl">{t('tower.zones.versions.col.by')}</span>
                  {v.publishedBy}
                </td>
                <td class="ctbl__num">
                  <span class="ctbl__lbl">{t('tower.zones.versions.col.zones')}</span>
                  {v.zones}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
          )}
        </Listing>
      ) : (
        <p class="cons__empty">{t('tower.zones.versions.none')}</p>
      )}
    </ConsoleFold>
  );
}
