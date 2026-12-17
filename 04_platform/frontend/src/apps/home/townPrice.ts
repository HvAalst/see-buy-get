import { formatMoney } from '../../shared/i18n';

/**
 * A counter price: whole where it is whole (KES 300), with its cents where it has them (€4.50). Its own file (2026-12-17): the front
 * page's price quote says it, and the town page that also says it is fetched lazily (lazyScreens.ts TownLazy).
 */
export const townPrice = (amount: number, currency: string) => formatMoney(amount, currency, Number.isInteger(amount) ? 0 : undefined);
