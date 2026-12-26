import { useCallback, useEffect, useState } from 'preact/hooks';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { useT, type MessageKey, readerLocale } from '../../../shared/i18n';
import { publicRequest } from '../../../lib/sbg';
import { downloadZpl } from '../../../shared/download';
import { useKeptForm } from '../../../shared/keptForm';
import { KeptNote } from '../../../shared/ui/KeptNote';
import { pageGot, PaperSheet, usePaper, refusalSentence } from '../../../shared/ui';
import { CountrySelect, useCountryAtlas } from '../../tower/screens/CountrySelect';
import { CurrencySelect } from '../../tower/screens/CurrencySelect';
import { ConsolePick } from '../../tower/ConsolePick';
import { businessConfig, type BusinessClient, type BusinessView, type PostedLoad } from '../api';
import { EMPTY_LINE, EXPORT_REASONS, manifestKeysOf, manifestRefsBody, invoiceBody, invoiceForm, invoiceGaps, invoiceTotals, labelsLine, money, type BorderManifestStatus, type CommercialInvoiceView, type InvoiceForm, type InvoiceGap, type InvoiceLineForm, type PackageLabels } from '../papers';
import { manifestGapWords } from '../../../shared/manifestGaps';

const atlasApi = { countryCatalogue: () => publicRequest(businessConfig(), '/v1/sbg/country-catalogue') };


/*
 * THE PAPERS FOR A LOAD'S GOODS — the package labels (our code, and the business's GS1 code beside it) and the
 * commercial invoice customs reads at a border. The business's own: a member who may act writes the invoice, anybody
 * in the business reads it and prints it.
 */
