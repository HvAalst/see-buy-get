import { useEffect, useRef, useState } from 'preact/hooks';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Icon, Listing, refusalSentence } from '../../../shared/ui';
import { ConsolePick } from '../ConsolePick';
import { ConsoleFold } from '../ConsoleFold';
import { Moments, Queue } from '../Queue';
import { decidedHint } from '../folds';
import { useT, readerLocale } from '../../../shared/i18n';
import {
  CAPABILITY_LABEL,
  LEVEL_DEFAULTS,
  LEVEL_LABEL,
  PRESENCE_LEVELS,
  PROMISE_LABEL,
  approvalBlocker,
  blankRow,
  capabilityStates,
  countryNameOf,
  impactIsEmpty,
  type CountryImpactView,
  INCOTERMS,
  termsOf,
  toggleTerm,
  levelBlocker,
  levelEffect,
  needsSecondPerson,
  pendingFor,
  presenceRows,
  takeInPromise,
  takesGoods,
  testerBlocker,
  testersOnlyToSend,
  TESTER_ROLES,
  type PresenceLevel,
  type PresenceProposalRow,
  type PresenceRow,
  type PresenceTesterList,
  type TesterCodeShown,
  whatsAppLink,
  type TesterRole,
} from '../presence';
import type { MessageKey } from '../../../shared/i18n';
import { paperDayOf, paperKind, readinessLine } from '../company';
import { doorOf, openToAll, openings, type OpeningLine } from '../countrySteps';
import {
  AFTER_LABEL,
  ITEM_LABEL,
  LIMIT_FIELDS,
  LIMIT_LABEL,
  NOTICE_LABEL,
  RECORD_WHO,
  SHOP_DOES,
  SHOP_DOES_LABEL,
  STATE_LABEL,
  STATE_TAG,
  UNCLAIMED_AFTER,
  UNCLAIMED_DAYS_MAX,
  UNCLAIMED_NOTICES,
  WAITING_LIMITS_BOUNDS,
  WAITING_LIMITS_DEFAULT,
  WHO_LABEL,
  answerLine,
  isSetting,
  confirmBlocker,
  draftBlocker,
  draftOf,
  isOnItem,
  ON_ITEMS,
  valueOf,
  IMPACT_LABEL,
  TOLD_HOW,
  TOLD_LABEL,
  impactFigures,
  impactLines,
  DRIVER_HOURS_BOUNDS,
  HOURS_BOUNDS_LABEL,
  HOURS_FIELDS,
  HOURS_LABEL,
  HOURS_SWITCHES,
  SETTING_DEFAULT,
  CAPITAL_CITY_CHARS,
  TOWN_CORRECT_MOST,
  TOWN_MERGES_MOST,
  townMoves,
  BAGS_HINT,
  CARRIER_PAY_DAYS_BOUNDS,
  CHAT_SALES_MOST_BOUNDS, HAND_CREDITS_BOUNDS,
  BAGS_LABEL,
  BAGS_SWITCHES,
  RECHECK_MONTHS_BOUNDS,
  RECORD_SWITCHES,
  RECORD_SWITCH_HINT,
  RECORD_SWITCH_LABEL,
  SWITCH_HINT,
  SWITCH_LABEL,
  WEEK_FIELDS,
  hoursImpactFigures,
  type DriverDayFigures,
  type DriverHoursImpact,
  type WaitingLimits,
  type WaitingLimitsImpact,
  type ChecklistDraft,
  type ChecklistItem,
  type ChecklistItemView,
  type ChecklistSummary,
  type CountryChecklist,
} from '../checklist';

/** 2026-11-13 — what each tester tests, in words. */
const TESTER_ROLE_LABEL: Record<TesterRole, MessageKey> = {
  driver: 'tower.presence.testers.role.driver',
  shop: 'tower.presence.testers.role.shop',
  hub: 'tower.presence.testers.role.hub',
  store: 'tower.presence.testers.role.store',
  business: 'tower.presence.testers.role.business',
  fleet: 'tower.presence.testers.role.fleet',
  sender: 'tower.presence.testers.role.sender',
  staff: 'tower.presence.testers.role.staff',
};
import type { TowerActions, TowerState } from '../useTowerApp';
import { stamp, stampDay, stampTime } from '../stamp';

/**
 * HOW ESTABLISHED WE ARE, COUNTRY BY COUNTRY.
 *
 * The network can match, carry and prove where it cannot spend a shilling — that is what makes it an
 * operating system rather than one company's software — and this is the screen that decides which is
 * which. Everything here is built so the difference cannot be misread: a country shows what it may do
 * AND what somebody deliberately switched off, a level change shows what it would cost before it is
 * pressed, and "established" cannot be typed at all where no company transacts.
 *
 * CA1 + CA2: a country is chosen from the catalogue, never typed, and a change that gives a country anything it
 * cannot do now is only a PROPOSAL until a different named person approves it.
 */
/**
 * WHO IS WAITING FOR A COUNTRY WE HAVE NOT REACHED — the evidence this screen's decision never had.
 *
 * Every country is on the join form, and most of them answer "we do not reach here yet". Somebody who
 * says they would carry freight there, and why, is the only real input to "which country next" — and
 * until this panel the decision was made on nothing but instinct and a map.
 *
 * ONE ROW PER COUNTRY, not per message. The question is "should we switch on the Netherlands", never
 * "should I reply to this person", so the row arrives already counted: how many are waiting, what they
 * would be, what the country SPEAKS — which is the translation this would imply, and is otherwise worked
 * out by hand — and what it settles in. The messages sit underneath because the motivation is the
 * evidence; a count alone says only that ten people tapped a button.
 *
 * It sits directly above the map it informs, so the country you have just read about is the country you
 * then switch on.
 */
function WhoIsWaiting({ state }: { state: TowerState }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const rows = state.interest;
  // Nothing waiting is not a failure and gets no empty panel: this screen has a job without it.
  if (!rows || rows.length === 0) return null;

  return (
    <section class="cons__panel" style="margin-bottom:18px">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.interest.title')}</span>
        <span class="ctbl__sub">{t('tower.interest.hint')}</span>
      </div>
      <Listing rows={rows} words={(row) => [row.name, row.country, row.currency, ...row.languages]}>
        {(shown) => (
      <table class="ctbl ctbl--stack">
        <thead>
          <tr>
            <th>{t('tower.interest.col.country')}</th>
            <th class="ctbl__num">{t('tower.interest.col.waiting')}</th>
            <th>{t('tower.interest.col.who')}</th>
            <th>{t('tower.interest.col.implies')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => {
            const showing = open === row.country;
            return (
              <>
                <tr key={row.country} class={showing ? 'is-open' : undefined}>
                  <td class="ctbl__strong">
                    {row.name} <span class="ctbl__sub">({row.country})</span>
                  </td>
                  <td class="ctbl__num ctbl__strong">
                    <span class="ctbl__lbl">{t('tower.interest.col.waiting')}</span>
                    {row.waiting}
                    {row.waiting !== row.notes.length ? <span class="ctbl__sub"> {t('tower.interest.ofTotal', { n: row.notes.length })}</span> : null}
                  </td>
                  <td class="ctbl__sub">
                    <span class="ctbl__lbl">{t('tower.interest.col.who')}</span>
                    {Object.entries(row.kinds)
                      .map(([kind, n]) => `${n} × ${t(`tower.interest.kind.${kind}` as 'tower.interest.kind.carrier')}`)
                      .join(' · ')}
                  </td>
                  {/* What switching this country on would actually cost us, said rather than looked up. */}
                  <td class="ctbl__sub">
                    <span class="ctbl__lbl">{t('tower.interest.col.implies')}</span>
                    {t('tower.interest.speaks', { languages: row.languages.join(', ').toUpperCase() || '—', currency: row.currency || '—' })}
                  </td>
                  <td class="ctbl__num">
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-expanded={showing} onClick={() => setOpen(showing ? null : row.country)}>
                      {showing ? t('common.close') : t('tower.interest.read', { n: row.notes.length })}
                    </button>
                  </td>
                </tr>
                {showing ? (
                  <tr class="is-open ctbl__editor">
                    <td colSpan={5}>
                      <div class="twr-knobs">
                        {row.notes.map((n) => (
                          <p key={n.noteId} class="twr-clear__b" style="margin:0 0 10px">
                            <b>{t(`tower.interest.kind.${n.kind}` as 'tower.interest.kind.carrier')}</b>
                            <span class="ctbl__sub">
                              {' '}
                              · {n.email} · {stampDay(n.at)}
                              {n.toldAt ? ` · ${t('tower.interest.told', { level: n.toldLevel ?? '' })}` : ''}
                            </span>
                            <br />
                            {n.message}
                          </p>
                        ))}
                      </div>
                    </td>
                  </tr>
                ) : null}
              </>
            );
          })}
        </tbody>
      </table>
        )}
      </Listing>
      <p class="chint" style="padding:8px 0 12px">{t('tower.interest.promise')}</p>
    </section>
  );
}

/**
 * `askedCountry` (2026-12-16, round 3 N2): a country a notice asked for (`?checklist=`, openFromLink.ts), its row already opened by the
 * console. The list is paged, so it is searched for the country by its name — the row shown wherever it stood, the page scrolled to
 * it — then `onAskedCountrySeen` forgets it; the search stays in the box, for the person to clear.
 */
