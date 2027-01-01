import { useEffect, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { onStaffAsk, takeStaffAsk, type StaffAsk } from '../staffSteps';
import type { TowerActions, TowerState } from '../useTowerApp';
import { StaffPanel } from './NetworkScreen';
import { StaffSteps } from './StaffSteps';

/**
 * 2026-12-25 — WHO IS ON STAFF, ON A PAGE OF ITS OWN (the owner: "can there be an environment where all staff members are
 * managed? Or is that only with my name and setup key?"). The list was there, at the foot of "At a glance", and was not
 * found. A console's people are looked for under their own name in the menu, so the same panel opens here too, already
 * open. It is administration's, as the panel is (staffRoles.ts); a company's own sign-ins are kept with the company, and
 * the words above the list say where.
 *
 * 2027-01-01 — and the steps for a new colleague open in its place (StaffSteps.tsx): from the button here, from "At a
 * glance", from a notice, and from a country that has nobody to be the second person.
 */
export function StaffScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const who = state.who?.mode === 'operator' ? state.who : null;
  const [open, setOpen] = useState<{ ask: StaffAsk; seq: number } | null>(() => {
    const ask = takeStaffAsk();
    return ask ? { ask, seq: 0 } : null;
  });
  const openSteps = (ask: StaffAsk) => setOpen((was) => ({ ask, seq: (was?.seq ?? 0) + 1 }));
  useEffect(
    () =>
      onStaffAsk(() => {
        const ask = takeStaffAsk();
        if (ask) openSteps(ask);
      }),
    [],
  );
  const named = Boolean(who?.named);
  if (who && named && open) return <StaffSteps key={open.seq} actions={actions} catalogue={state.catalogue} ask={open.ask} onLeave={() => setOpen(null)} />;
  return (
    <>
      <div class="cons__head">
        <h1 class="cons__title">{t('tower.staff.title')}</h1>
        <p class="cons__lede">{t('tower.staff.pageLede')}</p>
      </div>
      {who ? <StaffPanel actions={actions} named={named} mine={who.countries} catalogue={state.catalogue} startOpen onSteps={named ? openSteps : undefined} /> : null}
    </>
  );
}
