import { useRef } from 'preact/hooks';
import { useT } from '../../shared/i18n';
import { ConsolePick } from './ConsolePick';
import { countryNameOf } from './presence';
import { holdsEvery, pickable } from './staffCountries';
import type { TowerActions, TowerState } from './useTowerApp';

/**
 * 2026-11-01 — THE COUNTRY PICKER: read the lists in one of your countries, or in all of them. Offered only with more than
 * one to pick from; somebody who works in a single country is already in it, and sees its name.
 *
 * 2026-12-23 — and always while one is picked, with every country it has offered since the console opened: the lists it is filled from are
 * narrowed to the country picked, so for staff who work everywhere it took itself away at the first pick, and only signing out brought
 * every country back.
 */
export function CountryPick({ state, actions }: { state: Pick<TowerState, 'who' | 'catalogue' | 'entities' | 'presence' | 'picked'>; actions: Pick<TowerActions, 'pickCountry'> }) {
  const t = useT();
  const mine = state.who?.countries;
  const nameOf = (code: string) => countryNameOf(code, state.catalogue);
  const seen = useRef(new Set<string>());
  for (const row of [...(state.entities ?? []), ...(state.presence ?? [])]) if (row.jurisdiction) seen.current.add(row.jurisdiction);
  const choices = pickable(mine, [...seen.current], state.picked);
  if (!choices.length) {
    return mine && !holdsEvery(mine) && mine.length === 1 ? <span class="ctag ctag--quiet" title={t('tower.countries.onlyHint')}>{nameOf(mine[0])}</span> : null;
  }
  return (
    <span class="cons__countrypick" title={t('tower.countries.pickerHint')}>
      <ConsolePick
        bare
        small
        label={t('tower.countries.picker')}
        hint={t('tower.countries.pickerHint')}
        value={state.picked ?? ''}
        onChange={(v) => void actions.pickCountry(v || null)}
        options={[{ value: '', label: t(holdsEvery(mine) ? 'tower.countries.allCountries' : 'tower.countries.allMine') }, ...choices.map((c) => ({ value: c, label: nameOf(c), tag: c }))]}
      />
    </span>
  );
}
