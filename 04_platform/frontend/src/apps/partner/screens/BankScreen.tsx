import { useState } from 'preact/hooks';
import type { Result, SbgError } from '../../../lib/sbg';
import { dayShort } from '../../../shared/carrierPay';
import { formatDate, useT, type Translate } from '../../../shared/i18n';
import { cash } from '../../../shared/money';
import { Icon, PastLink } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { UPLOAD_LIMITS, uploadHint } from '../../../shared/upload';
import { countryOfNumber } from '../../../shared/phone/dial';
import { accountBody, askedFirst, matchWord, meaningWord, suggested, waitsOf, type BankLineView, type GiveAccount, type Signed as SignedBy, type LineMeaning, type PartnerAccountView, type PartnerBankPage, type PartnerBankView } from '../bank';
import type { PartnerActions, PartnerState } from '../usePartnerApp';
import { AgreeSheet, ExplainSheet, FileSheet, GiveAccountSheet, HowToGetIt, Quoted, SentSheet, Signed, signedAt } from './BankSheets';
import { LiveTag } from './HomeScreen';
import { ContactPanel } from './LookScreens';
import { providerOf } from './PayoutKey';

/**
 * 2026-12-29 — BANK (the owner: "a dedicated bank account so we can track on the payments"; read only). The account the partner keeps for
 * SeeBuyGet money alone, the file of its bank once a week, and what each line is that our books do not know. What waits for the partner
 * comes first; what is explained is over, and stands behind a link. Its number is never shown again but for its end.
 */
export interface BankActs {
  onGive: () => void;
  onFile: (file: File) => void;
  onHow: () => void;
  onExplain: (l: BankLineView) => void;
  onYes: (groups: Array<{ as: LineMeaning; lineIds: string[] }>) => void;
}

/** One line of the account: the day, who and what, the amount — and what it is, or the way to say so. */
export function LineRow({ l, currency, busy, acts, t }: { l: BankLineView; currency: string; busy: boolean; acts: Pick<BankActs, 'onExplain' | 'onYes'>; t: Translate }) {
  const like = l.looksLike;
  return (
    <div class="crow crow--static pa-line">
      <span class="crow__body">
        <span class="crow__top">
          <span class="crow__name">{l.who ?? l.text ?? ''}</span>
        </span>
        <span class="crow__sub">
          {dayShort(l.day)}
          {l.who && l.text ? ` · ${l.text}` : null}
        </span>
        {l.match ? (
          <span class="crow__sub">
            <Icon name="check" size={14} /> {t(matchWord(l.match), { name: l.match.name ?? '', reference: l.match.reference })}
            {l.match.test ? ` · ${t('partner.app.money.test')}` : null}
          </span>
        ) : null}
        {l.as && !l.match ? (
          <span class="crow__sub">
            {t(meaningWord(l.as, l.amount))}
            {l.note ? (
              <>
                {' · '}
                <Quoted text={l.note} />
              </>
            ) : null}
          </span>
        ) : null}
        {l.asked && l.state === 'open' ? (
          <span class="cerr pa-line__asked">
            {t('partner.app.bank.asks')} <Quoted text={l.asked.question} />
          </span>
        ) : null}
        {l.match ? null : (
          <span class="pa-acts">
            {like ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => acts.onYes([{ as: like, lineIds: [l.lineId] }])}>
                <Icon name="check" size={14} /> {t(meaningWord(like, l.amount))}
              </button>
            ) : null}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => acts.onExplain(l)}>
              {t(l.asked && l.state === 'open' ? 'partner.app.bank.answer' : like ? 'partner.app.bank.other' : l.as ? 'partner.app.bank.change' : 'partner.app.bank.say')}
            </button>
          </span>
        )}
      </span>
      <span class="crow__tail">
        <Signed amount={l.amount} currency={currency} />
      </span>
    </div>
  );
}

