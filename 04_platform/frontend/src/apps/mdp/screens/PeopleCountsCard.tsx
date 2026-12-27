import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type SbgClient, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT } from '../../../shared/i18n';
import { Button, ErrorNote, Icon, Note, OpensRow, Sheet } from '../../../shared/ui';
import { countsLine, countsWho, dayMoved, hourSpan, type PeopleCountsView, type PersonCounts } from '../people';

/**
 * 2026-12-08 — WHO DID HOW MUCH ON THE FLOOR (hub plan part 7; the owner, D8: "a. It is common practice that the person who acts
 * is linked to their actions"): the parcels each person received, sorted and loaded on a day, on the hub's clock — the day's
 * totals at a small hub, per hour at a standard hub, per hour and bay at a sort centre. Its owner and supervisors see everybody's;
 * a clerk sees their own. Never hours worked and never pay. A day back and forth, up to today.
 * 2026-12-27 — a row that opens it (the owner: what is not urgent hides under a link and a slide-up): at a sort centre a day is every
 * person, every hour and every bay, and it stood in full between the settings. Read when it is opened. `mine`: a clerk's own.
 */
export function PeopleCountsCard({ sbg, mdpId, mine = false }: { sbg: SbgClient | null; mdpId: string | undefined; mine?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!sbg || !mdpId) return null;
  return (
    <div class="rows">
      <OpensRow icon="person" title={t(mine ? 'mdp.counts.titleYours' : 'mdp.counts.title')} sub={t(mine ? 'mdp.counts.rowYours' : 'mdp.counts.row')} onOpen={() => setOpen(true)} />
      {open ? <PeopleCountsSheet sbg={sbg} mdpId={mdpId} mine={mine} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function PeopleCountsSheet({ sbg, mdpId, mine, onClose }: { sbg: SbgClient; mdpId: string; mine: boolean; onClose: () => void }) {
  const t = useT();
  const api = useMemo(() => createMdpApi(sbg), [sbg]);
  const [view, setView] = useState<PeopleCountsView | null>(null);
  const [day, setDay] = useState<string | undefined>(undefined);
  const [today, setToday] = useState<string | null>(null);
  const [error, setError] = useState<SbgError | null>(null);

  const load = useCallback(async () => {
    const r = await api.peopleCounts(mdpId, day);
    if (r.error) return setError(r.error);
    setError(null);
    const next = narrow<PeopleCountsView>(r.data);
    setView(next);
    if (!day) setToday(next.day);
  }, [api, mdpId, day]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!view) {
    return (
      <Sheet open onClose={onClose} title={t(mine ? 'mdp.counts.titleYours' : 'mdp.counts.title')}>
        {error ? <ErrorNote error={error} onRetry={() => void load()} /> : <p class="hint">{t('common.loading')}</p>}
      </Sheet>
    );
  }
  const shownDay = new Date(`${view.day}T12:00:00Z`).toLocaleDateString(readerLocale(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

  return (
    <Sheet open onClose={onClose} title={t(view.onlyYours ? 'mdp.counts.titleYours' : 'mdp.counts.title')}>
      <p class="card__note">{t(view.onlyYours ? 'mdp.counts.ledeYours' : 'mdp.counts.lede')}</p>
      <p class="hint">{t('mdp.counts.day', { day: shownDay })}</p>
      {error ? <ErrorNote error={error} /> : null}
      {view.people.length ? (
        <div class="rows" role="list">
          {view.people.map((p, i) => (
            <CountsRow key={`${p.name}-${i}`} person={p} />
          ))}
        </div>
      ) : (
        <Note tone="info" icon="info" title={t('mdp.counts.none')} />
      )}
      <div class="btnrow">
        <Button variant="link" icon="chevronLeft" full={false} onClick={() => setDay(dayMoved(view.day, -1))}>
          {t('mdp.counts.dayBefore')}
        </Button>
        {today && view.day < today ? (
          <Button variant="link" icon="chevronRight" full={false} onClick={() => setDay(dayMoved(view.day, 1) >= today ? undefined : dayMoved(view.day, 1))}>
            {t('mdp.counts.dayAfter')}
          </Button>
        ) : null}
      </div>
      <Button variant="link" icon="check" onClick={onClose}>
        {t('common.done')}
      </Button>
    </Sheet>
  );
}

/** One person's day: who, the three counts, and — where the level keeps them — per hour and per bay. */
function CountsRow({ person }: { person: PersonCounts }) {
  const t = useT();
  return (
    <div class="row row--static" role="listitem">
      <span class="row__ic">
        <Icon name={person.owner ? 'home' : 'person'} size={22} />
      </span>
      <span class="row__body">
        <span class="row__t">{person.you ? t('mdp.counts.whoYou', { who: countsWho(person, t) }) : countsWho(person, t)}</span>
        <span class="row__s">{countsLine(person, t)}</span>
        {(person.hours ?? []).map((h) => (
          <span class="row__s" key={`h${h.hour}`}>
            {`${hourSpan(h.hour)} · ${countsLine(h, t)}`}
          </span>
        ))}
        {(person.bays ?? []).map((b) => (
          <span class="row__s" key={`b${b.bay}`}>
            {t('mdp.counts.bayLine', { bay: b.bay || t('mdp.counts.noBay'), sorted: b.sorted, loaded: b.loaded })}
          </span>
        ))}
      </span>
    </div>
  );
}
