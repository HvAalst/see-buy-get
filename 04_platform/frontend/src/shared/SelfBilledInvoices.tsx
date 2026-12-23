import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { SbgClient, SbgError } from '../lib/sbg';
import { createSelfBillingApi, type SelfBilledKind, type SelfBillingApi, type SelfBillingDetailsPatch } from '../lib/sbg/personas/self-billing';
import { formatMoney, useT, type MessageKey } from './i18n';
import { onLaunch } from './launch';
import { monthSaid } from './MonthlyInvoices';
import { useBringIntoSight } from './soughtBox';
import { Button, Card, Icon } from './ui';
import { Abbreviated } from './ui/Abbr';
import { refusalSentence } from './ui/ErrorNote';
import { pageGot, PaperSheet, usePaper } from './ui/PaperSheet';

/** One invoice as the server lists it (self-billing.ts on the server). */
export interface SelfBilledRow {
  invoiceId: string;
  number: string;
  test: boolean;
  month: string;
  issuedAt: string;
  currency: string;
  gross: number;
  vat: 'included' | 'reverse' | 'none';
}

export interface SelfBillingDetails {
  name: string;
  address?: string;
  vatNumber?: string;
  registrationNumber?: string;
  editable: boolean;
  /** 2026-12-23 — what its invoices still lack (backend invoice-details.ts): a server before that says nothing. */
  missing?: Array<'address' | 'vat_number'>;
}

export interface SelfBillingView {
  on: boolean;
  details: SelfBillingDetails;
  invoices: SelfBilledRow[];
}

export const SELF_BILLED_VAT_WORDS: Record<SelfBilledRow['vat'], MessageKey> = {
  included: 'selfBilled.vat.included',
  reverse: 'selfBilled.vat.reverse',
  none: 'selfBilled.vat.none',
};

const FIELDS = [
  { key: 'name', label: 'selfBilled.details.name', max: 120 },
  { key: 'address', label: 'selfBilled.details.address', max: 200 },
  { key: 'vatNumber', label: 'selfBilled.details.vatNumber', max: 30 },
  { key: 'registrationNumber', label: 'selfBilled.details.registration', max: 40 },
] as const satisfies ReadonlyArray<{ key: keyof SelfBillingDetailsPatch; label: MessageKey; max: number }>;

const SHOWN = 6;

const MISSING_WORDS: Record<NonNullable<SelfBillingDetails['missing']>[number], MessageKey> = { address: 'selfBilled.details.address', vat_number: 'selfBilled.details.vatNumber' };

/** What on the card a notice asked for (`?invoices=`): `details`, opened to fill in, or one invoice by its id; and which link it was. */
export interface SoughtInvoices {
  what: string;
  seq: number;
}

/** The element a link to the details brings into sight. */
const DETAILS_ID = 'self-billed-details';

/**
 * 2026-12-22 — THE INVOICES WE MAKE FOR YOU (self-billing; the owner: "it should be standard wired when a country is switched
 * on"). Where a hub, a courier, a fleet, a shop or a partner reads what it earned: once a month the company of ours that owes it
 * makes its invoice for the month before, on its behalf, and it reads each as it prints. Beside them, what they carry: its
 * name, address, VAT number and registration number, as a shop's tax number sits beside its tax invoices. Shows nothing to
 * whoever the server refuses (a counter person, a hub hand not let read the earnings), and nothing where there is nothing to
 * say: no invoice yet and the country not making them.
 *
 * 2026-12-23 — what the invoices still lack is said above the details, and the reminder in the month's last days opens them to
 * fill in, in one tap (`?invoices=details`); the notice of a new invoice opens that invoice.
 */
export function SelfBilledInvoices({ sbg, kind, id, look = 'app' }: { sbg: SbgClient | null; kind: SelfBilledKind; id: string | undefined; look?: 'app' | 'console' }) {
  const api = useMemo(() => (sbg && id ? createSelfBillingApi(sbg, kind, id) : null), [sbg, kind, id]);
  const [sought, setSought] = useState<SoughtInvoices | null>(null);
  useEffect(() => onLaunch('invoices', (what) => setSought((was) => ({ what, seq: (was?.seq ?? 0) + 1 }))), []);
  if (!api) return null;
  return <SelfBilledCard api={api} look={look} sought={sought} />;
}

