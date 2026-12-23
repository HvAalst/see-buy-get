import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type SbgClient, type SbgError } from '../../../lib/sbg';
import { readerLocale, useT } from '../../../shared/i18n';
import { Button, Card, ErrorNote, Icon, Note } from '../../../shared/ui';
import { countsLine, countsWho, dayMoved, hourSpan, type PeopleCountsView, type PersonCounts } from '../people';

/**
 * 2026-12-08 — WHO DID HOW MUCH ON THE FLOOR (hub plan part 7; the owner, D8: "a. It is common practice that the person who acts
 * is linked to their actions"): the parcels each person received, sorted and loaded on a day, on the hub's clock — the day's
 * totals at a small hub, per hour at a standard hub, per hour and bay at a sort centre. Its owner and supervisors see everybody's;
 * a clerk sees their own. Never hours worked and never pay. A day back and forth, up to today.
 */
export function PeopleCountsCard({ sbg, mdpId }: { sbg: SbgClient | null; mdpId: string | undefined }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<PeopleCountsView | null>(null);
  const [day, setDay] = useState<string | undefined>(undefined);
  const [today, setToday] = useState<string | null>(null);
  const [error, setError] = useState<SbgError | null>(null);

  const load = useCallback(async () => {
    if (!api || !mdpId) return;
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

  if (!view) return error ? <ErrorNote error={error} onRetry={() => void load()} /> : null;
  const shownDay = new Date(`${view.day}T12:00:00Z`).toLocaleDateString(readerLocale(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

  return (
    <Card title={t(view.onlyYours ? 'mdp.counts.titleYours' : 'mdp.counts.title')}>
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
    </Card>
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
