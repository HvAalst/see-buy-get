import { useCallback, useEffect, useState } from 'preact/hooks';
import { Icon, Listing, Sheet, refusalSentence } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { ContactCardPanel, type ContactCardView } from './ContactCardPanel';
import { ConsoleAction } from '../ConsoleAction';
import { ConsoleFold } from '../ConsoleFold';
import { ConsolePick } from '../ConsolePick';
import { CountrySelect, useCountryAtlas } from './CountrySelect';
import { YardSheet } from './YardSheet';
import { VisitorArrivals, YardArrivalsPanel, type Arrival } from './YardArrivals';
import { ProfileForm, YardOffers, YARD_SERVICES, type YardProfile } from './YardProfile';
import { GateBook, GateForm, YardStock, YARD_CONDITIONS, typeSaid, yardWho, type BoxType, type GateMove, type StockLine, type YardCondition } from './YardGate';
import { initials } from '../ConsoleMenu';
import { PlaceMap } from '../../../shared/ui';
import type { GeoPoint } from '../../../shared/geo';
import type { TowerActions, TowerState } from '../useTowerApp';
import type { SbgError } from '../../../lib/sbg';

/** One yard as the finder lists it. Counts travel; the container numbers do not. */
export interface DepotRow {
  /** Where it is, and HOW WELL WE KNOW: a pin the yard dropped, or their name resolved to a town. */
  location?: GeoPoint;
  locationFrom?: 'pin' | 'name';
  /** Two sources kept apart, and neither is an inventory. Printed verbatim wherever the counts are. */
  basis: string;
  entityId: string;
  placeLabel: string;
  country: string;
  note?: string;
  saidAt: string;
  /** Who listed it: for staff, and for the yard itself where its own person did; anybody else reads no name (2026-12-08). */
  saidBy?: string;
  /** SeeBuyGet staff listed it for the yard: said as "SeeBuyGet staff", never a name. */
  saidByStaff?: boolean;
  saidCount: number;
  derivedCount: number;
  inboundCount: number;
  status?: 'stated' | 'questioned' | 'confirmed';
  visits?: DepotVisit[];
  /** Accounts the yard answered in the last 90 days: a count, never a verdict. */
  answered90?: number;
  /** What it says stands there, counted by type, line and state. */
  stock?: StockLine[];
  /** What it says it offers. */
  profile?: YardProfile;
  /** How to reach them — their own entry. A finder without it tells you to ring nobody. */
  contact?: ContactCardView;
}

export interface DepotVisit {
  byId: string;
  byName: string;
  found: 'nothing' | 'closed' | 'empties';
  note?: string;
  at: string;
  answeredAt?: string;
  answeredBy?: string;
  answeredByStaff?: boolean;
  /** Older than twenty days and unanswered: shown, no longer counted. */
  old?: boolean;
}

/**
 * 2026-12-02 — WHAT VISITORS FOUND, beside the yard's own words (the owner: "Both can correct it. However the status can be
 * overriden by the Yard"). One line per company that said so: who, what, when, and whether the yard has answered since.
 */
export function YardVisits({ visits, answered = 0 }: { visits: DepotVisit[]; answered?: number }) {
  const t = useT();
  if (!visits.length) return <p class="chint">{t('tower.depots.visitNone')}</p>;
  return (
    <div class="cons__facts" data-yard-visits>
      {/* How often the yard answered: a count for whoever is deciding where to drive, and no opinion with it. */}
      {answered > 0 ? (
        <p class="chint" data-yard-answered>
          {t('tower.depots.answered90', { n: answered })}
        </p>
      ) : null}
      {visits.map((v) => (
        <div key={v.byId} class="cons__fact">
          <span class="cons__factk">{v.byName}</span>
          <span class="cons__factv">
            {t(`tower.depots.visit.${v.found}` as never, { by: v.byName, d: v.at.slice(0, 10) })}
            {v.note ? <span class="chint">{v.note}</span> : null}
            {v.answeredAt ? <span class="chint">{t('tower.depots.visitAnswered', { d: v.answeredAt.slice(0, 10) })}</span> : null}
            {v.old ? <span class="chint">{t('tower.depots.visitOld')}</span> : null}
          </span>
        </div>
      ))}
    </div>
  );
}

export interface DepotLeg {
  containerNo: string;
  legCode: string;
  state: 'posted' | 'moving' | 'arrived';
  at?: string;
  empty: boolean;
}