/** The card itself, from any client that answers the three calls — for the test. */
export function SelfBilledCard({ api, look = 'app', sought = null }: { api: Pick<SelfBillingApi, 'view' | 'page' | 'save'>; look?: 'app' | 'console'; sought?: SoughtInvoices | null }) {
  const t = useT();
  const [view, setView] = useState<SelfBillingView | null>(null);
  const [state, setState] = useState<'reading' | 'shown' | 'failed' | 'hidden'>('reading');
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Required<SelfBillingDetailsPatch>>({ name: '', address: '', vatNumber: '', registrationNumber: '' });
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const paper = usePaper();

  const read = () => {
    setState('reading');
    void api.view().then((r) => {
      const err = r.error as SbgError | undefined;
      // Not this caller's to read: nothing is shown, as a card the person cannot use is no card.
      if (err?.code === 'FORBIDDEN') return setState('hidden');
      const data = r.data as SelfBillingView | undefined;
      if (err || !data || !Array.isArray(data.invoices)) return setState('failed');
      setView(data);
      setState('shown');
    });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(read, []);

  const startEdit = (d: SelfBillingDetails) => {
    setDraft({ name: d.name ?? '', address: d.address ?? '', vatNumber: d.vatNumber ?? '', registrationNumber: d.registrationNumber ?? '' });
    setSaveError(null);
    setEditing(true);
  };
  const open = (row: SelfBilledRow) => paper.show(t('invoices.titleOf', { number: row.number }), async () => pageGot(await api.page(row.invoiceId), t('invoices.gone')));

  // What a notice asked for, once the card is read; an invoice made since it was read is looked for once more.
  const done = useRef(0);
  const readFor = useRef(0);
  useEffect(() => {
    if (!sought || state !== 'shown' || !view || done.current === sought.seq) return;
    if (sought.what === 'details') {
      done.current = sought.seq;
      if (view.details.editable) startEdit(view.details);
      return;
    }
    const row = view.invoices.find((i) => i.invoiceId === sought.what);
    if (!row && readFor.current !== sought.seq) {
      readFor.current = sought.seq;
      return read();
    }
    done.current = sought.seq;
    if (row) open(row);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sought?.seq, state, view]);
  useBringIntoSight(sought?.what === 'details' ? DETAILS_ID : undefined, sought?.seq, state === 'shown');

  if (state === 'hidden' || state === 'reading') return null;
  if (state === 'failed') {
    if (look === 'console') {
      return (
        <section class="cons__panel">
          <p class="cfield__label">{t('selfBilled.title')}</p>
          <p class="cons__empty">
            {t('common.listFailed')}{' '}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={read}>
              {t('common.retry')}
            </button>
          </p>
        </section>
      );
    }
    return (
      <Card title={t('selfBilled.title')}>
        <div class="note note--warn" role="alert">
          <p class="note__t">{t('common.listFailed')}</p>
          <Button variant="link" full={false} onClick={read}>
            {t('common.retry')}
          </Button>
        </div>
      </Card>
    );
  }
  if (!view || (!view.on && view.invoices.length === 0)) return null;

  const rows = view.invoices;
  const d = view.details;
  const missing = view.on ? (d.missing ?? []) : [];
  const missingWhat = missing.map((m) => t(MISSING_WORDS[m])).join(', ');
  const save = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setSaveError(null);
    const r = await api.save({ name: draft.name.trim(), address: draft.address.trim(), vatNumber: draft.vatNumber.trim(), registrationNumber: draft.registrationNumber.trim() });
    setBusy(false);
    if (r.error) return setSaveError(refusalSentence(r.error as SbgError));
    setView({ ...view, details: r.data as SelfBillingDetails });
    setEditing(false);
  };

  if (look === 'console') {
    // A partner's office, at a desk: its invoices and its company record as they carry it, read only.
    return (
      <section class="cons__panel">
        <p class="cfield__label">{t('selfBilled.title')}</p>
        <p class="chint">{view.on ? t('selfBilled.lede') : t('selfBilled.off')}</p>
        {view.on && !rows.length ? <p class="chint">{t('selfBilled.noneYet')}</p> : null}
        {rows.length ? (
          <div class="crows">
            {(all ? rows : rows.slice(0, SHOWN)).map((row) => (
              <button type="button" class="crow" key={row.invoiceId} onClick={() => open(row)}>
                <span class="crow__body">
                  <span class="crow__top">
                    <span class="crow__name">{monthSaid(row.month)}</span>
                    <span class="ctag">{formatMoney(row.gross, row.currency)}</span>
                  </span>
                  <span class="crow__sub">{[row.test ? t('invoices.test') : '', row.number, t(SELF_BILLED_VAT_WORDS[row.vat] ?? 'selfBilled.vat.none')].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            ))}
          </div>
        ) : null}
        {!all && rows.length > SHOWN ? (
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setAll(true)}>
            {t('invoices.showAll', { n: rows.length })}
          </button>
        ) : null}
        <p class="cfield__label" id={DETAILS_ID} tabIndex={-1}>
          {t('selfBilled.details.title')}
        </p>
        {missing.length ? <p class="cerr">{t('selfBilled.details.missingPartner', { what: missingWhat })}</p> : null}
        {FIELDS.map((f) => (
          <p class="chint" key={f.key}>
            {t(f.label)}: <b>{d[f.key] || t('selfBilled.details.none')}</b>
          </p>
        ))}
        <p class="chint">{t('selfBilled.details.partner')}</p>
        <PaperSheet state={paper} look="console" />
      </section>
    );
  }

  return (
    <Card title={t('selfBilled.title')} aside={rows.length ? <span class="row__count">{rows.length}</span> : undefined}>
      <p class="hint">{view.on ? t('selfBilled.lede') : t('selfBilled.off')}</p>
      {view.on && !rows.length ? <p class="hint">{t('selfBilled.noneYet')}</p> : null}
      {(all ? rows : rows.slice(0, SHOWN)).map((row) => (
        <button type="button" class="row" key={row.invoiceId} onClick={() => open(row)}>
          <span class="row__ic">
            <Icon name="printer" size={24} />
          </span>
          <span class="row__body">
            <span class="row__t">{monthSaid(row.month)}</span>
            <span class="row__s">{[row.test ? t('invoices.test') : '', row.number].filter(Boolean).join(' · ')}</span>
            {/* Plain inside a button: the tap opens the invoice; the term is explained under the details below. */}
            <span class="row__meta">{t(SELF_BILLED_VAT_WORDS[row.vat] ?? 'selfBilled.vat.none')}</span>
          </span>
          <span class="row__end">
            <b>{formatMoney(row.gross, row.currency)}</b>
          </span>
        </button>
      ))}
      {!all && rows.length > SHOWN ? (
        <Button variant="link" full={false} onClick={() => setAll(true)}>
          {t('invoices.showAll', { n: rows.length })}
        </Button>
      ) : null}

      <p class="t-label" id={DETAILS_ID} tabIndex={-1}>
        {t('selfBilled.details.title')}
      </p>
      {missing.length ? (
        <div class="note note--warn">
          <p class="note__t">{t('selfBilled.details.missing', { what: missingWhat })}</p>
        </div>
      ) : null}
      {editing ? (
        <form onSubmit={(e) => void save(e)}>
          {FIELDS.map((f) => (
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
          {missing.includes('vat_number') ? (
            <p class="hint">
              <Abbreviated text={t('selfBilled.details.noVat')} />
            </p>
          ) : null}
          {saveError ? (
            <div class="note note--warn" role="alert">
              <p class="note__t">{saveError}</p>
            </div>
          ) : null}
          <Button type="submit" busy={busy}>
            {t('selfBilled.details.save')}
          </Button>
          <Button variant="link" full={false} onClick={() => setEditing(false)}>
            {t('common.cancel')}
          </Button>
        </form>
      ) : (
        <>
          {FIELDS.map((f) => (
            <div class="kv" key={f.key}>
              <span>{t(f.label)}</span>
              <b class={f.key === 'name' || f.key === 'address' ? undefined : 'mono-t'}>{d[f.key] || t('selfBilled.details.none')}</b>
            </div>
          ))}
          {d.editable ? (
            <>
              <p class="hint">
                <Abbreviated text={t('selfBilled.details.vatWhy')} />
              </p>
              <Button variant="link" full={false} onClick={() => startEdit(d)}>
                {t('selfBilled.details.change')}
              </Button>
            </>
          ) : (
            <p class="hint">{t('selfBilled.details.partner')}</p>
          )}
        </>
      )}
      <PaperSheet state={paper} />
    </Card>
  );
}
