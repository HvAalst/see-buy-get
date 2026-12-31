import type { ComponentChildren } from 'preact';
import { readerLocale, type MessageKey, type Translate } from '../../../shared/i18n';
import type { Screen, TowerActions } from '../useTowerApp';
import type { ZoneSetup, ZoneShapes } from '../zones';
import type { PriceCardTerms, PriceCardView, PriceCardsView } from '../priceCards';
import type { PricingStep } from '../pricingSteps';

/** What every step of zones and prices is given (ZonesAndPricesSteps.tsx): what the server has, and the ways to act and to move on. */
export interface StepCtx {
  zones: ZoneSetup;
  view: PriceCardsView;
  shapes: ZoneShapes | null;
  country: string;
  /** Who else can approve a card here; null where the list could not be had. */
  people: string[] | null;
  me?: string;
  busy: string | null;
  /** One act: refused, it is said above the step and null comes back; else everything as it stands after it. */
  run: (key: string, write: () => Promise<{ error?: unknown }>, message?: string, withShapes?: boolean) => Promise<{ setup: ZoneSetup; cards: PriceCardsView } | null>;
  /** To another step, what was typed saved first. */
  goTo: (key: PricingStep, said?: string) => Promise<void>;
  /** Out of the steps, what was typed saved first: to the page they were opened from, or to another. */
  leaveTo: (screen?: Screen) => Promise<void>;
  api: NonNullable<ReturnType<TowerActions['client']>>['api'];
  entityId: string;
  actions: TowerActions;
  zoneList: Array<{ code: string; name: string }>;
}
export type CardCtx = StepCtx & { card: PriceCardView };
export type TermsCtx = CardCtx & { terms: PriceCardTerms };

/** How a way of pricing is said in these steps: what it means, never what the card is called. */
export const wayKey = (kind: 'zones' | 'fixed'): MessageKey => (kind === 'zones' ? 'tower.zp.way.zones' : 'tower.zp.way.fixed');
export const kindNow = (view: Pick<PriceCardsView, 'mode'>): 'zones' | 'fixed' => (view.mode === 'factors' ? 'zones' : 'fixed');
/** What parcels are priced by until a card starts. */
export const untilThen = (t: Translate, view: PriceCardsView): string => (view.inForce ? t('tower.zp.until.card', { version: view.inForce.version }) : t('tower.zp.until.none'));

export const today = (): string => new Date().toISOString().slice(0, 10);
export const money = (n: number): string => n.toLocaleString(readerLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const Fact = ({ k, children }: { k: string; children: ComponentChildren }) => (
  <div class="cons__fact">
    <dt class="cons__factk">{k}</dt>
    <dd class="cons__factv">{children}</dd>
  </div>
);
