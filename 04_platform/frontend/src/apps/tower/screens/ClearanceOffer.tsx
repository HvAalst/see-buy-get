import { useEffect, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ConductAgree, conductVersions, type ConductStanding } from '../../business/screens/ConductParts';
import { ConsoleAction } from '../ConsoleAction';
import { ConsoleSelect } from '../ConsoleSelect';
import { CLEARANCE_SPECIALISMS } from '../imports';

/** What a company says it clears, as its page carries it. */
export interface OfferSaid {
  specialisms: string[];
  places: string[];
  words?: string;
}

/** What is sent when it is saved: the offer, and the code of conduct where this company must agree to it first. */
export interface OfferBody extends OfferSaid {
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
 */
export function ClearanceOffer({ said, handle, conduct, busy, error, onSave }: { said?: OfferSaid; handle?: string; conduct?: ConductStanding; busy: boolean; error?: string | null; onSave: (body: OfferBody) => Promise<boolean> }) {
  const t = useT();
  const from = (o?: OfferSaid) => ({ specialisms: o?.specialisms ?? [], places: (o?.places ?? []).join(', '), words: o?.words ?? '' });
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

          <div class="twr-knobs__row">
            <label class="twr-knob cfield">
              <span class="cfield__label">{t('tower.imports.f.offerPlaces')}</span>
              <input class="cinput" value={form.places} onInput={(e) => setForm({ ...form, places: (e.target as HTMLInputElement).value })} />
            </label>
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
                  places: form.places
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean),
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
