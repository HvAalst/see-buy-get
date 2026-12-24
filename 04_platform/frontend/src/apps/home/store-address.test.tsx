import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import type { AddressFormat } from '../../shared/account/address';
import { EMPTY_JOIN, roleById, type JoinForm } from './logic';
import { JoinScreen } from './screens/JoinScreen';

/*
 * 2026-12-24 — A STORE SAYS ITS ADDRESS WHEN IT SIGNS UP: its invoices and consignment notes must carry it, and it was a line a store
 * could leave empty. Asked in the parts its own country writes an address in, and only of a store.
 */
const addressFormat: AddressFormat = { country: 'NL', fields: [{ key: 'street', required: true }, { key: 'postcode', required: true }, { key: 'town', required: true }] };
const render = (id: string, form: Partial<JoinForm> = {}) =>
  renderToString(
    <JoinScreen
      state={{ role: roleById(id), step: 'about', form: { ...EMPTY_JOIN, country: 'NL', ...form }, busy: null, countries: [], countriesState: 'idle', issuedCode: null, points: [] } as never}
      actions={{ setForm: () => undefined } as never}
    />,
  );

describe('a store’s address at sign-up', () => {
  it('is asked, with why, and is not a line it may skip', () => {
    const html = render('vendor', { displayName: 'Kerkstraat Shop' });
    expect(html).toContain(t('home.join.about.storeAddress'));
    expect(html).toContain(t('home.join.about.storeAddressHint'));
    expect(html).toContain('aria-labelledby="store-address-title"');
    expect(html).toContain(t('home.block.addressStore'));
    expect(render('vendor', { displayName: 'Kerkstraat Shop', addressFormat, address: { country: 'NL', street: 'Kerkstraat 12', postcode: '1017 GA', town: 'Amsterdam' } })).not.toContain(t('home.block.addressStore'));
  });

  it('is asked of a store alone: a driver and a hub give their places as they did', () => {
    for (const id of ['driver', 'mdp', 'pudo']) expect(render(id)).not.toContain(t('home.join.about.storeAddressHint'));
  });
});
