import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { Icon, Sheet } from '../../../shared/ui';
import { ctag, type CtagTone } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { PayoutKey } from '../api';
import type { PartnerActions, PartnerState } from '../usePartnerApp';
import { when } from './HomeScreen';

/**
 * 2027-01-01 — THE KEY THAT PAYS THE PARTNER'S SHOPS AND DRIVERS, put in by the partner itself. It was typed in by our staff, so it came to
 * them by email or chat, and whoever has it can pay out of the account. Here it goes from the provider's page into the app, and is never
 * shown again; one of our staff looks at which account it opens and switches it on. The partner can take it away at any time, at once.
 */
const PROVIDER: Record<NonNullable<PayoutKey['provider']>, string> = { 'stand-in': 'SeeBuyGet', telebirr: 'telebirr', 'mpesa-et': 'M-Pesa', chapa: 'Chapa', revolut: 'Revolut Business', mollie: 'Mollie' };
export const providerOf = (k: PayoutKey): string => PROVIDER[k.provider ?? 'revolut'];

const STATE: Record<NonNullable<PayoutKey['state']>, { tag: MessageKey; tone: CtagTone; said: MessageKey }> = {
  none: { tag: 'partner.app.key.tag.none', tone: 'warn', said: 'partner.app.key.none' },
  test: { tag: 'partner.app.money.test', tone: 'warn', said: 'partner.app.key.test' },
  waits: { tag: 'partner.app.key.tag.waits', tone: 'info', said: 'partner.app.key.waits' },
  live: { tag: 'partner.app.key.tag.live', tone: 'ok', said: 'partner.app.key.live' },
};

/** Whether its people still have to put a key in: nobody it owes can be paid real money before. */
export const wantsKey = (k: PayoutKey | null): boolean => Boolean(k?.asked && (k.state === 'none' || k.state === 'test'));

/** The key is a long row of signs with no spaces: what is asked of it before anybody else is. */
export const wholeKey = (typed: string): boolean => /^\S{16,400}$/.test(typed.trim());

/** Where Revolut's own customers make a key: its page for developers, not the app they bank with. */
const KEYS_PAGE = 'https://developer.revolut.com/console';

/** Our public key, to paste where the provider asks for one: read here, and copied in one tap. It is no secret. */
function PublicKey({ pem }: { pem: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard?.writeText(pem);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* no clipboard here: the key stays on the screen to copy by hand */
    }
  };
  return (
    <div class="pa-pem">
      <code class="pa-pem__k" dir="ltr">
        {pem}
      </code>
      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void copy()}>
        <Icon name={copied ? 'check' : 'copy'} size={14} /> {t(copied ? 'partner.sell.pay.copied' : 'partner.app.key.copy')}
      </button>
    </div>
  );
}

/**
 * Where the key is made, and where it goes: pasted once, and never shown again. 2027-01-01 — three steps, each with what to press, one act
 * a line (the owner: "put steps 1/3 but also the sub steps"); as Revolut's own page names them. Whoever has the key already goes to the last.
 */
