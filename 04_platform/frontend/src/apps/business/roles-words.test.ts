import { describe, expect, it } from 'vitest';
import './english';
import { t } from '../../shared/i18n';
import { enHelpApp } from '../../shared/i18n/catalogs/en.help-app';

/*
 * 2026-12-25 — WHAT A ROLE IS SAID TO DO. The owner's rule: SeeBuyGet keeps quotations, never a business's payments. The
 * Finance role said it was "the person your payments will be connected through", which promised what the platform does
 * not do. A role's line says the work, and none of them speaks of payments; the help on a business's people says the same.
 */
describe('what a role in a business is said to do', () => {
  it('promises no payments: Finance is for whoever keeps the quotations and invoices', () => {
    for (const role of ['owner', 'booker', 'finance', 'viewer'] as const) expect(t(`business.role.${role}Sub`)).not.toMatch(/payment/i);
    expect(t('business.role.financeSub')).toMatch(/quotations and invoices/);
    expect(enHelpApp['help.business-people.step2']).toMatch(/quotations and invoices/);
    expect(enHelpApp['help.business-people.step2']).not.toMatch(/payment/i);
  });
});
