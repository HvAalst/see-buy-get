import { readerLocale, useT } from '../../../shared/i18n';
import { countryNameIn } from '../../../shared/documents/documents';
import type { components } from '../../../lib/sbg';

/*
 * 2026-12-11 — THE CODE OF CONDUCT A CLEARING AGENT AGREES TO, FOR ITS COMPANY (the clearing-agent plan, part 6). Asked where it
 * publishes what it clears, before that is sent: the code's lines for its country, each opened on its public page, and one tick.
 * Once agreed it is said beside the form — when, and by whom of its people. A version since that asks again is said as such:
 * until the company agrees, it is not listed where traders look for an agent. Written with the console's own parts, as the form
 * it sits in is.
 */

export type ConductStanding = components['schemas']['ConductStanding'];
type ConductDocument = ConductStanding['documents'][number];

/** The versions on screen, by line key: what the offer sends when the box is ticked. */
export function conductVersions(standing: Pick<ConductStanding, 'documents'>): Record<string, number> {
  return Object.fromEntries(standing.documents.map((d) => [d.key, d.number]));
}

const dayOf = (at: string) => new Date(at).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short', year: 'numeric' });

/** Where it stands, and — where it must agree — the code's lines and the tick. */
export function ConductAgree({ standing, ticked, onTick }: { standing: ConductStanding; ticked: boolean; onTick: (ticked: boolean) => void }) {
  const t = useT();
  const lineName = (d: ConductDocument) => (d.country ? t('business.conduct.forCountry', { title: d.title, country: countryNameIn(d.country, readerLocale() ?? 'en') }) : d.title);
  if (!standing.needed) {
    return standing.agreedAt ? (
      <p class="chint">
        {standing.agreedBy ? t('business.conduct.kept', { date: dayOf(standing.agreedAt), who: standing.agreedBy }) : t('business.conduct.keptNoName', { date: dayOf(standing.agreedAt) })}{' '}
        <a href={standing.documents[0]?.path ?? '/conduct/'} target="_blank" rel="noopener">
          {t('business.conduct.read')}
        </a>
      </p>
    ) : null;
  }
  return (
    <div class="cfield">
      <span class="cfield__label">{t('business.conduct.title')}</span>
      <p class="chint">{t(standing.agreedAt ? 'business.conduct.again' : 'business.conduct.lede')}</p>
      <div class="twr-panelend">
        {standing.documents.map((d) => (
          <a key={d.key} class="cbtn cbtn--ghost cbtn--sm" href={d.path} target="_blank" rel="noopener">
            {t('business.conduct.readLine', { title: lineName(d), number: d.number })}
          </a>
        ))}
      </div>
      <label class="docs__check">
        <input type="checkbox" checked={ticked} onChange={(e) => onTick(e.currentTarget.checked)} />
        <span>
          <b>{t('business.conduct.tick')}</b>
        </span>
      </label>
    </div>
  );
}
