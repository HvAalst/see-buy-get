import { useEffect, useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { countryNameIn } from '../../../shared/documents/documents';
import { readerLocale, useT, type Translate } from '../../../shared/i18n';
import { cash } from '../../../shared/money';
import { tabAtTheTap } from '../../../shared/openPage';
import { Icon, PastLink } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { ConsoleFold } from '../ConsoleFold';
import { accountState, accountsHint, eventSaid, inFours, lineSaid, matchSaid, sameName, stateOfView, waitsForPartner, waitsForUs, type AccountChecked, type AccountRow, type AccountRows, type AccountStaffPage, type AccountStaffView, type StaffBank, type StaffLine } from '../partnerAccounts';
import { Facts, Moments, Queue } from '../Queue';
import { stamp, stampDay } from '../stamp';

/**
 * 2026-12-29 — THE ACCOUNT A PARTNER KEEPS FOR SEEBUYGET MONEY (partnerAccounts.ts). On a partner's own page: the account that waits, its
 * whole number beside the letter and the registered name, and the two things to do before anybody says it is right; then its lines, those
 * nobody explained first. On the list of companies: every partner that has to have one, those that wait for us first.
 */
export interface AccountApi {
  partnerAccounts: () => Promise<Result<unknown>>;
  partnerBank: (entityId: string) => Promise<Result<unknown>>;
  decidePartnerAccount: (entityId: string, body: { accountId: string; right: boolean; reason?: string; by?: string }) => Promise<Result<unknown>>;
  askPartnerLine: (entityId: string, lineId: string, body: { question: string; by?: string }) => Promise<Result<unknown>>;
  partnerBankLetter: (entityId: string, accountId: string) => Promise<Result<unknown>>;
}

/** A sum with its sign before it, whichever way the line reads. */
const signed = (n: number, currency: string) => <bdi dir="ltr">{`${n > 0 ? '+' : '−'} ${cash(Math.abs(n), currency)}`}</bdi>;

/** One account, field by field: what stands on the letter has to say the same. */
export function AccountFacts({ a, legalName, t }: { a: AccountChecked; legalName?: string; t: Translate }) {
  return (
    <Facts
      data-account={a.accountId}
      rows={[
        [t('tower.pacc.bank'), a.bankName],
        [
          t('tower.pacc.number'),
          <>
            <b dir="ltr">{inFours(a.number)}</b> ({a.currency})
          </>,
        ],
        [
          t('tower.pacc.holder'),
          <>
            <bdi>{a.holder}</bdi>{' '}
            <span class={ctag(!legalName ? 'quiet' : sameName(a.holder, legalName) ? 'ok' : 'warn')}>{legalName ? t(sameName(a.holder, legalName) ? 'tower.pacc.holder.same' : 'tower.pacc.holder.differs', { name: legalName }) : t('tower.pacc.holder.unknown')}</span>
          </>,
        ],
        [t('tower.pacc.given'), t('tower.sells.byAt', { by: a.givenBy, at: stamp(a.givenAt) })],
        a.firstBy && !a.confirmedAt ? [t('tower.pacc.first'), t('tower.sells.byAt', { by: a.firstBy, at: a.firstAt ? stamp(a.firstAt) : '' })] : null,
        a.confirmedAt ? [t('tower.pacc.confirmed'), stamp(a.confirmedAt)] : null,
        a.alsoOf ? [t('tower.pacc.also'), <span class={ctag('warn')}>{t('tower.pacc.alsoOf', { name: a.alsoOf })}</span>] : null,
      ]}
    />
  );
}

/** The account that waits: what to do first, then the one tap that says it is right — or why it is not, which the company reads. */
export function AccountCheck({ view, busy, onLetter, onRight, onNotRight, t }: { view: AccountStaffView; busy: boolean; onLetter: (accountId: string) => void; onRight: () => void; onNotRight: (reason: string) => void; t: Translate }) {
  const [reason, setReason] = useState<string | null>(null);
  const a = view.waiting;
  if (!a) return null;
  return (
    <div class="twr-pacc" data-check={a.accountId}>
      <p class="chint">
        <b>{t(view.current ? 'tower.pacc.checkOther' : 'tower.pacc.check')}</b>
      </p>
      <AccountFacts a={a} legalName={view.legalName} t={t} />
      <ol class="twr-pacc__steps">
        <li>{t('tower.pacc.step.letter')}</li>
        <li>{t('tower.pacc.step.call')}</li>
      </ol>
      {a.firstMine ? <p class="chint">{t('tower.pacc.firstMine')}</p> : null}
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => onLetter(a.accountId)}>
          <Icon name="paper" size={16} /> {t('tower.pacc.letter')}
        </button>
        {a.firstMine ? null : (
          <button type="button" class="cbtn cbtn--primary" disabled={busy || reason !== null} onClick={onRight}>
            {t(a.firstBy ? 'tower.pacc.confirm' : 'tower.pacc.right')}
          </button>
        )}
        {reason === null ? (
          <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setReason('')}>
            {t('tower.pacc.notRight')}
          </button>
        ) : null}
      </div>
      {reason !== null ? (
        <>
          <label class="cfield" for={`pacc-why-${a.accountId}`}>
            <span class="cfield__label">{t('tower.pacc.why')}</span>
            <input id={`pacc-why-${a.accountId}`} class="cinput" maxLength={300} value={reason} onInput={(e) => setReason(e.currentTarget.value)} />
            <span class="chint">{t('tower.pacc.whyHint')}</span>
          </label>
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary" disabled={busy || reason.trim().length < 5} onClick={() => onNotRight(reason.trim())}>
              {t('tower.pacc.sendBack')}
            </button>
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setReason(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Its lines: those nobody explained, with a question to ask; what our books paid and the account does not show; the rest behind a link. */
export function AccountLines({ bank, busy, onAsk, t }: { bank: StaffBank; busy: boolean; onAsk: (lineId: string, question: string) => Promise<boolean>; t: Translate }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const words = (l: StaffLine) => [l.who, l.text, l.day, stampDay(l.day), lineSaid(l, t), l.asked?.question, String(Math.abs(l.amount))];
  const table = (rows: readonly StaffLine[]) => (
    <Queue
      rows={rows}
      rowKey={(l) => l.lineId}
      rowProps={(l) => ({ 'data-line': l.lineId })}
      under={(l) =>
        asking === l.lineId ? (
          <>
            <label class="cfield" for={`pacc-ask-${l.lineId}`}>
              <span class="cfield__label">{t('tower.pacc.question')}</span>
              <input id={`pacc-ask-${l.lineId}`} class="cinput" maxLength={300} value={question} onInput={(e) => setQuestion(e.currentTarget.value)} />
              <span class="chint">{t('tower.pacc.questionHint')}</span>
            </label>
            <div class="twr-panelend">
              <button type="button" class="cbtn cbtn--primary" disabled={busy || question.trim().length < 3} onClick={() => void onAsk(l.lineId, question.trim()).then((ok) => ok && setAsking(null))}>
                {t('tower.pacc.askSend')}
              </button>
              <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setAsking(null)}>
                {t('common.cancel')}
              </button>
            </div>
          </>
        ) : null
      }
      cols={[
        { head: t('tower.col.day'), cell: (l) => stampDay(l.day) },
        { head: t('tower.col.what'), lead: true, cell: (l) => l.who ?? l.text, sub: (l) => (l.who ? l.text : null) },
        { head: t('tower.pacc.is'), words: true, cell: (l) => lineSaid(l, t) || <span class={ctag('warn')}>{t('tower.pacc.open')}</span>, sub: (l) => (l.asked ? t('tower.pacc.asked', { question: l.asked.question, by: l.asked.by ?? '', at: stampDay(l.asked.at) }) : null) },
        { head: t('tower.col.amount'), num: true, cell: (l) => signed(l.amount, bank.currency) },
        {
          head: t('tower.col.act'),
          cell: (l) =>
            l.match || (l.asked && l.state === 'open') || asking === l.lineId ? null : (
              <button
                type="button"
                class="cbtn cbtn--ghost cbtn--sm"
                disabled={busy}
                onClick={() => {
                  setQuestion('');
                  setAsking(l.lineId);
                }}
              >
                {t('tower.pacc.ask')}
              </button>
            ),
        },
      ]}
    />
  );
  return (
    <>
      <Facts
        data-books
        rows={[
          [t('tower.pacc.readTo'), bank.to ? stampDay(bank.to) : t('tower.pacc.noFile')],
          bank.fileDueSince ? [t('tower.pacc.file'), <span class={ctag('warn')}>{t('tower.pacc.fileDue', { date: stampDay(bank.fileDueSince) })}</span>] : null,
          bank.totals.lines ? [t('tower.pacc.in'), cash(bank.totals.in, bank.currency)] : null,
          bank.totals.lines ? [t('tower.pacc.out'), cash(-bank.totals.out, bank.currency)] : null,
          // Side by side, never subtracted: a provider pays days later and less its own costs.
          bank.totals.throughProvider || bank.totals.fromProvider ? [t('tower.pacc.throughProvider'), cash(bank.totals.throughProvider, bank.currency)] : null,
          bank.totals.throughProvider || bank.totals.fromProvider ? [t('tower.pacc.fromProvider'), cash(bank.totals.fromProvider, bank.currency)] : null,
        ]}
      />
      {bank.gaps.map((g) => (
        <p class="cerr" key={g.after}>
          {t('tower.pacc.gap', { after: stampDay(g.after), before: stampDay(g.before), held: cash(g.held, bank.currency), then: cash(g.then, bank.currency) })}
        </p>
      ))}
      {bank.notSeen.length ? (
        <>
          <p class="chint">
            <b>{t('tower.pacc.notSeen', { n: bank.notSeen.length })}</b> {t('tower.pacc.notSeenHint')}
          </p>
          <Queue
            rows={bank.notSeen}
            rowKey={(n) => `${n.day}-${n.match.reference}`}
            cols={[
              { head: t('tower.col.day'), cell: (n) => stampDay(n.day) },
              { head: t('tower.col.what'), lead: true, cell: (n) => matchSaid(n.match, t) },
              { head: t('tower.col.amount'), num: true, cell: (n) => signed(n.amount, bank.currency) },
            ]}
          />
        </>
      ) : null}
      {bank.open.length ? (
        <>
          <p class="chint">
            <b>{t('tower.pacc.openLines', { n: bank.open.length })}</b> {t('tower.pacc.openHint')}
          </p>
          <Listing rows={bank.open} words={words}>
            {(shown) => table(shown)}
          </Listing>
        </>
      ) : bank.totals.lines ? (
        <p class="chint">{t('tower.pacc.allSaid')}</p>
      ) : null}
      <PastLink look="console" title={t('tower.pacc.explained')} count={bank.linesAll}>
        <p class="chint">{t('tower.pacc.kept', { n: bank.keptMonths })}</p>
        <Listing rows={bank.lines} words={words}>
          {(shown) => table(shown)}
        </Listing>
      </PastLink>
    </>
  );
}

/** On a partner's own page, for whoever keeps the money of its country. Nothing where its country asks no account and none was given. */
export function PartnerAccountPanel({ entityId, api, by }: { entityId: string; api: AccountApi; by?: string }) {
  const t = useT();
  const [page, setPage] = useState<AccountStaffPage | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    setPage(null);
    setProblem(null);
    void api.partnerBank(entityId).then((r) => {
      if (gone) return;
      if (r.error) setProblem(refusalSentence(r.error));
      else setPage((r.data as AccountStaffPage | undefined) ?? null);
    });
    return () => {
      gone = true;
    };
  }, [entityId]);
  /** Every act answers with the page as it stands after it. */
  const act = async (call: Promise<Result<unknown>>): Promise<boolean> => {
    setBusy(true);
    setProblem(null);
    const r = await call;
    setBusy(false);
    if (r.error) {
      setProblem(refusalSentence(r.error));
      return false;
    }
    setPage(r.data as AccountStaffPage);
    return true;
  };
  const letter = async (accountId: string) => {
    // The tab at the tap: one opened after waiting is blocked as a pop-up.
    const tab = tabAtTheTap();
    setProblem(null);
    try {
      const r = await api.partnerBankLetter(entityId, accountId);
      if (r.error || !r.data) return setProblem(r.error ? refusalSentence(r.error) : t('tower.biz.fileGone'));
      tab.show(r.data as Blob);
    } finally {
      tab.cancel();
    }
  };
  const v = page?.account;
  if (!v) return problem ? <p class="cerr">{problem}</p> : null;
  if (v.wanted === 'off' && !v.current && !v.waiting) return null;
  const state = accountState(stateOfView(v));
  const decide = (right: boolean, reason?: string) => void act(api.decidePartnerAccount(entityId, { accountId: v.waiting!.accountId, right, ...(reason ? { reason } : {}), ...(by ? { by } : {}) }));
  return (
    <section class="cons__panel twr-pacc" data-partner-account={entityId}>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.pacc.title')}</span>
        <span class={ctag(state.tone)}>{t(state.key)}</span>
      </div>
      <p class="chint">{t('tower.pacc.lede')}</p>
      {problem ? (
        <p class="cerr" role="alert">
          {problem}
        </p>
      ) : null}
      <AccountCheck view={v} busy={busy} onLetter={(id) => void letter(id)} onRight={() => decide(true)} onNotRight={(reason) => decide(false, reason)} t={t} />
      {v.current ? (
        <>
          {v.waiting ? (
            <p class="chint">
              <b>{t('tower.pacc.inUse')}</b>
            </p>
          ) : null}
          <AccountFacts a={v.current} legalName={v.legalName} t={t} />
        </>
      ) : null}
      {!v.waiting && !v.current ? <p class="chint">{v.turnedDown ? t('tower.pacc.turnedDown', { bank: v.turnedDown.bankName, ends: v.turnedDown.ends, date: stampDay(v.turnedDown.at), reason: v.turnedDown.reason }) : t(v.wanted === 'optional' ? 'tower.pacc.optional' : 'tower.pacc.none')}</p> : null}
      {page.bank ? <AccountLines bank={page.bank} busy={busy} onAsk={(lineId, question) => act(api.askPartnerLine(entityId, lineId, { question, ...(by ? { by } : {}) }))} t={t} /> : null}
      <PastLink look="console" title={t('tower.pacc.history')} count={v.history.length}>
        <Moments rows={v.history.map((e) => ({ at: e.at, what: eventSaid(e, t) }))} />
      </PastLink>
    </section>
  );
}

/** Every partner that has to have an account: what waits for us, then what stands open on them. A row opens the partner's own page. */
export function PartnerAccountsBody({ rows, onCompany, t }: { rows: readonly AccountRow[]; onCompany: (entityId: string) => void; t: Translate }) {
  const place = (r: AccountRow) => countryNameIn(r.country, readerLocale() ?? 'en');
  const said = (r: AccountRow) => [r.open ? t('tower.pacc.row.open', { n: r.open }) : '', r.notSeen ? t('tower.pacc.row.notSeen', { n: r.notSeen }) : '', r.fileDueSince ? t('tower.pacc.fileDue', { date: stampDay(r.fileDueSince) }) : ''].filter(Boolean).join(' ');
  return (
    <>
      <p class="chint">{t('tower.pacc.listLede')}</p>
      <Listing rows={rows} words={(r) => [r.name, r.country, place(r), r.bankName, r.ends, t(accountState(r.state).key), said(r)]}>
        {(shown) => (
          <Queue
            rows={shown}
            rowKey={(r) => r.entityId}
            onOpen={(r) => onCompany(r.entityId)}
            cols={[
              { head: t('tower.col.state'), cell: (r) => <span class={ctag(accountState(r.state).tone)}>{t(accountState(r.state).key)}</span> },
              { head: t('tower.col.company'), lead: true, cell: (r) => r.name },
              { head: t('tower.col.country'), cell: (r) => place(r) },
              { head: t('tower.pacc.account'), cell: (r) => (r.bankName ? t('tower.pacc.named', { bank: r.bankName, ends: r.ends ?? '' }) : null) },
              { head: t('tower.pacc.readTo'), num: true, cell: (r) => (r.to ? stampDay(r.to) : null) },
              { head: t('tower.col.details'), words: true, cell: (r) => said(r) || null },
            ]}
          />
        )}
      </Listing>
    </>
  );
}

export function PartnerAccountsFold({ api, again, onCompany }: { api: AccountApi | null; /** Read again when this changes. */ again?: unknown; onCompany: (entityId: string) => void }) {
  const t = useT();
  const [rows, setRows] = useState<AccountRow[] | null>(null);
  useEffect(() => {
    let gone = false;
    void api?.partnerAccounts().then((r) => {
      const items = (r.data as AccountRows | undefined)?.items;
      if (!gone && !r.error && Array.isArray(items)) setRows(items);
    });
    return () => {
      gone = true;
    };
    // `api` is new at each draw.
  }, [again, Boolean(api)]);
  if (!rows?.length) return null;
  return (
    <ConsoleFold title={t('tower.pacc.listTitle')} hint={accountsHint(rows, t)} defaultOpen={rows.some((r) => waitsForUs(r) || (r.state === 'confirmed' && waitsForPartner(r)))}>
      <PartnerAccountsBody rows={rows} onCompany={onCompany} t={t} />
    </ConsoleFold>
  );
}
