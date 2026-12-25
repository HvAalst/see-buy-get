import { useT } from '../../../shared/i18n';
import type { TowerActions, TowerState } from '../useTowerApp';
import { StaffPanel } from './NetworkScreen';

/**
 * 2026-12-25 — WHO IS ON STAFF, ON A PAGE OF ITS OWN (the owner: "can there be an environment where all staff members are
 * managed? Or is that only with my name and setup key?"). The list was there, at the foot of "At a glance", and was not
 * found. A console's people are looked for under their own name in the menu, so the same panel opens here too, already
 * open. It is administration's, as the panel is (staffRoles.ts); a company's own sign-ins are kept with the company, and
 * the words above the list say where.
 */
export function StaffScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const who = state.who?.mode === 'operator' ? state.who : null;
  return (
    <>
      <div class="cons__head">
        <h1 class="cons__title">{t('tower.staff.title')}</h1>
        <p class="cons__lede">{t('tower.staff.pageLede')}</p>
      </div>
      {who ? <StaffPanel actions={actions} named={Boolean(who.named)} mine={who.countries} catalogue={state.catalogue} startOpen /> : null}
    </>
  );
}
