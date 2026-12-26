import { useEffect, useRef, useState } from 'preact/hooks';
import { useT, type MessageKey } from '../../../shared/i18n';
import { Icon, Sheet } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { BackStep } from '../../../shared/ui/BackStep';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { EMPTY_IMPORT_FORM, importBody, type RegisterImportForm } from '../../tower/imports';
import type { CountryOption } from '../../tower/screens/CountrySelect';
import { CountrySelect } from '../../tower/screens/CountrySelect';
import { useKeptForm } from '../../../shared/keptForm';
import { KeptNote } from '../../../shared/ui/KeptNote';
import { ImportArrivalFields } from '../../tower/screens/ImportFields';
import { MODE_ICON, MODE_WORD } from '../../tower/screens/JourneyStrip';
import type { BusinessClient, BusinessView } from '../api';
import { modesOf, TRADE_WAYS, type TradeMode, type TradeWay } from '../trade';
import { useAirExportForm } from './ExportByAir';
import { useSeaExportForm } from './ExportBySea';
import { missingOf, type TradeBasics, type TradeForm } from './tradeForm';

const WAY_WORD: Record<TradeWay, MessageKey> = { export: 'business.trade.anExport', import: 'business.trade.anImport' };

/** An import, in one step after the goods: where it lands and is cleared, and what says which one it is. */
function useImportForm({ business, client, mode }: { business: BusinessView; client: BusinessClient | null; mode: TradeMode }): TradeForm {
  const t = useT();
  const [form, setForm] = useState<RegisterImportForm>({ ...EMPTY_IMPORT_FORM });
  // By air there is no box and no port it is put down in: what was typed for another way of travelling is not sent with it.
  const asked: RegisterImportForm = { ...form, mode, ...(mode === 'air' ? { containerNo: '', dischargeSiteId: '' } : {}) };
  return {
    touched: JSON.stringify(form) !== JSON.stringify(EMPTY_IMPORT_FORM),
    reset: () => setForm({ ...EMPTY_IMPORT_FORM }),
    typed: form,
    blank: EMPTY_IMPORT_FORM,
    put: (typed: RegisterImportForm) => setForm(typed),
    steps: [
      {
        key: 'arrival',
        title: t('business.trade.step.arrival'),
        missing: missingOf([[t('tower.imports.f.clearedAt'), form.clearanceSiteId]]),
        body: (
          <>
            <p class="chint">{t('business.trade.arrivalHint')}</p>
            <div class="twr-knobs__row">
              <ImportArrivalFields form={asked} onChange={setForm} entityId={business.entityId} api={client?.api as never} />
            </div>
            <p class="chint">{t('tower.imports.seam')}</p>
          </>
        ),
      },
    ],
    send: async (basics: TradeBasics) => {
      const r = await client!.api.registerImport(importBody({ ...asked, goodsDescription: basics.goods, originCountry: basics.from, destCountry: basics.to }, business.you.name));
      return { id: (r.data as { importId?: string } | undefined)?.importId, error: r.error };
    },
  };
}

/**
 * 2026-12-25 — ONE IMPORT OR EXPORT RECORDED, IN A SLIDE-UP (the owner: "a plus+ small button that opens a slide up for registration of
 * import/export of sea or air load").
 *
 * The first step asks what it is: which way, how it travels, the goods and the two countries. What follows depends on it, one subject
 * a step, with the step count said and Back always there — the phone's own too. What is still missing is named when somebody goes on,
 * never a dead button that gives no reason. What was typed stays while the page is open, so a sheet closed by a slip loses nothing;
 * "Start again" empties it. Nothing is written on the phone (keeps-no-data.test.ts): 2026-12-26 — it is kept by our server for whoever
 * typed it, so an app the phone closed, or the office's computer, opens it where it was (begunForms.ts).
 */
