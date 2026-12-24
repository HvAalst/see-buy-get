import { useState } from 'preact/hooks';
import { Button, Note } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { storePlace } from '../logic';
import type { VendorActions, VendorState } from '../useVendorApp';
import { AddressSheet } from './StoreScreen';

/**
 * 2026-12-24 — A STORE WITH NO ADDRESS IS ASKED FOR IT, on whatever screen it is on (the owner: "the weakness must be fixed").
 *
 * An invoice and a consignment note must name whoever sends with an address, and a store that signed up before the address was asked has
 * none. It is said above every screen until it is given, and the field opens from here with the address its pin stands at filled in, so
 * for most stores it is two taps. My store says the same beside its map, so it is not said twice there.
 */
export function AddressAsk({ state, actions }: { state: VendorState; actions: VendorActions }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!state.vendor || state.vendor.address?.trim() || state.screen === 'store') return null;
  return (
    <div class="acctsetup">
      <Note tone="warn" icon="home" title={t('vendor.store.addressGive')} detail={t('vendor.store.addressGiveDetail')} />
      <Button variant="outline" chevron={false} onClick={() => setOpen(true)}>
        {t('vendor.store.addressType')}
      </Button>
      <AddressSheet open={open} onClose={() => setOpen(false)} state={state} actions={actions} start={storePlace(undefined, state.pinAddress).offer ?? ''} />
    </div>
  );
}
