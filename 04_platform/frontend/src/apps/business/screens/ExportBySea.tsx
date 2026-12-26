import { useEffect, useState } from 'preact/hooks';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { useT, type MessageKey } from '../../../shared/i18n';
import { ConsolePick } from '../../tower/ConsolePick';
import { SitePicker } from '../../tower/screens/SitePicker';
import type { BusinessClient, BusinessView } from '../api';
import { fromUtcInput } from '../exports';
import { missingOf, type TradeForm } from './tradeForm';

const BLANK = { port: '', box: '', reference: '', bookedWith: 'forwarder' as 'forwarder' | 'shipping_line', party: '', vessel: '', voyage: '', gateCutoff: '', vgmCutoff: '', docsCutoff: '', release: '', loading: '', terminal: '', depot: '', ownBox: false };

/**
 * AN EXPORT BY SEA, IN TWO STEPS AFTER THE GOODS: the booking as the forwarder or the line confirmed it, with its cut-offs; then
 * the box and the three places. SeeBuyGet books no ship. `open` is whether it is being filled in: the box types are asked for then.
 */
export function useSeaExportForm({ business, client, open }: { business: BusinessView; client: BusinessClient | null; open: boolean }): TradeForm {
  const t = useT();
  const [form, setForm] = useState({ ...BLANK });
  const [boxes, setBoxes] = useState<Array<{ code: string; label: string }>>([]);
  useEffect(() => {
    if (!client || !open || boxes.length) return;
    void client.api.containerTypes().then((r) => setBoxes((r.data as { items?: Array<{ code: string; label: string }> } | undefined)?.items ?? []));
  }, [client, open]);

  const set = (patch: Partial<typeof BLANK>) => setForm((was) => ({ ...was, ...patch }));
  const field = (k: 'port' | 'reference' | 'party' | 'vessel' | 'voyage' | 'gateCutoff' | 'vgmCutoff' | 'docsCutoff' | 'release', label: MessageKey, extra: Record<string, string> = {}) => (
    <label class="cfield">
      <span class="cfield__label">{t(label)}</span>
      <input class="cinput" value={form[k]} onInput={(e) => set({ [k]: (e.target as HTMLInputElement).value })} {...extra} />
    </label>
  );
  const place = (k: 'loading' | 'terminal' | 'depot', kind: 'loading' | 'port', label: MessageKey) => (
    <SitePicker kind={kind} entityId={business.entityId} api={client?.api as never} value={form[k]} onChange={(id) => set({ [k]: id })} label={t(label)} addLabel={t('business.exports.f.addPlace')} />
  );

  return {
    touched: JSON.stringify(form) !== JSON.stringify(BLANK),
    reset: () => setForm({ ...BLANK }),
    typed: form,
    blank: BLANK,
    put: (typed: typeof BLANK) => setForm(typed),
    steps: [
      {
        key: 'booking',
        title: t('business.exports.f.bookingTitle'),
        missing: missingOf([
          [t('business.exports.f.reference'), form.reference.trim()],
          [t('business.exports.f.party'), form.party.trim()],
          [t('business.exports.f.gateCutoff'), fromUtcInput(form.gateCutoff)],
        ]),
        body: (
          <>
            <p class="chint">{t('business.exports.f.hint')}</p>
            <div class="biz-two">
              {field('reference', 'business.exports.f.reference', { maxLength: '60' })}
              <ConsolePick
                label={t('business.exports.f.bookedWith')}
                value={form.bookedWith}
                options={[
                  { value: 'forwarder', label: t('business.exports.f.forwarder') },
                  { value: 'shipping_line', label: t('business.exports.f.line') },
                ]}
                onChange={(v) => set({ bookedWith: v as 'forwarder' | 'shipping_line' })}
              />
            </div>
            {field('party', 'business.exports.f.party', { maxLength: '120' })}
            {field('gateCutoff', 'business.exports.f.gateCutoff', { type: 'datetime-local' })}
            <div class="biz-two">
              {field('vgmCutoff', 'business.exports.f.vgmCutoff', { type: 'datetime-local' })}
              {field('docsCutoff', 'business.exports.f.docsCutoff', { type: 'datetime-local' })}
            </div>
            <p class="chint">
              <Abbreviated text={t('business.exports.f.utc')} />
            </p>
            <div class="biz-two">
              {field('vessel', 'business.exports.f.vessel', { maxLength: '80' })}
              {field('voyage', 'business.exports.f.voyage', { maxLength: '40' })}
            </div>
          </>
        ),
      },
      {
        key: 'places',
        title: t('business.trade.step.boxPlaces'),
        missing: missingOf([
          [t('business.exports.f.port'), form.port.trim()],
          [t('business.exports.f.box'), form.box.trim()],
          [t('business.exports.f.loading'), form.loading],
          [t('business.exports.f.terminal'), form.terminal],
        ]),
        body: (
          <>
            <div class="biz-two">
              {field('port', 'business.exports.f.port', { maxLength: '80', placeholder: 'Mombasa' })}
              <div class="twr-knob">
                <ConsolePick
                  label={t('business.exports.f.box')}
                  value={form.box}
                  onChange={(box) => set({ box })}
                  options={boxes.map((b) => ({ value: b.code, label: b.code, sub: b.label }))}
                  placeholder="45G1"
                  allowFree={(typed) => (/^[A-Za-z0-9]{4}$/.test(typed) ? typed.toUpperCase() : null)}
                />
              </div>
            </div>
            <label class="cfield--check">
              <input type="checkbox" checked={form.ownBox} onChange={() => set({ ownBox: !form.ownBox })} />
              <span>{t('business.exports.f.ownBox')}</span>
            </label>
            {place('loading', 'loading', 'business.exports.f.loading')}
            {place('terminal', 'port', 'business.exports.f.terminal')}
            {place('depot', 'port', 'business.exports.f.depot')}
            <p class="chint">{t('business.exports.f.depotHint')}</p>
            {field('release', 'business.exports.f.release', { maxLength: '60' })}
          </>
        ),
      },
    ],
    send: async (basics) => {
      const r = await client!.exports.register({
        goodsDescription: basics.goods.trim(),
        originCountry: basics.from.trim(),
        destCountry: basics.to.trim(),
        loadingPort: form.port.trim(),
        containerType: form.box.trim(),
        booking: {
          reference: form.reference.trim(),
          bookedWith: form.bookedWith,
          partyName: form.party.trim(),
          ...(form.vessel.trim() ? { vessel: form.vessel.trim() } : {}),
          ...(form.voyage.trim() ? { voyage: form.voyage.trim() } : {}),
          gateCutoffAt: fromUtcInput(form.gateCutoff) ?? '',
          ...(fromUtcInput(form.vgmCutoff) ? { vgmCutoffAt: fromUtcInput(form.vgmCutoff) } : {}),
          ...(fromUtcInput(form.docsCutoff) ? { docsCutoffAt: fromUtcInput(form.docsCutoff) } : {}),
          ...(form.release.trim() ? { emptyReleaseRef: form.release.trim() } : {}),
        },
        loadingSiteId: form.loading,
        terminalSiteId: form.terminal,
        ...(form.depot ? { emptyDepotSiteId: form.depot } : {}),
        ...(form.ownBox ? { ownBox: true } : {}),
      });
      return { id: r.data?.exportId, error: r.error };
    },
  };
}
