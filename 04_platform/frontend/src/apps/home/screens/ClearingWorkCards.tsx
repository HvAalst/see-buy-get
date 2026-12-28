import { useEffect, useState } from 'preact/hooks';
import { Card, Icon } from '../../../shared/ui';
import { readerLocale, useT } from '../../../shared/i18n';
import { openClearingJobs, type OpenClearingJob } from '../api';

/*
 * 2026-12-28 — THE FINDER'S OTHER HALF (the owner: "if there is no clearance agent yet, should they not just be told, but also shouldn't
 * we advertise it for registered clearance agents to take the clearance job?"). Whoever needs goods cleared puts the clearing out in the
 * Business app, where its import, its export or its load is; and a clearing agent who reads this page sees that there is work, and where.
 */

/** The way to put it out: beside the list, and first of all where the list is empty. */
export function AgentsComeToYou({ nobody = false }: { nobody?: boolean }) {
  const t = useT();
  return (
    <Card>
      <h2 class="agents__name">{t('home.agents.jobs.askTitle')}</h2>
      <p>{t('home.agents.jobs.askBody')}</p>
      {nobody ? <p class="card__note">{t('home.agents.jobs.askNobody')}</p> : null}
      <a class="btn btn--link" href="/business/?go=trade" data-tap="business">
        <Icon name="badge" size={20} class="btn__ic" />
        <span>{t('home.agents.jobs.askGo')}</span>
      </a>
    </Card>
  );
}

/** How many are named; the rest are a number. */
const SHOWN = 5;

/** For a clearing agent: the open work at the place asked about, in its country, or anywhere. What the goods are is read in the app. */
export function WorkForAgents({ placeId, place, country, countryName }: { placeId?: string; place: string; country: string; countryName: (code: string) => string }) {
  const t = useT();
  const [jobs, setJobs] = useState<OpenClearingJob[] | null>(null);
  useEffect(() => {
    let live = true;
    void openClearingJobs({ placeId, country }).then((got) => live && setJobs(got));
    return () => {
      live = false;
    };
  }, [placeId, country]);
  if (!jobs) return null;
  const day = (ymd: string) => new Date(ymd).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return (
    <Card>
      <h2 class="agents__name">{t('home.agents.jobs.agentTitle')}</h2>
      {jobs.length ? (
        <>
          <p>{place ? t('home.agents.jobs.openAt', { n: jobs.length, place }) : t('home.agents.jobs.open', { n: jobs.length })}</p>
          <ul class="agents__work">
            {jobs.slice(0, SHOWN).map((j) => (
              <li key={j.jobId}>
                <strong>
                  <bdi>{j.place}</bdi>, {countryName(j.country)}
                </strong>
                <span class="card__note">
                  {j.kinds.length ? j.kinds.map((k) => t(`home.agents.spec.${k}` as never)).join(', ') : t('home.agents.jobs.ordinary')}
                  {j.wantedBy ? ` · ${t('home.agents.jobs.by', { date: day(j.wantedBy) })}` : ''}
                </span>
              </li>
            ))}
          </ul>
          {jobs.length > SHOWN ? <p class="card__note">{t('home.agents.jobs.more', { n: jobs.length - SHOWN })}</p> : null}
        </>
      ) : (
        <p>{t('home.agents.jobs.none')}</p>
      )}
      <a class="btn btn--link" href="/business/?go=desk" data-tap="business">
        <Icon name="badge" size={20} class="btn__ic" />
        <span>{t(jobs.length ? 'home.agents.jobs.agentGo' : 'home.agents.jobs.agentJoin')}</span>
      </a>
    </Card>
  );
}
