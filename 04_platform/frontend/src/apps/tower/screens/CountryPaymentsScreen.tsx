import { useEffect, useState } from 'preact/hooks';
import { countryNameIn } from '../../../shared/documents/documents';
import { useLocale, useT, type Translate } from '../../../shared/i18n';
import { Icon, Listing, Sheet, refusalSentence } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import {
  FIGURES,
  FIGURE_WORD,
  LICENCES,
  LICENCE_WORD,
  PAID_WORD,
  STEPS,
  STEP_WORD,
  cardReady,
  changeSaid,
  chosenOf,
  costLine,
  costTag,
  feeLine,
  figureOf,
  hostOf,
  parcelSaid,
  payerLine,
  pctShown,
  readSaid,
  sourceSaid,
  waitsForLawyer,
  wayForm,
  wayReady,
  type Licence,
  type PaymentCard,
  type PayWay,
  type PayWayBody,
  type WayForm,
} from '../countryPayments';
import { ConsoleDetail } from '../ConsoleDetail';
import { ConsolePick } from '../ConsolePick';
import { Facts, Moments, Queue } from '../Queue';
import { holds } from '../staffRoles';
import { stampDay } from '../stamp';
import type { TowerActions, TowerState } from '../useTowerApp';

/**
 * 2026-12-26 — PAYMENTS PER COUNTRY (the owner: "If it's not planned carefully we will lose oversight and margin on PSP's"). Every country
 * at a glance: who is paid there, the way chosen, what the lawyer said, and how old the figures are. One opens to its ways, what each costs
 * on a usual parcel and where that was read. Money staff correct a figure; an administrator chooses, sets the limit and writes down the
 * lawyer's answer. A choice is a decision, not a switch: nothing connects by it, and the page says so.
 */
export function CountryPaymentsScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const locale = useLocale();
  const client = actions.client();
  const roles = state.who?.mode === 'operator' ? state.who.roles : undefined;
  const [cards, setCards] = useState<PaymentCard[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const by = state.who?.name ? { by: state.who.name } : {};
  const nameOf = (code: string) => countryNameIn(code, locale);

  useEffect(() => {
    if (!client) return;
    let live = true;
    void client.api.countryPayments().then((r) => {
      if (!live) return;
      if (r.error) return setFailed(refusalSentence(r.error));
      setFailed(null);
      setCards((r.data as unknown as { countries: PaymentCard[] }).countries);
    });
    return () => {
      live = false;
    };
    // The country picked at the top narrows the list the server gives.
  }, [client, state.picked]);

  /** Every act answers with the country's card as it now stands; a refusal is said in the sheet it came from. */
  const act = async (call: Promise<{ data?: unknown; error?: unknown }>): Promise<string | null> => {
    setBusy(true);
    const r = await call;
    setBusy(false);
    if (r.error) return refusalSentence(r.error as never);
    const next = r.data as PaymentCard;
    setCards((was) => (was ?? []).map((c) => (c.country === next.country ? next : c)));
    return null;
  };
  const card = cards?.find((c) => c.country === open);

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.nav.payways')}</h1>
        <p class="cons__lede">{t('tower.payways.lede')}</p>
      </header>
      {failed ? (
        <p class="cerr" role="alert">
          {failed}
        </p>
      ) : null}
      {cards === null && !failed ? <p class="cons__empty">{t('tower.imports.loading')}</p> : null}
      {cards?.length === 0 ? <p class="cons__empty">{t('tower.payways.none')}</p> : null}
      {cards?.length ? (
        <section class="cons__panel">
          <Listing rows={cards} words={(c) => [c.country, nameOf(c.country), ...c.ways.map((w) => w.name)]}>
            {(shown) => (
              <Queue
                data-payments
                rows={shown}
                rowKey={(c) => c.country}
                openKey={open}
                onOpen={(c) => setOpen(c.country)}
                rowProps={(c) => ({ 'data-country': c.country })}
                cols={[
                  { head: t('tower.col.country'), lead: true, cell: (c) => nameOf(c.country) },
                  { head: t('tower.payways.col.paid'), cell: (c) => t(PAID_WORD[c.paid]) },
                  { head: t('tower.payways.col.chosen'), words: true, cell: (c) => chosenOf(c) || t('tower.payways.notChosen') },
                  {
                    head: t('tower.payways.col.lawyer'),
                    cell: (c) => <span class={ctag(LICENCE_WORD[c.licence].tone)}>{t(LICENCE_WORD[c.licence].word)}</span>,
                    sub: (c) => (waitsForLawyer(c) ? t('tower.payways.lawyerFirstShort') : null),
                  },
                  { head: t('tower.payways.col.read'), cell: (c) => readSaid(c, t) },
                ]}
              />
            )}
          </Listing>
        </section>
      ) : null}
      {card && client ? (
        <ConsoleDetail openKey={card.country} title={nameOf(card.country)} onClose={() => setOpen(null)}>
          <PaymentCardBody
            key={card.country}
            card={card}
            mayFigures={holds(roles, 'money')}
            mayChoose={holds(roles, 'admin')}
            busy={busy}
            acts={{
              choose: (id, on, reason) => act(client.api.chooseCountryPayWay(card.country, id, { on, ...(reason ? { reason } : {}), ...by })),
              figures: (id, body) => act(client.api.setCountryPayWay(card.country, id, { ...body, ...by })),
              remove: (id) => act(client.api.removeCountryPayWay(card.country, id)),
              card: (body) => act(client.api.setCountryPayment(card.country, { ...body, ...by })),
            }}
            t={t}
          />
        </ConsoleDetail>
      ) : null}
    </>
  );
}

