import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { SbgClient } from '../lib/sbg';
import { createSelfBillingApi, type SelfBilledKind, type SelfBillingApi } from '../lib/sbg/personas/self-billing';
import { useT } from './i18n';
import { InvoiceDetailsForm, missingSaid, type SelfBillingDetails } from './InvoiceDetailsForm';
import type { SelfBillingView } from './SelfBilledInvoices';
import { Button, Note, Sheet } from './ui';
import { Abbreviated } from './ui/Abbr';

/**
 * 2026-12-23 — INVOICE DETAILS FIRST (the owner: "we can make it mandatory right? like not being able to continue/start the process of
 * using our paid service"). Where a courier starts a shift and a shop or a hub sends its papers: while their invoices still lack an address
 * or a word on their VAT number, those two are asked right there, once, and what they came for follows as soon as they are saved. The server
 * holds the same (self-billing.service.ts needed), so a phone that could not read it is stopped there and asked then (`again`).
 */
export interface DetailsFirst {
  details: SelfBillingDetails | null;
  save: SelfBillingApi['save'] | null;
  setDetails: (d: SelfBillingDetails) => void;
}

/** What is asked first, while anything is: read when `on`, and again each time `again` moves. Not read, or not needed: nothing. */
export function useDetailsFirst(sbg: SbgClient | null | undefined, kind: SelfBilledKind, id: string | undefined, on = true, again = 0): DetailsFirst {
  const api = useMemo(() => (sbg && id ? createSelfBillingApi(sbg, kind, id) : null), [sbg, kind, id]);
  const [details, setDetails] = useState<SelfBillingDetails | null>(null);
  useEffect(() => {
    if (!api || !on) return;
    let live = true;
    void api.view().then((r) => {
      if (live && !r.error) setDetails((r.data as SelfBillingView | undefined)?.details ?? null);
    });
    return () => {
      live = false;
    };
  }, [api, on, again]);
  return { details: details?.needed ? details : null, save: api?.save ?? null, setDetails };
}

/** The form with why it is asked while it comes first; else what they came for. */
export function InvoiceDetailsFirst({ first, children }: { first: DetailsFirst; children: ComponentChildren }) {
  const t = useT();
  if (!first.details || !first.save) return <>{children}</>;
  return (
    <div class="fieldform" data-details-first>
      <h3 class="t-label">{t('selfBilled.first.title')}</h3>
      <p class="t-body">
        <Abbreviated text={t('selfBilled.first.why')} />
      </p>
      <InvoiceDetailsForm first save={first.save} details={first.details} onSaved={first.setDetails} />
    </div>
  );
}

/**
 * The fleet office's own, on its first screen: no driver of its starts a shift before they are in, and a driver cannot fill them in. A live
 * fact, so it is never dismissed: it goes once they are saved.
 */
export function FleetDetailsFirst({ sbg, did }: { sbg: SbgClient | null; did: string | undefined }) {
  const t = useT();
  const first = useDetailsFirst(sbg, 'fleet', did);
  const [open, setOpen] = useState(false);
  if (!first.details) return null;
  return (
    <>
      <Note tone="warn" icon="warning" title={t('selfBilled.first.fleetTitle')} detail={t('selfBilled.first.still', { what: missingSaid(first.details.missing, t) })} />
      <Button chevron={false} onClick={() => setOpen(true)}>
        {t('selfBilled.first.go')}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('selfBilled.first.go')}>
        <InvoiceDetailsFirst first={first}>{null}</InvoiceDetailsFirst>
      </Sheet>
    </>
  );
}
