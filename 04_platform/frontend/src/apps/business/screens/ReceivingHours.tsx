import { useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { dayName, WEEK, weekForm, type SiteWeek, type WeekForm } from '../../fleet/sites';

/** What the form starts from where a place has said no hours yet: a working week, the weekend closed. */
export const RECEIVING_START: WeekForm = {
  sun: null,
  mon: { open: '08:00', close: '17:00' },
  tue: { open: '08:00', close: '17:00' },
  wed: { open: '08:00', close: '17:00' },
  thu: { open: '08:00', close: '17:00' },
  fri: { open: '08:00', close: '17:00' },
  sat: null,
};

/**
 * 2026-12-25 — WHEN GOODS ARE RECEIVED AT ONE OF THE BUSINESS'S RECEIVING POINTS (the owner: "A receiving business cannot say
 * when its door is open … I recommend receiving hours per place, shown to the sender and the driver"). A week, a line a day:
 * ticked with the hour goods are taken from and until, or closed. Unticked above: any hour, as before it said anything.
 * Saving a week with no day open is not offered: a door that never opens is no receiving point's hours.
 */
export function ReceivingHoursEditor({ place, hours, busy, onSave, onCancel }: { place: string; hours: SiteWeek | undefined; busy: boolean; onSave: (hours: WeekForm | null) => void; onCancel: () => void }) {
  const t = useT();
  const [keeps, setKeeps] = useState(Boolean(hours));
  const [week, setWeek] = useState<WeekForm>(hours ? weekForm(hours) : RECEIVING_START);
  const anyOpen = WEEK.some((d) => week[d]);
  return (
    <div style="margin-top:10px" data-receiving-hours>
      <span class="chint">{t('business.inbound.hours.hint', { place })}</span>
      <label class="cfield cfield--check" style="margin-top:8px">
        <input type="checkbox" checked={keeps} onChange={(e) => setKeeps((e.target as HTMLInputElement).checked)} />
        <span>{t('business.inbound.hours.keeps')}</span>
      </label>
      {keeps ? (
        WEEK.map((d) => {
          const day = week[d];
          const name = dayName(d);
          const setDay = (value: { open: string; close: string } | null) => setWeek((was) => ({ ...was, [d]: value }));
          return (
            <div class="twr-knobs__row" key={d}>
              <label class="twr-knob cfield cfield--check">
                <input type="checkbox" checked={Boolean(day)} aria-label={name} onChange={(e) => setDay((e.target as HTMLInputElement).checked ? { open: '08:00', close: '17:00' } : null)} />
                <span>{day ? name : t('business.places.closedOn', { day: name })}</span>
              </label>
              {day ? (
                <>
                  <label class="twr-knob cfield">
                    <span class="cfield__label">{t('fleet.sites.opens')}</span>
                    <input class="cinput" type="time" aria-label={`${name} ${t('fleet.sites.opens')}`} value={day.open} onChange={(e) => setDay({ open: (e.target as HTMLInputElement).value, close: day.close })} />
                  </label>
                  <label class="twr-knob cfield">
                    <span class="cfield__label">{t('fleet.sites.closes')}</span>
                    <input class="cinput" type="time" aria-label={`${name} ${t('fleet.sites.closes')}`} value={day.close} onChange={(e) => setDay({ open: day.open, close: (e.target as HTMLInputElement).value })} />
                  </label>
                </>
              ) : null}
            </div>
          );
        })
      ) : (
        <span class="chint">{t('business.inbound.hours.anyHour')}</span>
      )}
      <div style="display:flex;gap:8px;margin-top:10px">
        <button type="button" class="cbtn cbtn--primary" disabled={busy || (keeps && !anyOpen)} onClick={() => onSave(keeps ? week : null)}>
          {t('business.places.save')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={onCancel}>
          {t('business.places.cancel')}
        </button>
      </div>
    </div>
  );
}
