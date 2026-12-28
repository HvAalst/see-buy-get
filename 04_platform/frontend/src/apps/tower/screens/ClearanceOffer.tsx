import { useEffect, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ClearancePlaceSheet } from '../../../shared/ui/ClearancePlaceSheet';
import { PLACE_ICON, type ClearancePlaceKind } from '../../../shared/clearancePlaces';
import { Icon } from '../../../shared/ui/Icon';
import { ConductAgree, conductVersions, type ConductStanding } from '../../business/screens/ConductParts';
import { ConsoleAction } from '../ConsoleAction';
import { ConsoleSelect } from '../ConsoleSelect';
import { CLEARANCE_SPECIALISMS } from '../imports';

/** What a company says it clears, as its page carries it. */
export interface OfferSaid {
  specialisms: string[];
  places: string[];
  /** 2026-12-28 — those of them picked on the map, in full. */
  picked?: PickedPlace[];
  words?: string;
}

/** A place picked on the map, as a line in this form needs it. */
export interface PickedPlace {
  placeId: string;
  kind: ClearancePlaceKind;
  name: string;
  countries: string[];
}

/** What is sent when it is saved: the offer, and the code of conduct where this company must agree to it first. */
export interface OfferBody {
  specialisms: string[];
  /** The words written for a place that is not on the map. */
  places: string[];
  placeIds?: string[];
  words?: string;
  conduct?: { versions: ReturnType<typeof conductVersions> };
}

/**
 * "WHAT YOU CLEAR" — a company's own line in the public list of clearing agents.
 *
 * The one asserted thing in this design, and its hint says so: everything else about an agent is derived from the record, and a
 * claim shown as a finding would undo the page's whole worth. It starts from the claim as the page already carries it.
 *
 * 2026-12-25 — moved out of the Imports screen into a part of its own: in the Business app an agent keeps it on its Clearing desk,
 * beside its record, and the console's Imports draws it as before. `onSave` says whether it went through; the form closes on a yes.
 *
 * 2026-12-28 — the places are picked on the same map a trader picks from (ClearancePlaceSheet.tsx), one by one, each to be taken off
 * again: they were one line of words with commas between them, and a trader's own word for a port had to happen to be in it.
 */
