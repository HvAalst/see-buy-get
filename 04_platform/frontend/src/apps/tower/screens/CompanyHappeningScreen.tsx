import { useEffect, useState } from 'preact/hooks';
import { ctag } from '../../../shared/ui/ctag';
import { Icon, refusalSentence } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { quoteWho } from '../../../shared/quote';
import { amount } from '../queues';
import { adminsHint } from '../folds';
import { countryNameOf } from '../presence';
import { SCREEN_META } from '../nav';
import { holds } from '../staffRoles';
import { stamp } from '../stamp';
import { openCompanyOf, waitingAt, waitingFor } from '../companyView';
import type { CompanyRecordView } from '../company';
import type { Screen, TowerActions, TowerState } from '../useTowerApp';
import { NoCompanyOpen } from './NoCompanyOpen';
import { PartnerAccountPanel } from './PartnerAccounts';
import { PartnerCarePanel } from './PartnerCare';
import { PartnerMoneyPanel } from './PartnerMoneySteps';

/** How many of a company's last changes this page shows; the rest are on its record. */
export const CHANGES_SHOWN = 8;

/**
 * 2026-12-25 — WHAT IS HAPPENING AT ONE COMPANY, the page a company opens on (the owner: "opening 1 new company would come
 * with it's own sidebar and show everything related to what is happening").
 *
 * In the order somebody asks it: what waits on a person here (each line opens the page it is seen to on), what this
 * company is, what its money says, and what changed lately. Nothing here is a new figure: every line is read from what
 * the company's own pages read, so this page can never say something its neighbour does not.
 *
 * `reaches`: the pages of this company this person is offered. A line whose page they cannot open is not said to them.
 */
