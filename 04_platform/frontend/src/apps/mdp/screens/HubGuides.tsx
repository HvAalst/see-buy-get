import { useState } from 'preact/hooks';
import type { components } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { Button, Note } from '../../../shared/ui';
import { CM, KG } from '../carriers';
import { bagPlaces, carrierHolds, hubLevelOf, type HubLevelName } from '../hubRules';
import { LearnMoreSheet, LearnStepper, type LearnStep } from '../../../shared/tv/LearnMore';

type HubLevelView = components['schemas']['HubLevelView'];
const LEVEL_WORD: Record<HubLevelName, 'mdp.level.is.thin' | 'mdp.level.is.standard' | 'mdp.level.is.sort_centre'> = { thin: 'mdp.level.is.thin', standard: 'mdp.level.is.standard', sort_centre: 'mdp.level.is.sort_centre' };

/*
 * 2026-12-09 — "LEARN MORE" FOR TWO MORE HUB SETTINGS CARDS (the owner: "yes, there are more abstract ones, like 'pallets, cages and
 * crates' and 'Doors and bag size'"). Each on the shared step-through (LearnMore.tsx), drawn with the design system's shapes, with
 * an example the reader changes — worked out by the app's own rules (hubRules.ts), the ones its cards use and its test holds to the
 * server's, never a second copy here. Nothing in an example is saved or sent. The last step opens the card's real sheet, for the
 * hub's owner only, as the card does.
 */

// --- pallets, cages and crates ---

/** A Euro pallet loaded to 1.5 m, rated for a tonne: the example's start. */
const EXAMPLE_PALLET = { lengthCm: 120, widthCm: 80, heightCm: 150, maxKg: 1000 };
const CM_STEP = 10;
const KG_STEP = 100;
type Dims = typeof EXAMPLE_PALLET;

/** A pallet, a roll cage and a crate, each a few shapes, each named under it. */
function DrawnKinds() {
  const t = useT();
  return (
    <div class="carrierguide__kinds" role="group" aria-label={t('mdp.carriersGuide.drawKinds')}>
      <span class="carrierguide__kind">
        <span class="carrierguide__pallet" aria-hidden="true">
          <span class="carrierguide__deck" />
          <span class="carrierguide__feet">
            <span class="carrierguide__foot" />
            <span class="carrierguide__foot" />
            <span class="carrierguide__foot" />
          </span>
        </span>
        <span class="carrierguide__caption">{t('mdp.carriers.kind.pallet')}</span>
      </span>
      <span class="carrierguide__kind">
        <span class="carrierguide__cage" aria-hidden="true">
          <span class="carrierguide__bars" />
          <span class="carrierguide__wheels" />
        </span>
        <span class="carrierguide__caption">{t('mdp.carriers.kind.cage')}</span>
      </span>
      <span class="carrierguide__kind">
        <span class="carrierguide__crate" aria-hidden="true" />
        <span class="carrierguide__caption">{t('mdp.carriers.kind.crate')}</span>
      </span>
    </div>
  );
}

/** A loaded pallet with its three measured sides marked by their numbers, and what it may carry beside it. */
function DrawnSides({ d }: { d: Dims }) {
  const t = useT();
  return (
    <div class="carrierguide__sides" role="group" aria-label={t('mdp.carriersGuide.drawSides')}>
      <span class="carrierguide__loadbox" aria-hidden="true">
        <span class="carrierguide__mark carrierguide__mark--height">{d.heightCm}</span>
        <span class="carrierguide__mark carrierguide__mark--width">{d.widthCm}</span>
      </span>
      <span class="carrierguide__deck" aria-hidden="true" />
      <span class="carrierguide__mark carrierguide__mark--length" aria-hidden="true">
        {d.lengthCm}
      </span>
      <ul class="carrierguide__legend">
        <li>
          {t('mdp.carriers.lengthLabel')}: <b class="mono">{d.lengthCm}</b>
        </li>
        <li>
          {t('mdp.carriers.widthLabel')}: <b class="mono">{d.widthCm}</b>
        </li>
        <li>
          {t('mdp.carriers.heightLabel')}: <b class="mono">{d.heightCm}</b>
        </li>
        <li>
          {t('mdp.carriers.kgLabel')}: <b class="mono">{d.maxKg}</b>
        </li>
      </ul>
    </div>
  );
}

/** This hub, a pallet on its way, another hub. */
function DrawnRoute() {
  const t = useT();
  return (
    <div class="carrierguide__route" role="group" aria-label={t('mdp.carriersGuide.drawRoute')}>
      <span class="carrierguide__hub">{t('mdp.carriersGuide.thisHub')}</span>
      <span class="carrierguide__way" aria-hidden="true">
        <span class="carrierguide__pallet carrierguide__pallet--small">
          <span class="carrierguide__deck" />
        </span>
        <span class="carrierguide__arrow">→</span>
      </span>
      <span class="carrierguide__hub">{t('mdp.carriersGuide.otherHub')}</span>
    </div>
  );
}