export function TradeRegister({
  open,
  start,
  business,
  client,
  countries,
  onClose,
  onDone,
}: {
  open: boolean;
  /** What it starts on: what the list shows, or what the business does (trade.ts startTrade). */
  start: { way: TradeWay; mode: TradeMode };
  business: BusinessView;
  client: BusinessClient | null;
  countries: CountryOption[];
  onClose: () => void;
  onDone: (way: TradeWay, id: string | undefined) => void | Promise<void>;
}) {
  const t = useT();
  const own = business.country ?? '';
  const ends = (way: TradeWay) => (way === 'export' ? { from: own, to: '' } : { from: '', to: own });
  const [way, setWay] = useState<TradeWay>(start.way);
  const [mode, setMode] = useState<TradeMode>(start.mode);
  const [basics, setBasics] = useState<TradeBasics>({ goods: '', ...ends(start.way) });
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const top = useRef<HTMLDivElement | null>(null);

  const sea = useSeaExportForm({ business, client, open: open && way === 'export' && mode === 'sea' });
  const air = useAirExportForm({ business, client, countries });
  const arrival = useImportForm({ business, client, mode });
  const form = way === 'import' ? arrival : mode === 'air' ? air : sea;

  const turn = (next: TradeWay) => {
    if (next === way) return;
    setWay(next);
    if (!modesOf(next).includes(mode)) setMode('sea');
    // The business's own country moves to the other end with it — unless somebody chose both.
    setBasics((was) => (was.from === ends(way).from && was.to === ends(way).to ? { ...was, ...ends(next) } : was));
  };

  const untouched = basics.goods === '' && basics.from === ends(way).from && basics.to === ends(way).to && !sea.touched && !air.touched && !arrival.touched;
  const clear = (to: { way: TradeWay; mode: TradeMode }) => {
    setWay(to.way);
    setMode(to.mode);
    setBasics({ goods: '', ...ends(to.way) });
    setAt(0);
    setError(null);
    sea.reset();
    air.reset();
    arrival.reset();
  };
  // 2026-12-26 — kept while it is not sent. Which way and how it travels are a start, not something typed: they are kept with the rest.
  const typed = { way, mode, at, basics, sea: sea.typed, air: air.typed, arrival: arrival.typed };
  const kept = useKeptForm({
    store: client?.begun ?? null,
    kind: 'trade',
    form: typed,
    blank: { way, mode, at, basics: { goods: '', ...ends(way) }, sea: sea.blank, air: air.blank, arrival: arrival.blank },
    put: (was: typeof typed) => {
      const toWay = TRADE_WAYS.includes(was.way) ? was.way : start.way;
      setWay(toWay);
      setMode(modesOf(toWay).includes(was.mode) ? was.mode : 'sea');
      setAt(Math.max(0, was.at));
      setBasics(was.basics);
      sea.put(was.sea as never);
      air.put(was.air as never);
      arrival.put(was.arrival as never);
    },
  });
  // Opened with nothing typed yet: it starts on what the list shows now.
  useEffect(() => {
    if (open && untouched) clear(start);
  }, [open]);

  const first = {
    key: 'what',
    title: t('business.trade.step.what'),
    missing: missingOf([
      [t('business.exports.f.goods'), basics.goods.trim()],
      [t('business.exports.f.from'), basics.from],
      [t('business.exports.f.to'), basics.to],
    ]),
    body: (
      <>
        <div class="biz-choice" role="group" aria-label={t('business.trade.wayLabel')}>
          {TRADE_WAYS.map((w) => (
            <Choice key={w} on={way === w} icon={w === 'export' ? 'send' : 'box'} word={t(WAY_WORD[w])} onPick={() => turn(w)} />
          ))}
        </div>
        <div class="biz-choice" role="group" aria-label={t('tower.imports.f.mode')}>
          {modesOf(way).map((m) => (
            <Choice key={m} on={mode === m} icon={MODE_ICON[m]} word={t(MODE_WORD[m])} onPick={() => setMode(m)} />
          ))}
        </div>
        <label class="cfield">
          <span class="cfield__label">{t('business.exports.f.goods')}</span>
          <input class="cinput" value={basics.goods} maxLength={300} onInput={(e) => setBasics({ ...basics, goods: (e.target as HTMLInputElement).value })} />
        </label>
        <div class="biz-two">
          <CountrySelect value={basics.from} onChange={(from) => setBasics((was) => ({ ...was, from }))} label={t('business.exports.f.from')} options={countries} />
          <CountrySelect value={basics.to} onChange={(to) => setBasics((was) => ({ ...was, to }))} label={t('business.exports.f.to')} options={countries} />
        </div>
        {basics.from && basics.from === basics.to ? <p class="chint">{t('business.trade.sameCountry')}</p> : null}
      </>
    ),
  };
  const steps = [first, ...form.steps];
  const step = steps[Math.min(at, steps.length - 1)];
  const last = at >= steps.length - 1;

  const go = (to: number) => {
    setError(null);
    setAt(to);
    // The next questions from their top, and said to whoever hears the screen rather than sees it.
    requestAnimationFrame(() => {
      top.current?.scrollIntoView?.({ block: 'start' });
      top.current?.focus?.({ preventScroll: true });
    });
  };
  const onward = async () => {
    if (step.missing.length) return setError(t('business.trade.need', { what: step.missing.join(', ') }));
    if (!last) return go(at + 1);
    if (!client) return;
    setBusy(true);
    setError(null);
    const r = await form.send(basics);
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    kept.done();
    clear(start);
    await onDone(way, r.id);
  };

  return (
    <>
    <Sheet open={open} onClose={onClose} title={t('business.trade.newTitle')}>
      <KeptNote back={kept.back} onAgain={at > 0 ? () => clear(start) : undefined} />
      <div class="biz-regstep" ref={top} tabIndex={-1}>
        <p class="chint">{t('common.stepOf', { at: at + 1, total: steps.length })}</p>
        <h3 class="biz-regstep__t">{step.title}</h3>
      </div>
      <div class="biz-regq" key={step.key}>
        {step.body}
      </div>
      <div class="biz-regfoot">
        {error ? (
          <p class="cerr" role="alert">
            <Abbreviated text={error} />
          </p>
        ) : null}
        <div class="biz-regfoot__acts">
          {at > 0 ? (
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => go(at - 1)}>
              <Icon name="arrowLeft" size={16} />
              {t('common.back')}
            </button>
          ) : untouched ? null : (
            <button type="button" class="cbtn cbtn--ghost" onClick={() => clear(start)}>
              <Icon name="refresh" size={16} />
              {t('business.trade.startAgain')}
            </button>
          )}
          <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => void onward()}>
            {last ? t(way === 'export' ? 'business.exports.f.save' : 'business.trade.saveImport') : t('common.next')}
          </button>
        </div>
      </div>
    </Sheet>
    {/* After the sheet, so its own Back is under it: the phone's Back goes to the step before, and closes the sheet on the first. */}
    {open && at > 0 ? <BackStep key={`trade-${at}`} back={() => go(at - 1)} /> : null}
    </>
  );
}

/** One answer of a few, pressed: the one that holds carries the shared tick (ui.css .cbtn--on) where the others have their picture. */
function Choice({ on, icon, word, onPick }: { on: boolean; icon: Parameters<typeof Icon>[0]['name']; word: string; onPick: () => void }) {
  return (
    <button type="button" class={`cbtn ${on ? 'cbtn--on' : 'cbtn--ghost'}`} aria-pressed={on} onClick={onPick}>
      {on ? null : <Icon name={icon} size={18} />}
      {word}
    </button>
  );
}