export function LoadPapers({ row, client, business, act }: { row: PostedLoad; client: BusinessClient | null; business: BusinessView; act: boolean }) {
  const t = useT();
  const [labels, setLabels] = useState<PackageLabels | null>(null);
  const [invoice, setInvoice] = useState<CommercialInvoiceView | null>(null);
  const [writing, setWriting] = useState(false);
  const [said, setSaid] = useState('');
  const [error, setError] = useState<string | null>(null);

  const read = useCallback(async () => {
    if (!client) return;
    const [l, i] = await Promise.all([client.packageLabels(row.freightId), client.invoice(row.freightId)]);
    setLabels(l.error ? null : (l.data ?? null));
    setInvoice(i.error ? null : (i.data ?? null));
  }, [client, row.freightId]);

  useEffect(() => {
    setWriting(false);
    setSaid('');
    void read();
  }, [read]);

  const thermal = async () => {
    if (!client) return;
    setError(null);
    const r = await client.packageLabelsZpl(row.freightId);
    if (r.error) return setError(refusalSentence(r.error));
    downloadZpl(`labels-${row.code}`, String(r.data ?? ''));
  };

  const sayOwnPaper = async (travels: boolean) => {
    if (!client) return;
    setError(null);
    const r = await client.ownPaper(row.freightId, travels);
    if (r.error) return setError(refusalSentence(r.error));
    setSaid(t(travels ? 'business.papers.ownPaperDone' : 'business.papers.ownPaperUndone'));
    await read();
  };

  /**
   * A printable page the server rendered, in the slide-up as it will print: the same way the consignment note opens
   * (2026-11-02; the owner: "the print function in slide up"). Labels show as their own 100 × 150 mm pages.
   */
  const paper = usePaper();
  const print = (title: string, page: () => Promise<{ data?: string | null; error?: unknown }>) => {
    setError(null);
    paper.show(title, async () => pageGot(await page(), t('business.papers.gone')));
  };

  const current = invoice?.current;
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('business.papers.title')}</span>
      </div>

      <div class="crows">
        <div class="crow">
          <span class="crow__body">
            <span class="crow__top">
              <span class="crow__name">{t('business.papers.labelsTitle')}</span>
            </span>
            {labels ? <span class="crow__sub"><Abbreviated text={labelsLine(labels, Boolean(business.gs1), t)} /></span> : null}
            {labels?.shipToGln ? <span class="crow__sub"><Abbreviated text={t('business.papers.shipTo', { gln: labels.shipToGln })} /></span> : null}
            {labels?.gsin ? <span class="crow__sub"><Abbreviated text={t('business.papers.gsin', { gsin: labels.gsin })} /></span> : null}
            <span class="crow__sub">{t('business.papers.printHint')}</span>
          </span>
          <span class="crow__tail">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={!client} onClick={() => print(t('business.papers.labelsTitle'), () => client!.packageLabelsPage(row.freightId))}>
              {t('business.papers.print')}
            </button>
            {/* Round 27 — the same labels for a thermal label printer (ZPL), 100 × 150 mm, one a package. */}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={!client} onClick={() => void thermal()}>
              {t('business.papers.thermal')}
            </button>
          </span>
        </div>

        <div class="crow">
          <span class="crow__body">
            <span class="crow__top">
              <span class="crow__name">{t('business.papers.invoiceTitle')}</span>
            </span>
            {current ? (
              <>
                <span class="crow__sub">{t('business.papers.invoiceLine', { number: current.number, total: money(current.currency, current.totalValue), name: current.signed.name, day: current.signed.at.slice(0, 10) })}</span>
                {/* Round 38 — who reads it: the shipper is told, so the values it writes are written knowing who sees them. */}
                <span class="crow__sub">{t(invoice?.crossesBorder ? 'business.papers.invoiceWhoReads' : invoice?.withinUnion ? 'business.papers.invoiceStaysWithYouEu' : 'business.papers.invoiceStaysWithYou')}</span>
              </>
            ) : invoice?.ownPaper ? (
              <span class="crow__sub">{t('business.papers.ownPaperSaid', { name: invoice.ownPaper.by, day: invoice.ownPaper.at.slice(0, 10) })}</span>
            ) : invoice ? (
              <span class={invoice.collectable ? 'crow__sub' : 'crow__sub biz-papers__held'}>{t(!invoice.crossesBorder ? (invoice.withinUnion ? 'business.papers.invoiceInsideEu' : 'business.papers.invoiceDomestic') : invoice.collectable ? 'business.papers.invoiceNeededOpen' : 'business.papers.invoiceNeeded')}</span>
            ) : null}
            {invoice?.earlier.map((e) => (
              <span class="crow__sub" key={e.invoiceId}>
                {t('business.papers.replaced', { number: e.number, name: e.signedBy, day: e.signedAt.slice(0, 10) })}
              </span>
            ))}
          </span>
          <span class="crow__tail biz-choose__acts">
            {current ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={!client} onClick={() => print(t('business.papers.invoiceTitle'), () => client!.invoicePage(row.freightId))}>
                {t('business.papers.printCopies')}
              </button>
            ) : null}
            {act && invoice?.mayWrite && !writing ? (
              <button type="button" class={`cbtn cbtn--sm ${current ? 'cbtn--ghost' : 'cbtn--primary'}`} onClick={() => setWriting(true)}>
                {t(current ? 'business.papers.writeAgain' : 'business.papers.write')}
              </button>
            ) : null}
            {/* Across a border, with no invoice here: the shipper may say its own paper travels — or take that back. */}
            {act && invoice?.mayWrite && invoice.crossesBorder && !current && !writing ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void sayOwnPaper(!invoice.ownPaper)}>
                {t(invoice.ownPaper ? 'business.papers.ownPaperUndo' : 'business.papers.ownPaperCta')}
              </button>
            ) : null}
          </span>
        </div>
      </div>

      {/* 2026-11-10 — between Kenya and Ethiopia: the border manifest at Moyale, and the customs numbers it carries. */}
      <ManifestPanel client={client} freightId={row.freightId} act={act} print={print} />

      {writing && invoice ? (
        <InvoiceEditor
          client={client}
          row={row}
          view={invoice}
          origin={business.country}
          onCancel={() => setWriting(false)}
          onSigned={async () => {
            setWriting(false);
            setSaid(t('business.invoice.signed'));
            await read();
          }}
        />
      ) : null}
      {said ? (
        <p class="chint" role="status">
          {said}
        </p>
      ) : null}
      {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
      <PaperSheet state={paper} look="console" />
    </section>
  );
}

/**
 * 2026-11-10 — THE BORDER MANIFEST AT MOYALE (Kenya–Ethiopia only): what it still lacks and whose that is, the customs numbers
 * the business or its clearing agent was given, and the page itself. Nothing is drawn for a load elsewhere. 2026-12-12 — a clearing
 * agent on the load opens it too (part 7), and fills in its own side's numbers and no other.
 */