/** The account itself: what it is for, where its check stands, or which one is in use. */
function AccountPanel({ account, payAt, busy, acts, t }: { account: PartnerAccountView; /** Where its shops and drivers are paid from, by name: the account has to be there. */ payAt?: string; busy: boolean; acts: Pick<BankActs, 'onGive'>; t: Translate }) {
  const { current, waiting, turnedDown } = account;
  const agreed = (a: NonNullable<PartnerAccountView['waiting']>) => (a.agreedBy && a.agreedAt ? <span class="crow__sub">{t('partner.app.bank.agreedBy', { name: a.agreedBy, at: signedAt(a.agreedAt) })}</span> : null);
  const give = (label: 'partner.app.bank.give' | 'partner.app.bank.giveAgain' | 'partner.app.bank.giveOther', primary: boolean) => (
    <button type="button" class={`cbtn ${primary ? 'cbtn--primary' : 'cbtn--ghost cbtn--sm'}`} disabled={busy} onClick={acts.onGive}>
      {t(label)}
    </button>
  );
  return (
    <section class="cons__panel">
      <p class="cfield__label">{t('partner.app.bank.account')}</p>
      {current ? (
        <div class="crow crow--static">
          <span class="crow__body">
            <span class="crow__top">
              <span class="crow__name">{t('partner.app.bank.name', { bank: current.bankName, ends: current.ends })}</span>
              <span class={ctag('ok')}>{t('partner.app.bank.state.confirmed')}</span>
            </span>
            <span class="crow__sub">{current.holder}</span>
            {agreed(current)}
          </span>
        </div>
      ) : null}
      {waiting ? (
        <>
          <div class="crow crow--static">
            <span class="crow__body">
              <span class="crow__top">
                <span class="crow__name">{t('partner.app.bank.name', { bank: waiting.bankName, ends: waiting.ends })}</span>
                <span class={ctag('warn')}>{t('partner.app.bank.state.checking')}</span>
              </span>
              <span class="crow__sub">{waiting.holder}</span>
              {agreed(waiting)}
            </span>
          </div>
          <p class="chint">{t(current ? 'partner.app.bank.checkingOther' : 'partner.app.bank.checking')}</p>
        </>
      ) : null}
      {turnedDown ? (
        <p class="cerr">
          {t('partner.app.bank.turnedDown', { account: t('partner.app.bank.name', { bank: turnedDown.bankName, ends: turnedDown.ends }) })} <Quoted text={turnedDown.reason} />
        </p>
      ) : null}
      {current || waiting ? null : (
        <>
          {account.wanted === 'optional' ? <p class="chint">{t('partner.app.bank.optional')}</p> : null}
          <ul class="pa-list">
            <li>{payAt ? t('partner.app.bank.rule.ownAt', { provider: payAt, currency: account.currency }) : t('partner.app.bank.rule.own', { currency: account.currency })}</li>
            <li>{t('partner.app.bank.rule.only')}</li>
            <li>{t('partner.app.bank.rule.read')}</li>
            <li>{t('partner.app.bank.rule.start')}</li>
          </ul>
        </>
      )}
      {turnedDown ? give('partner.app.bank.giveAgain', true) : current || waiting ? give('partner.app.bank.giveOther', false) : give('partner.app.bank.give', true)}
    </section>
  );
}

