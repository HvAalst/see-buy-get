import { useT } from '../../../shared/i18n';
import type { TowerActions, TowerState } from '../useTowerApp';

/**
 * 2026-12-25 — A COMPANY'S PAGE WITH NO COMPANY OPEN: the list is still being read, or the country looked at has no company
 * of ours (its pages stay on the screen when a country without one is picked). Said, with the way to the companies — never
 * the page of the company looked at before, under a heading that no longer names it.
 */
export function NoCompanyOpen({ state, actions }: { state: Pick<TowerState, 'entities' | 'who'>; actions: Pick<TowerActions, 'go'> }) {
  const t = useT();
  if (state.entities === null) return <p class="cons__empty">{t('tower.companies.loading')}</p>;
  return (
    <div class="cons__empty">
      <p class="cons__emptyt">{t('tower.co.none.title')}</p>
      <p>{t('tower.co.none.body')}</p>
      {/* A company's own login reaches the list only where it has several (the group's): one alone has nowhere to go back to. */}
      {state.who?.mode === 'operator' || state.entities.length > 1 ? (
        <p>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => actions.go('companies')}>
            {t('tower.nav.companies')}
          </button>
        </p>
      ) : null}
    </div>
  );
}