export interface DepotRegister {
  entityId: string;
  placeLabel: string;
  country: string;
  note?: string;
  closed: boolean;
  said: Array<{ containerNo: string; position?: string; note?: string; at: string; by?: string; byStaff?: boolean; typeCode?: string; typeLabel?: string; line?: string; condition?: YardCondition; gatedInAt?: string }>;
  stock?: StockLine[];
  gate?: GateMove[];
  profile?: YardProfile;
  derived: DepotLeg[];
  inbound: DepotLeg[];
  inBoth: number;
  contact?: ContactCardView;
  basis: string;
  status?: 'stated' | 'questioned' | 'confirmed';
  visits?: DepotVisit[];
  answered90?: number;
  confirmedAt?: string;
  confirmedByStaff?: boolean;
}

/**
 * Y4 — A YARD THAT WANTS TO BE FINDABLE, and what is on its way to it.
 *
 * WHAT IS NOT ON THIS SCREEN is the thing worth explaining, because yard management is mainly smart
 * planning and this screen does none of it. Planning answers one question all day — where do I put this
 * box so I do not have to move it twice — and that needs the yard's geometry, the rules that bind a slot
 * to a box (a powered row for a reefer, segregation distances for dangerous goods, tier weights, ground
 * bearing) and the departure order. The first two are a model of a site we have never seen, and a
 * segregation distance we got wrong is advice that hurts somebody.
 *
 * So: the position is the yard's OWN WORDS, recorded and never assigned — and what we bring is the one
 * thing a gate man with a notebook cannot have, which is what is arriving and whether it is empty.
 *
 * B1 — it reads only who is signed in and the API client, so the Business app hosts it for a yard's own people.
 */