export function PresenceScreen({ state, actions, askedCountry, onAskedCountrySeen, onSteps }: { state: TowerState; actions: TowerActions; askedCountry?: string | null; onAskedCountrySeen?: () => void; /** Opens the steps for one country. */ onSteps?: (code: string) => void }) {
  const t = useT();
  const rows = state.presence ? presenceRows(state.presence) : null;
  const listRef = useRef<HTMLElement>(null);
  const loaded = rows !== null && state.proposals !== null;
  const client = actions.client();
  useEffect(() => {
    if (!askedCountry || !loaded) return undefined;
    let live = true;
    const show = () => {
      setTimeout(() => listRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), 0);
      onAskedCountrySeen?.();
    };
    // 2026-12-31 — a change of a country that is being opened, or a rule its opening waits for: the steps, at what waits. Anything else
    // (one of its own figures, a trade term, a country that is open) is on its row.
    const row = state.presence?.find((r) => r.jurisdiction === askedCountry) ?? blankRow(askedCountry);
    const steps = () => {
      onAskedCountrySeen?.();
      onSteps?.(askedCountry);
    };
    if (onSteps && doorOf(pendingFor(state.proposals, askedCountry), row)) steps();
    else if (onSteps && client && !openToAll(row)) {
      void client.api.countryChecklist(askedCountry).then(
        (r) => {
          if (!live) return;
          const laws = r.error ? [] : ((r.data as unknown as CountryChecklist).items ?? []);
          if (laws.some((l) => l.pending)) steps();
          else show();
        },
        () => live && show(),
      );
    } else show();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedCountry, loaded]);
  const decided = (state.proposals ?? []).filter((p) => p.status !== 'pending').slice(0, 5);
  // 2026-12-15 — how far each country's tick list is (E8), said beside the country; read again with the list.
  const [ticks, setTicks] = useState<ChecklistSummary[]>([]);
  useEffect(() => {
    if (!client) return;
    let live = true;
    void client.api.countryChecklists().then((r) => {
      if (live && !r.error) setTicks(((r.data as unknown as { items?: ChecklistSummary[] })?.items ?? []) as ChecklistSummary[]);
    });
    return () => {
      live = false;
    };
  }, [client, state.readAt]);

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.presence.title')}</h1>
        <p class="cons__lede">{t('tower.presence.lede')}</p>
      </header>

      <p class="cons__caveat">
        <Icon name="info" size={16} />
        <span>
          <b>{t('tower.presence.caveatT')}</b> {t('tower.presence.caveat')}
        </span>
      </p>

      {state.done ? (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {state.done}
        </p>
      ) : null}

      {state.queueError ? (
        <p class="cerr" style="margin:12px 0">
          {state.queueError}
        </p>
      ) : null}

      <Waiting state={state} actions={actions} />
      {rows && onSteps ? <OpenACountry state={state} ticks={ticks} onSteps={onSteps} /> : null}
      <WhoIsWaiting state={state} />

      <section class="cons__panel" ref={listRef}>
        <div class="cons__panelhead">
          <span class="cons__panelt">{rows === null ? t('tower.queues.loading') : t('tower.presence.count', { n: rows.length })}</span>
          <span class="twr-panelend">
            {state.readAt ? <span class="ctbl__sub">{t('tower.hazards.updatedAt', { time: stampTime(state.readAt) })}</span> : null}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void actions.refresh()} disabled={state.loading}>
              <Icon name="refresh" size={16} />
              {t('tower.hazards.refresh')}
            </button>
          </span>
        </div>

        {rows === null ? (
          <p class="cons__empty">{t('tower.queues.loading')}</p>
        ) : (
          <Listing
            rows={rows}
            words={(row) => [row.jurisdiction, countryNameOf(row.jurisdiction, state.catalogue), row.level, t(LEVEL_LABEL[row.level]), row.note, row.setBy]}
            // The country a notice asked for, by its name as the row says it: its code alone is found inside other words.
            asked={askedCountry ? countryNameOf(askedCountry, state.catalogue) : null}
          >
            {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.presence.col.country')}</th>
                <th>{t('tower.presence.col.standing')}</th>
                <th>{t('tower.presence.col.promise')}</th>
                <th>{t('tower.presence.col.may')}</th>
                <th>{t('tower.presence.col.decided')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <PresenceRowView key={row.jurisdiction} row={row} state={state} actions={actions} tick={ticks.find((x) => x.country === row.jurisdiction)} />
              ))}
            </tbody>
          </table>
            )}
          </Listing>
        )}
      </section>

      {/* What was decided is a history, not work: folded into its latest. The changes waiting for a second person,
          and who is waiting for a country, stay open above — folding work hides it. */}
      {decided.length ? (
        <ConsoleFold title={t('tower.presence.decidedTitle')} hint={decidedHint(decided, state.catalogue, t)}>
          <Queue
            rows={decided}
            rowKey={(p) => p.proposalId}
            cols={[
              { head: t('tower.presence.col.country'), lead: true, cell: (p) => countryNameOf(p.jurisdiction, state.catalogue), sub: (p) => t(LEVEL_LABEL[p.level]) },
              { head: t('tower.col.details'), words: true, cell: (p) => t('tower.presence.proposal.by', { who: p.proposedBy, when: when(p.proposedAt), expires: when(p.expiresAt) }) },
              {
                head: t('tower.presence.col.decided'),
                words: true,
                cell: (p) =>
                  p.status === 'approved'
                    ? t('tower.presence.status.approved', { who: p.decidedBy ?? '' })
                    : p.status === 'declined'
                      ? t('tower.presence.status.declined', { who: p.decidedBy ?? '', reason: p.reason ?? '' })
                      : t('tower.presence.status.expired'),
              },
            ]}
          />
        </ConsoleFold>
      ) : null}
    </>
  );
}

const when = (iso: string) => stamp(iso);

/**
 * CA2 — the changes a second person has to decide.
 *
 * Shown above the map, not beside it: a change nobody seconds expires, and a country an operator believes they
 * switched on is not switched on until somebody else has pressed Approve.
 */