export function GiveKeySheet({ open, view, busy, error, onClose, onSend }: { open: boolean; view: PayoutKey; busy: boolean; error: SbgError | null; onClose: () => void; onSend: (key: string) => void }) {
  const t = useT();
  const [key, setKey] = useState('');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  useEffect(() => {
    setKey('');
    setStep(1);
  }, [open]);
  const provider = providerOf(view);
  const acts: Record<1 | 2 | 3, ComponentChildren[]> = {
    1: [
      t('partner.app.key.how.1.computer'),
      <>
        {t('partner.app.key.how.1.page')}{' '}
        <a href={KEYS_PAGE} target="_blank" rel="noopener noreferrer" dir="ltr">
          {KEYS_PAGE.replace('https://', '')}
        </a>
      </>,
      t('partner.app.key.how.1.signIn', { provider }),
      t('partner.app.key.how.1.production'),
      t('partner.app.key.how.1.new'),
    ],
    2: [
      t('partner.app.key.how.2.use'),
      <>
        {t('partner.app.key.how.2.rights')}
        <ul class="pa-list pa-list--in">
          {(['accounts', 'transactions', 'counterparties', 'transfers'] as const).map((r) => (
            <li key={r}>{t(`partner.app.key.how.2.${r}`)}</li>
          ))}
        </ul>
      </>,
      t('partner.app.key.how.2.continue'),
      view.publicKey ? (
        <>
          {t('partner.app.key.how.2.public')}
          <PublicKey pem={view.publicKey} />
        </>
      ) : null,
      t('partner.app.key.how.2.name'),
      t('partner.app.key.how.2.empty'),
      t('partner.app.key.how.2.create'),
    ],
    3: [t('partner.app.key.how.3.copy', { provider }), t('partner.app.key.how.3.paste')],
  };
  const how = (
    <>
      <h3 class="pa-step">
        <span class="pa-step__n">{`${step}/3`}</span> {t(`partner.app.key.how.${step}`)}
      </h3>
      <ul class="pa-list pa-list--acts">
        {acts[step].map((a, i) => (a ? <li key={i}>{a}</li> : null))}
      </ul>
    </>
  );
  if (step < 3)
    return (
      <Sheet open={open} onClose={onClose} title={t('partner.app.key.give')}>
        {how}
        <div class="pa-acts">
          <button type="button" class="cbtn cbtn--primary" onClick={() => setStep(step === 1 ? 2 : 3)}>
            {t('common.next')}
          </button>
          {step === 1 ? (
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setStep(3)}>
              {t('partner.app.key.haveIt')}
            </button>
          ) : (
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setStep(1)}>
              {t('common.back')}
            </button>
          )}
        </div>
      </Sheet>
    );
  return (
    <Sheet open={open} onClose={onClose} title={t('partner.app.key.give')}>
      {how}
      <div class="pa-hold">
        <Icon name="warning" size={20} />
        <p>{t('partner.app.key.never')}</p>
      </div>
      <label class="cfield" for="payout-key">
        <span class="cfield__label">{t('partner.app.key.label', { provider })}</span>
        <input id="payout-key" class="cinput" type="password" autoComplete="off" spellcheck={false} dir="ltr" value={key} onInput={(e) => setKey(e.currentTarget.value)} />
      </label>
      <p class="chint">{t(view.state === 'live' ? 'partner.app.key.next' : 'partner.app.key.after')}</p>
      {error ? (
        <p class="cerr" role="alert">
          {refusalSentence(error)}
        </p>
      ) : null}
      <div class="pa-acts">
        <button type="button" class="cbtn cbtn--primary" disabled={busy || !wholeKey(key)} onClick={() => onSend(key.trim())}>
          {t('partner.app.key.keep')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setStep(2)}>
          {t('common.back')}
        </button>
      </div>
    </Sheet>
  );
}

/** Taken away: what stops with it, before it is done. Of two keys, the newer one alone can go while the other pays on. */
export function TakeKeySheet({ open, view, busy, error, onClose, onTake }: { open: boolean; view: PayoutKey; busy: boolean; error: SbgError | null; onClose: () => void; onTake: (onlyNext: boolean) => void }) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} title={t('partner.app.key.take')}>
      <p>{t(view.state === 'live' ? 'partner.app.key.take.live' : 'partner.app.key.take.idle')}</p>
      <p class="chint">{t('partner.app.key.take.told', { provider: providerOf(view) })}</p>
      {error ? (
        <p class="cerr" role="alert">
          {refusalSentence(error)}
        </p>
      ) : null}
      <div class="pa-acts">
        {view.nextEnds ? (
          <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => onTake(true)}>
            {t('partner.app.key.take.next', { ends: view.nextEnds })}
          </button>
        ) : null}
        <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => onTake(false)}>
          {t(view.nextEnds ? 'partner.app.key.take.both' : 'partner.app.key.take')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={onClose}>
          {t('common.cancel')}
        </button>
      </div>
    </Sheet>
  );
}