export function DepotsScreen({ state, actions }: { state: Pick<TowerState, 'who'>; actions: Pick<TowerActions, 'client'> }) {
  const t = useT();
  const client = actions.client();
  const who = state.who?.name;
  const mine = state.who?.entityId;

  const [rows, setRows] = useState<DepotRow[] | null>(null);
  const [register, setRegister] = useState<DepotRegister | null>(null);
  // Whether the first read has come back: until it has, nobody knows whether the caller keeps a register.
  const [read, setRead] = useState(false);
  /*
   * NO FREE-TEXT "anything a haulier should know" HERE, and the user's reason is the right one: it is a
   * leading question. A box that suggests "gate open 6am to 6pm, reach stacker on site" is us deciding
   * what matters and then pretending the yard said it. If we need the hours, we ask for the hours — and
   * we do, as their own fields on the entry below.
   */
  /*
   * THE CONTACT DETAILS ARE PART OF DECLARING, not a separate errand.
   *
   * A yard could say it holds empties and publish no way of being reached, and the finder's whole
   * purpose is somewhere to ring — so the listing it produced was one nobody could use. The user, on
   * the declare form: "has no input fields on how you can be reached. confusing." Asked here, once, at
   * the moment somebody is putting themselves on a list.
   */
  const [form, setForm] = useState<{ placeLabel: string; country: string; phone: string; email: string; hours: string; pin: GeoPoint | null }>({
    placeLabel: '',
    country: '',
    phone: '',
    email: '',
    hours: '',
    pin: null,
  });
  const [find, setFind] = useState({ country: '', q: '', type: '', service: '' });
  /** The catalogue of container types, once: it is a catalogue and not data. */
  const [types, setTypes] = useState<BoxType[]>([]);
  /** The box being gated out, and the box being corrected. */
  const [outFor, setOutFor] = useState<string | null>(null);
  /** The visits announced to this yard, and the visits this company announced anywhere. */
  const [arrivals, setArrivals] = useState<Arrival[]>([]);
  const [myArrivals, setMyArrivals] = useState<Arrival[]>([]);
  /** The accepted visit a container is being gated for, and — for one that collects — the container chosen to leave. */
  const [gateFor, setGateFor] = useState<Arrival | null>(null);
  const [gateBox, setGateBox] = useState('');
  const [fixFor, setFixFor] = useState<{ containerNo: string; position: string; condition: YardCondition | '' } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!client) return;
    const list = await client.api.findDepots(find.country || undefined, find.q || undefined, find.type || undefined, undefined, find.service || undefined);
    setRows(list.error ? [] : (((list.data as unknown as { items?: DepotRow[] })?.items ?? []) as DepotRow[]));
    // A company that has never said it holds empties has no register, and that is a 404 rather than a
    // failure — the screen then offers the form instead of an error.
    if (mine) {
      const own = await client.api.depotRegister(mine);
      setRegister(own.error ? null : (own.data as unknown as DepotRegister));
      const items = (r: { data?: unknown; error?: unknown }) => (r.error ? [] : (((r.data as { items?: Arrival[] } | null)?.items ?? []) as Arrival[]));
      // A yard reads who is coming; any company reads what it announced itself.
      setArrivals(own.error ? [] : items(await client.api.yardArrivals(mine)));
      setMyArrivals(items(await client.api.myArrivals()));
    }
    setRead(true);
  }, [client, mine, find.country, find.q, find.type, find.service]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!client) return;
    void (client.api as never as { containerTypes: () => Promise<{ data?: unknown; error?: unknown }> }).containerTypes().then((r) => {
      if (!r.error) setTypes(((r.data as { items?: BoxType[] } | null)?.items ?? []).map((b) => ({ code: b.code, label: b.label })));
    });
  }, [client]);

  const run = async (key: string, write: () => Promise<{ error?: SbgError | null }>, message: string, after?: () => void) => {
    setBusy(key);
    setError(null);
    setDone(null);
    const r = await write();
    setBusy(null);
    if (r.error) {
      setError(refusalSentence(r.error));
      return;
    }
    setDone(message);
    after?.();
    await load();
  };

  const [openYard, setOpenYard] = useState<DepotRow | null>(null);

  const atlas = useCountryAtlas(client?.api as never);
  /* The countries that actually have yards, out of the answer itself — never a menu of empty answers. */
  const withYards = [...new Map((rows ?? []).map((d) => [d.country, { code: d.country, name: atlas.find((c) => c.code === d.country)?.name ?? d.country }])).values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.depots.title')}</h1>
        <p class="cons__lede">{t('tower.depots.lede')}</p>
      </header>
      {/* 2026-12-09 — STAFF ACT FOR NO COMPANY (the owner: "refuse staff acting for a company"). A yard keeps its own register and a
          haulier its own visits; the server refuses staff each, so staff are shown the finder only, and told why once. */}
      {state.who?.mode === 'operator' ? <p class="cons__caveat">{t('tower.depots.staffOnly')}</p> : null}

      {error ? (
        <p class="cons__caveat">
          <Icon name="warning" size={18} /> <span>{error}</span>
        </p>
      ) : null}
      {done ? <p class="cons__lede">{done}</p> : null}

      {/* ---- The yard's own register, when the caller is a yard ---- */}
      {mine && !register ? (
        <section class="cons__panel">
          <div class="cdos">
            <ConsoleAction title={t('tower.depots.declareTitle')} hint={t('tower.depots.declareHint')}>
              {(close) => (
                <>
                  <label class="cfield">
                    <span class="cfield__label">{t('tower.depots.f.place')}</span>
                    <input class="cinput" value={form.placeLabel} onChange={(e) => setForm({ ...form, placeLabel: (e.target as HTMLInputElement).value })} placeholder={t('tower.depots.f.placePh')} />
                  </label>
                  {/* The ATLAS: a yard may stand anywhere, and refusing a real one because the network
                      is not there yet would be absurd. */}
                  <CountrySelect value={form.country} onChange={(country) => setForm({ ...form, country })} label={t('tower.depots.f.country')} options={atlas} />
                  <label class="cfield">
                    <span class="cfield__label">{t('tower.contact.f.phone')}</span>
                    <input class="cinput" value={form.phone} onChange={(e) => setForm({ ...form, phone: (e.target as HTMLInputElement).value })} placeholder="+254 712 345 678" />
                  </label>
                  <label class="cfield">
                    <span class="cfield__label">{t('tower.contact.f.email')}</span>
                    <input class="cinput" value={form.email} onChange={(e) => setForm({ ...form, email: (e.target as HTMLInputElement).value })} placeholder="gate@example.com" />
                  </label>
                  <label class="cfield">
                    <span class="cfield__label">{t('tower.contact.f.hours')}</span>
                    <input class="cinput" value={form.hours} onChange={(e) => setForm({ ...form, hours: (e.target as HTMLInputElement).value })} placeholder={t('tower.contact.f.hoursPh')} />
                  </label>
                  {/* THE GATE, dropped by the only people who know where it is. Without this the finder
                      can only resolve the yard's NAME to the middle of a town, which is a direction
                      rather than an address. Optional, because a yard that will not is still a yard. */}
                  <div class="cfield">
                    <span class="cfield__label">{t('tower.depots.f.pin')}</span>
                    <PlaceMap onDrop={(p) => setForm({ ...form, pin: p })} dropped={form.pin} label={t('tower.depots.f.pinLabel')} />
                    <span class="chint">{form.pin ? t('tower.sites.pinAt', { lat: form.pin.lat.toFixed(4), lng: form.pin.lng.toFixed(4) }) : t('tower.depots.f.pinNone')}</span>
                  </div>
                  <p class="chint">{t('tower.depots.reachHint')}</p>
                  <div class="twr-panelend">
                    <button
                      type="button"
                      class="cbtn cbtn--primary"
                      disabled={busy === 'declare' || !form.placeLabel.trim() || form.country.length !== 2 || !form.phone.trim()}
                      onClick={() =>
                        run(
                          'declare',
                          async () => {
                            const made = await client!.api.declareDepot({
                              placeLabel: form.placeLabel.trim(),
                              country: form.country,
                              ...(form.pin ? { location: form.pin } : {}),
                              ...(who ? { by: who } : {}),
                            });
                            if (made.error) return made;
                            /*
                             * ONE ACT, TWO WRITES. Being listed and being reachable are the same
                             * decision, so the second call is not a step somebody can forget: a yard on
                             * the finder with no number on it is a row that wastes a haulier's morning.
                             */
                            return (client!.api as never as { setContactCard: (id: string, body: Record<string, string>) => Promise<{ error?: SbgError | null }> }).setContactCard(mine, {
                              phone: form.phone.trim(),
                              email: form.email.trim(),
                              hours: form.hours.trim(),
                              ...(who ? { by: who } : {}),
                            });
                          },
                          t('tower.depots.declared'),
                          close,
                        )
                      }
                    >
                      {t('tower.depots.declare')}
                    </button>
                  </div>
                </>
              )}
            </ConsoleAction>
          </div>
        </section>
      ) : null}

      {register ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{register.placeLabel}</span>
            <span class="ctag ctag--quiet">{register.country}</span>
            {register.closed ? <span class="ctag ctag--warn">{t('tower.depots.closed')}</span> : null}
            {register.status === 'questioned' ? <span class="ctag ctag--warn">{t('tower.depots.status.questioned')}</span> : null}
            {register.status === 'confirmed' && register.confirmedAt ? <span class="ctag ctag--quiet">{t('tower.depots.status.confirmed', { d: register.confirmedAt.slice(0, 10) })}</span> : null}
          </div>

          {/* THE THREE NUMBERS, AND NEVER A TOTAL. The yard's claim can be stale and our derivation is
              incomplete by construction, so adding them would produce a false inventory. */}
          <p class="cons__lede">{t('tower.depots.counts', { said: register.said.length, derived: register.derived.length, both: register.inBoth })}</p>
          {/* The basis sits UNDER the numbers as a hint rather than as a second paragraph of argument. */}
          <p class="chint">{register.basis}</p>
          {/* 2026-12-02 — WHAT STANDS HERE, BY TYPE: counted by the state the yard says each is in. */}
          <YardStock stock={register.stock ?? []} />
          {/* 2026-12-02 — WHAT THE YARD OFFERS, in its own words and its own choices. */}
          <YardOffers profile={register.profile} />
          <div class="cdos">
            <ConsoleAction title={t('tower.depots.offersEdit')} hint={t('tower.depots.offersHint')}>
              {(close) => (
                <ProfileForm
                  profile={register.profile}
                  who={who}
                  save={(body) => client!.api.depotProfile(register.entityId, body)}
                  onDone={() => {
                    close();
                    setDone(t('tower.depots.offersSaved'));
                    void load();
                  }}
                />
              )}
            </ConsoleAction>
          </div>

          {/* 2026-12-02 — WHAT VISITORS FOUND, and the yard's last word. Drawn first among the lists while an account stands
              unanswered: it is the one thing here waiting for the yard. */}
          <div class="cons__gate" data-yard-accounts>
            <div class="cons__gatehead">
              <span class="cons__gatet">{t('tower.depots.visits')}</span>
              {(register.visits ?? []).length ? <span class="ctag ctag--quiet">{(register.visits ?? []).length}</span> : null}
            </div>
            <YardVisits visits={register.visits ?? []} answered={register.answered90} />
            {register.status === 'questioned' && !register.closed ? (
              <>
                <p class="chint">{t('tower.depots.confirmHint')}</p>
                <div class="twr-panelend">
                  <button type="button" class="cbtn cbtn--primary" data-yard-confirm disabled={busy === 'confirm'} onClick={() => run('confirm', () => client!.api.depotConfirm(register.entityId, who), t('tower.depots.confirmSaved'))}>
                    {t('tower.depots.confirm')}
                  </button>
                </div>
              </>
            ) : null}
          </div>

          {/* 2026-12-02 — WHO IS COMING: visits hauliers announced. A yes or a no, then a tick at the gate. */}
          <div class="cons__gate">
            <div class="cons__gatehead">
              <span class="cons__gatet">{t('tower.depots.arr.title')}</span>
              {arrivals.filter((a) => a.state === 'asked' && !a.missed).length ? <span class="ctag ctag--warn">{arrivals.filter((a) => a.state === 'asked' && !a.missed).length}</span> : null}
            </div>
            <YardArrivalsPanel
              items={arrivals}
              hours={register.contact as never}
              onAnswer={async (id, accept, reason) => {
                const r = await client!.api.answerArrival(register.entityId, id, { accept, ...(reason ? { reason } : {}), ...(who ? { by: who } : {}) });
                if (r.error) return refusalSentence(r.error);
                await load();
                return null;
              }}
              onGate={(a) => {
                setGateBox('');
                setGateFor(a);
              }}
              onDone={async (id) => {
                const r = await client!.api.arrivalDone(register.entityId, id);
                if (r.error) return refusalSentence(r.error);
                await load();
                return null;
              }}
            />
          </div>

          {/* WHAT IS ON ITS WAY — the half a notebook cannot have, and the only planning help we offer. */}
          <div class="cons__gate">
            <div class="cons__gatehead">
              <span class="cons__gatet">{t('tower.depots.inbound')}</span>
              {register.inbound.length ? <span class="ctag ctag--quiet">{register.inbound.length}</span> : null}
            </div>
            {register.inbound.length === 0 ? (
              <p class="chint">{t('tower.depots.inboundNone')}</p>
            ) : (
              <Listing rows={register.inbound} words={(l) => [l.containerNo, l.legCode, l.state]}>
                {(shown) => (
              <div class="cons__facts">
                {shown.map((l) => (
                  <div key={l.containerNo} class="cons__fact">
                    <span class="cons__factk">{l.containerNo}</span>
                    <span class="cons__factv">
                      {t(`tower.depots.leg.${l.state}` as never, { code: l.legCode })}
                      <span class="chint">{l.empty ? t('tower.depots.legEmpty') : t('tower.depots.legLaden')}</span>
                    </span>
                  </div>
                ))}
              </div>
                )}
              </Listing>
            )}
          </div>

          {/* WHAT THE YARD SAYS IS STANDING THERE, with the position in their own handwriting. */}
          <div class="cons__gate">
            <div class="cons__gatehead">
              <span class="cons__gatet">{t('tower.depots.said')}</span>
            </div>
            {register.said.length === 0 ? (
              <p class="chint">{t('tower.depots.saidNone')}</p>
            ) : (
              <Listing rows={register.said} words={(s) => [s.containerNo, s.position, yardWho(s, t), s.note, s.typeCode, s.typeLabel, s.line]}>
                {(shown) => (
              <div class="cons__facts">
                {shown.map((s) => (
                  <div key={s.containerNo} class="cons__fact" data-yard-box={s.containerNo}>
                    <span class="cons__factk">
                      {s.containerNo}
                      {s.condition ? <span class={`ctag ${s.condition === 'sound' ? 'ctag--quiet' : 'ctag--warn'}`}>{t(`tower.depots.cond.${s.condition}` as never)}</span> : null}
                    </span>
                    <span class="cons__factv">
                      {typeSaid(s, t('tower.depots.typeUnsaid'))}
                      {s.line ? ` · ${s.line}` : ''}
                      <span class="chint">
                        {s.position || t('tower.depots.noPosition')} · {t('tower.depots.saidBy', { by: yardWho(s, t), d: s.at.slice(0, 10) })}
                        {s.note ? ` · ${s.note}` : ''}
                      </span>
                    </span>
                    <button type="button" class="cbtn cbtn--ghost" data-box-fix onClick={() => setFixFor({ containerNo: s.containerNo, position: s.position ?? '', condition: s.condition ?? '' })}>
                      {t('tower.depots.correct')}
                    </button>
                    <button type="button" class="cbtn cbtn--ghost" data-box-out onClick={() => setOutFor(s.containerNo)}>
                      {t('tower.depots.gateOut')}
                    </button>
                  </div>
                ))}
              </div>
                )}
              </Listing>
            )}

            {/* A form behind a click opens in a sheet, like every other on this surface. */}
            <div class="cdos">
              <ConsoleAction title={t('tower.depots.gateIn')} hint={t('tower.depots.gateInHint')}>
                {(close) => (
                  <GateForm
                    dir="in"
                    types={types}
                    who={who}
                    upload={(dataUrl, thumb) => client!.api.uploadMedia('interchange', dataUrl, thumb)}
                    save={(body) => client!.api.depotGate(register.entityId, 'in', body as never)}
                    onDone={() => {
                      close();
                      setDone(t('tower.depots.gateInSaved'));
                      void load();
                    }}
                  />
                )}
              </ConsoleAction>
            </div>
          </div>

          {/* THE GATE BOOK — every move in and out, newest first. Added to, never edited. */}
          <div class="cons__gate">
            <div class="cons__gatehead">
              <span class="cons__gatet">{t('tower.depots.gateBook')}</span>
            </div>
            <GateBook
              latest={register.gate ?? []}
              readMonth={(month) => client!.api.depotGateBook(register.entityId, month || undefined)}
              photo={(id, variant) => client!.api.depotGatePhoto(register.entityId, id, variant)}
            />
          </div>

          {/* WHAT WE DERIVED — legs that ended here. Incomplete by construction, and it says so. */}
          <div class="cons__gate">
            <div class="cons__gatehead">
              <span class="cons__gatet">{t('tower.depots.derived')}</span>
            </div>
            {register.derived.length === 0 ? (
              <p class="chint">{t('tower.depots.derivedNone')}</p>
            ) : (
              <Listing rows={register.derived} words={(l) => [l.containerNo, l.legCode]}>
                {(shown) => (
              <div class="cons__facts">
                {shown.map((l) => (
                  <div key={l.containerNo} class="cons__fact">
                    <span class="cons__factk">{l.containerNo}</span>
                    <span class="cons__factv">
                      {t('tower.depots.arrivedOn', { code: l.legCode, d: (l.at ?? '').slice(0, 10) })}
                      <span class="chint">{l.empty ? t('tower.depots.legEmpty') : t('tower.depots.legLaden')}</span>
                    </span>
                  </div>
                ))}
              </div>
                )}
              </Listing>
            )}
          </div>

          {!register.closed ? (
            <div class="twr-panelend">
              <button type="button" class="cbtn cbtn--ghost" disabled={busy === 'close'} onClick={() => run('close', () => client!.api.closeDepot(register.entityId, who), t('tower.depots.closedSaved'))}>
                {t('tower.depots.close')}
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* THE YARD'S OWN ENTRY — how to reach them, beside the register they keep. One card per company:
          the same panel a clearing agent edits, because it is the same entry. Folded here, where the register
          above is the yard's work: it opens itself while there is no way to reach them. */}
      {register ? <ContactCardPanel entityId={register.entityId} who={who} client={client as never} fold /> : null}

      {/* ---- The finder: which yards exist, and what each SAYS it holds ----
          Open for whoever keeps no register here — for them it is the screen. Beneath a yard's own register it
          folds into how many yards it lists. Mounted again once the first read is back, since only then is it
          known which of the two the caller is. */}
      <ConsoleFold key={read ? 'read' : 'reading'} title={t('tower.depots.findTitle')} hint={rows ? t('tower.depots.fold.found', { n: rows.length }) : undefined} defaultOpen={!register}>
        {/*
          * ONE SEARCH AND A COUNTRY LIST — not two labelled boxes over a three-column table. The
          * countries offered are the ones that ACTUALLY HAVE YARDS, derived from the answer: a filter
          * that can empty its own list is a wall, and there is no sense offering Mongolia.
          */}
        <div class="twr-knobs__row">
          <label class="twr-knob cfield">
            <span class="cfield__label">{t('tower.depots.f.search')}</span>
            <input class="cinput" value={find.q} onChange={(e) => setFind({ ...find, q: (e.target as HTMLInputElement).value })} placeholder={t('tower.depots.f.searchPh')} />
          </label>
          <div class="twr-knob" data-find-type>
            <ConsolePick
              label={t('tower.depots.f.type')}
              value={find.type}
              onChange={(type) => setFind({ ...find, type })}
              options={[{ value: '', label: t('tower.depots.anyType') }, ...types.map((b) => ({ value: b.code, label: b.code, sub: b.label }))]}
            />
          </div>
          <div class="twr-knob" data-find-service>
            <ConsolePick
              label={t('tower.depots.o.services')}
              value={find.service}
              onChange={(service) => setFind({ ...find, service })}
              options={[{ value: '', label: t('tower.depots.anyService') }, ...YARD_SERVICES.map((s) => ({ value: s as string, label: t(`tower.depots.svc.${s}` as never) as string }))]}
            />
          </div>
          <div class="twr-knob">
            <CountrySelect value={find.country} onChange={(country) => setFind({ ...find, country })} label={t('tower.depots.f.country')} options={withYards} anyLabel={t('tower.depots.anywhere')} />
          </div>
        </div>
        <p class="chint">{t('tower.depots.findHint')}</p>

        {rows && rows.length === 0 ? <p class="cons__empty">{t('tower.depots.findNone')}</p> : null}
        {rows && rows.length > 0 ? (
          /*
            * A NAME, A COUNTRY AND AN ARROW. The row carried the counts, who said so and when, the
            * telephone, the hours and a contact name — four lines to read past before comparing this
            * yard with the next. All of it is one tap away and none of it helps you choose which yard
            * to open, which is the only question a list answers.
            */
          <Listing rows={rows} words={(d) => [d.placeLabel, d.country]}>
            {(shown) => (
          <div class="crows">
            {shown.map((d) => (
              <button key={d.entityId} type="button" class="crow" onClick={() => setOpenYard(d)}>
                {/* Initials, the same avatar the account menu uses: something to recognise a yard by
                    at a glance, in a list somebody scrolls. */}
                <span class="cmenu__face" aria-hidden="true">
                  {initials(d.placeLabel)}
                </span>
                <span class="crow__body">
                  <span class="crow__top">
                    <span class="crow__name">{d.placeLabel}</span>
                    <span class="ctag ctag--quiet">{d.country}</span>
                    {d.status === 'questioned' ? <span class="ctag ctag--warn">{t('tower.depots.status.questioned')}</span> : null}
                  </span>
                </span>
                <span class="crow__tail">
                  <Icon name="chevronRight" size={16} />
                </span>
              </button>
            ))}
          </div>
            )}
          </Listing>
        ) : null}
        {openYard ? (
          <YardSheet
            // The row as last read: an account just given shows in the sheet it was given from.
            yard={(rows ?? []).find((d) => d.entityId === openYard.entityId) ?? openYard}
            onClose={() => setOpenYard(null)}
            // A company says what it found at ANOTHER company's yard; staff, who hold no company, are not visitors.
            onVisit={
              mine && mine !== openYard.entityId
                ? async (found, note) => {
                    const r = await client!.api.depotVisit(openYard.entityId, { found, ...(note ? { note } : {}) });
                    if (r.error) return refusalSentence(r.error);
                    await load();
                    return null;
                  }
                : undefined
            }
          >
            {/* A company that is not the yard announces a visit to it; staff, who hold no company, do not. */}
            {mine && mine !== openYard.entityId ? (
              <VisitorArrivals
                types={types}
                hours={openYard.contact as never}
                mine={myArrivals.filter((a) => a.yardId === openYard.entityId)}
                onAnnounce={async (body) => {
                  const r = await client!.api.announceArrival(openYard.entityId, body as never);
                  if (r.error) return refusalSentence(r.error);
                  await load();
                  return null;
                }}
                onCancel={async (id) => {
                  const r = await client!.api.cancelArrival(id);
                  if (r.error) return refusalSentence(r.error);
                  await load();
                  return null;
                }}
              />
            ) : null}
          </YardSheet>
        ) : null}
      </ConsoleFold>

      {/* GATE OUT, for the one box tapped: what it is travels from its entry, so only the gate's own facts are asked. */}
      {register && outFor ? (
        <Sheet open onClose={() => setOutFor(null)} title={t('tower.depots.gateOut')}>
          <GateForm
            dir="out"
            containerNo={outFor}
            types={types}
            who={who}
            upload={(dataUrl, thumb) => client!.api.uploadMedia('interchange', dataUrl, thumb)}
            save={(body) => client!.api.depotGate(register.entityId, 'out', body as never)}
            onDone={() => {
              setOutFor(null);
              setDone(t('tower.depots.gateOutSaved'));
              void load();
            }}
          />
        </Sheet>
      ) : null}

      {/* 2026-12-02 — THE GATE, FOR AN ACCEPTED VISIT: the truck, the driver and who is coming are already known, and the
          move ticks the visit off. A visit that collects first says which container leaves — of the kind asked for, where
          the yard has one. */}
      {register && gateFor ? (
        <Sheet open onClose={() => setGateFor(null)} title={t(gateFor.purpose === 'return' ? 'tower.depots.arr.gateIn' : 'tower.depots.arr.gateOut')}>
          <div data-gate-for={gateFor.id}>
            {gateFor.purpose === 'collect' && register.said.length === 0 ? <p class="chint">{t('tower.depots.arr.pickBoxNone')}</p> : null}
            {gateFor.purpose === 'collect' && register.said.length > 0 ? (
              <div data-gate-box>
                <ConsolePick
                  label={t('tower.depots.arr.pickBox')}
                  value={gateBox}
                  onChange={setGateBox}
                  options={(register.said.some((s) => gateFor.typeCode && s.typeCode === gateFor.typeCode) ? register.said.filter((s) => s.typeCode === gateFor.typeCode) : register.said).map((s) => ({
                    value: s.containerNo,
                    label: s.containerNo,
                    sub: [typeSaid(s, ''), s.line, s.position].filter(Boolean).join(' · '),
                  }))}
                />
              </div>
            ) : null}
            {gateFor.purpose === 'return' || gateBox ? (
              <GateForm
                key={gateBox}
                dir={gateFor.purpose === 'return' ? 'in' : 'out'}
                containerNo={gateFor.purpose === 'return' ? undefined : gateBox}
                types={types}
                who={who}
                arrivalId={gateFor.id}
                preset={{ typeCode: gateFor.typeCode, truckPlate: gateFor.truckPlate, driverName: gateFor.driverName, party: gateFor.byName, ...(gateFor.releaseRef ? { note: t('tower.depots.arr.refNote', { ref: gateFor.releaseRef }) } : {}) }}
                upload={(dataUrl, thumb) => client!.api.uploadMedia('interchange', dataUrl, thumb)}
                save={(body) => client!.api.depotGate(register.entityId, gateFor.purpose === 'return' ? 'in' : 'out', body as never)}
                onDone={() => {
                  setDone(t(gateFor.purpose === 'return' ? 'tower.depots.gateInSaved' : 'tower.depots.gateOutSaved'));
                  setGateFor(null);
                  void load();
                }}
              />
            ) : null}
          </div>
        </Sheet>
      ) : null}

      {/* A CORRECTION: where it stands now, or its state. Never a move through the gate. */}
      {register && fixFor ? (
        <Sheet open onClose={() => setFixFor(null)} title={t('tower.depots.correct')}>
          <div data-yard-fix>
            <p class="cons__lede">{fixFor.containerNo}</p>
            <label class="cfield">
              <span class="cfield__label">{t('tower.depots.f.position')}</span>
              <input class="cinput" maxLength={60} value={fixFor.position} onInput={(e) => setFixFor({ ...fixFor, position: (e.target as HTMLInputElement).value })} placeholder={t('tower.depots.f.positionPh')} />
            </label>
            <p class="cfield__label" id="yard-fix-cond">
              {t('tower.depots.f.conditionNow')}
            </p>
            <div class="twr-panelend" role="group" aria-labelledby="yard-fix-cond">
              {YARD_CONDITIONS.map((c) => (
                <button key={c} type="button" class={`cbtn ${fixFor.condition === c ? 'cbtn--primary' : 'cbtn--ghost'}`} aria-pressed={fixFor.condition === c} data-condition={c} onClick={() => setFixFor({ ...fixFor, condition: c })}>
                  {t(`tower.depots.cond.${c}` as never)}
                </button>
              ))}
            </div>
            <div class="twr-panelend">
              <button
                type="button"
                class="cbtn cbtn--primary"
                data-fix-save
                disabled={busy === 'fix'}
                onClick={() =>
                  run(
                    'fix',
                    () =>
                      client!.api.depotBoxHere(register.entityId, {
                        containerNo: fixFor.containerNo,
                        ...(fixFor.position.trim() ? { position: fixFor.position.trim() } : {}),
                        ...(fixFor.condition ? { condition: fixFor.condition } : {}),
                        ...(who ? { by: who } : {}),
                      }),
                    t('tower.depots.corrected'),
                    () => setFixFor(null),
                  )
                }
              >
                {t('tower.depots.correctSave')}
              </button>
            </div>
            {/* A number typed wrongly never came through the gate, so it is taken off, not gated out. */}
            <p class="chint">{t('tower.depots.mistakeHint')}</p>
            <div class="twr-panelend">
              <button
                type="button"
                class="cbtn cbtn--ghost"
                data-fix-mistake
                disabled={busy === 'mistake'}
                onClick={() => run('mistake', () => client!.api.depotBoxGone(register.entityId, fixFor.containerNo), t('tower.depots.goneSaved'), () => setFixFor(null))}
              >
                {t('tower.depots.mistake')}
              </button>
            </div>
          </div>
        </Sheet>
      ) : null}
    </>
  );
}
