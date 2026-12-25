import { useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { dayName, dayShortDate, WEEK, weekForm, type SiteWeek, type WeekForm } from '../../fleet/sites';
import { CLOSED_DAYS_MAX } from '../inbound';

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

/** Today as the phone or the desk keeps it (YYYY-MM-DD): the earliest day the date field offers. The server drops a day that is past. */
function todayHere(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * 2026-12-25 — WHEN GOODS ARE RECEIVED AT ONE OF THE BUSINESS'S RECEIVING POINTS (the owner: "A receiving business cannot say
 * when its door is open … I recommend receiving hours per place, shown to the sender and the driver"). A week, a line a day:
 * ticked with the hour goods are taken from and until, or closed. Unticked above: any hour, as before it said anything.
 * Saving a week with no day open is not offered: a door that never opens is no receiving point's hours.
 *
 * AND THE SINGLE DAYS IT IS CLOSED, whatever the week says: a public holiday, a stock count. A date is chosen and added, each
 * day in the list is taken away by its own button, and both are saved together. A place may keep closed days and no week. A
 * date still in the field when "Save" is tapped is added: nobody chooses a date to leave it out.
 */
export function ReceivingHoursEditor({
  place,
  hours,
  closedDays,
  busy,
  onSave,
  onCancel,
}: {
  place: string;
  hours: SiteWeek | undefined;
  closedDays?: string[];
  busy: boolean;
  onSave: (hours: WeekForm | null, closedDays: string[]) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [keeps, setKeeps] = useState(Boolean(hours));
  const [week, setWeek] = useState<WeekForm>(hours ? weekForm(hours) : RECEIVING_START);
  const [days, setDays] = useState<string[]>(closedDays ?? []);
  const [day, setDay] = useState('');
  const anyOpen = WEEK.some((d) => week[d]);
  const full = days.length >= CLOSED_DAYS_MAX;
  const fresh = /^\d{4}-\d{2}-\d{2}$/.test(day) && !days.includes(day) && !full;
  const withDay = () => (fresh ? [...days, day].sort() : days);
  return (
    <div style="margin-top:10px" data-receiving-hours>
      <span class="chint">{t('business.inbound.hours.hint', { place })}</span>
      <label class="cfield cfield--check" style="margin-top:8px">
        <input type="checkbox" checked={keeps} onChange={(e) => setKeeps((e.target as HTMLInputElement).checked)} />
        <span>{t('business.inbound.hours.keeps')}</span>
      </label>
      {keeps ? (
        WEEK.map((d) => {
          const hoursOfDay = week[d];
          const name = dayName(d);
          const setHoursOfDay = (value: { open: string; close: string } | null) => setWeek((was) => ({ ...was, [d]: value }));
          return (
            <div class="twr-knobs__row" key={d}>
              <label class="twr-knob cfield cfield--check">
                <input type="checkbox" checked={Boolean(hoursOfDay)} aria-label={name} onChange={(e) => setHoursOfDay((e.target as HTMLInputElement).checked ? { open: '08:00', close: '17:00' } : null)} />
                <span>{hoursOfDay ? name : t('business.places.closedOn', { day: name })}</span>
              </label>
              {hoursOfDay ? (
                <>
                  <label class="twr-knob cfield">
                    <span class="cfield__label">{t('fleet.sites.opens')}</span>
                    <input class="cinput" type="time" aria-label={`${name} ${t('fleet.sites.opens')}`} value={hoursOfDay.open} onChange={(e) => setHoursOfDay({ open: (e.target as HTMLInputElement).value, close: hoursOfDay.close })} />
                  </label>
                  <label class="twr-knob cfield">
                    <span class="cfield__label">{t('fleet.sites.closes')}</span>
                    <input class="cinput" type="time" aria-label={`${name} ${t('fleet.sites.closes')}`} value={hoursOfDay.close} onChange={(e) => setHoursOfDay({ open: hoursOfDay.open, close: (e.target as HTMLInputElement).value })} />
                  </label>
                </>
              ) : null}
            </div>
          );
        })
      ) : (
        <span class="chint">{t('business.inbound.hours.anyHour')}</span>
      )}
      <div style="margin-top:14px" data-closed-days-editor>
        <strong class="cfield__label">{t('business.inbound.hours.closedTitle')}</strong>
        <span class="chint">{t('business.inbound.hours.closedHint')}</span>
        {days.map((d) => (
          <div class="biz-day" key={d} data-closed-day={d}>
            <span>{dayShortDate(d)}</span>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-label={t('business.inbound.hours.removeDay', { day: dayShortDate(d) })} disabled={busy} onClick={() => setDays(days.filter((x) => x !== d))}>
              {t('business.inbound.hours.remove')}
            </button>
          </div>
        ))}
        <div class="biz-day biz-day--add">
          <label class="cfield">
            <span class="cfield__label">{t('business.inbound.hours.closedDay')}</span>
            <input class="cinput" type="date" min={todayHere()} value={day} data-closed-day-input onInput={(e) => setDay((e.target as HTMLInputElement).value)} />
          </label>
          <button
            type="button"
            class="cbtn cbtn--ghost"
            data-add-closed-day
            disabled={busy || !fresh}
            onClick={() => {
              setDays(withDay());
              setDay('');
            }}
          >
            {t('business.inbound.hours.addDay')}
          </button>
        </div>
        {full ? <span class="chint" data-closed-days-full>{t('business.inbound.hours.tooManyDays', { max: CLOSED_DAYS_MAX })}</span> : null}
      </div>
      <div style="display:flex;gap:8px;margin-top:10px">
        <button type="button" class="cbtn cbtn--primary" disabled={busy || (keeps && !anyOpen)} onClick={() => onSave(keeps ? week : null, withDay())}>
          {t('business.places.save')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={onCancel}>
          {t('business.places.cancel')}
        </button>
      </div>
    </div>
  );
}
