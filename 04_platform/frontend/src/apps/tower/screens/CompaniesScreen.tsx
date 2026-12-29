import { ctag } from '../../../shared/ui/ctag';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { useEffect, useState } from 'preact/hooks';
import { Icon, Listing } from '../../../shared/ui';
import { ConsolePick } from '../ConsolePick';
import { useT, readerLocale } from '../../../shared/i18n';
import { companyTags, laneLabel, pctLabel } from '../money';
import { companyCreateBlocker } from '../company';
import { ConsoleFold } from '../ConsoleFold';
import { createCompanyHint, runningOutFold } from '../folds';
import { CarriersFold } from './CarriersFold';
import { PartnerApplicationsFold } from './PartnerApplicationsFold';
import { LapsingPapers } from './LapsingPapers';
import { PartnerAccountsFold } from './PartnerAccounts';
import { PartnersStandingFold } from './PartnerCare';
import type { CompanyRow, TowerActions, TowerState } from '../useTowerApp';
import { holds } from '../staffRoles';

/**
 * The companies, side by side — what each one charges, and what its books say.
 *
 * The view the mother company could not have: every sister is a separate legal entity with its own
 * currency, its own tax registration and its own books, so "how are we doing" is a question that can
 * only be asked by putting them next to each other. It exists for whoever reaches more than one company,
 * which today means the group's administrator and network staff.
 *
 * TWO HONESTY RULES it is built around:
 *
 *  - **Money is never summed across companies.** Two sisters settle in different currencies, and adding
 *    shillings to birr produces a number that is wrong in a way nobody can see. Each column stays in its
 *    own money, and there is no total row.
 *  - **A missing read is shown as missing.** A column whose books could not be read says so rather than
 *    rendering zeros, because a zero balance and an unanswered question look identical and mean opposite
 *    things.
 *
 * CA3–CA7: network staff also create a company of ours or a partner here — as a DRAFT that can do nothing — and
 * see every licence and policy about to lapse across all of them.
 */
export function CompaniesScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.companies;
  const isOperator = state.who?.mode === 'operator';
  // 2026-12-26 — read as the screen opens: whoever keeps the money or the records sees who is late, not only whoever vets.
  useEffect(() => {
    if (!isOperator) return;
    actions.carriersChanged?.();
    actions.applicationsChanged?.();
  }, [isOperator]);
  const currencyOf = (country: string | undefined) => state.catalogue?.find((c) => c.code === country)?.currency;
  // The practice partner is in the country looked at, or the reader's own.
  const practiceIn = state.picked ?? state.who?.countries?.find((c) => c !== '*') ?? undefined;

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.companies.title')}</h1>
        <p class="cons__lede">{t('tower.companies.lede')}</p>
      </header>

      <p class="cons__caveat">
        <Icon name="info" size={18} />
        <span>
          <b>{t('tower.companies.caveatLead')}</b> {t('tower.companies.caveat')}
        </span>
      </p>

      {state.done ? (
        <p class="twr-done">
          <Icon name="check" size={16} />
          {state.done}
        </p>
      ) : null}
      {state.queueError ? <p class="cerr"><Abbreviated text={state.queueError} /></p> : null}

      {/* 2026-11-09 — first, and open while the group has no company yet: creating one is the whole of the first visit
          (it sat shut below the cards, on a screen offered only once two companies existed). */}
      {isOperator && holds(state.who?.roles, 'admin') ? <CreateCompany state={state} actions={actions} first={!(state.entities ?? []).some((e) => e.kind !== 'group')} /> : null}

      {isOperator ? (
        <PartnerApplicationsFold
          list={state.partnerApplications ?? null}
          api={actions.client?.()?.api ?? null}
          may={holds(state.who?.roles, 'admin')}
          by={state.who?.name}
          onChanged={() => actions.applicationsChanged(true)}
          onCompany={actions.openCompany}
        />
      ) : null}

      {/* 2026-12-29 — where every partner stands on its way in, who looks after it, and its app as it sees it. */}
      {isOperator ? (
        <PartnersStandingFold
          api={actions.client?.()?.api ?? null}
          by={state.who?.name}
          again={state.entities}
          currencyOf={currencyOf}
          practice={{ country: practiceIn, currency: currencyOf(practiceIn) }}
          onCompany={(entityId) => void actions.enterCompany(entityId)}
        />
      ) : null}

      {/* 2026-12-29 — each partner's own account for our money: for whoever keeps the money. */}
      {isOperator && holds(state.who?.roles, 'money') ? <PartnerAccountsFold api={actions.client?.()?.api ?? null} again={state.entities} onCompany={(entityId) => void actions.enterCompany(entityId)} /> : null}

      {isOperator ? <CarriersFold rows={state.carriers ?? null} onOpen={actions.openCompany} /> : null}

      <Expiring state={state} actions={actions} own={!isOperator} />

      {rows === null ? (
        <p class="cons__empty">{t('tower.companies.loading')}</p>
      ) : (
        <Listing rows={rows} words={(row) => [row.entity.name, row.entity.entityId, row.entity.jurisdiction, row.entity.kind]}>
          {(shown) => (
        <div class="twr-cards">
          {shown.map((row) => (
            <CompanyCard key={row.entity.entityId} row={row} state={state} actions={actions} />
          ))}
        </div>
          )}
        </Listing>
      )}

    </>
  );
}