/** Where the key stands, and what can be done — pure, for the test. */
export function PayoutKeyBody({ view, onGive, onTake, t }: { view: PayoutKey | null; onGive?: () => void; onTake?: () => void; t: Translate }) {
  if (!view?.asked) return null;
  const state = STATE[view.state ?? 'none'];
  const has = view.state !== undefined && view.state !== 'none';
  return (
    <section class="cons__panel" data-payout-key={view.state}>
      <p class="cfield__label">
        {t('partner.app.key.title')} <span class={ctag(state.tone)}>{t(state.tag)}</span>
      </p>
      <p class="chint">{t('partner.app.key.lede', { provider: providerOf(view) })}</p>
      <p>{t(state.said, { ends: view.ends ?? '' })}</p>
      {has ? (
        <p class="chint">
          {view.byStaff ? t('partner.app.key.byStaff', { at: view.at ? when(view.at) : '' }) : t('partner.app.key.by', { name: view.by ?? '', at: view.at ? when(view.at) : '' })}
          {view.opensEnds ? ` ${t('partner.app.key.opens', { ends: view.opensEnds })}` : ''}
        </p>
      ) : null}
      {view.nextEnds ? <p>{t('partner.app.key.nextWaits', { ends: view.nextEnds })}</p> : null}
      <div class="pa-acts">
        {onGive ? (
          <button type="button" class={`cbtn ${wantsKey(view) ? 'cbtn--primary' : 'cbtn--ghost'} cbtn--sm`} onClick={onGive}>
            {t(wantsKey(view) ? 'partner.app.key.give' : 'partner.app.key.giveOther')}
          </button>
        ) : null}
        {onTake && has ? (
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onTake}>
            {t('partner.app.key.take')}
          </button>
        ) : null}
      </div>
    </section>
  );
}

export function PayoutKeySection({ state, actions }: { state: PartnerState; actions: PartnerActions }) {
  const t = useT();
  const [open, setOpen] = useState<'give' | 'take' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const view = state.payoutKey;
  const client = actions.partnerClient();
  if (!view?.asked) return null;
  const close = () => {
    setOpen(null);
    setError(null);
  };
  const act = async (call: ReturnType<NonNullable<typeof client>['payoutKey']> | undefined) => {
    if (!call) return;
    setBusy(true);
    setError(null);
    const r = await call;
    setBusy(false);
    if (r.error) return setError(r.error);
    close();
    await actions.refresh();
  };
  return (
    <>
      <PayoutKeyBody view={view} onGive={() => setOpen('give')} onTake={() => setOpen('take')} t={t} />
      <GiveKeySheet open={open === 'give'} view={view} busy={busy} error={error} onClose={close} onSend={(key) => void act(client?.putPayoutKey(key))} />
      <TakeKeySheet open={open === 'take'} view={view} busy={busy} error={error} onClose={close} onTake={(onlyNext) => void act(client?.takePayoutKey(onlyNext))} />
    </>
  );
}

/** A key is wanted, said on Home with the way there; nothing where none is asked or one is in. */
export function PayoutKeyNote({ view, onGo, t }: { view: PayoutKey | null; onGo: () => void; t: Translate }) {
  if (!wantsKey(view)) return null;
  return (
    <section class="cons__panel pa-contact" data-key-waits>
      <Icon name="wallet" size={24} />
      <div>
        <p class="pa-contact__name">{t('partner.app.key.wanted')}</p>
        <p class="chint">{t('partner.app.key.wanted.body')}</p>
        <p class="pa-acts">
          <button type="button" class="cbtn cbtn--primary" onClick={onGo}>
            {t('partner.app.key.wanted.go')}
          </button>
        </p>
      </div>
    </section>
  );
}
