import { useEffect, useState } from 'preact/hooks';
import { formatDate, formatNumber, useT } from '../../../shared/i18n';
import { Listing, Sheet, refusalSentence } from '../../../shared/ui';
import { triggerDownload } from '../../../shared/download';
import { ConsolePick } from '../ConsolePick';
import {
  DIMENSION_LABEL,
  EMPTY_FIGURE_DRAFT,
  EMPTY_FILTER,
  FIGURE_DIMENSIONS,
  FIGURE_MEASURES,
  FIGURE_PERIODS,
  FIXED_VALUES,
  MEASURE_LABEL,
  MONEY_MEASURES,
  PERIOD_LABEL,
  STATE_LABEL,
  STATE_TAG,
  TIME_SPLITS,
  answerCsv,
  approveBlocker,
  barOf,
  cellWord,
  dayWord,
  draftBlocker,
  draftBody,
  howLines,
  stepped,
  valueWord,
  type FigureAnswer,
  type FigureDraft,
  type FigureList,
  type FigurePeriodKind,
  type FigureView,
  type FilterDraft,
} from '../figures';
import type { TowerActions, TowerState } from '../useTowerApp';

/**
 * 2026-12-20 — FIGURES (backend figures.ts): the console answering questions, not only listing records. Each named figure — built-in, or
 * added by staff and approved by a second person — answered by the server over the daily counts, for a period, within the reader's
 * countries only: a table of its split with a bar beside each number (the number always printed: a bar is for comparing, never the only
 * signal), "fewer than 10" where a group is too small to show, how it is counted said from its definition, and a file for a spreadsheet.
 * Staff who keep the money propose a figure, approve another's, or ask to take one out of use; what the counts cannot give is kept as a
 * wish, shown at the foot.
 */