/**
 * CA5 — every licence and policy lapsing in the next sixty days, soonest first, what each will switch off, and what
 * the company was told about it. For network staff: every company's. For a company's own administrator (`own`):
 * theirs — with what to do, because the date on a company's record is entered by staff and the list must not leave
 * them looking for a field that is not theirs to change.
 */
function Expiring({ state, actions, own }: { state: TowerState; actions: TowerActions; own: boolean }) {
  const t = useT();
  const items = state.expiring;
  if (items === null) return null;
  // Shut while everything is weeks away; open of itself once a paper has lapsed or has two weeks left.
  const fold = runningOutFold(items, t);

  return (
    <ConsoleFold title={t(own ? 'tower.companies.expiringTitleOwn' : 'tower.companies.expiringTitle')} hint={fold.hint} defaultOpen={fold.open}>
      {own && items.length > 0 ? <p class="chint">{t('tower.companies.expiringWhatToDo')}</p> : null}
      {items.length === 0 ? (
        <p class="cons__empty">{t('tower.companies.expiringNone')}</p>
      ) : (
        <LapsingPapers items={items} onOpen={actions.openCompany} />
      )}
    </ConsoleFold>
  );
}

/** CA3/CA7 — a company of ours, or a local partner, created as a draft from the catalogue. */
function CreateCompany({ state, actions, first }: { state: TowerState; actions: TowerActions; first: boolean }) {
  const t = useT();
  const [form, setForm] = useState<{ kind: 'sister' | 'partner'; jurisdiction: string; name: string }>({ kind: 'sister', jurisdiction: '', name: '' });
  const catalogue = state.catalogue ?? [];
  const blocker = companyCreateBlocker(form, catalogue, state.entities ?? []);

  return (
    // Shut once a company exists: creating one is rare after that, and the cards below are what this screen is read for.
    // Open on the first visit, when there is none. What is typed is kept while the headline is shut, since the form's
    // state lives here rather than inside the fold.
    <ConsoleFold title={t('tower.companies.createTitle')} hint={createCompanyHint(state.entities ?? [], t)} defaultOpen={first}>
      <p class="chint" style="margin:8px 0">
        {t('tower.companies.createLede')}
      </p>
      <div class="twr-corridorform">
        <ConsolePick
          label={t('tower.companies.f.kind')}
          value={form.kind}
          onChange={(v) => setForm({ ...form, kind: v as 'sister' | 'partner' })}
          options={[
            { value: 'sister', label: t('tower.companies.kind.sister') },
            { value: 'partner', label: t('tower.companies.kind.partner') },
          ]}
        />
        <ConsolePick
          label={t('tower.companies.f.country')}
          value={form.jurisdiction}
          onChange={(v) => setForm({ ...form, jurisdiction: v })}
          placeholder={t('tower.companies.f.countryChoose')}
          options={catalogue.map((c) => ({ value: c.code, label: c.name, tag: c.code }))}
        />
        <label class="cfield">
          <span class="cfield__label">{t('tower.companies.f.name')}</span>
          <input class="cinput" value={form.name} onInput={(e) => setForm({ ...form, name: e.currentTarget.value })} />
        </label>
      </div>
      <div class="twr-corridorsave">
        <button
          type="button"
          class="cbtn cbtn--primary"
          disabled={blocker !== null || state.busyId === 'company'}
          onClick={async () => {
            const ok = await actions.createCompany(form.kind, form.jurisdiction, form.name.trim());
            if (ok) setForm({ kind: 'sister', jurisdiction: '', name: '' });
          }}
        >
          {t('tower.companies.create')}
        </button>
        {blocker ? <span class="chint">{t(blocker)}</span> : null}
      </div>
    </ConsoleFold>
  );
}

