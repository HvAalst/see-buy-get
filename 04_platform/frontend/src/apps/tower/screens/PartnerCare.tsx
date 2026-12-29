import { useEffect, useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { countryNameIn } from '../../../shared/documents/documents';
import { frontDoorUrl } from '../../../shared/frontDoor';
import { readerLocale, useT, type Translate } from '../../../shared/i18n';
import { Icon } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { ConsoleFold } from '../ConsoleFold';
import { ConsolePick } from '../ConsolePick';
import {
  STEP_WORD,
  canHelp,
  choiceOf,
  openAsPartner,
  practiceKind,
  practicePartnerAddress,
  sameChoice,
  standingState,
  standingsHint,
  whereTheyStand,
  withLead,
  type ContactChoice,
  type ContactPerson,
  type ContactView,
  type StandingRow,
  type Standings,
} from '../partnerCare';
import { Facts, Queue } from '../Queue';
import { stamp, stampDay } from '../stamp';

/**
 * 2026-12-29 — A MEMBER OF OUR STAFF FOR EVERY PARTNER (the owner: "For me it is important that I can assign a staff member to every
 * partner company … see everything first hand and … see friction"). On a partner's own page: who looks after it, by the name it reads in
 * its app; its app opened as it sees it, to read; and the steps of its way in. On the list of companies: where every partner stands,
 * those that stopped first, and at which step they stop.
 */
export interface CareApi {
  partnerContact: (entityId: string) => Promise<Result<unknown>>;
  setPartnerContact: (entityId: string, body: { leadId: string; otherIds?: string[]; by?: string }) => Promise<Result<unknown>>;
  partnersStanding: () => Promise<Result<unknown>>;
  partnerLook: (entityId: string) => Promise<Result<unknown>>;
}

const nameOf = (p: ContactPerson, t: Translate): string => (p.you ? t('tower.care.contact.you', { name: p.name }) : p.name);

/** The contact and who helps, chosen from the staff who work in the partner's country. */
export function ContactPick({ choices, value, onChange, disabled }: { choices: readonly ContactPerson[]; value: ContactChoice; onChange: (c: ContactChoice) => void; disabled?: boolean }) {
  const t = useT();
  const more = canHelp(value, choices);
  const options = (list: readonly ContactPerson[]) => list.map((p) => ({ value: p.staffId, label: nameOf(p, t) }));
  if (!choices.length) return <p class="cons__empty">{t('tower.care.contact.noChoices')}</p>;
  return (
    <div class="twr-corridorform">
      <ConsolePick label={t('tower.care.contact.title')} hint={t('tower.care.contact.lede')} placeholder={t('tower.care.contact.choose')} value={value.leadId} options={options(choices)} disabled={disabled} onChange={(id) => onChange(withLead(value, id))} />
      <div class="cfield">
        <span class="cfield__label">{t('tower.care.contact.others')}</span>
        {value.otherIds.map((id) => {
          const p = choices.find((c) => c.staffId === id);
          return (
            <button key={id} type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={disabled} aria-label={t('tower.care.contact.takeOff', { name: p?.name ?? id })} onClick={() => onChange({ ...value, otherIds: value.otherIds.filter((x) => x !== id) })}>
              {p ? nameOf(p, t) : id} <Icon name="close" size={14} />
            </button>
          );
        })}
        {value.leadId && more.length ? <ConsolePick bare small label={t('tower.care.contact.add')} placeholder={t('tower.care.contact.add')} value="" options={options(more)} disabled={disabled} onChange={(id) => onChange({ ...value, otherIds: [...value.otherIds, id] })} /> : null}
      </div>
    </div>
  );
}

/** Its steps, each done or not: in words, beside the shape the console draws for a state (standard.css). */
export function StandingSteps({ row, t }: { row: StandingRow; t: Translate }) {
  return (
    <Facts
      data-steps={row.entityId}
      rows={row.steps.map((s) => [
        t(STEP_WORD[s.step]),
        <>
          <span class={ctag(s.done ? 'ok' : s.step === row.next ? 'warn' : 'quiet')}>
            {t(s.done ? 'tower.care.step.done' : s.step === row.next ? (row.turn === 'staff' ? 'tower.care.turn.staff' : 'tower.care.turn.partner') : 'tower.care.step.later')}
          </span>{' '}
          {s.at ? stampDay(s.at) : null}
          {s.missing ? t('tower.care.missing', { n: s.missing }) : null}
        </>,
      ])}
    />
  );
}

/**
 * One partner: who looks after it, its app as it sees it, and the practice one. `row` where its steps are known; `name` heads nothing
 * here, because the page or the row it stands in names the partner already.
 */
export function PartnerCareBody({ entityId, row, api, by, currency, onChanged, onCompany }: { entityId: string; row?: StandingRow | null; api: CareApi; by?: string; currency?: string; onChanged?: () => void; onCompany?: (entityId: string) => void }) {
  const t = useT();
  const [view, setView] = useState<ContactView | null>(null);
  const [form, setForm] = useState<ContactChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    setView(null);
    setForm(null);
    setProblem(null);
    void api.partnerContact(entityId).then((r) => {
      if (gone) return;
      if (r.error) setProblem(refusalSentence(r.error));
      else setView(r.data as ContactView);
    });
    return () => {
      gone = true;
    };
  }, [entityId]);

  const look = async () => {
    setBusy(true);
    setProblem(null);
    const refused = await openAsPartner(() => api.partnerLook(entityId), frontDoorUrl());
    setBusy(false);
    if (refused) setProblem(refusalSentence(refused));
  };
  const save = async () => {
    if (!form) return;
    setBusy(true);
    setProblem(null);
    const r = await api.setPartnerContact(entityId, { ...form, ...(by ? { by } : {}) });
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    setView(r.data as ContactView);
    setForm(null);
    onChanged?.();
  };
  const open = (address: string) => void globalThis.open?.(address, '_blank', 'noopener');

  return (
    <>
      {problem ? (
        <p class="cerr" role="alert">
          {problem}
        </p>
      ) : null}
      {view ? (
        <>
          <Facts
            data-contact={entityId}
            rows={[
              [t('tower.care.contact.title'), view.lead ? <b>{view.lead.name}</b> : <span class={ctag('warn')}>{t('tower.care.contact.none')}</span>],
              view.others.length ? [t('tower.care.contact.others'), view.others.map((p) => p.name).join(', ')] : null,
              view.lead && view.setAt ? [t('tower.care.contact.chosen'), t('tower.sells.byAt', { by: view.setBy ?? '', at: stamp(view.setAt) })] : null,
            ]}
          />
          {form ? (
            <>
              <ContactPick choices={view.choices ?? []} value={form} onChange={setForm} disabled={busy} />
              <div class="twr-panelend">
                <button type="button" class="cbtn cbtn--primary" disabled={busy || !form.leadId || sameChoice(form, choiceOf(view))} onClick={() => void save()}>
                  {t('common.save')}
                </button>
                <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setForm(null)}>
                  {t('common.cancel')}
                </button>
              </div>
            </>
          ) : null}
        </>
      ) : problem ? null : (
        <p class="cons__empty">{t('tower.imports.loading')}</p>
      )}
      {row ? <StandingSteps row={row} t={t} /> : null}
      <div class="twr-panelend">
        {view?.mayLook ? (
          <button type="button" class="cbtn cbtn--primary" disabled={busy} data-look={entityId} onClick={() => void look()}>
            <Icon name="eye" size={16} /> {t('tower.care.look')}
          </button>
        ) : null}
        {onCompany ? (
          <button type="button" class="cbtn cbtn--ghost" onClick={() => onCompany(entityId)}>
            {t('tower.care.open')}
          </button>
        ) : null}
        {view?.choices && !form ? (
          <button type="button" class="cbtn cbtn--ghost" onClick={() => setForm(choiceOf(view.lead ? view : null, view.choices))}>
            {t(view.lead ? 'tower.care.contact.change' : 'tower.care.contact.choose')}
          </button>
        ) : null}
        {row ? (
          <button type="button" class="cbtn cbtn--ghost" onClick={() => open(practicePartnerAddress(frontDoorUrl(), practiceKind(row), row.country, currency))}>
            {t('tower.care.practice')}
          </button>
        ) : null}
      </div>
      {view ? <p class="chint">{t(view.mayLook ? 'tower.care.lookHint' : 'tower.care.lookNot')}</p> : null}
    </>
  );
}