/** Each act says why it was refused, or null where it was done. */
export interface CardActs {
  choose: (id: string, on: boolean, reason?: string) => Promise<string | null>;
  figures: (id: string, body: PayWayBody) => Promise<string | null>;
  remove: (id: string) => Promise<string | null>;
  card: (body: { ceilingPct: number; licence: Licence; licenceNote: string }) => Promise<string | null>;
}

type Asked = { what: 'choice'; way: PayWay } | { what: 'figures'; way?: PayWay } | { what: 'card' } | null;

/** One country, opened: its facts, its ways by step, and what changed. */
export function PaymentCardBody({ card, mayFigures, mayChoose, busy = false, acts, t }: { card: PaymentCard; mayFigures: boolean; mayChoose: boolean; busy?: boolean; acts: CardActs; t: Translate }) {
  const [asked, setAsked] = useState<Asked>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const waits = waitsForLawyer(card);
  const ask = (a: Asked) => {
    setProblem(null);
    setAsked(a);
  };
  const done = async (call: Promise<string | null>) => {
    const refused = await call;
    setProblem(refused);
    if (!refused) setAsked(null);
  };
  const sheet = { busy, problem, onClose: () => ask(null), t };
  return (
    <>
      <section class="cons__panel">
        {waits ? (
          <p class="cerr" data-lawyer-first>
            {t('tower.payways.lawyerFirst')}
          </p>
        ) : null}
        <Facts
          rows={[
            [t('tower.payways.col.paid'), t(PAID_WORD[card.paid])],
            [t('tower.payways.f.parcel'), parcelSaid(card, t)],
            [t('tower.payways.f.limit'), t('tower.payways.limitSaid', { pct: pctShown(card.ceilingPct) })],
            [t('tower.payways.f.carriers'), String(card.carriersWithOwn)],
            [t('tower.payways.col.lawyer'), t(LICENCE_WORD[card.licence].word)],
            card.licenceNote ? [t('tower.payways.f.lawyerSaid'), card.licenceNote] : null,
            [t('tower.payways.col.read'), readSaid(card, t)],
          ]}
        />
        {mayChoose ? (
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => ask({ what: 'card' })}>
              {t('tower.payways.editCard')}
            </button>
          </div>
        ) : null}
      </section>

      {STEPS.filter((n) => card.ways.some((w) => w.step === n)).map((n) => (
        <section class="cons__panel" key={n} data-step={n}>
          <div class="cons__panelhead">
            <h2 class="cons__panelt">{t(STEP_WORD[n])}</h2>
          </div>
          <Queue
            data-ways
            rows={card.ways.filter((w) => w.step === n)}
            rowKey={(w) => w.id}
            rowProps={(w) => ({ 'data-way': w.id })}
            cols={[
              {
                // Where it stands is under its name, not a column of its own: with one, the buttons fell off a screen of 1366 wide.
                head: t('tower.payways.col.way'),
                lead: true,
                cell: (w) => w.name,
                sub: (w) => (
                  <>
                    {w.chosen ? <span class={ctag('ok')}>{t('tower.payways.chosen')}</span> : null}
                    {/* Where the lawyer answers first, "works in the apps" would read as leave to use it. */}
                    {waits ? null : <span class={ctag(w.built ? 'info' : 'quiet')}>{t(w.built ? 'tower.payways.built' : 'tower.payways.notBuilt')}</span>}
                    {w.chosen ? <p>{`${w.chosen.by} · ${stampDay(w.chosen.at)}`}</p> : null}
                    {w.several ? <p>{t('tower.payways.several')}</p> : null}
                  </>
                ),
              },
              { head: t('tower.payways.col.fee'), words: true, cell: (w) => feeLine(w, card.currency, t) },
              { head: t('tower.payways.col.cost'), cell: (w) => costLine(w, card.currency, t), sub: (w) => <span class={ctag(costTag(w).tone)}>{t(costTag(w).word)}</span> },
              { head: t('tower.payways.col.payer'), cell: (w) => payerLine(w, card.currency, t) },
              {
                head: t('tower.payways.col.source'),
                words: true,
                cell: (w) =>
                  w.link ? (
                    <a class="twr-link" href={w.link} target="_blank" rel="noopener noreferrer">
                      <Icon name="globe" size={16} />
                      <span>{hostOf(w.link)}</span>
                    </a>
                  ) : (
                    sourceSaid(w, t)
                  ),
                sub: (w) => (
                  <>
                    {w.link ? sourceSaid(w, t) : null}
                    {/* What the research noted is English, whatever language the console is read in. */}
                    {w.note ? <p lang="en">{w.note}</p> : null}
                  </>
                ),
              },
              (mayChoose || mayFigures) && {
                head: t('tower.col.act'),
                cell: (w) => (
                  <span class="twr-fxacts">
                    {mayChoose && (w.chosen || !waits) ? (
                      <button type="button" class={w.chosen ? 'cbtn cbtn--ghost cbtn--sm' : 'cbtn cbtn--primary cbtn--sm'} disabled={busy} onClick={() => ask({ what: 'choice', way: w })}>
                        {t(w.chosen ? 'tower.payways.unchoose' : 'tower.payways.choose')}
                      </button>
                    ) : null}
                    {mayFigures ? (
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => ask({ what: 'figures', way: w })}>
                        {t('tower.payways.correct')}
                      </button>
                    ) : null}
                  </span>
                ),
              },
            ]}
          />
        </section>
      ))}

      {mayFigures ? (
        <section class="cons__panel">
          {card.ways.length ? null : <p class="cons__empty">{t('tower.payways.notRead')}</p>}
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => ask({ what: 'figures' })}>
              {t('tower.payways.add')}
            </button>
          </div>
        </section>
      ) : null}

      {card.changes.length ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <h2 class="cons__panelt">{t('tower.payways.changes')}</h2>
          </div>
          <Moments rows={card.changes.map((c) => ({ at: c.at, what: changeSaid(c, t) }))} />
        </section>
      ) : null}

      {asked?.what === 'choice' ? <ChoiceSheet {...sheet} way={asked.way} card={card} onSend={(why) => void done(acts.choose(asked.way.id, !asked.way.chosen, why))} /> : null}
      {asked?.what === 'figures' ? (
        <FiguresSheet {...sheet} way={asked.way} currency={card.currency} onSend={(id, body) => void done(acts.figures(id, body))} onRemove={(id) => void done(acts.remove(id))} />
      ) : null}
      {asked?.what === 'card' ? <CardSheet {...sheet} card={card} onSend={(body) => void done(acts.card(body))} /> : null}
    </>
  );
}