/** The file of the week: asked for when it is due, and the way to put one in. */
function FilePanel({ bank, busy, acts, t }: { bank: PartnerBankView; busy: boolean; acts: Pick<BankActs, 'onFile' | 'onHow'>; t: Translate }) {
  return (
    <section class="cons__panel">
      <p class="cfield__label">{t('partner.app.bank.file')}</p>
      {bank.fileDueSince ? (
        <p class="cerr">{bank.to ? t('partner.app.bank.file.due', { to: dayShort(bank.to) }) : t('partner.app.bank.file.first')}</p>
      ) : (
        <p class="chint">{bank.to ? t('partner.app.bank.file.upTo', { to: dayShort(bank.to) }) : t('partner.app.bank.file.first')}</p>
      )}
      <div class="pa-acts">
        <label class="cbtn cbtn--primary twr-quote__file" aria-disabled={busy ? 'true' : undefined}>
          <Icon name="arrowUp" size={16} /> {t('partner.app.bank.file.choose')}
          <input
            type="file"
            data-upload="sheet"
            accept=".csv,.txt,.tsv,.xlsx,.xml,.camt,.sta,.mt940,.940"
            disabled={busy}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              // Cleared at once, so the same file chosen again after a refusal still counts as a choice.
              e.currentTarget.value = '';
              if (file) acts.onFile(file);
            }}
          />
        </label>
        <button type="button" class="cbtn cbtn--ghost" onClick={acts.onHow}>
          <Icon name="info" size={16} /> {t('partner.app.bank.how')}
        </button>
      </div>
      <p class="chint">{uploadHint('bank', UPLOAD_LIMITS.bankFile)}</p>
      {bank.gaps.length ? (
        <ul class="pa-list">
          {bank.gaps.map((g) => (
            <li key={g.after} class="cerr">
              {t('partner.app.bank.gap', { after: dayShort(g.after), before: dayShort(g.before) })}
            </li>
          ))}
        </ul>
      ) : null}
      <PastLink look="console" title={t('partner.app.bank.files')} count={bank.files.length}>
        <div class="crows crows--full">
          {bank.files.map((f) => (
            <div class="crow crow--static" key={f.fileId}>
              <span class="crow__body">
                <span class="crow__name">{f.from && f.to ? t('partner.app.bank.days', { from: dayShort(f.from), to: dayShort(f.to) }) : f.name}</span>
                <span class="crow__sub">
                  {f.name} · {t('partner.app.bank.lines', { n: f.lines })} · {f.by}, {formatDate(f.at)}
                </span>
              </span>
            </div>
          ))}
        </div>
      </PastLink>
    </section>
  );
}

