import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Card, ErrorNote, Listing, PastLink, Pill, PlaceMap } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import type { Result, SbgClient } from '../../../lib/sbg';
import type { FleetState } from '../useFleetApp';
import { baysOf, dayName, loadsLine, pointOf, sitesApi, WEEK, weekForm, type FleetSite, type FleetSites, type WeekForm } from '../sites';
import { UseReport } from './UseCard';
import { YardsCard } from './YardsCard';
import { PinOnMap } from '../../../shared/ui/PinOnMap';

/**
 * A FLEET'S SITES: the depots and yards its trucks and drivers work from, on a map; adding one, changing one, closing
 * one nobody works from; and, once there is more than one, who works from where. The day's plan starts every truck
 * from its own site, and sends out of a site no more trucks than drivers start there.
 */
export function SitesScreen({ state, sbg }: { state: FleetState; sbg: SbgClient | null }) {
  const t = useT();
  const fleetDid = state.manager?.did;
  const api = useMemo(() => (sbg && fleetDid ? sitesApi(sbg, fleetDid) : null), [sbg, fleetDid]);
  const [view, setView] = useState<FleetSites | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  // The site being written: a new one, or one already there.
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [typed, setTyped] = useState('');
  // The site's shifts as they are being written: none, or each with a name, a start and how long.
  const [shifts, setShifts] = useState<Array<{ shiftId?: string; name: string; start: string; hours: string }>>([]);
  // How many trucks load there at once (blank: not counted), and whether it keeps hours for loading, day by day.
  const [bays, setBays] = useState('');
  const [keepsHours, setKeepsHours] = useState(false);
  const [week, setWeek] = useState<WeekForm>(weekForm(undefined));

  useEffect(() => {
    if (!api) return;
    void api.view().then((r) => (r.error || !r.data ? setError(r.error) : setView(r.data)));
  }, [api]);

  const act = async (call: () => Promise<Result<FleetSites>>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    const r = await call();
    setBusy(false);
    if (r.error || !r.data) {
      setError(r.error);
      return false;
    }
    setView(r.data);
    return true;
  };
  const open = (site: FleetSite | null) => {
    setEditing(site ? site.siteId : 'new');
    setName(site?.name ?? '');
    setAddress(site?.address ?? '');
    setPoint(site ? { lat: site.location.lat, lng: site.location.lng } : null);
    setTyped('');
    setShifts((site?.shifts ?? []).map((x) => ({ shiftId: x.shiftId, name: x.name, start: x.start, hours: String(x.hours) })));
    setBays(site?.loadingBays ? String(site.loadingBays) : '');
    setKeepsHours(Boolean(site?.hours));
    setWeek(weekForm(site?.hours));
  };
  const save = async () => {
    const at = point ?? pointOf(typed);
    const body = {
      name: name.trim(),
      address: address.trim(),
      ...(at ? { lat: at.lat, lng: at.lng } : {}),
      loadingBays: baysOf(bays),
      hours: keepsHours ? week : null,
      shifts: shifts.filter((x) => x.name.trim()).map((x) => ({ ...(x.shiftId ? { shiftId: x.shiftId } : {}), name: x.name.trim(), start: x.start, hours: Number(x.hours) })),
    };
    const done = await act(() => (editing === 'new' ? api!.add(body) : api!.update(editing!, body)));
    if (done) setEditing(null);
  };

  if (!view) return <div class="scr">{error ? <ErrorNote error={error as never} /> : <p class="hint">{t('fleet.sites.loading')}</p>}</div>;
  const many = view.sites.length > 1;

  return (
    <div class="scr">
      <Card title={t('fleet.sites.title')}>
        <p class="card__note">{t('fleet.sites.lead')}</p>
        {error ? <ErrorNote error={error as never} showDetail /> : null}
        <PlaceMap
          pins={view.sites.map((s) => ({ id: s.siteId, label: s.name, point: s.location }))}
          label={t('fleet.sites.mapAria', { n: view.sites.length })}
        />
        {editing ? (
          <div style="margin-top:12px">
            <div class="field">
              <label class="field__label" for="site-name">
                {t('fleet.sites.name')}
              </label>
              <input id="site-name" class="input" maxLength={80} value={name} placeholder={t('fleet.sites.namePh')} onInput={(e) => setName(e.currentTarget.value)} />
            </div>
            <div class="field">
              <label class="field__label" for="site-address">
                {t('fleet.sites.address')}
              </label>
              <input id="site-address" class="input" maxLength={200} value={address} onInput={(e) => setAddress(e.currentTarget.value)} />
            </div>
            {/* 2026-12-21 — where it is, put on the map from edge to edge with its search (PinOnMap), not typed as two numbers. */}
            <div class="field">
              <span class="field__label">{t('fleet.sites.point')}</span>
              <PinOnMap id="fleet-site-search" title={name.trim() || t('fleet.sites.point')} mapLabel={t('fleet.sites.point')} pin={point ?? pointOf(typed)} onPin={(p) => { setPoint(p); setTyped(''); }} />
            </div>
            {/* LOADING THERE: how many trucks at once, and when it is open for it. Neither said: any number, at any hour. */}
            <div class="field">
              <label class="field__label" for="site-bays">
                {t('fleet.sites.bays')}
              </label>
              <input id="site-bays" class="input input--mono" inputMode="numeric" maxLength={2} value={bays} onInput={(e) => setBays(e.currentTarget.value)} />
              <p class="hint">{t('fleet.sites.baysHint')}</p>
            </div>
            <label class="checkline">
              <input id="site-keeps-hours" type="checkbox" checked={keepsHours} onChange={(e) => setKeepsHours(e.currentTarget.checked)} />
              <span>{t('fleet.sites.keepsHours')}</span>
            </label>
            {keepsHours ? (
              <div class="hours">
                {WEEK.map((d) => {
                  const day = week[d];
                  const setDay = (value: { open: string; close: string } | null) => setWeek((was) => ({ ...was, [d]: value }));
                  return (
                    <div key={d} class="hoursrow">
                      <span class="hoursrow__day">{dayName(d)}</span>
                      <label class="checkline hoursrow__toggle">
                        <input id={`site-open-${d}`} type="checkbox" checked={Boolean(day)} onChange={(e) => setDay(e.currentTarget.checked ? { open: '08:00', close: '18:00' } : null)} />
                        <span>{t(day ? 'fleet.sites.open' : 'fleet.sites.closed')}</span>
                      </label>
                      {day ? (
                        <div class="hoursrow__times">
                          <input id={`site-opens-${d}`} class="input input--time" type="time" value={day.open} aria-label={t('fleet.sites.opens')} onInput={(e) => setDay({ open: e.currentTarget.value, close: day.close })} />
                          <span class="hoursrow__dash">–</span>
                          <input id={`site-closes-${d}`} class="input input--time" type="time" value={day.close} aria-label={t('fleet.sites.closes')} onInput={(e) => setDay({ open: day.open, close: e.currentTarget.value })} />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p class="hint">{t('fleet.sites.alwaysOpen')}</p>
            )}
            {/* ITS SHIFTS: when drivers start, and how long a shift may be. None: trucks leave when the day's plan says. */}
            <p class="field__label">{t('fleet.sites.shifts')}</p>
            {shifts.length === 0 ? <p class="hint">{t('fleet.sites.noShifts')}</p> : null}
            {shifts.map((x, i) => (
              <div key={i} class="plan__tune" style="margin-bottom:6px">
                <div class="field">
                  <label class="field__label" for={`shift-name-${i}`}>
                    {t('fleet.sites.shiftName')}
                  </label>
                  <input id={`shift-name-${i}`} class="input" maxLength={40} value={x.name} placeholder={t('fleet.sites.shiftNamePh')} onInput={(e) => { const v = e.currentTarget.value; setShifts((was) => was.map((y, k) => (k === i ? { ...y, name: v } : y))); }} />
                </div>
                <div class="field">
                  <label class="field__label" for={`shift-start-${i}`}>
                    {t('fleet.sites.shiftStart')}
                  </label>
                  <input id={`shift-start-${i}`} class="input" type="time" value={x.start} onInput={(e) => { const v = e.currentTarget.value; setShifts((was) => was.map((y, k) => (k === i ? { ...y, start: v } : y))); }} />
                </div>
                <div class="field">
                  <label class="field__label" for={`shift-hours-${i}`}>
                    {t('fleet.sites.shiftHours')}
                  </label>
                  <input id={`shift-hours-${i}`} class="input input--mono" inputMode="decimal" value={x.hours} onInput={(e) => { const v = e.currentTarget.value; setShifts((was) => was.map((y, k) => (k === i ? { ...y, hours: v } : y))); }} />
                </div>
                <Button variant="link" icon="trash" full={false} onClick={() => setShifts((was) => was.filter((_, k) => k !== i))}>
                  {t('fleet.sites.shiftRemove')}
                </Button>
              </div>
            ))}
            {shifts.length < 6 ? (
              <Button variant="link" icon="plus" full={false} onClick={() => setShifts((was) => [...was, { name: '', start: '06:00', hours: '8' }])}>
                {t('fleet.sites.shiftAdd')}
              </Button>
            ) : null}
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <Button full={false} chevron={false} busy={busy} disabled={busy || !name.trim() || !(point ?? pointOf(typed))} onClick={() => void save()}>
                {t(editing === 'new' ? 'fleet.sites.add' : 'fleet.sites.save')}
              </Button>
              <Button variant="link" icon="close" full={false} onClick={() => setEditing(null)}>
                {t('fleet.care.cancel')}
              </Button>
            </div>
          </div>
        ) : null}
        <Listing rows={view.sites} words={(s) => [s.name, s.address]}>
          {(shown) => (
        <ul class="rows">
          {shown.map((s) => (
            <li key={s.siteId} class="row row--static">
              <span class="row__body">
                <span class="row__t">{s.name}</span>
                {s.address ? <span class="row__s">{s.address}</span> : null}
                <span class="row__s">{t('fleet.sites.counts', { vehicles: s.vehicles, drivers: s.drivers })}</span>
                {loadsLine(s, t) ? <span class="row__s">{loadsLine(s, t)}</span> : null}
                {s.shifts.length ? <span class="row__s">{t('fleet.sites.shiftsLine', { list: [...s.shifts].sort((a, b) => a.start.localeCompare(b.start)).map((x) => t('fleet.sites.shiftItem', { name: x.name, start: x.start, hours: x.hours })).join(' · ') })}</span> : null}
                <span style="display:flex;gap:2px 16px;flex-wrap:wrap">
                  <Button variant="link" icon="edit" full={false} disabled={busy} onClick={() => open(s)}>
                    {t('fleet.sites.change')}
                  </Button>
                  {many ? (
                    <Button variant="link" icon="close" full={false} disabled={busy} onClick={() => void act(() => api!.close(s.siteId))}>
                      {t('fleet.sites.close')}
                    </Button>
                  ) : null}
                </span>
              </span>
              {s.main ? (
                <span class="row__end">
                  <Pill tone="idle">{t('fleet.sites.main')}</Pill>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
          )}
        </Listing>
        {editing ? null : (
          <Button variant="outline" chevron={false} onClick={() => open(null)}>
            {t('fleet.sites.addCta')}
          </Button>
        )}
      </Card>

      {/* HOW THE VEHICLES WERE USED — a week at a time, by site. 2026-12-27 — a report, so behind a link, and read when it is opened. */}
      {api ? (
        <PastLink title={t('fleet.use.title')} icon="bars">
          <UseReport api={api} />
        </PastLink>
      ) : null}

      {/* WHO WORKS FROM WHERE — only once there is somewhere else to work from. */}
      {many ? (
        <Card title={t('fleet.sites.homesTitle')}>
          <p class="card__note">{t('fleet.sites.homesLead')}</p>
          {[
            { kind: 'vehicle' as const, title: t('fleet.sites.vehicles'), list: view.vehicles },
            { kind: 'driver' as const, title: t('fleet.sites.drivers'), list: view.drivers },
          ].map((group) => (
            <div key={group.kind} style="margin-top:12px">
              <p class="field__label">{group.title}</p>
              {group.list.length === 0 ? <p class="hint">{t('fleet.sites.none')}</p> : null}
              <Listing rows={group.list} words={(h) => [h.name]}>
                {(shown) => (
              <ul class="rows">
                {shown.map((h) => (
                  <li key={h.id} class="row row--static">
                    <span class="row__body">
                      <span class="row__t">{h.name}</span>
                    </span>
                    <span class="row__end">
                      <select class="select" aria-label={t('fleet.sites.homeAria', { name: h.name })} value={h.siteId} disabled={busy} onChange={(e) => void act(() => api!.setHome(group.kind, h.id, e.currentTarget.value))}>
                        {view.sites.map((s) => (
                          <option key={s.siteId} value={s.siteId}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </span>
                  </li>
                ))}
              </ul>
                )}
              </Listing>
            </div>
          ))}
        </Card>
      ) : null}

      {/* 2026-12-02 — yards that hold empty containers: found from here, and what a visitor found said beside their words. */}
      <YardsCard sbg={sbg} />
    </div>
  );
}