const clamp = (v: number, b: { min: number; max: number }) => Math.min(b.max, Math.max(b.min, v));

/** "Learn more about pallets, cages and crates". `canAdd` false for the hub's people, or when the list is full: then `note`. */
export function CarriersGuideSheet({ canAdd, note, onClose, onAddNow }: { canAdd: boolean; note: string; onClose: () => void; onAddNow: () => void }) {
  const t = useT();
  const [d, setD] = useState<Dims>(EXAMPLE_PALLET);
  const holds = carrierHolds(d);
  const change = (key: keyof Dims, by: number) => setD((prev) => ({ ...prev, [key]: clamp(prev[key] + by, key === 'maxKg' ? KG : CM) }));
  const stepper = (key: keyof Dims, label: string) => {
    const b = key === 'maxKg' ? KG : CM;
    const by = key === 'maxKg' ? KG_STEP : CM_STEP;
    return (
      <LearnStepper
        key={key}
        label={label}
        value={String(d[key])}
        lessLabel={t('screens.learn.less', { what: label })}
        moreLabel={t('screens.learn.more', { what: label })}
        onLess={() => change(key, -by)}
        onMore={() => change(key, by)}
        atLeast={d[key] <= b.min}
        atMost={d[key] >= b.max}
      />
    );
  };
  const steps: LearnStep[] = [
    { id: 'what', title: t('mdp.carriersGuide.whatTitle'), drawing: <DrawnKinds />, body: <p class="t-body">{t('mdp.carriersGuide.whatBody')}</p> },
    { id: 'sizes', title: t('mdp.carriersGuide.sizesTitle'), drawing: <DrawnSides d={EXAMPLE_PALLET} />, body: <p class="t-body">{t('mdp.carriersGuide.sizesBody')}</p> },
    {
      id: 'holds',
      title: t('mdp.carriersGuide.holdsTitle'),
      example: t('screens.learn.nothingSaved'),
      drawing: <DrawnSides d={d} />,
      body: (
        <>
          <p class="t-body">{t('mdp.carriersGuide.holdsBody')}</p>
          <p class="hint">{t('mdp.carriersGuide.holdsTry')}</p>
          {stepper('lengthCm', t('mdp.carriers.lengthLabel'))}
          {stepper('widthCm', t('mdp.carriers.widthLabel'))}
          {stepper('heightCm', t('mdp.carriers.heightLabel'))}
          {stepper('maxKg', t('mdp.carriers.kgLabel'))}
          <p class="learn__result" role="status">
            {t('mdp.carriers.holds', { holds: Math.floor(holds.holds), bags: holds.bags })} {t(`mdp.carriers.boundBy.${holds.boundBy}` as const)}
          </p>
        </>
      ),
    },
    {
      id: 'use',
      title: t('mdp.carriersGuide.useTitle'),
      drawing: <DrawnRoute />,
      // 2026-12-10 — what the "Carriers between hubs" card said, folded in here with the card (the owner: "fold 6 in only").
      body: (
        <>
          <p class="t-body">{t('mdp.carriersGuide.useBody')}</p>
          <p class="t-body">{t('mdp.moves.lede')}</p>
          <p class="hint">{t('mdp.carriersGuide.movesWhere', { title: t('mdp.moves.title') })}</p>
        </>
      ),
    },
  ];
  return (
    <LearnMoreSheet
      title={t('mdp.carriersGuide.title')}
      steps={steps}
      onClose={onClose}
      final={
        canAdd ? (
          <Button chevron={false} onClick={onAddNow}>
            {t('mdp.carriersGuide.addNow')}
          </Button>
        ) : (
          <Note tone="info" icon="info" title={note} />
        )
      }
    />
  );
}

// --- doors and bag size ---

/** The most doors drawn one by one; more are said as a number beside them. */
const DOORS_DRAWN = 8;
const DOORS = { min: 1, max: 50 };

/** The hub: a building with its doors, each numbered — how many is said in words as well. */
function DrawnHub({ doors }: { doors: number }) {
  const t = useT();
  const drawn = Math.min(doors, DOORS_DRAWN);
  return (
    <div class="levelguide__hub" role="group" aria-label={t('mdp.levelGuide.drawHub', { doors })}>
      <span class="levelguide__roof" aria-hidden="true" />
      <span class="levelguide__front" aria-hidden="true">
        {Array.from({ length: drawn }, (_, i) => (
          <span key={i} class="levelguide__door">
            {i + 1}
          </span>
        ))}
        {doors > drawn ? <span class="levelguide__more">+{doors - drawn}</span> : null}
      </span>
      <span class="levelguide__said">{t('mdp.level.doors', { count: doors })}</span>
    </div>
  );
}