export function FiguresScreen({ state, actions, asked }: { state: TowerState; actions: TowerActions; /** 2026-12-21 — the figure Ask in the console's bar chose: opened with its answer. */ asked?: { id: string; seq: number } | null }) {
  const t = useT();
  const client = actions.client();
  const [list, setList] = useState<FigureList | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(asked?.id ?? null);
  useEffect(() => {
    if (asked) setOpenId(asked.id);
  }, [asked?.seq]);
  const [proposing, setProposing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<{ id: string; kind: 'decline' | 'withdraw'; reason: string } | null>(null);
  const by = state.who?.name ? { by: state.who.name } : {};

  const load = async () => {
    if (!client) return;
    const r = await client.api.figures();
    if (r.error) return setFailed(refusalSentence(r.error));
    setFailed(null);
    setList(r.data as unknown as FigureList);
  };
  useEffect(() => {
    void load();
  }, [client]);

  const acted = async (r: { error?: unknown }) => {
    setBusy(false);
    if (r.error) return setFailed(refusalSentence(r.error as never));
    setAsking(null);
    await load();
  };
  const approve = async (id: string) => {
    if (!client) return;
    setBusy(true);
    await acted(await client.api.approveFigure(id, by));
  };
  const sendAsk = async () => {
    if (!client || !asking || asking.reason.trim().length < 5) return;
    setBusy(true);
    const body = { reason: asking.reason.trim(), ...by };
    await acted(asking.kind === 'decline' ? await client.api.declineFigure(asking.id, body) : await client.api.withdrawFigure(asking.id, body));
  };

  const items = list?.items ?? [];
  const open = items.find((i) => i.figure.id === openId) ?? null;
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.figures.title')}</h1>
        <p class="cons__lede">{t('tower.figures.lede')}</p>
      </header>
      {failed ? (
        <p class="chint" role="alert">
          {failed}
        </p>
      ) : null}
      <section class="cons__panel">
        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; justify-content:space-between">
          <p class="chint">{list?.counts?.lastAt ? t('tower.figures.countedAt', { when: formatDate(list.counts.lastAt, { dateStyle: 'medium', timeStyle: 'short' }) }) : t('tower.figures.countedHourly')}</p>
          <button type="button" class="cbtn cbtn--sm" onClick={() => setProposing(true)}>
            {t('tower.figures.propose')}
          </button>
        </div>
        {list === null ? (
          <p class="cons__empty">{t('tower.imports.loading')}</p>
        ) : (
          <Listing rows={items} words={(v) => [v.figure.name, t(STATE_LABEL[v.state]), t(MEASURE_LABEL[v.figure.measure])]}>
            {(shown) => (
              <div class="crows">
                {shown.map((v) => (
                  <FigureRow
                    key={v.figure.id}
                    view={v}
                    open={openId === v.figure.id}
                    onOpen={() => setOpenId(openId === v.figure.id ? null : v.figure.id)}
                    busy={busy}
                    blocker={approveBlocker(v, state.who?.name)}
                    onApprove={() => void approve(v.figure.id)}
                    onAsk={(kind) => setAsking({ id: v.figure.id, kind, reason: '' })}
                  />
                ))}
              </div>
            )}
          </Listing>
        )}
      </section>
      {open ? <FigureCard key={open.figure.id} view={open} actions={actions} /> : null}
      {list?.unknownTowns?.length ? (
        <section class="cons__panel" data-unknown-towns>
          <h2 class="cons__panelt">{t('tower.figures.unknownTowns')}</h2>
          <p class="chint">{t('tower.figures.unknownTownsLede')}</p>
          <div class="crows">
            {list.unknownTowns.map((u) => (
              <div class="crow crow--static" key={u.country + u.town} data-town={u.town}>
                <span class="crow__body">
                  <span class="crow__top">
                    <span class="crow__name">{u.town}</span>
                    <span class="ctag ctag--quiet">{u.country}</span>
                  </span>
                  <span class="crow__sub">{t('tower.figures.unknownTownPlaces', { n: u.places })}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      {list?.wishes.length ? (
        <section class="cons__panel">
          <h2 class="cons__panelt">{t('tower.figures.wishes')}</h2>
          <p class="chint">{t('tower.figures.wishesLede')}</p>
          <Listing rows={list.wishes} words={(w) => [w.name, w.wanted, w.by]}>
            {(shown) => (
              <div class="crows">
                {shown.map((w) => (
                  <div class="crow crow--static" key={w.id}>
                    <span class="crow__body">
                      <span class="crow__top">
                        <span class="crow__name">{w.name || t('tower.figures.wishUnnamed')}</span>
                        <span class="ctag ctag--quiet">{w.wanted}</span>
                      </span>
                      <span class="crow__sub">{t('tower.figures.wishBy', { name: w.by, when: formatDate(w.at, { dateStyle: 'medium' }) })}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Listing>
        </section>
      ) : null}
      {proposing ? (
        <ProposeSheet
          busy={busy}
          onClose={() => setProposing(false)}
          onSend={async (d) => {
            if (!client) return;
            setBusy(true);
            const r = await client.api.proposeFigure({ ...draftBody(d), ...by });
            setBusy(false);
            if (r.error) return setFailed(refusalSentence(r.error));
            setFailed(null);
            setProposing(false);
            await load();
          }}
        />
      ) : null}
      {asking ? (
        <Sheet open onClose={() => setAsking(null)} title={t(asking.kind === 'decline' ? 'tower.figures.declineTitle' : 'tower.figures.withdrawTitle')}>
          <label class="cfield">
            <span class="cfield__label">{t('tower.figures.why')}</span>
            <input class="cinput" maxLength={500} value={asking.reason} onInput={(e) => setAsking({ ...asking, reason: e.currentTarget.value })} />
          </label>
          <p class="chint">{t(asking.kind === 'decline' ? 'tower.figures.declineNote' : 'tower.figures.withdrawNote')}</p>
          <button type="button" class="cbtn cbtn--primary" disabled={busy || asking.reason.trim().length < 5} onClick={() => void sendAsk()}>
            {t(asking.kind === 'decline' ? 'tower.figures.declineDo' : 'tower.figures.withdrawDo')}
          </button>
        </Sheet>
      ) : null}
    </>
  );
}

/** One figure in the list: its name and state, who asked and approved, and what the reader can do about what waits on it. */
function FigureRow({ view, open, onOpen, busy, blocker, onApprove, onAsk }: { view: FigureView; open: boolean; onOpen: () => void; busy: boolean; blocker: string | null; onApprove: () => void; onAsk: (kind: 'decline' | 'withdraw') => void }) {
  const t = useT();
  const waits = view.state === 'proposed' || Boolean(view.withdrawAsked);
  return (
    <div class="crow crow--static" data-figure={view.figure.id}>
      <span class="crow__body">
        <span class="crow__top">
          <button type="button" class="cbtn cbtn--sm" aria-expanded={open} onClick={onOpen}>
            {view.figure.name}
          </button>
          <span class={`ctag ${STATE_TAG[view.state]}`}>{t(STATE_LABEL[view.state])}</span>
          {view.withdrawAsked ? <span class="ctag ctag--info">{t('tower.figures.s.withdrawAsked')}</span> : null}
        </span>
        <span class="crow__sub">
          {view.proposedBy ? t('tower.figures.proposedBy', { name: view.proposedBy, when: formatDate(view.proposedAt!, { dateStyle: 'medium' }) }) : t('tower.figures.builtInSub')}
          {view.approvedBy ? ` · ${t('tower.figures.approvedBy', { name: view.approvedBy, when: formatDate(view.approvedAt!, { dateStyle: 'medium' }) })}` : ''}
          {view.withdrawAsked ? ` · ${t('tower.figures.withdrawAskedBy', { name: view.withdrawAsked.by, reason: view.withdrawAsked.reason })}` : ''}
        </span>
        {waits ? (
          <span style="display:flex; gap:8px; flex-wrap:wrap; margin-top:6px">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || Boolean(blocker)} onClick={onApprove}>
              {t(view.withdrawAsked ? 'tower.figures.approveWithdraw' : 'tower.figures.approve')}
            </button>
            <button type="button" class="cbtn cbtn--sm" disabled={busy} onClick={() => onAsk('decline')}>
              {t('tower.figures.decline')}
            </button>
            {blocker ? <span class="chint">{t(blocker as never)}</span> : null}
          </span>
        ) : view.state === 'approved' ? (
          <span style="display:flex; gap:8px; margin-top:6px">
            <button type="button" class="cbtn cbtn--sm" disabled={busy} onClick={() => onAsk('withdraw')}>
              {t('tower.figures.withdraw')}
            </button>
          </span>
        ) : null}
      </span>
    </div>
  );
}

/** One figure answered: its period chosen, the table with a bar beside each number, how it is counted, and the file. */
function FigureCard({ view, actions }: { view: FigureView; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [kind, setKind] = useState<FigurePeriodKind>(view.figure.period);
  const [at, setAt] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [answer, setAnswer] = useState<(FigureAnswer & { places?: Record<string, string> }) | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const days = kind === 'days';
  const ready = !days || (/^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to));

  useEffect(() => {
    if (!client || !ready) return;
    let live = true;
    void client.api.figureAnswer(view.figure.id, days ? { period: kind, from, to } : { period: kind, ...(at ? { at } : {}) }).then((r) => {
      if (!live) return;
      if (r.error) return setFailed(refusalSentence(r.error));
      setFailed(null);
      setAnswer(r.data as unknown as FigureAnswer);
    });
    return () => {
      live = false;
    };
  }, [client, view.figure.id, kind, at, from, to]);

  const placeName = (id: string) => answer?.places?.[id];
  const money = MONEY_MEASURES.includes(view.figure.measure);
  const split = answer?.how.split ?? view.figure.split;
  return (
    <section class="cons__panel" data-figure-card={view.figure.id}>
      <h2 class="cons__panelt">{view.figure.name}</h2>
      <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end">
        <ConsolePick label={t('tower.figures.period')} value={kind} onChange={(v) => setKind(v as FigurePeriodKind)} options={FIGURE_PERIODS.map((p) => ({ value: p, label: t(PERIOD_LABEL[p]) }))} />
        {days ? (
          <>
            <label class="cfield">
              <span class="cfield__label">{t('tower.figures.from')}</span>
              <input class="cinput" type="date" value={from} onInput={(e) => setFrom(e.currentTarget.value)} />
            </label>
            <label class="cfield">
              <span class="cfield__label">{t('tower.figures.to')}</span>
              <input class="cinput" type="date" value={to} onInput={(e) => setTo(e.currentTarget.value)} />
            </label>
          </>
        ) : (
          <>
            <button type="button" class="cbtn cbtn--sm" disabled={!answer} onClick={() => answer && setAt(stepped(kind, answer.period.from, -1))}>
              {t('tower.figures.before')}
            </button>
            <button type="button" class="cbtn cbtn--sm" disabled={!answer} onClick={() => answer && setAt(stepped(kind, answer.period.from, 1))}>
              {t('tower.figures.after')}
            </button>
          </>
        )}
        <button
          type="button"
          class="cbtn cbtn--sm"
          disabled={!answer}
          onClick={() => answer && triggerDownload(`figure-${view.figure.id}-${answer.period.from}-${answer.period.to}.csv`, answerCsv(answer, t, placeName))}
        >
          {t('tower.figures.download')}
        </button>
      </div>
      {failed ? (
        <p class="chint" role="alert">
          {failed}
        </p>
      ) : null}
      {!ready ? <p class="chint">{t('tower.figures.pickDays')}</p> : null}
      {answer ? (
        <>
          <p class="chint">{t('tower.figures.periodLine', { from: dayWord(answer.period.from), to: dayWord(answer.period.to) })}</p>
          {answer.cells.length === 0 ? (
            <p class="cons__empty">{t('tower.figures.none')}</p>
          ) : (
            <table class="ctbl ctbl--stack">
              <thead>
                <tr>
                  {split.map((s) => (
                    <th key={s}>{t(DIMENSION_LABEL[s])}</th>
                  ))}
                  {money ? <th>{t('tower.figures.col.currency')}</th> : null}
                  <th>{t('tower.figures.col.deliveries')}</th>
                  <th>{answer.how.share ? t('tower.figures.col.share') : t(MEASURE_LABEL[answer.how.measure])}</th>
                </tr>
              </thead>
              <tbody>
                {[...answer.cells, ...answer.total.map((c) => ({ ...c, total: true }))].map((c, i) => {
                  const bar = barOf(c, 'total' in c ? answer.total : answer.cells);
                  return (
                    <tr key={i} data-cell={c.key.join('|')}>
                      {split.map((s, j) => (
                        <td key={s} class={j === 0 ? 'ctbl__strong' : ''}>
                          <span class="ctbl__lbl">{t(DIMENSION_LABEL[s])}</span>
                          {'total' in c ? (j === 0 ? t('tower.figures.total') : '') : valueWord(s, c.key[j], t, placeName)}
                        </td>
                      ))}
                      {money ? (
                        <td>
                          <span class="ctbl__lbl">{t('tower.figures.col.currency')}</span>
                          {c.currency}
                        </td>
                      ) : null}
                      <td class="ctbl__num">
                        <span class="ctbl__lbl">{t('tower.figures.col.deliveries')}</span>
                        {c.small ? t('tower.figures.small', { n: answer.how.minCell }) : (c.deliveries ?? (c.held ? t('tower.figures.held') : ''))}
                      </td>
                      <td>
                        <span class="ctbl__lbl">{answer.how.share ? t('tower.figures.col.share') : t(MEASURE_LABEL[answer.how.measure])}</span>
                        {bar !== null ? (
                          <span class="twr-share">
                            <span class="twr-share__fill" style={`width:${bar}%`} />
                          </span>
                        ) : null}
                        <span class="ctbl__sub"> {cellWord(c, answer.how.measure, t)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {answer.converted?.length ? (
            <p class="chint" data-converted>
              {answer.converted
                .map((c) => t('tower.figures.converted', { what: c.key[0] === '*' ? t('tower.figures.total') : c.key.map((v, j) => valueWord(split[j], v, t, placeName)).join(' · '), amount: cellWord({ key: c.key, currency: c.currency, value: c.value }, answer.how.measure, t) }))
                .join(' · ')}
            </p>
          ) : null}
          {answer.noRate?.length ? (
            <p class="chint" data-no-rate>
              {t('tower.figures.noRate', { currencies: answer.noRate.join(', ') })}
            </p>
          ) : null}
          {answer.vehicleUnknown ? (
            <p class="chint" data-vehicle-unknown>
              {t('tower.figures.vehicleUnknown', { share: formatNumber(answer.vehicleUnknown, { style: 'percent', maximumFractionDigits: 1 }) })}
            </p>
          ) : null}
          <div style="margin-top:8px">
            <span class="cfield__label">{t('tower.figures.howTitle')}</span>
            <ul class="chint" data-how>
              {howLines(answer, t).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </section>
  );
}

/** A filter as chosen: its dimension, and its values ticked (a fixed list) or typed and parted by commas. */
function FilterFields({ f, set, label }: { f: FilterDraft; set: (f: FilterDraft) => void; label: string }) {
  const t = useT();
  const fixed = f.dim ? FIXED_VALUES[f.dim] : undefined;
  return (
    <div>
      <ConsolePick label={label} value={f.dim} placeholder={t('tower.figures.f.anyDimension')} onChange={(v) => set({ dim: v as FilterDraft['dim'], values: [], typed: '' })} options={FIGURE_DIMENSIONS.map((d) => ({ value: d, label: t(DIMENSION_LABEL[d]) }))} />
      {f.dim && fixed ? (
        <div>
          {fixed.map((v) => (
            <label key={v} class="docs__check">
              <input type="checkbox" checked={f.values.includes(v)} onChange={(e) => set({ ...f, values: e.currentTarget.checked ? [...f.values, v] : f.values.filter((x) => x !== v) })} />
              <span>{valueWord(f.dim as never, v, t)}</span>
            </label>
          ))}
        </div>
      ) : f.dim ? (
        <label class="cfield">
          <span class="cfield__label">{t('tower.figures.f.typed')}</span>
          <input class="cinput" maxLength={400} value={f.typed} onInput={(e) => set({ ...f, typed: e.currentTarget.value })} />
          <span class="chint">{t(f.dim === 'country' ? 'tower.figures.f.typedCountry' : f.dim === 'place' ? 'tower.figures.f.typedPlace' : 'tower.figures.f.typedCity')}</span>
        </label>
      ) : null}
    </div>
  );
}

/** Propose a figure: its name, what it measures, what it keeps to, a share if it is one, its split and period. A second person approves. */
function ProposeSheet({ busy, onClose, onSend }: { busy: boolean; onClose: () => void; onSend: (d: FigureDraft) => Promise<void> }) {
  const t = useT();
  const [d, setD] = useState<FigureDraft>({ ...EMPTY_FIGURE_DRAFT, filters: [{ ...EMPTY_FILTER }], share: [{ ...EMPTY_FILTER }] });
  const blocker = draftBlocker(d);
  const splits = [...FIGURE_DIMENSIONS, ...TIME_SPLITS].map((s) => ({ value: s, label: t(DIMENSION_LABEL[s]) }));
  return (
    <Sheet open onClose={onClose} title={t('tower.figures.proposeTitle')}>
      <p class="chint">{t('tower.figures.proposeLede')}</p>
      <label class="cfield">
        <span class="cfield__label">{t('tower.figures.f.name')}</span>
        <input class="cinput" maxLength={80} value={d.name} onInput={(e) => setD({ ...d, name: e.currentTarget.value })} />
      </label>
      <ConsolePick label={t('tower.figures.f.measure')} value={d.measure} placeholder={t('tower.figures.f.choose')} onChange={(v) => setD({ ...d, measure: v as FigureDraft['measure'] })} options={FIGURE_MEASURES.map((m) => ({ value: m, label: t(MEASURE_LABEL[m]) }))} />
      {d.filters.map((f, i) => (
        <FilterFields key={`f${i}`} f={f} label={t('tower.figures.f.only')} set={(next) => setD({ ...d, filters: d.filters.map((x, j) => (j === i ? next : x)) })} />
      ))}
      {d.filters.length < 4 ? (
        <button type="button" class="cbtn cbtn--sm" onClick={() => setD({ ...d, filters: [...d.filters, { ...EMPTY_FILTER }] })}>
          {t('tower.figures.f.addFilter')}
        </button>
      ) : null}
      <label class="docs__check">
        <input type="checkbox" checked={d.shareOn} onChange={(e) => setD({ ...d, shareOn: e.currentTarget.checked })} />
        <span>{t('tower.figures.f.shareOn')}</span>
      </label>
      <p class="chint">{t('tower.figures.f.shareHint')}</p>
      {d.shareOn ? d.share.map((f, i) => <FilterFields key={`s${i}`} f={f} label={t('tower.figures.f.part')} set={(next) => setD({ ...d, share: d.share.map((x, j) => (j === i ? next : x)) })} />) : null}
      {d.split.map((s, i) => (
        <ConsolePick key={`split${i}`} label={t('tower.figures.f.split', { n: i + 1 })} value={s} placeholder={t('tower.figures.f.noSplit')} onChange={(v) => setD({ ...d, split: d.split.map((x, j) => (j === i ? (v as FigureDraft['split'][number]) : x)) })} options={[{ value: '', label: t('tower.figures.f.noSplit') }, ...splits]} />
      ))}
      <ConsolePick label={t('tower.figures.f.period')} value={d.period} onChange={(v) => setD({ ...d, period: v as FigurePeriodKind })} options={FIGURE_PERIODS.map((p) => ({ value: p, label: t(PERIOD_LABEL[p]) }))} />
      {blocker ? <p class="chint">{t(blocker)}</p> : null}
      <button type="button" class="cbtn cbtn--primary" disabled={busy || Boolean(blocker)} onClick={() => void onSend(d)}>
        {t('tower.figures.proposeDo')}
      </button>
    </Sheet>
  );
}