export function ClearanceOffer({ said, handle, conduct, busy, error, onSave }: { said?: OfferSaid; handle?: string; conduct?: ConductStanding; busy: boolean; error?: string | null; onSave: (body: OfferBody) => Promise<boolean> }) {
  const t = useT();
  const from = (o?: OfferSaid) => {
    const picked = o?.picked ?? [];
    const names = new Set(picked.map((p) => p.name));
    return { specialisms: o?.specialisms ?? [], picked, own: (o?.places ?? []).filter((p) => !names.has(p)), words: o?.words ?? '' };
  };
  const [mapOpen, setMapOpen] = useState(false);
  const [form, setForm] = useState(from(said));
  /** 2026-12-11 (part 6) — the code of conduct ticked, where the company must agree before what it clears is published. */
  const [tick, setTick] = useState(false);
  // Read again after a save: the form follows what the page says now, never the other way round.
  const key = JSON.stringify(said ?? null);
  useEffect(() => {
    if (said) setForm(from(said));
  }, [key]);
  const mustTick = Boolean(conduct?.needed && !tick);
  return (
    <ConsoleAction title={t('tower.imports.offerTitle')} hint={handle ? '@' + handle : t('tower.imports.offerLine')}>
      {(close) => (
        <>
          <p class="cons__lede">{t('tower.imports.offerHint')}</p>

          {/* Not a <label>: the control is a button, and a label wrapping a button either does nothing
              or fires it twice depending on the browser. */}
          <div class="cfield">
            <span class="cfield__label">{t('tower.imports.f.offerSpecialisms')}</span>
            <ConsoleSelect
              label={t('tower.imports.f.offerSpecialisms')}
              options={CLEARANCE_SPECIALISMS.map((sp) => ({ value: sp, label: t(`home.agents.spec.${sp}` as never) }))}
              chosen={form.specialisms}
              onChange={(specialisms) => setForm({ ...form, specialisms })}
              placeholder={t('tower.imports.offerPick')}
              summary={t('tower.imports.offerChosen', { n: form.specialisms.length, all: CLEARANCE_SPECIALISMS.length })}
              removeLabel={(what) => t('tower.imports.offerRemove', { what })}
            />
          </div>

          <div class="cfield">
            <span class="cfield__label">{t('tower.imports.f.offerPlaces')}</span>
            {form.picked.length + form.own.length ? (
              <div class="cselect__chosen">
                {form.picked.map((p) => (
                  <span key={p.placeId} class="cselect__chip">
                    <Icon name={PLACE_ICON[p.kind]} size={16} /> <bdi>{p.name}</bdi>
                    <button type="button" class="cselect__chipx" aria-label={t('tower.imports.offerRemove', { what: p.name })} onClick={() => setForm({ ...form, picked: form.picked.filter((x) => x.placeId !== p.placeId) })}>
                      <Icon name="close" size={12} />
                    </button>
                  </span>
                ))}
                {form.own.map((w) => (
                  <span key={w} class="cselect__chip">
                    <bdi>{w}</bdi>
                    <button type="button" class="cselect__chipx" aria-label={t('tower.imports.offerRemove', { what: w })} onClick={() => setForm({ ...form, own: form.own.filter((x) => x !== w) })}>
                      <Icon name="close" size={12} />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            <button type="button" class="cbtn" onClick={() => setMapOpen(true)}>
              <Icon name="pin" size={16} /> {t('tower.imports.offerPlacesMap')}
            </button>
            <ClearancePlaceSheet
              open={mapOpen}
              onClose={() => setMapOpen(false)}
              title={t('tower.imports.f.offerPlaces')}
              searchId="offer-place-search"
              many
              chosen={form.picked.map((p) => p.placeId)}
              onChoose={(p) => setForm((f) => ({ ...f, picked: f.picked.some((x) => x.placeId === p.placeId) ? f.picked.filter((x) => x.placeId !== p.placeId) : [...f.picked, { placeId: p.placeId, kind: p.kind, name: p.name, countries: p.countries }] }))}
              onWords={(w) => setForm((f) => ({ ...f, own: f.own.includes(w) ? f.own : [...f.own, w] }))}
            />
          </div>

          <div class="twr-knobs__row">
            <label class="twr-knob cfield">
              <span class="cfield__label">{t('tower.imports.f.offerWords')}</span>
              <input class="cinput" value={form.words} onInput={(e) => setForm({ ...form, words: (e.target as HTMLInputElement).value })} />
            </label>
          </div>

          {/* 2026-12-11 — the code of conduct, agreed for the company before what it clears is published (part 6). */}
          {conduct ? <ConductAgree standing={conduct} ticked={tick} onTick={setTick} /> : null}

          {/* Why it did not go through, in the form it was sent from: behind this sheet nobody reads it. */}
          {error ? (
            <p class="cerr" role="alert">
              <Abbreviated text={error} />
            </p>
          ) : null}
          <div class="twr-panelend">
            {form.specialisms.length === 0 ? <span class="chint">{t('tower.imports.offerNeedOne')}</span> : null}
            {mustTick ? <span class="chint">{t('business.conduct.needTick')}</span> : null}
            <button
              type="button"
              class="cbtn cbtn--primary"
              disabled={form.specialisms.length === 0 || busy || mustTick}
              onClick={() =>
                void onSave({
                  specialisms: form.specialisms,
                  places: form.own,
                  ...(form.picked.length ? { placeIds: form.picked.map((p) => p.placeId) } : {}),
                  ...(form.words.trim() ? { words: form.words.trim() } : {}),
                  ...(conduct?.needed && tick ? { conduct: { versions: conductVersions(conduct) } } : {}),
                }).then((ok) => {
                  if (!ok) return;
                  setTick(false);
                  close();
                })
              }
            >
              {t('tower.imports.offerSave')}
            </button>
          </div>
        </>
      )}
    </ConsoleAction>
  );
}