/** The page's inside, from what the server said — pure, for the test. */
export function BankBody({ page, payAt, live, busy, error, acts, contact, carrier, onBack, t }: { page: PartnerBankPage; payAt?: string; live: PartnerState['live']; busy: boolean; error: SbgError | null; acts: BankActs; contact?: PartnerState['partner']; /** It came here from Money: this page is no tab of its own. */ carrier?: boolean; onBack?: () => void; t: Translate }) {
  const { account, bank } = page;
  const groups = bank ? suggested(bank.open) : [];
  const yes = groups.reduce((n, g) => n + g.lineIds.length, 0);
  const row = (l: BankLineView) => <LineRow key={l.lineId} l={l} currency={bank!.currency} busy={busy} acts={acts} t={t} />;
  // Before there is an account nothing is above it; with one, what waits for the partner is.
  const accountPanel = <AccountPanel account={account} payAt={payAt} busy={busy} acts={acts} t={t} />;
  return (
    <>
      {carrier ? (
        <button type="button" class="cbtn cbtn--ghost cbtn--sm pa-back" onClick={onBack}>
          <Icon name="arrowLeft" size={14} /> {t('partner.app.nav.money')}
        </button>
      ) : null}
      <header class="cons__head">
        <h1 class="cons__title">{t('partner.app.bank.title')}</h1>
        <p class="cons__lede">{t('partner.app.bank.lede')}</p>
      </header>
      <p class="pa-live">
        <LiveTag live={live} t={t} />
      </p>
      {error ? <p class="cerr">{refusalSentence(error)}</p> : null}
      {account.current ? null : accountPanel}
      {bank ? (
        <>
          {bank.open.length ? (
            <section class="cons__panel" data-open-lines>
              <p class="cfield__label">{t('partner.app.bank.open', { n: bank.open.length })}</p>
              <p class="chint">{t('partner.app.bank.openHint')}</p>
              {yes > 1 ? (
                <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => acts.onYes(groups)}>
                  <Icon name="check" size={16} /> {t('partner.app.bank.yesAll', { n: yes })}
                </button>
              ) : null}
              <Listing rows={askedFirst(bank.open)} words={(l) => [l.who, l.text, l.day, dayShort(l.day), String(Math.abs(l.amount))]}>
                {(shown) => <div class="crows crows--full pa-hands">{shown.map(row)}</div>}
              </Listing>
            </section>
          ) : null}
          <FilePanel bank={bank} busy={busy} acts={acts} t={t} />
          {bank.notSeen.length ? (
            <section class="cons__panel">
              <p class="cfield__label">{t('partner.app.bank.notSeen')}</p>
              <p class="chint">{t('partner.app.bank.notSeenHint')}</p>
              <div class="crows crows--full">
                {bank.notSeen.map((n) => (
                  <div class="crow crow--static" key={`${n.day}-${n.match.reference}`}>
                    <span class="crow__body">
                      <span class="crow__name">{t(matchWord(n.match), { name: n.match.name ?? '', reference: n.match.reference })}</span>
                      <span class="crow__sub">{dayShort(n.day)}</span>
                    </span>
                    <span class="crow__tail">
                      <Signed amount={n.amount} currency={bank.currency} />
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
          {bank.totals.lines ? (
            <section class="cons__panel">
              <p class="cfield__label">{bank.from && bank.to ? t('partner.app.bank.days', { from: dayShort(bank.from), to: dayShort(bank.to) }) : t('partner.app.bank.file')}</p>
              <div class="crows">
                {(
                  [
                    [t('partner.app.bank.in'), cash(bank.totals.in, bank.currency)],
                    [t('partner.app.bank.out'), cash(-bank.totals.out, bank.currency)],
                    ...(bank.totals.throughProvider || bank.totals.fromProvider
                      ? [
                          [t('partner.app.bank.throughProvider'), cash(bank.totals.throughProvider, bank.currency)],
                          [t('partner.app.bank.fromProvider'), cash(bank.totals.fromProvider, bank.currency)],
                        ]
                      : []),
                  ] as Array<[string, string]>
                ).map(([name, amount]) => (
                  <div class="crow crow--static" key={name}>
                    <span class="crow__body">
                      <span class="crow__name">{name}</span>
                    </span>
                    <span class="crow__tail">{amount}</span>
                  </div>
                ))}
              </div>
              <PastLink look="console" title={t('partner.app.bank.explained')} count={bank.linesAll}>
                <p class="chint">{t('partner.app.bank.kept', { n: bank.keptMonths })}</p>
                <Listing rows={bank.lines} words={(l) => [l.who, l.text, l.note, l.match?.name, l.match?.reference, l.day, dayShort(l.day), String(Math.abs(l.amount))]}>
                  {(shown) => <div class="crows crows--full pa-hands">{shown.map(row)}</div>}
                </Listing>
              </PastLink>
            </section>
          ) : null}
          {account.current ? accountPanel : null}
          {(bank.notSeen.length || bank.gaps.length) && contact?.contact ? <ContactPanel name={contact.contact} office={contact.office} /> : null}
        </>
      ) : null}
    </>
  );
}

/** What on the account waits for the partner, said on Home with the way there; nothing where nothing waits. */
export function BankNote({ page, onGo, t }: { page: PartnerBankPage | null; onGo: () => void; t: Translate }) {
  const waits = waitsOf(page);
  if (!waits) return null;
  return (
    <section class="cons__panel pa-contact" data-bank-waits={waits}>
      <Icon name="wallet" size={24} />
      <div>
        <p class="pa-contact__name">{t(`partner.app.bank.waits.${waits}`)}</p>
        <p class="chint">{t(`partner.app.bank.waits.${waits}.body`)}</p>
        <p class="pa-acts">
          <button type="button" class="cbtn cbtn--primary" onClick={onGo}>
            {t(`partner.app.bank.waits.${waits}.go`)}
          </button>
        </p>
      </div>
    </section>
  );
}

type Open = { kind: 'give'; /** What was filled in, while what the company agrees to is read over it. */ agree?: GiveAccount } | { kind: 'sent' } | { kind: 'how' } | { kind: 'file'; file: File } | { kind: 'line'; l: BankLineView };

export function BankScreen({ state, actions, carrier }: { state: PartnerState; actions: PartnerActions; carrier: boolean }) {
  const t = useT();
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const page = state.bank;
  // 2027-01-01 — the payment key opens an account at the provider itself: said before one is opened somewhere else.
  const payAt = state.payoutKey?.asked && page?.account.wanted !== 'optional' ? providerOf(state.payoutKey) : undefined;
  if (!page) return <p class="cons__empty" aria-busy="true" />;
  const client = actions.partnerClient();
  /** Something said, one request after the other; what the account shows then is read again once. */
  const refusedOf = async (calls: Array<() => Promise<Result<PartnerBankPage>> | undefined>): Promise<SbgError | null> => {
    setBusy(true);
    setError(null);
    let refused: SbgError | null = null;
    for (const call of calls) {
      const r = await call();
      if (r?.error) {
        refused = r.error;
        break;
      }
    }
    await actions.refresh();
    setBusy(false);
    setError(refused);
    return refused;
  };
  const say = async (calls: Parameters<typeof refusedOf>[0]): Promise<boolean> => !(await refusedOf(calls));
  /** Signed, and sent. Refused for what stands on the sheet under it (a number typed wrong), that sheet is the one to read it on. */
  const agreed = async (form: GiveAccount, by: SignedBy) => {
    const refused = await refusedOf([() => client?.giveAccount(accountBody(form, by))]);
    if (!refused) setOpen({ kind: 'sent' });
    else if (['bankName', 'holder', 'number', 'letter'].includes(String(refused.params?.field))) setOpen({ kind: 'give' });
  };
  const start = (o: Open | null) => {
    setError(null);
    setOpen(o);
  };
  const acts: BankActs = {
    onGive: () => start({ kind: 'give' }),
    onHow: () => start({ kind: 'how' }),
    onFile: (file) => start({ kind: 'file', file }),
    onExplain: (l) => start({ kind: 'line', l }),
    onYes: (groups) => void say(groups.map((g) => () => client?.explainLines(g))),
  };
  return (
    <>
      <BankBody page={page} payAt={payAt} live={state.live} busy={busy} error={open ? null : error} acts={acts} contact={state.partner} carrier={carrier} onBack={() => actions.go('money')} t={t} />
      <GiveAccountSheet open={open?.kind === 'give'} account={page.account} payAt={payAt} busy={busy} error={error} onClose={() => start(null)} onNext={(agree) => start({ kind: 'give', agree })} />
      <AgreeSheet
        form={open?.kind === 'give' ? (open.agree ?? null) : null}
        company={state.partner?.name ?? ''}
        country={countryOfNumber(state.phone ?? '') ?? state.partner?.country}
        busy={busy}
        error={error}
        onClose={() => setOpen({ kind: 'give' })}
        onAgree={(by) => open?.kind === 'give' && open.agree && void agreed(open.agree, by)}
      />
      <SentSheet open={open?.kind === 'sent'} account={page.account} onClose={() => start(null)} />
      <FileSheet file={open?.kind === 'file' ? open.file : null} client={client} currency={page.bank?.currency ?? page.account.currency} onClose={() => start(null)} onKept={actions.refresh} />
      <ExplainSheet line={open?.kind === 'line' ? open.l : null} currency={page.bank?.currency ?? page.account.currency} busy={busy} error={error} onClose={() => start(null)} onSay={(l, as, note) => void say([() => client?.explainLines({ lineIds: [l.lineId], as, ...(note ? { note } : {}) })]).then((ok) => ok && setOpen(null))} />
      <HowToGetIt open={open?.kind === 'how'} onClose={() => start(null)} />
    </>
  );
}