interface SheetProps {
  busy: boolean;
  problem: string | null;
  onClose: () => void;
  t: Translate;
}

const Problem = ({ said }: { said: string | null }) =>
  said ? (
    <p class="cerr" role="alert">
      {said}
    </p>
  ) : null;

/** Chosen, or no longer: over the limit, or with a fee nobody publishes, only with why. */
function ChoiceSheet({ way, card, busy, problem, onClose, onSend, t }: SheetProps & { way: PayWay; card: PaymentCard; onSend: (why?: string) => void }) {
  const [why, setWhy] = useState('');
  const on = !way.chosen;
  const must = on && way.over;
  return (
    <Sheet open onClose={onClose} title={t(on ? 'tower.payways.chooseTitle' : 'tower.payways.unchooseTitle', { name: way.name })}>
      {on ? <p>{t('tower.payways.chooseHint')}</p> : null}
      {must ? <p class="twr-fxwarn">{way.cost === undefined ? t('tower.payways.whyUnknown') : t('tower.payways.whyOver', { cost: costLine(way, card.currency, t), pct: pctShown(card.ceilingPct) })}</p> : null}
      <label class="cfield">
        <span class="cfield__label">{t('tower.figures.why')}</span>
        <input class="cinput" maxLength={400} value={why} onInput={(e) => setWhy(e.currentTarget.value)} />
      </label>
      <Problem said={problem} />
      <button type="button" class="cbtn cbtn--primary" disabled={busy || (must && why.trim().length < 10)} onClick={() => onSend(why.trim() || undefined)}>
        {t(on ? 'tower.payways.choose' : 'tower.payways.unchoose')}
      </button>
    </Sheet>
  );
}