/** On a partner's own page. Its steps come with the list of all; where that could not be read, the rest is still here. */
export function PartnerCarePanel({ entityId, api, by, currency }: { entityId: string; api: CareApi; by?: string; currency?: string }) {
  const t = useT();
  const [row, setRow] = useState<StandingRow | null>(null);
  const [seq, setSeq] = useState(0);
  useEffect(() => {
    let gone = false;
    void api.partnersStanding().then((r) => {
      if (!gone && !r.error) setRow((r.data as Standings | undefined)?.items.find((x) => x.entityId === entityId) ?? null);
    });
    return () => {
      gone = true;
    };
  }, [entityId, seq]);
  return (
    <section class="cons__panel" data-care={entityId}>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.care.panel')}</span>
        {row ? <span class={ctag(standingState(row).tone)}>{t(standingState(row).key)}</span> : null}
      </div>
      <PartnerCareBody key={entityId} entityId={entityId} row={row} api={api} by={by} currency={currency} onChanged={() => setSeq((n) => n + 1)} />
    </section>
  );
}

/** Where every partner stands: the list, and the one opened under its row. */
export function PartnersStandingBody({ list, api, by, currencyOf, onChanged, onCompany, practice, t }: { list: Standings; api: CareApi; by?: string; currencyOf?: (country: string) => string | undefined; onChanged?: () => void; onCompany: (entityId: string) => void; practice?: { country?: string; currency?: string }; t: Translate }) {
  const [open, setOpen] = useState<string | null>(null);
  const [mine, setMine] = useState(false);
  const own = list.items.filter((r) => r.mine).length;
  const rows = mine ? list.items.filter((r) => r.mine) : list.items;
  const stand = whereTheyStand(rows);
  const place = (r: StandingRow) => countryNameIn(r.country, readerLocale() ?? 'en');
  return (
    <div class="twr-standing">
      <p class="chint">{t('tower.care.lede')}</p>
      {stand.length ? (
        <p class="twr-caps" data-where>
          <span>{t('tower.care.where')}</span>
          {stand.map((s) => (
            <span key={s.step} class={ctag('quiet')}>
              {t('tower.care.whereAt', { step: t(STEP_WORD[s.step]), n: s.n })}
            </span>
          ))}
        </p>
      ) : null}
      {own && own < list.items.length ? (
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-pressed={mine} onClick={() => setMine(!mine)}>
          {mine ? <Icon name="check" size={14} /> : null} {t('tower.care.onlyMine', { n: own })}
        </button>
      ) : null}
      {list.items.length ? (
        <Listing rows={rows} words={(r) => [r.name, r.country, place(r), r.contact?.name ?? '', t(standingState(r).key), r.next ? t(STEP_WORD[r.next]) : '']}>
          {(shown) => (
            <Queue
              rows={shown}
              rowKey={(r) => r.entityId}
              onOpen={(r) => setOpen(open === r.entityId ? null : r.entityId)}
              under={(r) => (open === r.entityId ? <PartnerCareBody entityId={r.entityId} row={r} api={api} by={by} currency={currencyOf?.(r.country)} onChanged={onChanged} onCompany={onCompany} /> : null)}
              cols={[
                { head: t('tower.col.state'), cell: (r) => <span class={ctag(standingState(r).tone)}>{t(standingState(r).key)}</span> },
                { head: t('tower.col.company'), lead: true, cell: (r) => r.name },
                { head: t('tower.col.country'), cell: (r) => place(r) },
                { head: t('tower.care.col.next'), words: true, cell: (r) => (r.next ? t(STEP_WORD[r.next]) : null), sub: (r) => (r.next ? t(r.turn === 'staff' ? 'tower.care.turn.staff' : 'tower.care.turn.partner') : null) },
                { head: t('tower.care.col.done'), num: true, cell: (r) => t('tower.care.done', { done: r.steps.filter((s) => s.done).length, all: r.steps.length }) },
                { head: t('tower.care.col.last'), num: true, cell: (r) => stampDay(r.lastAt), sub: (r) => (r.next ? t('tower.care.days', { n: r.days }) : null) },
                { head: t('tower.care.col.contact'), cell: (r) => r.contact?.name ?? t('tower.care.nobody') },
              ]}
            />
          )}
        </Listing>
      ) : (
        <p class="cons__empty">{t('tower.care.empty')}</p>
      )}
      {/* The app without a partner: an example company, on which everything can be pressed. */}
      <p class="chint">{t('tower.care.practiceHint')}</p>
      <div class="twr-panelend">
        {(['carrier', 'partner'] as const).map((kind) => (
          <button key={kind} type="button" class="cbtn cbtn--ghost cbtn--sm" data-practice={kind} onClick={() => void globalThis.open?.(practicePartnerAddress(frontDoorUrl(), kind, practice?.country, practice?.currency), '_blank', 'noopener')}>
            {t(kind === 'carrier' ? 'tower.care.practice.carrier' : 'tower.care.practice.partner')}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PartnersStandingFold({ api, by, again, currencyOf, practice, onCompany }: { api: CareApi | null; by?: string; /** Read again when this changes. */ again?: unknown; currencyOf?: (country: string) => string | undefined; practice?: { country?: string; currency?: string }; onCompany: (entityId: string) => void }) {
  const t = useT();
  const [list, setList] = useState<Standings | null>(null);
  const [seq, setSeq] = useState(0);
  useEffect(() => {
    let gone = false;
    void api?.partnersStanding().then((r) => {
      if (!gone && !r.error && Array.isArray((r.data as Standings | undefined)?.items)) setList(r.data as Standings);
    });
    return () => {
      gone = true;
    };
    // `api` is new at each draw.
  }, [again, seq, Boolean(api)]);
  if (!api || !list) return null;
  return (
    <ConsoleFold title={t('tower.care.title')} hint={standingsHint(list, t)} defaultOpen={list.items.some((r) => r.stuck)}>
      <PartnersStandingBody list={list} api={api} by={by} currencyOf={currencyOf} practice={practice} onChanged={() => setSeq((n) => n + 1)} onCompany={onCompany} t={t} />
    </ConsoleFold>
  );
}
