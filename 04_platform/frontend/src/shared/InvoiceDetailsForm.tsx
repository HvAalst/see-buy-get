import { useState } from 'preact/hooks';
import type { SbgError } from '../lib/sbg';
import type { SelfBillingApi, SelfBillingDetailsPatch } from '../lib/sbg/personas/self-billing';
import { useT, type MessageKey, type Translate } from './i18n';
import { Button } from './ui';
import { Abbreviated } from './ui/Abbr';
import { refusalSentence } from './ui/ErrorNote';

/** What a party's invoices carry, as the server answers it (self-billing.service.ts SelfBillingDetailsView). */
export interface SelfBillingDetails {
  name: string;
  address?: string;
  vatNumber?: string;
  registrationNumber?: string;
  editable: boolean;
  /** 2026-12-23 — what its invoices still lack (backend invoice-details.ts): a server before that says nothing. */
  missing?: Array<'address' | 'vat_number'>;
  /** 2026-12-23 — whether they come first: no shift, and no papers to staff, before what is missing is in. */
  needed?: boolean;
}

export const DETAIL_FIELDS = [
  { key: 'name', label: 'selfBilled.details.name', max: 120 },
  { key: 'address', label: 'selfBilled.details.address', max: 200 },
  { key: 'vatNumber', label: 'selfBilled.details.vatNumber', max: 30 },
  { key: 'registrationNumber', label: 'selfBilled.details.registration', max: 40 },
] as const satisfies ReadonlyArray<{ key: keyof SelfBillingDetailsPatch; label: MessageKey; max: number }>;

const MISSING_WORDS: Record<NonNullable<SelfBillingDetails['missing']>[number], MessageKey> = { address: 'selfBilled.details.address', vat_number: 'selfBilled.details.vatNumber' };

/** What is missing, in words: "Address, VAT number". */
export const missingSaid = (missing: SelfBillingDetails['missing'], t: Translate): string => (missing ?? []).map((m) => t(MISSING_WORDS[m])).join(', ');

/**
 * 2026-12-23 — WHAT A PARTY'S INVOICES CARRY, TO FILL IN: under its invoices (SelfBilledInvoices.tsx), and before its first shift or papers
 * (InvoiceDetailsFirst.tsx), where `first` asks only what is held to there: the address, and how it stands with VAT. The rest stays as it
 * is, and is changed under its invoices.
 */
export function InvoiceDetailsForm({
  save,
  details,
  onSaved,
  onCancel,
  first = false,
}: {
  save: SelfBillingApi['save'];
  details: SelfBillingDetails;
  onSaved: (details: SelfBillingDetails) => void;
  onCancel?: () => void;
  first?: boolean;
}) {
  const t = useT();
  const [draft, setDraft] = useState<Required<SelfBillingDetailsPatch>>({ name: details.name ?? '', address: details.address ?? '', vatNumber: details.vatNumber ?? '', registrationNumber: details.registrationNumber ?? '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fields = first ? DETAIL_FIELDS.filter((f) => f.key === 'address' || f.key === 'vatNumber') : DETAIL_FIELDS;

  const send = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await save(Object.fromEntries(fields.map((f) => [f.key, draft[f.key].trim()])));
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error as SbgError));
    const saved = r.data as SelfBillingDetails;
    // Saved with the address left empty: what is still missing, and the form stays.
    if (first && saved.needed) return setError(t('selfBilled.first.still', { what: missingSaid(saved.missing, t) }));
    onSaved(saved);
  };

  return (
    <form class="fieldform" onSubmit={(e) => void send(e)}>
      {fields.map((f) => (
        <div class="field" key={f.key}>
          <label class="field__label" for={`self-billed-${f.key}`}>
            {t(f.label)}
          </label>
          <input
            id={`self-billed-${f.key}`}
            class={f.key === 'vatNumber' || f.key === 'registrationNumber' ? 'input input--mono' : 'input'}
            value={draft[f.key]}
            maxLength={f.max}
            autocomplete="off"
            spellcheck={false}
            {...(f.key === 'vatNumber' ? { autocapitalize: 'characters' } : {})}
            onInput={(e) => setDraft({ ...draft, [f.key]: e.currentTarget.value })}
          />
        </div>
      ))}
      <p class="hint">
        <Abbreviated text={t('selfBilled.details.vatWhy')} />
      </p>
      {details.missing?.includes('vat_number') ? (
        <p class="hint">
          <Abbreviated text={t('selfBilled.details.noVat')} />
        </p>
      ) : null}
      {error ? (
        <div class="note note--warn" role="alert">
          <p class="note__t">{error}</p>
        </div>
      ) : null}
      <Button type="submit" busy={busy}>
        {t(first ? 'selfBilled.first.save' : 'selfBilled.details.save')}
      </Button>
      {onCancel ? (
        <Button variant="link" icon="close" full={false} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      ) : null}
    </form>
  );
}