/** A tariff that changed, or a way nobody wrote down yet: a box left empty says that nobody publishes it. */
function FiguresSheet({ way, currency, busy, problem, onClose, onSend, onRemove, t }: SheetProps & { way?: PayWay; currency: string; onSend: (id: string, body: PayWayBody) => void; onRemove: (id: string) => void }) {
  const [form, setForm] = useState<WayForm>(() => wayForm(way));
  const set = (part: Partial<WayForm>) => setForm({ ...form, ...part });
  const ready = wayReady(form);
  return (
    <Sheet open onClose={onClose} title={way?.name ?? t('tower.payways.add')}>
      <p class="chint">{t('tower.payways.figuresHint', { currency })}</p>
      <div class="twr-corridorform">
        <label class="cfield">
          <span class="cfield__label">{t('tower.col.name')}</span>
          <input class="cinput" maxLength={80} value={form.name} onInput={(e) => set({ name: e.currentTarget.value })} />
        </label>
        <ConsolePick label={t('tower.payways.f.step')} value={form.step} onChange={(step) => set({ step })} options={STEPS.map((n) => ({ value: String(n), label: t(STEP_WORD[n]) }))} />
        {FIGURES.map((k) => (
          <label class="cfield" key={k}>
            <span class="cfield__label">{t(FIGURE_WORD[k])}</span>
            <input class="cinput" data-figure={k} inputMode="decimal" autoComplete="off" maxLength={14} aria-invalid={figureOf(form[k]) === null} value={form[k]} onInput={(e) => set({ [k]: e.currentTarget.value })} />
          </label>
        ))}
        <label class="cfield">
          <span class="cfield__label">{t('tower.payways.f.link')}</span>
          <input class="cinput" data-figure="link" type="url" inputMode="url" placeholder="https://" maxLength={300} value={form.link} onInput={(e) => set({ link: e.currentTarget.value })} />
        </label>
        <label class="cfield">
          <span class="cfield__label">{t('tower.payways.f.note')}</span>
          <input class="cinput" maxLength={300} value={form.note} onInput={(e) => set({ note: e.currentTarget.value })} />
        </label>
      </div>
      <label class="docs__check">
        <input type="checkbox" checked={form.several} onChange={(e) => set({ several: e.currentTarget.checked })} />
        <span>{t('tower.payways.several')}</span>
      </label>
      <Problem said={problem} />
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary" disabled={busy || !ready} onClick={() => ready && onSend(ready.id, ready.body)}>
          {t('common.save')}
        </button>
        {way?.editedBy ? (
          <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => onRemove(way.id)}>
            {t(way.added ? 'tower.payways.takeOff' : 'tower.payways.backToRead')}
          </button>
        ) : null}
      </div>
    </Sheet>
  );
}

/** The most a way may cost there without a reason, and what the lawyer said. */
function CardSheet({ card, busy, problem, onClose, onSend, t }: SheetProps & { card: PaymentCard; onSend: (body: { ceilingPct: number; licence: Licence; licenceNote: string }) => void }) {
  const [limit, setLimit] = useState(String(card.ceilingPct));
  const [licence, setLicence] = useState<Licence>(card.licence);
  const [note, setNote] = useState(card.licenceNote ?? '');
  const ready = cardReady(limit, licence, note);
  return (
    <Sheet open onClose={onClose} title={t('tower.payways.editCard')}>
      <label class="cfield">
        <span class="cfield__label">{t('tower.payways.f.limitPct')}</span>
        <input class="cinput" data-figure="limit" inputMode="decimal" maxLength={5} value={limit} onInput={(e) => setLimit(e.currentTarget.value)} />
      </label>
      <ConsolePick label={t('tower.payways.col.lawyer')} value={licence} onChange={(v) => setLicence(v as Licence)} options={LICENCES.map((l) => ({ value: l, label: t(LICENCE_WORD[l].word) }))} />
      <label class="cfield">
        <span class="cfield__label">{t('tower.payways.f.lawyerSaid')}</span>
        <input class="cinput" data-figure="lawyer" maxLength={400} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
      </label>
      <Problem said={problem} />
      <button type="button" class="cbtn cbtn--primary" disabled={busy || !ready} onClick={() => ready && onSend(ready)}>
        {t('common.save')}
      </button>
    </Sheet>
  );
}