function CompanyCard({ row, state, actions }: { row: CompanyRow; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const { entity, pricing, books } = row;
  const money = (n: number, ccy?: string) => `${n.toLocaleString(readerLocale(), { maximumFractionDigits: 2 })} ${ccy ?? ''}`.trim();
  const isGroup = entity.kind === 'group';
  // 2026-12-25 — what a company charges is read for administration and its books for whoever holds the money: somebody holding
  // neither is shown neither, and never "could not be read" over a figure nobody asked for.
  const charges = holds(state.who?.roles, 'admin');
  const keepsMoney = holds(state.who?.roles, 'money');

  return (
    <section class="cons__panel twr-card">
      <div class="cons__panelhead">
        <span class="cons__panelt">{entity.name}</span>
        <span class="ctbl__sub">{isGroup ? t('tower.rates.group') : `${entity.jurisdiction ?? '—'} · ${entity.currency ?? '—'}`}</span>
      </div>

      <div class="twr-card__body">
        {/* A partner, a draft, and — on or not — its warnings still to see to (2026-11-12): said here, opened on its record. */}
        {companyTags(entity).length ? (
          <p class="twr-caps">
            {companyTags(entity).map((tag) => (
              <span key={tag.key} class={ctag(tag.tone)}>
                {tag.n != null ? t(tag.key, { n: tag.n }) : t(tag.key)}
              </span>
            ))}
          </p>
        ) : null}

        {/* WHAT IT CHARGES. The group has no rates, and says so rather than showing the fallbacks it
            would resolve to if it could transact. */}
        {isGroup ? (
          <p class="chint">{t('tower.companies.groupCharges')}</p>
        ) : !charges ? null : pricing ? (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.rates.col.lane')}</th>
                <th class="ctbl__num">{t('tower.rates.col.total')}</th>
                <th class="ctbl__num">{t('tower.tax.rate')}</th>
                <th class="ctbl__num">{t('tower.cover.freeLimit')}</th>
              </tr>
            </thead>
            <tbody>
              {pricing.lanes.map((lane) => (
                <tr key={lane.lane ?? 'default'}>
                  <td>{laneLabel(lane.lane, t)}</td>
                  <td class="ctbl__num ctbl__strong"><span class="ctbl__lbl">{t('tower.rates.col.total')}</span>{pctLabel(lane.rates.totalPct)}</td>
                  <td class="ctbl__num"><span class="ctbl__lbl">{t('tower.tax.rate')}</span>{lane.tax.ratePct ? pctLabel(lane.tax.ratePct) : '—'}</td>
                  <td class="ctbl__num"><span class="ctbl__lbl">{t('tower.cover.freeLimit')}</span>{lane.insurance.freeLimit ? money(lane.insurance.freeLimit, entity.currency) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p class="chint">{t('tower.companies.noPricing')}</p>
        )}

        {/* WHAT THE BOOKS SAY. Coverage is money HELD against money OWED — the closest thing the network
            has to an answer for "could this company meet its obligations today". */}
        {!keepsMoney ? null : books && !entity.currency ? (
          /* A company that settles in NO currency cannot be asked what it holds against what it owes:
             coverage is computed in one money, and this one has none. Four zeros would read as "we
             checked and it is zero", which is a different answer from "this question does not apply". */
          <div class="twr-card__books">
            <p class="chint">{t('tower.companies.groupBooks')}</p>
            <div class="twr-fig">
              <span class="twr-fig__l">{t('tower.companies.integrity')}</span>
              <span class={books.integrity.balanced ? 'ctag ctag--ok' : 'ctag ctag--warn'}>
                {books.integrity.balanced ? t('tower.companies.balanced') : t('tower.companies.drift', { drift: books.integrity.drift })}
              </span>
            </div>
          </div>
        ) : books ? (
          <div class="twr-card__books">
            <Figure label={t('tower.companies.held')} value={money(books.coverage.held, books.coverage.currency)} />
            <Figure label={t('tower.companies.owed')} value={money(books.coverage.owed, books.coverage.currency)} />
            <Figure
              label={t('tower.companies.cover')}
              value={money(books.coverage.cover, books.coverage.currency)}
              tone={books.coverage.cover < 0 ? 'bad' : 'ok'}
            />
            <Figure label={t('tower.companies.lent')} value={money(books.coverage.lent, books.coverage.currency)} />
            <div class="twr-fig">
              <span class="twr-fig__l">{t('tower.companies.integrity')}</span>
              <span class={`ctag ${books.integrity.balanced ? 'ctag--ok' : 'ctag--warn'}`}>
                {books.integrity.balanced ? t('tower.companies.balanced') : t('tower.companies.drift', { drift: books.integrity.drift })}
              </span>
            </div>
          </div>
        ) : (
          <p class="chint">{t('tower.companies.noBooks')}</p>
        )}

        <span class="twr-panelend">
          {/* 2026-12-25 — ONE way in: the company opens with a sidebar of its own (what is happening, its people, its record, its
              prices and its money). Two buttons each opened one page of it, and its sign-ins sat inside "Rates & tax". */}
          <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={() => void actions.enterCompany(entity.entityId)} disabled={state.loading}>
            {t('tower.companies.open', { name: entity.name })}
          </button>
        </span>
      </div>
    </section>
  );
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'bad' }) {
  return (
    <div class="twr-fig">
      <span class="twr-fig__l">{label}</span>
      <span class={`twr-fig__v${tone === 'bad' ? ' twr-fig__v--bad' : ''}`}>{value}</span>
    </div>
  );
}