export function ManifestPanel({ client, freightId, act, print }: { client: BusinessClient | null; freightId: string; act: boolean; print: (title: string, page: () => Promise<{ data?: string | null; error?: unknown }>) => void }) {
  const t = useT();
  const [m, setM] = useState<BorderManifestStatus | null>(null);
  const [form, setForm] = useState<{ exportEntry: string; importDeclaration: string; etimsInvoice: string } | null>(null);
  const [said, setSaid] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const read = useCallback(async () => {
    if (!client) return;
    const r = await client.borderManifest(freightId);
    setM(r.error ? null : (r.data ?? null));
  }, [client, freightId]);
  useEffect(() => {
    setForm(null);
    setSaid('');
    void read();
  }, [read]);
  if (!m?.required) return null;
  const fromKenya = m.pair === 'KE>ET';
  const keys = manifestKeysOf(m);
  const f = form ?? { exportEntry: m.references?.exportEntry?.number ?? '', importDeclaration: m.references?.importDeclaration?.number ?? '', etimsInvoice: m.references?.etimsInvoice?.number ?? '' };
  const patch = (p: Partial<typeof f>) => setForm({ ...f, ...p });
  const save = async () => {
    if (!client) return;
    setBusy(true);
    setError(null);
    const r = await client.setManifestReferences(freightId, manifestRefsBody(f, keys));
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    setForm(null);
    setSaid(t('business.manifest.saved'));
    await read();
  };
  return (
    <div class="crows" style="margin-top:12px">
      <div class="crow">
        <span class="crow__body">
          <span class="crow__top">
            <span class="crow__name">{t('business.manifest.title')}</span>
          </span>
          <span class={m.complete ? 'crow__sub' : 'crow__sub biz-papers__held'}>{t(m.complete ? 'business.manifest.complete' : 'business.manifest.incomplete')}</span>
          {m.missing.map((g) => (
            <span class="crow__sub" key={g.key}>
              <Abbreviated text={t(!g.blocking ? 'business.manifest.later' : g.who === 'shipper' ? 'business.manifest.yours' : 'business.manifest.carriers', { what: manifestGapWords(g, t) })} />
            </span>
          ))}
          {m.versions ? <span class="crow__sub">{t('business.manifest.copies', { n: m.versions })}</span> : null}
          <span class="crow__sub">{t('business.manifest.why')}</span>
        </span>
        <span class="crow__tail">
          {!m.withheld ? (
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={!client} onClick={() => print(t('business.manifest.title'), () => client!.borderManifestPage(freightId))}>
              {t('business.manifest.open')}
            </button>
          ) : null}
        </span>
      </div>
      {act && keys.length ? (
        <div class="crow">
          <span class="crow__body">
            <div class="grid2">
              {keys.includes('exportEntry') ? (
              <div class="field">
                <label class="field__label" for={`man-exp-${freightId}`}>
                  <Abbreviated text={t(fromKenya ? 'business.manifest.exportFromKE' : 'business.manifest.exportFromET')} />
                </label>
                <input id={`man-exp-${freightId}`} class="input input--mono" maxLength={40} value={f.exportEntry} onInput={(e) => patch({ exportEntry: e.currentTarget.value })} spellcheck={false} />
              </div>
              ) : null}
              {keys.includes('importDeclaration') ? (
              <div class="field">
                <label class="field__label" for={`man-imp-${freightId}`}>
                  <Abbreviated text={t(fromKenya ? 'business.manifest.importIntoET' : 'business.manifest.importIntoKE')} />
                </label>
                <input id={`man-imp-${freightId}`} class="input input--mono" maxLength={40} value={f.importDeclaration} onInput={(e) => patch({ importDeclaration: e.currentTarget.value })} spellcheck={false} />
              </div>
              ) : null}
            </div>
            {keys.includes('etimsInvoice') ? (
              <div class="field" style="margin-top:8px">
                <label class="field__label" for={`man-etims-${freightId}`}>
                  <Abbreviated text={t('business.manifest.etims')} />
                </label>
                <input id={`man-etims-${freightId}`} class="input input--mono" maxLength={40} value={f.etimsInvoice} onInput={(e) => patch({ etimsInvoice: e.currentTarget.value })} spellcheck={false} />
              </div>
            ) : null}
            <span class="crow__sub">{t('business.manifest.refsHint')}</span>
          </span>
          <span class="crow__tail">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={!form || busy} onClick={() => void save()}>
              {t('business.manifest.save')}
            </button>
          </span>
        </div>
      ) : null}
      {said ? (
        <p class="chint" role="status">
          {said}
        </p>
      ) : null}
      {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
    </div>
  );
}

/** Write and sign the load's commercial invoice — or a new one in place of the last, starting from what it said. */
export function InvoiceEditor({ client, row, view, origin, onCancel, onSigned }: { client: BusinessClient | null; row: PostedLoad; view: CommercialInvoiceView; origin: string; onCancel: () => void; onSigned: () => void | Promise<void> }) {
  const t = useT();
  const countries = useCountryAtlas(atlasApi);
  const [blank] = useState<InvoiceForm>(() => invoiceForm(new Date().toISOString().slice(0, 10), view.current, origin));
  const [form, setForm] = useState<InvoiceForm>(blank);
  // 2026-12-26 — kept while it is not signed (begunForms.ts): of this load, and of no other. The word that it is true is given when it is signed.
  const kept = useKeptForm({ store: client?.begun ?? null, kind: `invoice:${row.freightId}`, form, blank, put: setForm, leave: ['declare'] });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const gaps = invoiceGaps(form, row.weightKg);
  const totals = invoiceTotals(form);
  const set = (patch: Partial<InvoiceForm>) => setForm((was) => ({ ...was, ...patch }));
  const setLine = (i: number, patch: Partial<InvoiceLineForm>) => setForm((was) => ({ ...was, lines: was.lines.map((l, n) => (n === i ? { ...l, ...patch } : l)) }));
  const gap = (g: InvoiceGap) => (tried && gaps.includes(g) ? <span class="cerr">{t(`business.invoice.need.${g.startsWith('line.') ? g.split('.')[2] : g}` as MessageKey)}</span> : null);

  const sign = async (e: Event) => {
    e.preventDefault();
    setTried(true);
    if (gaps.length || !client) return;
    setBusy(true);
    setError(null);
    const r = await client.writeInvoice(row.freightId, invoiceBody(form));
    setBusy(false);
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || null);
    kept.done();
    await onSigned();
  };

  return (
    <form class="biz-invoice" onSubmit={(e) => void sign(e)}>
      <p class="cons__lede"><Abbreviated text={t('business.invoice.lede')} /></p>
      <KeptNote back={kept.back} onAgain={() => setForm(blank)} />
      <div class="biz-two">
        <label class="cfield">
          <span class="cfield__label">{t('business.invoice.number')}</span>
          <input id="inv-number" class="cinput" maxLength={40} value={form.number} onInput={(e) => set({ number: (e.target as HTMLInputElement).value })} />
          {gap('number')}
        </label>
        <label class="cfield">
          <span class="cfield__label">{t('business.invoice.issuedOn')}</span>
          <input class="cinput" type="date" value={form.issuedOn} onInput={(e) => set({ issuedOn: (e.target as HTMLInputElement).value })} />
        </label>
      </div>

      <fieldset class="cfield biz-acts">
        <legend class="cfield__label">{t('business.invoice.importer')}</legend>
        <div class="biz-two">
          <label class="cfield">
            <span class="cfield__label">{t('business.invoice.importerName')}</span>
            <input id="inv-importer" class="cinput" maxLength={120} value={form.importerName} onInput={(e) => set({ importerName: (e.target as HTMLInputElement).value })} />
            {gap('importerName')}
          </label>
          <div class="cfield">
            <CountrySelect value={form.importerCountry} onChange={(importerCountry) => set({ importerCountry })} label={t('business.invoice.importerCountry')} options={countries} />
            {gap('importerCountry')}
          </div>
        </div>
        <div class="biz-two">
          <label class="cfield">
            <span class="cfield__label">{t('business.invoice.importerAddress')}</span>
            <input class="cinput" maxLength={200} value={form.importerAddress} onInput={(e) => set({ importerAddress: (e.target as HTMLInputElement).value })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('business.invoice.importerTaxNo')}</span>
            <input class="cinput" maxLength={60} value={form.importerTaxNo} onInput={(e) => set({ importerTaxNo: (e.target as HTMLInputElement).value })} />
          </label>
        </div>
      </fieldset>

      <div class="biz-two">
        {/* The currency is chosen with the countries behind it, never typed: "KSH" is no currency (the user, 2026-10-28). */}
        <div class="cfield">
          <CurrencySelect api={atlasApi} value={form.currency} onChange={(currency) => set({ currency })} label={t('business.invoice.currency')} near={[origin, form.importerCountry]} />
          {gap('currency')}
        </div>
        <ConsolePick
          label={t('business.invoice.reason')}
          value={form.reason}
          options={EXPORT_REASONS.map((r) => ({ value: r, label: t(`business.invoice.reason.${r}` as MessageKey) }))}
          onChange={(reason) => set({ reason: reason as InvoiceForm['reason'] })}
        />
      </div>

      <fieldset class="cfield biz-acts">
        <legend class="cfield__label">{t('business.invoice.lines')}</legend>
        {form.lines.map((l, i) => (
          <div class="biz-invoice__line" key={i}>
            <div class="biz-invoice__linehead">
              <span class="crow__name">{t('business.invoice.lineN', { n: i + 1 })}</span>
              {form.lines.length > 1 ? (
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => set({ lines: form.lines.filter((_, n) => n !== i) })}>
                  {t('business.invoice.removeLine', { n: i + 1 })}
                </button>
              ) : null}
            </div>
            <label class="cfield">
              <span class="cfield__label">{t('business.invoice.description')}</span>
              <input id={`inv-desc-${i}`} class="cinput" maxLength={200} value={l.description} onInput={(e) => setLine(i, { description: (e.target as HTMLInputElement).value })} />
              {gap(`line.${i}.description`)}
            </label>
            <div class="biz-two">
              <label class="cfield">
                <span class="cfield__label">{t('business.invoice.quantity')}</span>
                <input id={`inv-qty-${i}`} class="cinput" inputMode="numeric" value={l.quantity} onInput={(e) => setLine(i, { quantity: (e.target as HTMLInputElement).value })} />
                {gap(`line.${i}.quantity`)}
              </label>
              <label class="cfield">
                <span class="cfield__label">{t('business.invoice.netKg')}</span>
                <input id={`inv-kg-${i}`} class="cinput" inputMode="decimal" value={l.netKg} onInput={(e) => setLine(i, { netKg: (e.target as HTMLInputElement).value })} />
                {gap(`line.${i}.netKg`)}
              </label>
            </div>
            <div class="biz-two">
              <label class="cfield">
                <span class="cfield__label">{t('business.invoice.unitValue')}</span>
                <input id={`inv-value-${i}`} class="cinput" inputMode="decimal" value={l.unitValue} onInput={(e) => setLine(i, { unitValue: (e.target as HTMLInputElement).value })} />
                {gap(`line.${i}.unitValue`)}
              </label>
              <label class="cfield">
                <span class="cfield__label">{t('business.invoice.hsCode')}</span>
                <input id={`inv-hs-${i}`} class="cinput" inputMode="decimal" maxLength={16} value={l.hsCode} onInput={(e) => setLine(i, { hsCode: (e.target as HTMLInputElement).value })} />
                <span class="chint">{t('business.invoice.hsHint')}</span>
                {gap(`line.${i}.hsCode`)}
              </label>
            </div>
            <div class="cfield">
              <CountrySelect value={l.originCountry} onChange={(originCountry) => setLine(i, { originCountry })} label={t('business.invoice.origin')} options={countries} />
              {gap(`line.${i}.originCountry`)}
            </div>
          </div>
        ))}
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => set({ lines: [...form.lines, { ...EMPTY_LINE, originCountry: origin }] })}>
          {t('business.invoice.addLine')}
        </button>
        {gap('lines')}
      </fieldset>

      <p class="chint">{t('business.invoice.totals', { value: form.currency.trim().length === 3 ? money(form.currency.trim().toUpperCase(), totals.value) : totals.value.toLocaleString(readerLocale()), kg: totals.netKg.toLocaleString(readerLocale()), gross: row.weightKg.toLocaleString(readerLocale()) })}</p>
      {gap('overweight')}
      <label class="cfield cfield--check">
        <input id="inv-declare" type="checkbox" checked={form.declare} onChange={(e) => set({ declare: (e.target as HTMLInputElement).checked })} />
        <span>{t('business.invoice.declare')}</span>
      </label>
      {gap('declare')}
      {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => { kept.done(); onCancel(); }}>
          {t('business.invoice.cancel')}
        </button>
        <button type="submit" class="cbtn cbtn--primary" disabled={busy}>
          {t('business.invoice.sign')}
        </button>
      </div>
    </form>
  );
}
