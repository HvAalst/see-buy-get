import { useT } from '../../../shared/i18n';
import type { RegisterImportForm } from '../imports';
import { SitePicker } from './SitePicker';

/**
 * 2026-12-25 — WHERE AN IMPORT ARRIVES, AND WHAT SAYS WHICH ONE IT IS: the same five questions in the console's own form and in the
 * Business app's slide-up (business/screens/TradeRegister.tsx), so the two never ask different things for one record.
 *
 * TWO PLACES, AND THE ORDER IS THE JOURNEY. Where the vessel puts it down, then where the customs entry is made. For a coastal
 * import they are the same place and the first is left empty; for a landlocked one they are Djibouti and Modjo. By air there is
 * no box and no port of discharge: the airport is said with the waybill, on the record.
 *
 * Drawn as knobs (tower.css): the parent lays them in its row.
 */
export function ImportArrivalFields({ form, onChange, entityId, api }: { form: RegisterImportForm; onChange: (next: RegisterImportForm) => void; entityId: string; api: never }) {
  const t = useT();
  const byAir = form.mode === 'air';
  const text = (k: 'containerNo' | 'carrierRef') => (e: Event) => onChange({ ...form, [k]: (e.target as HTMLInputElement).value });
  return (
    <>
      {byAir ? null : (
        <div class="twr-knob">
          <SitePicker kind="port" entityId={entityId} api={api} value={form.dischargeSiteId} onChange={(dischargeSiteId) => onChange({ ...form, dischargeSiteId })} label={t('tower.imports.f.discharge')} addLabel={t('tower.sites.addPort')} />
        </div>
      )}
      <div class="twr-knob">
        <SitePicker kind="clearance" entityId={entityId} api={api} value={form.clearanceSiteId} onChange={(clearanceSiteId) => onChange({ ...form, clearanceSiteId })} label={t('tower.imports.f.clearedAt')} addLabel={t('tower.sites.addClearance')} />
      </div>
      {byAir ? null : (
        <label class="twr-knob cfield">
          <span class="cfield__label">{t('tower.imports.f.container')}</span>
          <input class="cinput" value={form.containerNo} onInput={text('containerNo')} />
        </label>
      )}
      <label class="twr-knob cfield">
        <span class="cfield__label">{t('tower.imports.f.carrier')}</span>
        <input class="cinput" value={form.carrierRef} onInput={text('carrierRef')} />
      </label>
      <label class="twr-knob cfield">
        <span class="cfield__label">{t('tower.imports.f.eta')}</span>
        <input class="cinput" type="date" value={form.etaAt} onInput={(e) => onChange({ ...form, etaAt: (e.target as HTMLInputElement).value })} />
      </label>
    </>
  );
}