function Waiting({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const pending = (state.proposals ?? []).filter((p) => p.status === 'pending');

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.presence.waitingTitle')}</span>
        {pending.length ? <span class="ctag ctag--warn">{t('tower.presence.waitingCount', { n: pending.length })}</span> : null}
      </div>
      {pending.length === 0 ? (
        <p class="cons__empty">{t('tower.presence.waitingNone')}</p>
      ) : (
        <table class="ctbl ctbl--stack">
          <thead>
            <tr>
              <th scope="col">{t('tower.presence.col.country')}</th>
              <th scope="col">{t('tower.col.details')}</th>
              <th scope="col" class="ctbl__num">
                {t('tower.col.act')}
              </th>
            </tr>
          </thead>
          <tbody>
            {pending.map((p) => (
              <ProposalView key={p.proposalId} proposal={p} state={state} actions={actions} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function ProposalView({ proposal, state, actions }: { proposal: PresenceProposalRow; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const blocker = approvalBlocker(proposal, state.who?.name, Boolean(state.who?.named));
  const busy = state.busyId === proposal.proposalId;

  return (
    <tr>
      <td>
        <span class="ctbl__lbl">{t('tower.presence.col.country')}</span>
        <div class="ctbl__strong">{countryNameOf(proposal.jurisdiction, state.catalogue)}</div>
        <div class="ctbl__sub">{proposal.jurisdiction}</div>
      </td>
      <td>
        <span class="ctbl__lbl">{t('tower.col.details')}</span>
        <div>
          {proposal.gains.length || !proposal.opensToPublic
            ? t('tower.presence.proposal.line', { level: t(LEVEL_LABEL[proposal.level]), gains: proposal.gains.map((c) => t(CAPABILITY_LABEL[c])).join(', ') })
            : t('tower.presence.proposal.opensLine', { level: t(LEVEL_LABEL[proposal.level]) })}
        </div>
        {/* 2026-11-13 — test mode: whether approving keeps the country to its testers, or opens it to everybody. */}
        {proposal.opensToPublic ? (
          <div class="ctbl__sub">
            <b>{t('tower.presence.proposal.opens', { country: countryNameOf(proposal.jurisdiction, state.catalogue) })}</b>
          </div>
        ) : proposal.testersOnly ? (
          <div class="ctbl__sub">{t('tower.presence.proposal.testersOnly')}</div>
        ) : null}
        <div class="ctbl__sub">{t('tower.presence.proposal.by', { who: proposal.proposedBy, when: when(proposal.proposedAt), expires: when(proposal.expiresAt) })}</div>
        {proposal.note ? <div class="ctbl__sub">{proposal.note}</div> : null}
        {/* What approving does beyond the country: its terms are published, and everybody there is told (2026-10-25). */}
        {proposal.publishes ? (
          <div class="ctbl__sub">{t('tower.presence.publishes', { title: proposal.publishes.title, company: proposal.publishes.company, country: countryNameOf(proposal.jurisdiction, state.catalogue) })}</div>
        ) : null}
      </td>
      <td class="ctbl__num">
        <span class="ctbl__lbl">{t('tower.col.act')}</span>
        {declining ? (
          <span class="twr-panelend">
            <input class="cinput" value={reason} placeholder={t('tower.presence.declineReason')} aria-label={t('tower.presence.declineReason')} onInput={(e) => setReason(e.currentTarget.value)} />
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy || !reason.trim()} onClick={() => void actions.declineProposal(proposal.proposalId, reason.trim())}>
              {t('tower.presence.decline')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setDeclining(false)}>
              {t('tower.presence.cancel')}
            </button>
          </span>
        ) : (
          <span class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || blocker !== null} onClick={() => void actions.approveProposal(proposal.proposalId)}>
              {t('tower.presence.approve')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setDeclining(true)}>
              {t('tower.presence.decline')}
            </button>
          </span>
        )}
        {blocker && !declining ? <div class="chint">{t(blocker)}</div> : null}
      </td>
    </tr>
  );
}

/**
 * 2026-12-31 — A COUNTRY IS OPENED STEP BY STEP (OpenCountrySteps.tsx), from here: the ones somebody began, each with where it stands, and any
 * other, chosen from the catalogue. It stands where the form "Switch a country on" was: that gave a country a level and said nothing of the rest.
 */
function OpenACountry({ state, ticks, onSteps }: { state: TowerState; ticks: ChecklistSummary[]; onSteps: (code: string) => void }) {
  const t = useT();
  const [code, setCode] = useState('');
  const lines = openings(state.presence ?? [], state.proposals, ticks, state.who?.name, Boolean(state.who?.named));
  const begun = new Set(lines.map((l) => l.code));
  const levels = new Map((state.presence ?? []).map((r) => [r.jurisdiction, r]));
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.oc.title')}</span>
      </div>
      <p class="chint twr-oc__lede">{t('tower.oc.lede')}</p>
      {lines.length ? (
        <Queue
          rows={lines}
          rowKey={(l) => l.code}
          cols={[
            { head: t('tower.presence.col.country'), lead: true, cell: (l) => countryNameOf(l.code, state.catalogue) },
            { head: t('tower.presence.col.standing'), words: true, cell: (l) => t(OPENING_WORDS[l.said], { n: l.n ?? 0, company: l.company ?? '' }) },
            {
              head: t('tower.col.act'),
              num: true,
              cell: (l) => (
                <button type="button" class={`cbtn cbtn--sm ${l.said === 'yours' ? 'cbtn--primary' : 'cbtn--ghost'}`} aria-label={`${t('tower.zp.goOn')}: ${countryNameOf(l.code, state.catalogue)}`} onClick={() => onSteps(l.code)}>
                  {t('tower.zp.goOn')}
                </button>
              ),
            },
          ]}
        />
      ) : null}
      <div class="twr-oc__pick">
        <ConsolePick
          label={t('tower.presence.f.country')}
          value={code}
          onChange={setCode}
          placeholder={t('tower.presence.f.countryPlaceholder')}
          options={(state.catalogue ?? []).map((c) => {
            const row = levels.get(c.code);
            return { value: c.code, label: countryNameOf(c.code, state.catalogue), tag: c.code, ...(row && row.level !== 'observed' ? { sub: t(LEVEL_LABEL[row.level]) } : {}) };
          })}
        />
        <button type="button" class="cbtn cbtn--primary" disabled={!code} onClick={() => onSteps(code)}>
          {t(begun.has(code) ? 'tower.zp.goOn' : 'tower.zp.begin')}
        </button>
      </div>
    </section>
  );
}
const OPENING_WORDS: Record<OpeningLine['said'], MessageKey> = {
  yours: 'tower.oc.line.yours',
  waits: 'tower.oc.line.waits',
  testing: 'tower.oc.line.testing',
  signups: 'tower.oc.line.signups',
  company: 'tower.oc.line.company',
  rules: 'tower.oc.line.rules',
};

function PresenceRowView({ row, state, actions, tick }: { row: PresenceRow; state: TowerState; actions: TowerActions; tick?: ChecklistSummary }) {
  const t = useT();
  const open = state.openId === row.jurisdiction;
  const promise = takeInPromise(row);
  const granted = capabilityStates(row).filter((s) => s.on);
  const switchedOff = capabilityStates(row).filter((s) => !s.on && s.overridden);
  const waiting = pendingFor(state.proposals, row.jurisdiction);
  const lapses = (row.lapses ?? []).filter((l) => LEVEL_DEFAULTS[row.level][l.capability]);

  return (
    <>
      <tr class={open ? 'is-open' : undefined}>
        <td>
          <div class="ctbl__strong">{countryNameOf(row.jurisdiction, state.catalogue)}</div>
          <div class="ctbl__sub">{row.jurisdiction}</div>
          {/* A country listed only because it has a company has had nothing DECIDED about it. */}
          {row.recorded ? null : <div class="ctbl__sub">{t('tower.presence.derived')}</div>}
        </td>
        <td><span class="ctbl__lbl">{t('tower.presence.col.standing')}</span>
          <span class={`ctag ${row.level === 'established' ? 'ctag--ok' : row.level === 'observed' ? 'ctag--quiet' : 'ctag--info'}`}>{t(LEVEL_LABEL[row.level])}</span>
          {waiting ? <div class="ctag ctag--warn" style="margin-top:4px">{t('tower.presence.pendingTag')}</div> : null}
          {row.testersOnly ? <div class="ctag ctag--info" style="margin-top:4px">{t('tower.presence.testingTag', { n: row.testers ?? 0 })}</div> : null}
          {/* 2026-12-15 — its tick list, in words: how many items are in force, and how many wait for a second person. */}
          {tick ? (
            <div class={`ctag ${tick.done === tick.total ? 'ctag--quiet' : 'ctag--warn'}`} style="margin-top:4px">
              {t('tower.checklist.tag', { done: tick.done, total: tick.total })}
              {tick.waiting ? ` · ${t('tower.checklist.tagWaiting', { n: tick.waiting })}` : ''}
            </div>
          ) : null}
          {/* 2026-12-16 — taking parcels with no rule for goods nobody collects (switched on before it was asked): it keeps running, and
              says so in words, with its tick list one tap away. */}
          {tick && tick.unclaimed === false && row.capabilities.takeIn ? (
            <div class="chint" style="margin-top:4px">
              <span class="twr-line">
                <Icon name="warning" size={16} /> {t('tower.presence.noUnclaimedRule')}
              </span>
              {open ? null : (
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => actions.open(row.jurisdiction)}>
                  {t('tower.presence.openTickList')}
                </button>
              )}
            </div>
          ) : null}
        </td>
        <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.presence.col.promise')}</span>{t(PROMISE_LABEL[promise])}</td>
        <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.presence.col.may')}</span>
          {granted.length === 0 ? (
            t('tower.presence.nothing')
          ) : (
            <span class="twr-caps">
              {granted.map((s) => (
                <span key={s.capability} class={`ctag ${s.overridden ? 'ctag--warn' : 'ctag--quiet'}`}>
                  {t(CAPABILITY_LABEL[s.capability])}
                </span>
              ))}
            </span>
          )}
          {/* The ones somebody turned OFF against their level — the only absences worth a word. */}
          {switchedOff.length ? (
            <div class="chint">{t('tower.presence.switchedOff', { list: switchedOff.map((s) => t(CAPABILITY_LABEL[s.capability])).join(', ') })}</div>
          ) : null}
          {/* 2026-12-31 — and what a paper that ran out holds off: it comes back with the new paper, and nobody decided it. */}
          {lapses.map((l) => (
            <div key={`${l.capability}${l.reference}`} class="chint twr-line">
              <Icon name="warning" size={16} /> {t('tower.company.lapse.line', { caps: t(CAPABILITY_LABEL[l.capability]), kind: paperKind(l.source, l.kind, t), reference: l.reference, date: paperDayOf(l.expiredAt) })}
            </div>
          ))}
        </td>
        <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.presence.col.decided')}</span>
          {row.setBy ? t('tower.presence.by', { who: row.setBy }) : '—'}
          {row.approvedBy ? <div class="ctbl__sub">{t('tower.presence.approvedBy', { who: row.approvedBy })}</div> : null}
          {row.note ? <div class="ctbl__sub">{row.note}</div> : null}
        </td>
        <td>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => actions.open(open ? null : row.jurisdiction)}>
            {t(open ? 'tower.presence.close' : 'tower.presence.change')}
          </button>
        </td>
      </tr>

      {open ? (
        <tr class="is-open ctbl__editor">
          <td colSpan={6}>
            <PresenceEditor row={row} state={state} actions={actions} unclaimedRule={tick?.unclaimed} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

/**
 * Moving a country up or down the ladder.
 *
 * The level picker shows what each move would COST — a level is a word, and the word is not the
 * consequence — and `established` is not offered at all where no company transacts, because a flag must
 * never be the thing that conjures a Merchant of Record, a float and a claims provision. A move that GIVES the
 * country something is proposed for a second person; a move that takes something away is applied now.
 */
function PresenceEditor({ row, state, actions, unclaimedRule }: { row: PresenceRow; state: TowerState; actions: TowerActions; /** 2026-12-16 — its rule for goods nobody collects is in force (undefined: not read yet). */ unclaimedRule?: boolean }) {
  const t = useT();
  const form = state.presenceForm;
  const level = (form.level || row.level) as PresenceLevel;
  const [testers, setTesters] = useState(row.testers ?? 0);
  const { gained, lost } = levelEffect(row, level);
  const busy = state.busyId === row.jurisdiction;
  // 2026-11-13 — TEST MODE: the box as ticked (or as the country stands), and what saving would send for it.
  const testing = form.testersOnly ?? Boolean(row.testersOnly);
  const testChange = testersOnlyToSend(row, level, form.testersOnly);
  const blocker = levelBlocker(row, level, unclaimedRule) ?? (testChange === true && !testers ? 'tower.presence.needsTesters' : null);
  const changed = level !== row.level || testChange !== undefined;
  const second = needsSecondPerson(row, level, form.testersOnly);
  const country = countryNameOf(row.jurisdiction, state.catalogue);

  return (
    <div class="twr-presedit">
      {/* A level this country cannot take stays on the list, greyed, with the reason under it. */}
      <ConsolePick
        label={t('tower.presence.f.level')}
        value={level}
        onChange={(v) => actions.setPresenceForm({ level: v as PresenceLevel })}
        options={PRESENCE_LEVELS.map((option) => {
          const why = levelBlocker(row, option, unclaimedRule);
          return { value: option, label: t(LEVEL_LABEL[option]), ...(why ? { disabled: true, sub: t(why) } : {}) };
        })}
        hint={blocker && blocker !== 'tower.presence.needsTesters' ? t(blocker) : level === 'coming' && row.level !== 'coming' ? t('tower.presence.comingHint') : undefined}
      />

      <label class="cfield twr-presedit__note">
        <span class="cfield__label">{t('tower.presence.f.note')}</span>
        <input class="cinput" value={form.note} placeholder={t('tower.presence.f.notePlaceholder')} onInput={(e) => actions.setPresenceForm({ note: e.currentTarget.value })} />
      </label>

      {takesGoods(level) ? (
        <label class="docs__check twr-presedit__effect">
          <input type="checkbox" checked={testing} onChange={(e) => actions.setPresenceForm({ testersOnly: e.currentTarget.checked })} />
          <span>
            <b>{t('tower.presence.testersOnly')}</b>
            <span class="chint">{t('tower.presence.testersOnlyHint')}</span>
          </span>
        </label>
      ) : null}

      <div class="twr-presedit__effect">
        {testChange === true ? <p class="chint">{t(testers ? 'tower.presence.testersOnlyEffect' : 'tower.presence.needsTesters', { country })}</p> : null}
        {testChange === false ? (
          <p class="chint">
            <b>{t('tower.presence.opensToAll', { country })}</b>
          </p>
        ) : null}
        {level === row.level ? (
          testChange === undefined ? <p class="chint">{t('tower.presence.noChange')}</p> : second ? <p class="chint">{t('tower.presence.needsSecond')}</p> : null
        ) : (
          <>
            {lost.length ? (
              <p class="chint">
                <b>{t('tower.presence.wouldLose')}</b> {lost.map((c) => t(CAPABILITY_LABEL[c])).join(', ')}
              </p>
            ) : null}
            {gained.length ? (
              <p class="chint">
                <b>{t('tower.presence.wouldGain')}</b> {gained.map((c) => t(CAPABILITY_LABEL[c])).join(', ')}
              </p>
            ) : null}
            {!lost.length && !gained.length ? <p class="chint">{t('tower.presence.sameCapabilities')}</p> : null}
            {second ? <p class="chint">{t('tower.presence.needsSecond')}</p> : null}
          </>
        )}
      </div>

      {/* CA9 — a move that takes something away shows what it leaves behind, before it is pressed. */}
      {level !== row.level && lost.length ? <Impact jurisdiction={row.jurisdiction} level={level} actions={actions} /> : null}

      {/* CL1 — which trade terms this country allows, as two sets, because the terms are not symmetric
          about a border: EXW burdens the buyer where the goods START, DDP burdens the seller where they END.
          Everything is off until somebody ticks it, and switching one ON needs a second person exactly as
          raising a capability does — the server holds that rule, and the line above says so. */}
      <div class="twr-presedit__terms">
        <span class="cfield__label">{t('tower.presence.f.terms')}</span>
        <p class="chint">{t('tower.presence.f.termsHint')}</p>
        {(['origin', 'destination'] as const).map((direction) => {
          const chosen = (state.presenceForm.incoterms ?? termsOf(row))[direction];
          return (
            <div key={direction} class="twr-presedit__termrow">
              <span class="ctbl__sub">{t(direction === 'origin' ? 'tower.presence.f.asOrigin' : 'tower.presence.f.asDest')}</span>
              <span class="twr-caps">
                {INCOTERMS.map((term) => {
                  const on = chosen.includes(term.code);
                  return (
                    <button
                      key={term.code}
                      type="button"
                      class={'ctag ' + (on ? 'ctag--quiet' : '')}
                      title={term.name}
                      onClick={() => {
                        const base = state.presenceForm.incoterms ?? termsOf(row);
                        actions.setPresenceForm({ incoterms: { ...base, [direction]: toggleTerm(base[direction], term.code) } });
                      }}
                    >
                      {on ? '\u2713 ' : ''}
                      {term.code}
                      {term.care ? ' !' : ''}
                    </button>
                  );
                })}
              </span>
            </div>
          );
        })}
        <p class="chint"><Abbreviated text={t('tower.presence.f.termsCare')} /></p>
      </div>

      <div class="twr-presedit__act">
        <button type="button" class="cbtn cbtn--primary" disabled={busy || blocker !== null || !changed} onClick={() => void actions.savePresence(row.jurisdiction)}>
          {t(second ? 'tower.presence.propose' : 'tower.presence.save')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" onClick={() => actions.open(null)}>
          {t('tower.presence.cancel')}
        </button>
      </div>

      <CountryTickList row={row} state={state} actions={actions} />

      <Testers jurisdiction={row.jurisdiction} state={state} actions={actions} onChanged={setTesters} />
    </div>
  );
}

/**
 * 2026-12-15 — THE COUNTRY'S TICK LIST (E8): what its law says of goods nobody collects, and whose criminal record it asks.
 *
 * Each item with its state in words, who ticked it and when, where the law can be read, and the second person who confirmed
 * it. An administrator of the country ticks; a different person confirms; anybody declines with a reason. Both in force is a
 * line of the country's company's readiness, so a country is not raised to Established or Partnered before — the facts the
 * console already knows sit beside it, read from the company's readiness, never kept twice. A country already switched on
 * shows its answers as they stand, and a change is ticked and confirmed the same way while the one in force stays.
 */
/** `only` (2026-12-31): the lines a step of opening the country asks for, without the rest; `onChanged`: told of every answer. */
export function CountryTickList({ row, state, actions, only, onChanged }: { row: PresenceRow; state: TowerState; actions: TowerActions; only?: readonly ChecklistItem[]; onChanged?: () => void }) {
  const t = useT();
  const client = actions.client();
  const country = countryNameOf(row.jurisdiction, state.catalogue);
  const on = takesGoods(row.level);
  const [list, setList] = useState<CountryChecklist | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ item: ChecklistItem; draft: ChecklistDraft } | null>(null);
  const [declining, setDeclining] = useState<{ item: ChecklistItem; reason: string } | null>(null);

  const load = async () => {
    if (!client) return;
    const r = await client.api.countryChecklist(row.jurisdiction);
    if (r.error) setFailed(refusalSentence(r.error));
    else setList(r.data as unknown as CountryChecklist);
  };
  useEffect(() => {
    setList(null);
    setFailed(null);
    setEditing(null);
    setDeclining(null);
    void load();
  }, [client, row.jurisdiction]);

  const by = state.who?.name ? { by: state.who.name } : {};
  // A tick, a confirmation and a refusal each answer with the list as it now stands; the facts beside it are kept as read.
  const answered = (r: { error?: unknown; data?: unknown }): boolean => {
    setBusy(false);
    if (r.error) {
      setFailed(refusalSentence(r.error as never));
      return false;
    }
    setFailed(null);
    setList((was) => ({ ...(r.data as unknown as CountryChecklist), ...(was?.facts ? { facts: was.facts } : {}) }));
    onChanged?.();
    return true;
  };
  const send = async () => {
    if (!client || !editing) return;
    setBusy(true);
    const d = editing.draft;
    const r = await client.api.tickChecklist(row.jurisdiction, editing.item, { value: valueOf(editing.item, d), source: d.source.trim(), ...(d.note.trim() ? { note: d.note.trim() } : {}), ...by });
    if (answered(r)) setEditing(null);
  };
  const confirm = async (item: ChecklistItem) => {
    if (!client) return;
    setBusy(true);
    answered(await client.api.confirmChecklist(row.jurisdiction, item, by));
  };
  const decline = async () => {
    if (!client || !declining) return;
    setBusy(true);
    if (answered(await client.api.declineChecklist(row.jurisdiction, declining.item, { reason: declining.reason.trim(), ...by }))) setDeclining(null);
  };
  const facts = only ? undefined : list?.facts;
  const shownFacts = (facts?.company?.items ?? []).filter((i) => !i.key.startsWith('checklist:'));

  return (
    <div class="twr-presedit__effect">
      {only ? null : (
        <>
          <span class="cfield__label">{t('tower.checklist.title', { done: list?.done ?? 0, total: list?.total ?? 2 })}</span>
          <p class="chint">{t(on ? 'tower.checklist.hintOn' : 'tower.checklist.hint', { country })}</p>
        </>
      )}
      {list === null ? (
        failed ? null : <p class="chint">{t('tower.queues.loading')}</p>
      ) : (
        (only ? [list.items.filter((v) => only.includes(v.item))] : [list.items, list.settings ?? []]).map((views, at) =>
          views.length === 0 ? null : (
            <div key={at}>
              {/* 2026-12-17 (round 4) — the country's own figures: under their own heading, never counted in the tick list's total. */}
              {at === 1 ? (
                <>
                  <span class="cfield__label">{t('tower.checklist.ownTitle')}</span>
                  <p class="chint">{t('tower.checklist.ownHint', { country })}</p>
                </>
              ) : null}
              <table class="ctbl ctbl--stack">
                <thead>
                  <tr>
                    <th scope="col">{t('tower.col.what')}</th>
                    <th scope="col">{t('tower.col.details')}</th>
                    <th scope="col" class="ctbl__num">
                      {t('tower.col.act')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {views.map((view) => (
                    <TickRow
                      key={view.item}
                      view={view}
                      impact={client ? (figures) => client.api.waitingLimitsImpact(row.jurisdiction, { ...figures }) : undefined}
                      hoursImpact={client ? (figures) => client.api.driverHoursImpact(row.jurisdiction, { ...figures }) : undefined}
                      townsGiven={client ? () => client.api.figures() : undefined}
                      country={row.jurisdiction}
                      on={on}
                      busy={busy}
                      who={state.who?.name}
                      editing={editing?.item === view.item ? editing.draft : null}
                      declining={declining?.item === view.item ? declining.reason : null}
                      onEdit={(draft) => {
                        setDeclining(null);
                        setEditing(draft ? { item: view.item, draft } : null);
                      }}
                      onDecline={(reason) => {
                        setEditing(null);
                        setDeclining(reason === null ? null : { item: view.item, reason });
                      }}
                      onSend={() => void send()}
                      onConfirm={() => void confirm(view.item)}
                      onDeclineSend={() => void decline()}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ),
        )
      )}
      {failed ? <p class="cerr">{failed}</p> : null}
      {/* What the console already knows of this country — its company's readiness, read here, never kept twice. */}
      {facts ? (
        <details>
          <summary class="chint">{t('tower.checklist.facts')}</summary>
          <ul class="twr-checklist">
            <li class="ctbl__sub">{t('tower.checklist.factLevel', { level: t(LEVEL_LABEL[row.level]), currency: facts.currency ?? '—' })}</li>
            {facts.company ? (
              <>
                <li class="ctbl__sub">{t(facts.company.ready ? 'tower.checklist.factCompanyReady' : 'tower.checklist.factCompanyNot', { name: facts.company.name })}</li>
                {shownFacts.map((item) => (
                  <li key={item.key} class="ctbl__sub">
                    {item.met ? '\u2713 ' : ''}
                    {t(item.met ? 'tower.checklist.factMet' : 'tower.checklist.factOpen')} · {readinessLine(item, t)}
                  </li>
                ))}
              </>
            ) : (
              <li class="ctbl__sub">{t('tower.checklist.noCompany', { country })}</li>
            )}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

/** One item of a country's tick list: its answer in force, the one waiting, and what the reader may do with either. */
function TickRow(props: {
  view: ChecklistItemView;
  on: boolean;
  busy: boolean;
  who: string | undefined;
  editing: ChecklistDraft | null;
  declining: string | null;
  onEdit: (draft: ChecklistDraft | null) => void;
  onDecline: (reason: string | null) => void;
  onSend: () => void;
  onConfirm: () => void;
  onDeclineSend: () => void;
  /** 2026-12-17 (round 5, V3) — reads what these waiting figures would raise at once in the country (the country's own figures only). */
  impact?: (figures: WaitingLimits) => Promise<{ error?: unknown; data?: unknown }>;
  /** 2026-12-18 — reads what these driving hours would do at once in the country (its driving hours only). */
  hoursImpact?: (figures: DriverDayFigures) => Promise<{ error?: unknown; data?: unknown }>;
  /** 2026-12-20 (round 3) — reads the towns given (the figures list), to say what a merge would move. */
  townsGiven?: () => Promise<{ error?: unknown; data?: unknown }>;
  country?: string;
}) {
  const t = useT();
  const { view, busy, editing, declining } = props;
  const blocker = confirmBlocker(view, props.who);
  const draftWhy = editing ? draftBlocker(view.item, editing) : null;
  const set = (patch: Partial<ChecklistDraft>) => editing && props.onEdit({ ...editing, ...patch });
  // 2026-12-17 — one of the country's own figures: why it is so, in place of where the law is.
  const own = isSetting(view.item);

  return (
    <tr>
      <td>
        <span class="ctbl__lbl">{t('tower.col.what')}</span>
        <div class="ctbl__strong">{t(ITEM_LABEL[view.item])}</div>
        <span class={`ctag ${STATE_TAG[view.state]}`}>{t(STATE_LABEL[view.state])}</span>
      </td>
      <td class="ctbl__sub">
        <span class="ctbl__lbl">{t('tower.col.details')}</span>
        {view.current ? (
          <>
            <div>{answerLine(view.item, view.current.value, t)}</div>
            <div>{t(own ? 'tower.checklist.why' : 'tower.checklist.source', { source: view.current.source })}</div>
            {view.current.note ? <div>{view.current.note}</div> : null}
            <div>{t('tower.checklist.by', { who: view.current.by, when: when(view.current.at) })}</div>
            {view.current.confirmedBy ? <div>{t('tower.checklist.confirmedBy', { who: view.current.confirmedBy, when: when(view.current.confirmedAt ?? view.current.at) })}</div> : null}
          </>
        ) : view.pending ? null : own ? (
          <div>{t('tower.checklist.defaultsHold', { line: answerLine(view.item, isSetting(view.item) ? SETTING_DEFAULT[view.item as keyof typeof SETTING_DEFAULT] : WAITING_LIMITS_DEFAULT, t) })}</div>
        ) : (
          <div>{t('tower.checklist.nothingYet')}</div>
        )}
        {view.pending ? (
          <div style="margin-top:6px">
            <b>{t(view.current ? 'tower.checklist.changeWaits' : 'tower.checklist.waitingTitle')}</b>
            <div>{answerLine(view.item, view.pending.value, t)}</div>
            <div>{t(own ? 'tower.checklist.why' : 'tower.checklist.source', { source: view.pending.source })}</div>
            {view.pending.note ? <div>{view.pending.note}</div> : null}
            <div>{t('tower.checklist.by', { who: view.pending.by, when: when(view.pending.at) })}</div>
          </div>
        ) : null}
        {view.changes.length ? (
          <details>
            <summary>{t('tower.checklist.history', { n: view.changes.length })}</summary>
            <ul class="twr-checklist">
              {view.changes.map((c) => (
                <li key={c.id}>
                  {when(c.at)} · {t(c.kind === 'ticked' ? 'tower.checklist.kind.ticked' : c.kind === 'confirmed' ? 'tower.checklist.kind.confirmed' : 'tower.checklist.kind.declined', { who: c.by })}
                  {c.reason ? ` · ${c.reason}` : ''}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        {editing ? <TickForm item={view.item} draft={editing} set={set} /> : null}
        {props.impact && declining === null && view.item === 'waiting_limits' ? <LimitsImpact figures={impactFigures(view, editing)} read={props.impact} /> : null}
        {props.hoursImpact && declining === null && view.item === 'driver_hours' ? <HoursImpact figures={hoursImpactFigures(view, editing)} read={props.hoursImpact} /> : null}
        {props.townsGiven && props.country && declining === null && view.item === 'town_names' && (editing || view.pending) ? (
          <TownsImpact merges={editing ? editing.towns.map((p) => ({ from: p.from.trim(), to: p.to.trim() })).filter((p) => p.from && p.to) : (view.pending?.value.merges ?? [])} country={props.country} read={props.townsGiven} />
        ) : null}
        {declining !== null ? (
          <label class="cfield">
            <span class="cfield__label">{t('tower.checklist.declineReason')}</span>
            <input class="cinput" value={declining} maxLength={500} onInput={(e) => props.onDecline(e.currentTarget.value)} />
          </label>
        ) : null}
      </td>
      <td class="ctbl__num">
        <span class="ctbl__lbl">{t('tower.col.act')}</span>
        <span class="twr-panelend">
          {editing ? (
            <>
              <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || draftWhy !== null} onClick={props.onSend}>
                {t('tower.checklist.send')}
              </button>
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => props.onEdit(null)}>
                {t('tower.presence.cancel')}
              </button>
            </>
          ) : declining !== null ? (
            <>
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy || declining.trim().length < 5} onClick={props.onDeclineSend}>
                {t('tower.checklist.decline')}
              </button>
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => props.onDecline(null)}>
                {t('tower.presence.cancel')}
              </button>
            </>
          ) : (
            <>
              {view.pending ? (
                <>
                  <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || blocker !== null} onClick={props.onConfirm}>
                    {t('tower.checklist.confirm')}
                  </button>
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => props.onDecline('')}>
                    {t('tower.checklist.decline')}
                  </button>
                </>
              ) : null}
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => props.onEdit(draftOf(view))}>
                {t(view.current || view.pending ? 'tower.checklist.change' : 'tower.checklist.tick')}
              </button>
            </>
          )}
        </span>
        {editing && draftWhy ? <div class="chint">{t(draftWhy)}</div> : null}
        {!editing && declining === null && blocker ? <div class="chint">{t(blocker)}</div> : null}
      </td>
    </tr>
  );
}

/**
 * 2026-12-17 (round 5, V3) — WHAT THESE FIGURES WOULD RAISE AT ONCE, under the figures being typed and under a change waiting for a second
 * person: lowering a figure acts backwards — older cases cross the new line the moment it holds — so how many, per figure, is said before
 * it is proposed and before it is confirmed (the common practice of a change with immediate effect: its impact shown first). Read from
 * the server a moment after the last figure typed; nothing is changed by reading it.
 */
/**
 * 2026-12-20 (round 3) — WHAT A MERGE WOULD MOVE, beside the pairs waiting for a second person (or being typed): each pair with how many
 * shops and hubs gave the town merged away in the days still counted, read once from the figures list. A pair no place gave says so.
 */
function TownsImpact({ merges, country, read }: { merges: Array<{ from: string; to: string }>; country: string; read: () => Promise<{ error?: unknown; data?: unknown }> }) {
  const t = useT();
  const [given, setGiven] = useState<Array<{ country: string; town: string; places: number }> | null | 'failed'>(null);
  useEffect(() => {
    let live = true;
    void read().then(
      (r) => live && setGiven(r.error ? 'failed' : (((r.data as { townsGiven?: Array<{ country: string; town: string; places: number }> } | undefined)?.townsGiven ?? []))),
      () => live && setGiven('failed'),
    );
    return () => {
      live = false;
    };
    // Read once a row: the towns given do not change while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!merges.length || given === null) return null;
  if (given === 'failed') return <p class="chint" role="status">{t('tower.checklist.impact.failed')}</p>;
  return (
    <div style="margin-top:8px" role="status" data-towns-impact>
      <span class="cfield__label">{t('tower.checklist.towns.impactTitle')}</span>
      <ul class="twr-checklist">
        {townMoves(merges, given, country).map((m) => (
          <li key={m.from}>{m.places ? t('tower.checklist.towns.moves', { from: m.from, to: m.to, n: m.places }) : t('tower.checklist.towns.notGiven', { from: m.from })}</li>
        ))}
      </ul>
    </div>
  );
}

function LimitsImpact({ figures, read }: { figures: WaitingLimits | null; read: (figures: WaitingLimits) => Promise<{ error?: unknown; data?: unknown }> }) {
  const t = useT();
  const key = figures ? JSON.stringify(figures) : '';
  const [shown, setShown] = useState<{ key: string; raised: WaitingLimitsImpact['raised']; told: WaitingLimitsImpact['told'] } | { key: string; failed: true } | null>(null);
  useEffect(() => {
    if (!figures) return undefined;
    let live = true;
    const id = setTimeout(() => {
      void read(figures).then(
        (r) => {
          if (!live) return;
          const data = r.data as WaitingLimitsImpact | undefined;
          const raised = data?.raised;
          setShown(r.error || !raised ? { key, failed: true } : { key, raised, told: data?.told });
        },
        () => live && setShown({ key, failed: true }),
      );
    }, 300);
    return () => {
      live = false;
      clearTimeout(id);
    };
    // `read` is left out: a function written in the screen, new at each draw, the same question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!figures || !shown || shown.key !== key) return null;
  if ('failed' in shown) return <p class="chint" role="status">{t('tower.checklist.impact.failed')}</p>;
  const lines = impactLines(shown.raised, shown.told);
  return (
    <div style="margin-top:8px" role="status">
      <span class="cfield__label">{t('tower.checklist.impact.title')}</span>
      {lines.length ? (
        <>
          <p class="chint">{t('tower.checklist.impact.lede')}</p>
          <ul class="twr-checklist">
            {lines.map((l) => {
              // 2026-12-17 (round 6, Z1) — and whom: each kind of party counted once, said under the cases.
              const offices = l.field === 'recordOverdueDays' ? (l.who.find((w) => w.kind === 'offices')?.n ?? 0) : 0;
              return (
                <li key={l.field} class="is-missing">
                  <Icon name="warning" size={14} />
                  <span>
                    {t(IMPACT_LABEL[l.field], { n: l.n })}
                    {l.who.length ? <span class="chint" style="display:block">{t(TOLD_HOW[l.field], { who: l.who.map((w) => t(TOLD_LABEL[w.kind], { n: w.n })).join(' · ') })}</span> : null}
                    {offices ? <span class="chint" style="display:block">{t('tower.checklist.impact.officeBell', { n: offices })}</span> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p class="chint">{t('tower.checklist.impact.none')}</p>
      )}
    </div>
  );
}

/**
 * 2026-12-18 — WHAT THESE DRIVING HOURS WOULD DO AT ONCE, under the hours being typed and under a change waiting for a second person: a
 * lower shift limit stops new work at once for a driver already past it, a longer rest keeps drivers off duty longer. Said before it is
 * proposed and before it is confirmed, as for the waiting limits. Read from the server a moment after the last figure typed.
 */
function HoursImpact({ figures, read }: { figures: DriverDayFigures | null; read: (figures: DriverDayFigures) => Promise<{ error?: unknown; data?: unknown }> }) {
  const t = useT();
  const key = figures ? JSON.stringify(figures) : '';
  const [shown, setShown] = useState<{ key: string; overShift: number; restLonger: number } | { key: string; failed: true } | null>(null);
  useEffect(() => {
    if (!figures) return undefined;
    let live = true;
    const id = setTimeout(() => {
      void read(figures).then(
        (r) => {
          if (!live) return;
          const data = r.data as DriverHoursImpact | undefined;
          setShown(r.error || typeof data?.overShift !== 'number' ? { key, failed: true } : { key, overShift: data.overShift, restLonger: data.restLonger ?? 0 });
        },
        () => live && setShown({ key, failed: true }),
      );
    }, 300);
    return () => {
      live = false;
      clearTimeout(id);
    };
    // `read` is left out: a function written in the screen, new at each draw, the same question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!figures || !shown || shown.key !== key) return null;
  if ('failed' in shown) return <p class="chint" role="status">{t('tower.checklist.impact.failed')}</p>;
  const lines = [
    ...(shown.overShift > 0 ? [{ id: 'over', text: t('tower.checklist.impact.overShift', { n: shown.overShift }) }] : []),
    ...(shown.restLonger > 0 ? [{ id: 'rest', text: t('tower.checklist.impact.restLonger', { n: shown.restLonger }) }] : []),
  ];
  return (
    <div style="margin-top:8px" role="status">
      <span class="cfield__label">{t('tower.checklist.impact.hoursTitle')}</span>
      {lines.length ? (
        <ul class="twr-checklist">
          {lines.map((l) => (
            <li key={l.id} class="is-missing">
              <Icon name="warning" size={14} />
              <span>{l.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p class="chint">{t('tower.checklist.impact.hoursNone')}</p>
      )}
    </div>
  );
}

/** The answer an item is ticked with: every part chosen from what the law can say, and where it is written. */
function TickForm({ item, draft, set }: { item: ChecklistItem; draft: ChecklistDraft; set: (patch: Partial<ChecklistDraft>) => void }) {
  const t = useT();
  return (
    <div style="margin-top:8px">
      {item === 'driver_hours' ? (
        <>
          <p class="chint">{t('tower.checklist.f.hoursHint')}</p>
          <div class="twr-corridorform">
            {HOURS_FIELDS.map((f) => (
              <label key={f} class="cfield">
                <span class="cfield__label">{t(HOURS_LABEL[f])}</span>
                <input class="cinput" type="number" inputMode="numeric" min={DRIVER_HOURS_BOUNDS[f].least} max={DRIVER_HOURS_BOUNDS[f].most} step="1" value={draft.hours[f]} onInput={(e) => set({ hours: { ...draft.hours, [f]: e.currentTarget.value } })} />
                <span class="chint">{t(HOURS_BOUNDS_LABEL[f], { least: DRIVER_HOURS_BOUNDS[f].least, most: DRIVER_HOURS_BOUNDS[f].most })}</span>
              </label>
            ))}
          </div>
          {/* 2026-12-18 — what the country switches on or off, each with one line saying what it does; changed with the figures, with why,
              and confirmed by a second person like them. The week's and the heavy set's figures open under their switch. */}
          <div style="margin-top:8px">
            {HOURS_SWITCHES.map((sw) => (
              <div key={sw}>
                <label class="docs__check">
                  <input type="checkbox" checked={draft.switches[sw]} onChange={(e) => set({ switches: { ...draft.switches, [sw]: e.currentTarget.checked } })} />
                  <span>{t(SWITCH_LABEL[sw])}</span>
                </label>
                <p class="chint">{t(SWITCH_HINT[sw])}</p>
                {sw === 'weeklyLimits' && draft.switches.weeklyLimits ? (
                  <div class="twr-corridorform">
                    {WEEK_FIELDS.map((f) => (
                      <label key={f} class="cfield">
                        <span class="cfield__label">{t(HOURS_LABEL[f])}</span>
                        <input class="cinput" type="number" inputMode="numeric" min={DRIVER_HOURS_BOUNDS[f].least} max={DRIVER_HOURS_BOUNDS[f].most} step="1" value={draft.hours[f]} onInput={(e) => set({ hours: { ...draft.hours, [f]: e.currentTarget.value } })} />
                        <span class="chint">{t(HOURS_BOUNDS_LABEL[f], { least: DRIVER_HOURS_BOUNDS[f].least, most: DRIVER_HOURS_BOUNDS[f].most })}</span>
                      </label>
                    ))}
                  </div>
                ) : null}
                {sw === 'heavySet' && draft.switches.heavySet ? (
                  <div class="twr-corridorform">
                    {HOURS_FIELDS.map((f) => (
                      <label key={f} class="cfield">
                        <span class="cfield__label">{t('tower.checklist.f.heavyFigure', { figure: t(HOURS_LABEL[f]) })}</span>
                        <input class="cinput" type="number" inputMode="numeric" min={DRIVER_HOURS_BOUNDS[f].least} max={DRIVER_HOURS_BOUNDS[f].most} step="1" value={draft.heavy[f]} onInput={(e) => set({ heavy: { ...draft.heavy, [f]: e.currentTarget.value } })} />
                        <span class="chint">{t(HOURS_BOUNDS_LABEL[f], { least: DRIVER_HOURS_BOUNDS[f].least, most: DRIVER_HOURS_BOUNDS[f].most })}</span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </>
      ) : item === 'town_names' ? (
        // 2026-12-20 — a town spelt two ways: the name as given, and the name to count it as; round 3: towns marked spelt right, and more
        // rows on a tap, up to 25 of each.
        <div data-towns>
          {draft.towns.map((p, i) => (
            <div key={i} class="twr-corridorform">
              <label class="cfield">
                <span class="cfield__label">{t('tower.checklist.towns.from', { n: i + 1 })}</span>
                <input class="cinput" maxLength={CAPITAL_CITY_CHARS.most} value={p.from} onInput={(e) => set({ towns: draft.towns.map((x, j) => (j === i ? { ...x, from: e.currentTarget.value } : x)) })} />
              </label>
              <label class="cfield">
                <span class="cfield__label">{t('tower.checklist.towns.to', { n: i + 1 })}</span>
                <input class="cinput" maxLength={CAPITAL_CITY_CHARS.most} value={p.to} onInput={(e) => set({ towns: draft.towns.map((x, j) => (j === i ? { ...x, to: e.currentTarget.value } : x)) })} />
              </label>
            </div>
          ))}
          {draft.towns.length < TOWN_MERGES_MOST ? (
            <button type="button" class="cbtn cbtn--ghost" onClick={() => set({ towns: [...draft.towns, { from: '', to: '' }] })}>
              {t('tower.checklist.towns.addPair')}
            </button>
          ) : null}
          <p class="chint">{t('tower.checklist.towns.hint')}</p>
          <div data-towns-right>
            {(draft.correctTowns ?? []).map((c, i) => (
              <label key={i} class="cfield">
                <span class="cfield__label">{t('tower.checklist.towns.right', { n: i + 1 })}</span>
                <input class="cinput" maxLength={CAPITAL_CITY_CHARS.most} value={c} onInput={(e) => set({ correctTowns: (draft.correctTowns ?? []).map((x, j) => (j === i ? e.currentTarget.value : x)) })} />
              </label>
            ))}
            {(draft.correctTowns ?? []).length < TOWN_CORRECT_MOST ? (
              <button type="button" class="cbtn cbtn--ghost" onClick={() => set({ correctTowns: [...(draft.correctTowns ?? []), ''] })}>
                {t('tower.checklist.towns.addRight')}
              </button>
            ) : null}
            <p class="chint">{t('tower.checklist.towns.rightHint')}</p>
          </div>
        </div>
      ) : item === 'capital_cities' ? (
        // 2026-12-20 — the capital city or cities: a capital and a seat of government where a country has both.
        <div class="twr-corridorform" data-capitals>
          {draft.capitals.map((c, i) => (
            <label key={i} class="cfield">
              <span class="cfield__label">{t('tower.checklist.capitals.field', { n: i + 1 })}</span>
              <input class="cinput" maxLength={CAPITAL_CITY_CHARS.most} value={c} onInput={(e) => set({ capitals: draft.capitals.map((x, j) => (j === i ? e.currentTarget.value : x)) })} />
            </label>
          ))}
          <p class="chint">{t('tower.checklist.capitals.hint')}</p>
        </div>
      ) : item === 'self_billing' ? (
        // 2026-12-22 — self-billing: a switch, with what on and off do; 2026-12-23 — and whether the details are asked before anyone starts.
        <div style="margin-top:8px" data-self-billing>
          <label class="docs__check">
            <input type="checkbox" checked={draft.selfBilling} onChange={(e) => set({ selfBilling: e.currentTarget.checked })} />
            <span>{t('tower.checklist.self.on')}</span>
          </label>
          <p class="chint">{t('tower.checklist.self.onHint')}</p>
          <label class="docs__check">
            <input type="checkbox" checked={draft.detailsFirst} onChange={(e) => set({ detailsFirst: e.currentTarget.checked })} data-details-first />
            <span>{t('tower.checklist.self.first')}</span>
          </label>
          <p class="chint">{t('tower.checklist.self.firstHint')}</p>
        </div>
      ) : item === 'ai_answers' ? (
        // 2026-12-24 — whether AI may answer questions in the help here: one switch, with what on and off do.
        <div style="margin-top:8px" data-ai-answers>
          <label class="docs__check">
            <input type="checkbox" checked={draft.aiAnswers} onChange={(e) => set({ aiAnswers: e.currentTarget.checked })} />
            <span>{t('tower.checklist.ai.on')}</span>
          </label>
          <p class="chint">{t('tower.checklist.ai.onHint')}</p>
        </div>
      ) : item === 'open_longer' ? (
        // 2026-12-24 — whether a shop or a hub may move today's closing time later here: one switch, with what on and off do.
        <div style="margin-top:8px" data-open-longer>
          <label class="docs__check">
            <input type="checkbox" checked={draft.openLonger} onChange={(e) => set({ openLonger: e.currentTarget.checked })} />
            <span>{t('tower.checklist.longer.on')}</span>
          </label>
          <p class="chint">{t('tower.checklist.longer.onHint')}</p>
        </div>
      ) : item === 'signup_papers' ? (
        // 2026-12-25 — whether a fleet signed up without its papers is reminded and, after 30 days, removed: one switch, with what on and off do.
        <div style="margin-top:8px" data-signup-papers>
          <label class="docs__check">
            <input type="checkbox" checked={draft.signupPapers} onChange={(e) => set({ signupPapers: e.currentTarget.checked })} />
            <span>{t('tower.checklist.papers.on')}</span>
          </label>
          <p class="chint">{t('tower.checklist.papers.onHint')}</p>
        </div>
      ) : item === 'signup_counts' ? (
        // 2026-12-25 — whether the steps of a sign-up are counted here: one switch, with what on and off do.
        <div style="margin-top:8px" data-signup-counts>
          <label class="docs__check">
            <input type="checkbox" checked={draft.signupCounts} onChange={(e) => set({ signupCounts: e.currentTarget.checked })} />
            <span>{t('tower.checklist.counts.on')}</span>
          </label>
          <p class="chint">{t('tower.checklist.counts.onHint')}</p>
        </div>
      ) : item === 'live_map' ? (
        // 2026-12-26 — whether a fleet office sees where its drivers are during their shift: one switch, with what on and off do.
        <div style="margin-top:8px" data-live-map>
          <label class="docs__check">
            <input type="checkbox" checked={draft.liveMap} onChange={(e) => set({ liveMap: e.currentTarget.checked })} />
            <span>{t('tower.checklist.map.on')}</span>
          </label>
          <p class="chint">{t('tower.checklist.map.onHint')}</p>
        </div>
      ) : item === 'counter_cash' ? (
        // 2026-12-27 — whether a shop's counter takes cash, where a payment by phone or QR code works: one switch, with what on and off do.
        <div style="margin-top:8px" data-counter-cash>
          <label class="docs__check">
            <input type="checkbox" checked={draft.counterCash} onChange={(e) => set({ counterCash: e.currentTarget.checked })} />
            <span>{t('tower.checklist.cash.on')}</span>
          </label>
          <p class="chint">{t('tower.checklist.cash.onHint')}</p>
        </div>
      ) : isOnItem(item) ? (
        // 2026-12-27 — a switch that is only on or off, with what each does (checklist.ts ON_ITEMS).
        <div style="margin-top:8px" data-on-item={item}>
          <label class="docs__check">
            <input type="checkbox" checked={draft.on} onChange={(e) => set({ on: e.currentTarget.checked })} />
            <span>{t(`tower.checklist.${ON_ITEMS[item]}.on`)}</span>
          </label>
          <p class="chint">{t(`tower.checklist.${ON_ITEMS[item]}.onHint`)}</p>
        </div>
      ) : item === 'carrier_sales' ? (
        // 2026-12-26 — whether a carrier with our permission may sell trips here, and in how many days it pays everybody after a week.
        <div style="margin-top:8px" data-carrier-sales>
          <label class="docs__check">
            <input type="checkbox" checked={draft.carrierSales} onChange={(e) => set({ carrierSales: e.currentTarget.checked })} />
            <span>{t('tower.checklist.carriers.on')}</span>
          </label>
          <p class="chint">{t('tower.checklist.carriers.onHint')}</p>
          <div class="twr-corridorform">
            <label class="cfield">
              <span class="cfield__label">{t('tower.checklist.carriers.days')}</span>
              <input class="cinput" type="number" inputMode="numeric" min={CARRIER_PAY_DAYS_BOUNDS.least} max={CARRIER_PAY_DAYS_BOUNDS.most} step="1" value={draft.carrierPayDays} onInput={(e) => set({ carrierPayDays: e.currentTarget.value })} />
              <span class="chint">{t('tower.checklist.f.limitBounds', { least: CARRIER_PAY_DAYS_BOUNDS.least, most: CARRIER_PAY_DAYS_BOUNDS.most })}</span>
            </label>
          </div>
        </div>
      ) : item === 'hand_credits' ? (
        // 2027-01-01 — above what sum a second person of ours looks at a payment we put a name to (NameSteps.tsx).
        <div style="margin-top:8px" data-hand-credits>
          <div class="twr-corridorform">
            <label class="cfield">
              <span class="cfield__label">{t('tower.checklist.hand.above')}</span>
              <input class="cinput" type="number" inputMode="numeric" min={HAND_CREDITS_BOUNDS.least} max={HAND_CREDITS_BOUNDS.most} step="1" value={draft.handAbove} onInput={(e) => set({ handAbove: e.currentTarget.value })} />
              <span class="chint">{t('tower.checklist.hand.aboveHint')}</span>
            </label>
          </div>
        </div>
      ) : item === 'chat_sales' ? (
        // 2026-12-30 — whether anybody may sell in a chat with an order link, and the most one order may cost; empty: about 200 US dollars.
        <div style="margin-top:8px" data-chat-sales>
          <label class="docs__check">
            <input type="checkbox" checked={draft.chatSales} onChange={(e) => set({ chatSales: e.currentTarget.checked })} />
            <span>{t('tower.checklist.chat.on')}</span>
          </label>
          <p class="chint">{t('tower.checklist.chat.onHint')}</p>
          <div class="twr-corridorform">
            <label class="cfield">
              <span class="cfield__label">{t('tower.checklist.chat.most')}</span>
              <input class="cinput" type="number" inputMode="numeric" min={CHAT_SALES_MOST_BOUNDS.least} max={CHAT_SALES_MOST_BOUNDS.most} step="1" value={draft.chatSalesMost} onInput={(e) => set({ chatSalesMost: e.currentTarget.value })} />
              <span class="chint">{t('tower.checklist.chat.mostHint')}</span>
            </label>
          </div>
          {/* 2026-12-31 — on our own page for sellers too (seebuyget.com/store): a country can keep it off by itself. */}
          <label class="docs__check">
            <input type="checkbox" checked={draft.chatSalesShown} onChange={(e) => set({ chatSalesShown: e.currentTarget.checked })} />
            <span>{t('tower.checklist.chat.shown')}</span>
          </label>
          <p class="chint">{t('tower.checklist.chat.shownHint')}</p>
          {/* 2026-12-31 — a buyer who does not come is held back (question L126 for the lawyer): a country can keep that off by itself. */}
          <label class="docs__check">
            <input type="checkbox" checked={draft.chatSalesLimit} onChange={(e) => set({ chatSalesLimit: e.currentTarget.checked })} />
            <span>{t('tower.checklist.chat.limit')}</span>
          </label>
          <p class="chint">{t('tower.checklist.chat.limitHint')}</p>
        </div>
      ) : item === 'bags_overnight' ? (
        // 2026-12-18 (L97) — bags kept aboard overnight: two switches, each with one line saying what it does.
        <div style="margin-top:8px">
          {BAGS_SWITCHES.map((sw) => (
            <div key={sw} data-bags-switch={sw}>
              <label class="docs__check">
                <input type="checkbox" checked={draft.bags[sw]} onChange={(e) => set({ bags: { ...draft.bags, [sw]: e.currentTarget.checked } })} />
                <span>{t(BAGS_LABEL[sw])}</span>
              </label>
              <p class="chint">{t(BAGS_HINT[sw])}</p>
            </div>
          ))}
        </div>
      ) : item === 'waiting_limits' ? (
        <div class="twr-corridorform">
          {LIMIT_FIELDS.map((f) => (
            <label key={f} class="cfield">
              <span class="cfield__label">{t(LIMIT_LABEL[f])}</span>
              <input class="cinput" type="number" inputMode="numeric" min={WAITING_LIMITS_BOUNDS[f].least} max={WAITING_LIMITS_BOUNDS[f].most} step="1" value={draft.limits[f]} onInput={(e) => set({ limits: { ...draft.limits, [f]: e.currentTarget.value } })} />
              <span class="chint">{t('tower.checklist.f.limitBounds', { least: WAITING_LIMITS_BOUNDS[f].least, most: WAITING_LIMITS_BOUNDS[f].most })}</span>
            </label>
          ))}
        </div>
      ) : item === 'unclaimed_goods' ? (
        <div class="twr-corridorform">
          <label class="cfield">
            <span class="cfield__label">{t('tower.checklist.f.days')}</span>
            <input class="cinput" type="number" inputMode="numeric" min="1" max={UNCLAIMED_DAYS_MAX} step="1" value={draft.keptDays} onInput={(e) => set({ keptDays: e.currentTarget.value })} />
          </label>
          <ConsolePick label={t('tower.checklist.f.notice')} value={draft.notice} placeholder={t('tower.checklist.f.choose')} onChange={(v) => set({ notice: v })} options={UNCLAIMED_NOTICES.map((n) => ({ value: n, label: t(NOTICE_LABEL[n]) }))} />
          <ConsolePick label={t('tower.checklist.f.after')} value={draft.after} placeholder={t('tower.checklist.f.choose')} onChange={(v) => set({ after: v })} options={UNCLAIMED_AFTER.map((a) => ({ value: a, label: t(AFTER_LABEL[a]) }))} />
          <ConsolePick label={t('tower.checklist.f.shopDoes')} value={draft.shopDoes} placeholder={t('tower.checklist.f.choose')} onChange={(v) => set({ shopDoes: v })} options={SHOP_DOES.map((d) => ({ value: d, label: t(SHOP_DOES_LABEL[d]) }))} />
          {/* 2026-12-18 (L20) — a store is offered its parcel back first, the common courier practice; switched off, it is not. */}
          <div data-ret-switch>
            <label class="docs__check">
              <input type="checkbox" checked={draft.returnToSender} onChange={(e) => set({ returnToSender: e.currentTarget.checked })} />
              <span>{t('tower.checklist.ret.label')}</span>
            </label>
            <p class="chint">{t('tower.checklist.ret.hint')}</p>
          </div>
          {/* 2026-12-18 — a private sender taking it back pays the days it waited, as a store does; switched off, the way back only. */}
          <div data-days-switch>
            <label class="docs__check">
              <input type="checkbox" checked={draft.senderPaysHolding} onChange={(e) => set({ senderPaysHolding: e.currentTarget.checked })} />
              <span>{t('tower.checklist.days.label')}</span>
            </label>
            <p class="chint">{t('tower.checklist.days.hint')}</p>
          </div>
        </div>
      ) : (
        <div>
          <span class="cfield__label">{t('tower.checklist.f.who')}</span>
          {RECORD_WHO.map((w) => (
            <label key={w} class="docs__check">
              <input type="checkbox" checked={draft.who.includes(w)} onChange={(e) => set({ who: e.currentTarget.checked ? [...draft.who, w] : draft.who.filter((x) => x !== w) })} />
              <span>{t(WHO_LABEL[w])}</span>
            </label>
          ))}
          <p class="chint">{t('tower.checklist.f.whoHint')}</p>
          {/* 2026-12-18 (L95) — whether work goes on while a declaration or check is outstanding, whether a fleet office's tick clears
              its driver, and every how many months a clear mark is asked again. */}
          {RECORD_SWITCHES.map((sw) => (
            <div key={sw} data-rec-switch={sw}>
              <label class="docs__check">
                <input type="checkbox" checked={draft.record[sw]} onChange={(e) => set({ record: { ...draft.record, [sw]: e.currentTarget.checked } })} />
                <span>{t(RECORD_SWITCH_LABEL[sw])}</span>
              </label>
              <p class="chint">{t(RECORD_SWITCH_HINT[sw])}</p>
            </div>
          ))}
          <div class="twr-corridorform">
            <label class="cfield">
              <span class="cfield__label">{t('tower.checklist.rec.months')}</span>
              <input class="cinput" data-rec-months type="number" inputMode="numeric" min="0" max={RECHECK_MONTHS_BOUNDS.most} step="1" value={draft.months} onInput={(e) => set({ months: e.currentTarget.value })} />
              <span class="chint">{t('tower.checklist.rec.monthsHint', { least: RECHECK_MONTHS_BOUNDS.least, most: RECHECK_MONTHS_BOUNDS.most })}</span>
            </label>
          </div>
        </div>
      )}
      <div class="twr-corridorform">
        <label class="cfield">
          <span class="cfield__label">{t(isSetting(item) ? 'tower.checklist.f.why' : 'tower.checklist.f.source')}</span>
          <input class="cinput" maxLength={300} placeholder={t(isSetting(item) ? 'tower.checklist.f.whyPh' : 'tower.checklist.f.sourcePh')} value={draft.source} onInput={(e) => set({ source: e.currentTarget.value })} />
        </label>
        <label class="cfield">
          <span class="cfield__label">{t('tower.checklist.f.note')}</span>
          <input class="cinput" maxLength={500} value={draft.note} onInput={(e) => set({ note: e.currentTarget.value })} />
        </label>
      </div>
    </div>
  );
}

/**
 * 2026-11-13 — TEST MODE (T2): A COUNTRY'S TEST LIST. Kept before the switch is pressed — put the numbers on first, then keep
 * the country to them — and changed by one person, since a tester only gets the apps; every change is kept with a name. The
 * numbers are never shown back: their last three digits, as staff recognise them.
 */
export function Testers({ jurisdiction, state, actions, onChanged }: { jurisdiction: string; state: TowerState; actions: TowerActions; /** 2026-12-31 — how many are on it, once one was added or taken off. */ onChanged?: (n: number) => void }) {
  const t = useT();
  const client = actions.client();
  const [list, setList] = useState<PresenceTesterList | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [form, setForm] = useState<{ phone: string; name: string; role: TesterRole }>({ phone: '', name: '', role: 'driver' });
  const [busy, setBusy] = useState(false);
  // 2026-12-20 — a sign-in code just made: shown here once, for staff to send the tester by WhatsApp.
  const [shown, setShown] = useState<TesterCodeShown | null>(null);
  const [copied, setCopied] = useState(false);

  const load = async (changed = false) => {
    if (!client) return;
    const r = await client.api.presenceTesters(jurisdiction);
    if (r.error) return setFailed(refusalSentence(r.error));
    const now = r.data as unknown as PresenceTesterList;
    setList(now);
    if (changed) onChanged?.(now.testers.length);
  };
  useEffect(() => {
    setList(null);
    setFailed(null);
    void load();
  }, [client, jurisdiction]);

  const blocker = testerBlocker(form);
  const add = async () => {
    if (!client) return;
    setBusy(true);
    setFailed(null);
    const r = await client.api.addPresenceTester(jurisdiction, { phone: form.phone.replace(/[\s-]/g, ''), name: form.name.trim(), role: form.role, ...(state.who?.name ? { by: state.who.name } : {}) });
    setBusy(false);
    if (r.error) return setFailed(refusalSentence(r.error));
    setForm({ phone: '', name: '', role: form.role });
    await load(true);
  };
  const makeCode = async (phoneHash: string, name: string) => {
    if (!client) return;
    setBusy(true);
    setFailed(null);
    setShown(null);
    setCopied(false);
    const r = await client.api.presenceTesterCode(jurisdiction, phoneHash);
    setBusy(false);
    if (r.error) return setFailed(refusalSentence(r.error));
    const made = r.data as unknown as { code: string; until: string; hasPin?: boolean };
    setShown({ name, code: made.code, until: made.until, ...(made.hasPin ? { hasPin: true } : {}) });
    await load();
  };
  const message = shown ? t('tower.presence.testers.codeMessage', { code: shown.code }) : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const remove = async (phoneHash: string) => {
    if (!client) return;
    setBusy(true);
    setFailed(null);
    const r = await client.api.removePresenceTester(jurisdiction, phoneHash);
    setBusy(false);
    if (r.error) return setFailed(refusalSentence(r.error));
    const now = r.data as unknown as PresenceTesterList;
    setList(now);
    onChanged?.(now.testers.length);
  };

  return (
    <div class="twr-presedit__effect">
      <span class="cfield__label">{t('tower.presence.testers.title', { n: list?.testers.length ?? 0 })}</span>
      <p class="chint">{t('tower.presence.testers.hint')}</p>
      {list === null ? (
        failed ? null : <p class="chint">{t('tower.queues.loading')}</p>
      ) : list.testers.length === 0 ? (
        <p class="chint">{t('tower.presence.testers.none')}</p>
      ) : (
        <Queue
          rows={list.testers}
          rowKey={(tester) => tester.phoneHash}
          cols={[
            {
              head: t('tower.col.name'),
              lead: true,
              cell: (tester) => tester.name,
              sub: (tester) => (
                <>
                  <div>{t('tower.presence.testers.line', { ending: tester.ending, role: t(TESTER_ROLE_LABEL[tester.role]) })}</div>
                  {tester.codeUntil ? <div data-code-waits>{t('tower.presence.testers.codeWaits', { when: when(tester.codeUntil) })}</div> : null}
                </>
              ),
            },
            { head: t('tower.col.details'), words: true, cell: (tester) => t('tower.presence.testers.added', { who: tester.addedBy, when: when(tester.addedAt) }) },
            {
              head: t('tower.col.act'),
              num: true,
              cell: (tester) => (
                <>
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" data-make-code disabled={busy} onClick={() => void makeCode(tester.phoneHash, tester.name)}>
                    {t(tester.codeUntil ? 'tower.presence.testers.codeAgain' : 'tower.presence.testers.codeMake')}
                  </button>{' '}
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void remove(tester.phoneHash)}>
                    {t('tower.presence.testers.remove')}
                  </button>
                </>
              ),
            },
          ]}
        />
      )}
      {shown ? (
        <div class="twr-presedit__effect" data-tester-code>
          <span class="cfield__label">{t('tower.presence.testers.codeFor', { name: shown.name })}</span>
          <div class="ctbl__strong twr-codeshown">{shown.code}</div>
          <p class="chint">{t(shown.hasPin ? 'tower.presence.testers.codeHintPin' : 'tower.presence.testers.codeHint', { when: when(shown.until) })}</p>
          <div class="twr-presedit__act">
            <a class="cbtn cbtn--primary cbtn--sm" href={whatsAppLink(message)} target="_blank" rel="noopener noreferrer">
              {t('tower.presence.testers.codeWhatsApp')}
            </a>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void copy()}>
              {t(copied ? 'tower.presence.testers.codeCopied' : 'tower.presence.testers.codeCopy')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setShown(null)}>
              {t('tower.presence.testers.codeDone')}
            </button>
          </div>
        </div>
      ) : null}
      <div class="twr-corridorform">
        <label class="cfield">
          <span class="cfield__label">{t('tower.presence.testers.phone')}</span>
          <input class="cinput" type="tel" inputMode="tel" autoComplete="off" placeholder={t('tower.presence.testers.phonePh')} value={form.phone} onInput={(e) => setForm({ ...form, phone: e.currentTarget.value })} />
        </label>
        <label class="cfield">
          <span class="cfield__label">{t('tower.presence.testers.name')}</span>
          <input class="cinput" maxLength={80} value={form.name} onInput={(e) => setForm({ ...form, name: e.currentTarget.value })} />
        </label>
        <ConsolePick label={t('tower.presence.testers.role')} value={form.role} onChange={(v) => setForm({ ...form, role: v as TesterRole })} options={TESTER_ROLES.map((r) => ({ value: r, label: t(TESTER_ROLE_LABEL[r]) }))} />
      </div>
      <div class="twr-presedit__act">
        <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || blocker !== null} onClick={() => void add()}>
          {t('tower.presence.testers.add')}
        </button>
        {blocker && (form.phone || form.name) ? <span class="chint">{t(blocker)}</span> : null}
      </div>
      {failed ? <p class="cerr">{failed}</p> : null}
      {list?.log.length ? (
        <details>
          <summary class="chint">{t('tower.presence.testers.log', { n: list.log.length })}</summary>
          <Moments rows={list.log.slice(0, 30).map((entry) => ({ at: entry.at, what: `${entry.by}: ${entry.said}` }))} />
        </details>
      ) : null}
    </div>
  );
}

/**
 * CA9 — WHAT THIS LEAVES BEHIND.
 *
 * Lowering a country takes one person and one click, because refusing is the safe direction. That is exactly why
 * the cost is read first: what is on shelves there and whose promise it was taken in under, the loads that start or
 * end there, what our companies still owe there, and everybody registered there who will meet the change.
 */
function Impact({ jurisdiction, level, actions }: { jurisdiction: string; level: PresenceLevel; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const [impact, setImpact] = useState<CountryImpactView | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setImpact(null);
    setFailed(false);
    if (!client) return undefined;
    void client.api.presenceImpact(jurisdiction, level).then((r) => {
      if (!live) return;
      if (r.error) setFailed(true);
      else setImpact(r.data as unknown as CountryImpactView);
    });
    return () => {
      live = false;
    };
  }, [client, jurisdiction, level]);

  if (failed) return <p class="chint twr-presedit__effect">{t('tower.presence.impact.failed')}</p>;

  return (
    <div class="twr-presedit__effect">
      <p class="chint">
        <b>{t('tower.presence.impact.title')}</b>
      </p>
      {!impact ? (
        <p class="chint">{t('tower.presence.impact.loading')}</p>
      ) : impactIsEmpty(impact) ? (
        <p class="chint">{t('tower.presence.impact.none')}</p>
      ) : (
        <ul class="twr-checklist">
          {impact.closing ? (
            <li class="is-missing">
              <Icon name="warning" size={14} /> {t('tower.presence.impact.closing')}
            </li>
          ) : null}
          {impact.shelves.total ? (
            <li class={impact.shelves.ours ? 'is-missing' : undefined}>
              <Icon name={impact.shelves.ours ? 'warning' : 'box'} size={14} /> {t('tower.presence.impact.shelves', { total: impact.shelves.total, ours: impact.shelves.ours, theirs: impact.shelves.theirs })}
            </li>
          ) : null}
          {impact.inTransit ? (
            <li>
              <Icon name="route" size={14} /> {t('tower.presence.impact.transit', { n: impact.inTransit })}
            </li>
          ) : null}
          {impact.freight.open || impact.freight.claimed ? (
            <li>
              <Icon name="route" size={14} /> {t('tower.presence.impact.freight', { open: impact.freight.open, claimed: impact.freight.claimed })}
            </li>
          ) : null}
          {impact.owed.map((o) => (
            <li key={o.entityId} class="is-missing">
              <Icon name="wallet" size={14} /> {t('tower.presence.impact.owed', { amount: o.amount.toLocaleString(readerLocale()), currency: o.currency, company: o.name, n: o.suppliers })}
            </li>
          ))}
          {Object.values(impact.registered).some((n) => n > 0) ? (
            <li>
              <Icon name="badge" size={14} /> {t('tower.presence.impact.registered', { ...impact.registered })}
            </li>
          ) : null}
          {/* Said before it is pressed: the people it is pressed on hear about it, so whoever presses knows it. */}
          {impact.lost.length && Object.values(impact.registered).some((n) => n > 0) ? (
            <li>
              <Icon name="bell" size={14} /> {t('tower.presence.impact.told')}
            </li>
          ) : null}
        </ul>
      )}
    </div>
  );
}