/** A bag filling: one square per medium parcel it holds, those in it filled, the rest an outline — and the count in words. */
function DrawnBag({ units }: { units: number }) {
  const t = useT();
  const inIt = Math.max(1, Math.round(units * 0.7));
  return (
    <div class="levelguide__bag" role="group" aria-label={t('mdp.levelGuide.drawBag')}>
      <span class="levelguide__cells" aria-hidden="true">
        {Array.from({ length: units }, (_, i) => (
          <span key={i} class={i < inIt ? 'levelguide__cell levelguide__cell--in' : 'levelguide__cell'} />
        ))}
      </span>
      <span class="levelguide__said">{t('mdp.levelGuide.bagFill', { n: inIt, units })}</span>
    </div>
  );
}

/** "Learn more about doors and bag size". `canChange` false for the hub's people: then the owner-only note. */
export function LevelGuideSheet({ view, canChange, onClose, onChangeNow }: { view: HubLevelView; canChange: boolean; onClose: () => void; onChangeNow: () => void }) {
  const t = useT();
  const [doors, setDoors] = useState(view.doors);
  const [units, setUnits] = useState(view.bagUnits);
  const level = hubLevelOf({ sortPerDay: view.sortPerDay, people: view.people, doors });
  const bag = { min: view.bagUnitsMin, max: view.bagUnitsMax };
  const doorsLabel = t('mdp.level.doorsLabel');
  const bagLabel = t('mdp.level.bagLabel');
  const steps: LearnStep[] = [
    { id: 'doors', title: t('mdp.levelGuide.doorsTitle'), drawing: <DrawnHub doors={view.doors} />, body: <p class="t-body">{t('mdp.levelGuide.doorsBody')}</p> },
    { id: 'bag', title: t('mdp.levelGuide.bagTitle'), drawing: <DrawnBag units={view.bagUnitsMin} />, body: <p class="t-body">{t('mdp.levelGuide.bagBody', { units: view.bagUnitsMin })}</p> },
    {
      id: 'why',
      title: t('mdp.levelGuide.whyTitle'),
      example: t('screens.learn.nothingSaved'),
      drawing: (
        <div class="levelguide__pair">
          <DrawnHub doors={doors} />
          <DrawnBag units={units} />
        </div>
      ),
      body: (
        <>
          <ul class="learn__list">
            <li>{t('mdp.levelGuide.whyDoors')}</li>
            <li>{t('mdp.levelGuide.whyBag')}</li>
          </ul>
          <p class="hint">{t('mdp.levelGuide.tryIt')}</p>
          <LearnStepper
            label={doorsLabel}
            value={String(doors)}
            lessLabel={t('screens.learn.less', { what: doorsLabel })}
            moreLabel={t('screens.learn.more', { what: doorsLabel })}
            onLess={() => setDoors((n) => Math.max(DOORS.min, n - 1))}
            onMore={() => setDoors((n) => Math.min(DOORS.max, n + 1))}
            atLeast={doors <= DOORS.min}
            atMost={doors >= DOORS.max}
          />
          <LearnStepper
            label={bagLabel}
            value={String(units)}
            lessLabel={t('screens.learn.less', { what: bagLabel })}
            moreLabel={t('screens.learn.more', { what: bagLabel })}
            onLess={() => setUnits((n) => Math.max(bag.min, n - 1))}
            onMore={() => setUnits((n) => Math.min(bag.max, n + 1))}
            atLeast={units <= bag.min}
            atMost={units >= bag.max}
          />
          <p class="learn__result" role="status">
            {t('mdp.levelGuide.levelThen', { level: t(LEVEL_WORD[level]) })} {t('mdp.levelGuide.placesThen', { places: bagPlaces(units) })}
          </p>
        </>
      ),
    },
    {
      id: 'change',
      title: t('mdp.levelGuide.changeTitle'),
      drawing: <DrawnHub doors={view.doors} />,
      body: (
        <>
          <p class="t-body">{t('mdp.levelGuide.levelNow', { level: t(LEVEL_WORD[view.level]) })}</p>
          <p class="t-body">{t('mdp.levelGuide.changeBody')}</p>
        </>
      ),
    },
  ];
  return (
    <LearnMoreSheet
      title={t('mdp.levelGuide.title')}
      steps={steps}
      onClose={onClose}
      final={
        canChange ? (
          <Button chevron={false} onClick={onChangeNow}>
            {t('mdp.levelGuide.changeNow')}
          </Button>
        ) : (
          <Note tone="info" icon="info" title={t('mdp.level.ownerSays')} />
        )
      }
    />
  );
}