export function CompanyHappeningScreen({ state, actions, reaches, onPartnerMoney }: { state: TowerState; actions: TowerActions; reaches: (page: Screen) => boolean; /** 2027-01-01 — the steps for a partner's bank account and payment key. */ onPartnerMoney?: (entityId: string) => void }) {
  const t = useT();
  const company = openCompanyOf(state);
  const entityId = company?.entityId ?? null;
  const client = actions.client();
  const staff = state.who?.mode === 'operator';
  const keepsMoney = holds(state.who?.roles, 'money');
  const [view, setView] = useState<CompanyRecordView | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [takeOuts, setTakeOuts] = useState<number | null>(null);

  // The record and the take-outs are this page's own reads; the logins, the books and the payouts came with opening the company.
  useEffect(() => {
    let gone = false;
    setView(null);
    setFailed(null);
    setTakeOuts(null);
    if (!client || !entityId) return;
    void (async () => {
      const r = await client.api.companyRecord(entityId);
      if (gone) return;
      if (r.error) setFailed(refusalSentence(r.error));
      else setView(r.data as unknown as CompanyRecordView);
    })();
    // The shops' take-outs are a trading company's, and read by staff who keep the money.
    if (staff && keepsMoney && company?.kind === 'sister') {
      void (async () => {
        const r = await client.api.shopTakeOutsWaiting(entityId);
        if (!gone && !r.error && Array.isArray(r.data)) setTakeOuts(r.data.length);
      })();
    }
    return () => {
      gone = true;
    };
    // `client` is new at each draw; the company opened and whatever was read with it are what this follows.
  }, [entityId, state.readAt]);

  if (!company) return <NoCompanyOpen state={state} actions={actions} />;

  // A partner's people sign in to the Partner app, not as administrators here: who of them can is said by the panel that looks after it. Before,
  // this page said "Nobody can sign in yet" right above "Signed in to the Partner app: Done".
  const admins = company.kind === 'partner' ? null : state.admins;
  const lines = waitingFor(waitingAt({ view, admins, takeOuts, books: state.books, payouts: state.payouts, staff }, t), reaches);
  const books = state.books;
  const open = (page: Screen) => void actions.enterCompany(company.entityId, page);
  const pageName = (page: Screen) => t(SCREEN_META[page].labelKey);
  const kind = company.kind === 'group' ? t('tower.rates.group') : t(company.kind === 'partner' ? 'tower.company.kind.partner' : 'tower.company.kind.sister');
  const changes = view?.changes.slice(0, CHANGES_SHOWN) ?? [];

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.nav.cohappening')}</h1>
        <p class="cons__lede">{t('tower.happening.lede', { name: company.name })}</p>
      </header>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.happening.waiting.title')}</span>
        </div>
        {failed ? (
          <p class="cerr" role="alert">
            <b>{t('tower.happening.failed')}</b> — {failed}
          </p>
        ) : null}
        {!view && !failed ? (
          <p class="cons__empty">{t('tower.happening.loading')}</p>
        ) : lines.length === 0 ? (
          // Never said over a record that could not be read: what waits in it is not known.
          failed ? null : (
            <p class="cons__empty">
              <Icon name="check" size={16} /> {t('tower.happening.waiting.none')}
            </p>
          )
        ) : (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th scope="col">{t('tower.col.what')}</th>
                <th scope="col">{t('tower.col.act')}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.key} data-waiting={line.key}>
                  <td>
                    <span class="ctbl__lbl">{t('tower.col.what')}</span>
                    {/* The mark is the tone's shape as well as its shade: what already costs something, and what will. */}
                    <span class={ctag(line.tone === 'bad' ? 'danger' : 'warn')}>
                      <Icon name={line.tone === 'bad' ? 'warning' : 'clock'} size={14} />
                    </span>{' '}
                    {line.text}
                  </td>
                  <td>
                    <span class="ctbl__lbl">{t('tower.col.act')}</span>
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => open(line.page)}>
                      {pageName(line.page)}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* 2026-12-29 — a partner: who of us looks after it, its app as it sees it, and where it stands. Staff only. */}
      {staff && client && company.kind === 'partner' ? <PartnerCarePanel entityId={company.entityId} api={client.api} by={state.who?.name} currency={company.currency ?? undefined} /> : null}
      {/* 2027-01-01 — its bank account and its payment key, step by step: whose turn it is, and the way in. */}
      {staff && keepsMoney && client && company.kind === 'partner' && onPartnerMoney ? <PartnerMoneyPanel entityId={company.entityId} api={client.api} onGo={() => onPartnerMoney(company.entityId)} /> : null}
      {/* …and the account it keeps for our money: what it is, and its lines. */}
      {staff && keepsMoney && client && company.kind === 'partner' ? <PartnerAccountPanel entityId={company.entityId} api={client.api} by={state.who?.name} /> : null}

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.happening.is.title')}</span>
        </div>
        <div class="twr-card__books">
          <Fact label={t('tower.col.kind')} value={kind} />
          {company.jurisdiction ? <Fact label={t('tower.col.country')} value={countryNameOf(company.jurisdiction, state.catalogue)} /> : null}
          {company.currency ? <Fact label={t('tower.happening.is.money')} value={company.currency} /> : null}
          {company.kind === 'group' ? null : <Fact label={t('tower.col.state')} value={t(company.status === 'draft' ? 'tower.company.status.draft' : 'tower.company.status.active')} />}
          {view?.keeper ? <Fact label={t('tower.happening.is.keeper')} value={t(view.keeper === 'staff' ? 'common.seeBuyGetStaff' : 'tower.happening.keeper.company')} /> : null}
          {/* The logins are administration's to read: somebody else is shown no count, and never "nobody". */}
          {admins ? <Fact label={pageName('copeople')} value={adminsHint(admins, t)} /> : null}
        </div>
      </section>

      {/* Its money, for whoever keeps the money. A company that settles in no money (the mother company) is asked only whether its books balance. */}
      {keepsMoney && books ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.happening.money.title')}</span>
            {reaches('money') ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => open('money')}>
                {pageName('money')}
              </button>
            ) : null}
          </div>
          <div class="twr-card__books">
            {books.coverage.currency ? (
              <>
                <Fact label={t('tower.money.held')} value={amount(books.coverage.held, books.coverage.currency)} />
                <Fact label={t('tower.money.owed')} value={amount(books.coverage.owed, books.coverage.currency)} />
                <Fact label={t('tower.money.cover')} value={amount(books.coverage.cover, books.coverage.currency)} bad={books.coverage.cover < 0} />
                <Fact label={t('tower.money.lent')} value={amount(books.coverage.lent, books.coverage.currency)} />
              </>
            ) : null}
            <div class="twr-fig">
              <span class="twr-fig__l">{t('tower.companies.integrity')}</span>
              <span class={ctag(books.integrity.balanced ? 'ok' : 'warn')}>{books.integrity.balanced ? t('tower.companies.balanced') : t('tower.companies.drift', { drift: books.integrity.drift })}</span>
            </div>
          </div>
        </section>
      ) : null}

      {view ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.happening.changes.title')}</span>
            {reaches('company') && view.changes.length > changes.length ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => open('company')}>
                {pageName('company')}
              </button>
            ) : null}
          </div>
          {changes.length === 0 ? (
            <p class="cons__empty">{t('tower.happening.changes.none')}</p>
          ) : (
            <table class="ctbl ctbl--stack">
              <thead>
                <tr>
                  <th scope="col">{t('tower.col.byWhom')}</th>
                  <th scope="col">{t('tower.col.what')}</th>
                </tr>
              </thead>
              <tbody>
                {changes.map((c, i) => (
                  <tr key={i}>
                    <td class="ctbl__sub">
                      <span class="ctbl__lbl">{t('tower.col.byWhom')}</span>
                      {t('tower.company.change.by', { who: quoteWho(c.by, c.byStaff, t), when: stamp(c.at) })}
                    </td>
                    <td>
                      <span class="ctbl__lbl">{t('tower.col.what')}</span>
                      {t('tower.company.change.line', { what: c.what, to: c.to })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : null}
    </>
  );
}

function Fact({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div class="twr-fig">
      <span class="twr-fig__l">{label}</span>
      <span class={`twr-fig__v${bad ? ' twr-fig__v--bad' : ''}`}>{value}</span>
    </div>
  );
}
