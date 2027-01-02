import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { CopyButton } from '../../../shared/CopyButton';
import { useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { payToSaid } from '../../../shared/payTo';
import { Button, CodeCard, Icon, QrBlock, Sheet, type IconName } from '../../../shared/ui';
import { Choice } from '../../../shared/ui/Choice';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { REMIND_MIN, STAFF_MIN, UNWANTED_WHY, canSayNo, isOver, maySeePay, paidForNothing, shopTold, unreachable, type BuyerLimit, type Order, type OrderDoors, type OrderShop, type OrderState, type UnwantedWhy } from '../order';
import { townPrice } from '../townPrice';
import { PayCodeGuide } from './PayCodeGuide';
import { Said, ShopCard, WriteToUs, dayOf, momentOf, timeOf } from './OrderParts';

/*
 * 2026-12-30 — THE PAGE OF AN ORDER LINK AFTER THE ORDER: one title that says where it stands, and under it only what is to be done now. At
 * the counter that is a list of steps: go there, say the digits, look, pay the seller, take the parcel. What is done carries a tick and the
 * word for it. The page asks the server again by itself (OrderScreen.tsx), so nobody has to find out that something changed.
 */

const TITLE: Record<OrderState, MessageKey> = {
  placed: 'order.at.placed',
  on_way: 'order.at.on_way',
  at_shop: 'order.at.at_shop',
  said_paid: 'order.at.said_paid',
  not_seen: 'order.at.not_seen',
  paid: 'order.at.paid',
  done: 'order.at.done',
  unwanted: 'order.at.unwanted',
  back: 'order.at.back',
  back_done: 'order.at.back_done',
  cancelled: 'order.at.cancelled',
  lost: 'order.at.lost',
};
const SIGN: Record<OrderState, IconName> = {
  placed: 'check',
  on_way: 'truck',
  at_shop: 'home',
  said_paid: 'clock',
  not_seen: 'warning',
  paid: 'check',
  done: 'check',
  unwanted: 'close',
  back: 'repeat',
  back_done: 'repeat',
  cancelled: 'close',
  lost: 'warning',
};

/** What the title means, in a sentence or two each. */
function linesOf(o: Order, t: Translate): string[] {
  const seller = o.seller;
  switch (o.state) {
    case 'placed':
      return [t('order.at.placedNote', { seller }), ...(o.handInBy ? [t('order.at.placedBy', { date: dayOf(o.handInBy) })] : [])];
    case 'on_way':
      return [...(o.expectedAt ? [t('order.at.on_wayBy', { date: dayOf(o.expectedAt) })] : []), t('order.at.on_wayNote', { seller })];
    case 'at_shop':
      return o.keptUntil ? [t(Date.parse(o.keptUntil) < Date.now() ? 'order.at.keptOver' : 'order.at.keptUntil', { date: dayOf(o.keptUntil) })] : [];
    case 'said_paid':
      return [t('order.at.said_paidNoteMany', { seller, remind: REMIND_MIN, staff: STAFF_MIN }), t('order.at.said_paidStay')];
    case 'not_seen':
      return [t('order.at.not_seenNote'), t('order.at.not_seenStaffMany', { staff: STAFF_MIN })];
    case 'paid':
      return [t('order.at.paidNote')];
    case 'cancelled':
      return [t(`order.at.cancelled.${o.cancelledBy ?? 'seller'}`, { seller })];
    case 'done':
      return [t('order.at.doneNote')];
    case 'unwanted':
      return [t('order.at.unwantedNote', { seller })];
    case 'back':
      return [t('order.at.backNote')];
    case 'back_done':
      return [t('order.at.back_doneNote')];
    case 'lost':
      return [t('order.at.lostNote')];
  }
}

/**
 * 2026-12-31 — THEY DID NOT COME, AND WHAT THAT DOES (the owner: "build the buyer limit"): said on the order itself while they can still come for
 * it, and once their number is held back until when, with the way to one of us. Nothing of it is a surprise at the next order.
 */
function NotCome({ o, limit }: { o: Order; limit: BuyerLimit }) {
  const t = useT();
  const { missed, days } = limit;
  if (o.pausedUntil)
    return (
      <Said icon="warning" title={t('order.limit.paused', { date: dayOf(o.pausedUntil) })}>
        <p>{t('order.limit.pausedNote', { missed })}</p>
        <WriteToUs topic="parcel" />
      </Said>
    );
  if (!o.missed) return null;
  return (
    <Said icon="warning" title={t('order.limit.missed')}>
      <p>{t('order.limit.missedNote', { missed, days })}</p>
      {o.state === 'at_shop' ? <p>{t('order.limit.still')}</p> : null}
    </Said>
  );
}

/** One step at the counter: its number, or a tick and the word where it is done. */
function Step({ n, done, title, children }: { n: number; done?: boolean; title: string; children?: ComponentChildren }) {
  const t = useT();
  return (
    <li class={`ord__step${done ? ' ord__step--done' : ''}`}>
      <span class="ord__n" aria-hidden="true">
        {done ? <Icon name="check" size={22} /> : n}
      </span>
      <div class="ord__stepb">
        <h3 class="ord__steph">
          {title}
          {done ? <span class="ord__done">{t('order.step.done')}</span> : null}
        </h3>
        {children}
      </div>
    </li>
  );
}

/** Whom to pay: the number, the code, and the name their payment app must show — or what to do where there is none. */
function PayWay({ o, sum }: { o: Order; sum: string }) {
  const t = useT();
  const seller = o.seller;
  const [guide, setGuide] = useState(false);
  const { payTo, code, pausedUntil } = o.pay ?? {};
  const to = payTo ? payToSaid(payTo) : null;
  // The name in the code, or the one the seller put beside their IBAN: a bank asks for it, and says when it is another.
  const payee = o.pay?.payee ?? to?.name;
  if (!payTo && !code) return <p class="land__p">{pausedUntil ? t('order.pay.wait', { seller, time: timeOf(pausedUntil) }) : t('order.pay.none', { seller })}</p>;
  return (
    <div class="ord__pay">
      {to ? (
        <div>
          <p class="land__p">{t('order.pay.to')}</p>
          <p class="ord__payto">
            <bdi dir="ltr">{to.shown}</bdi>
          </p>
          {/* The number alone, without its spaces: a payment app refuses anything else. */}
          <CopyButton text={to.copy} label={t('order.pay.copy')} copied={t('order.pay.copied')} />
        </div>
      ) : null}
      {code ? (
        <div>
          <p class="land__p">{t(payTo ? 'order.pay.scan' : 'order.pay.scanOnly')}</p>
          <QrBlock value={code} size={264} ecc="M" label={t('order.pay.codeLabel', { seller })} />
          <Button variant="link" icon="info" full={false} onClick={() => setGuide(true)}>
            {t('order.pay.how')}
          </Button>
          {guide ? <PayCodeGuide code={code} seller={seller} name={payee ?? seller} sum={sum} onClose={() => setGuide(false)} /> : null}
        </div>
      ) : null}
      {payee ? (
        <div class="ord__payee">
          <p>
            {t('order.pay.payee')} <b><bdi>{payee}</bdi></b>
          </p>
          <p>{t('order.pay.payeeNot', { seller })}</p>
        </div>
      ) : (
        <p class="ord__payee">{t('order.pay.payeeAsk', { seller })}</p>
      )}
    </div>
  );
}

function ReferenceBox({ seller, value, onInput }: { seller: string; value: string; onInput: (v: string) => void }) {
  const t = useT();
  return (
    <div class="field">
      <label class="field__label" for="ord-ref">
        {t('order.paid.reference')}
      </label>
      <input id="ord-ref" class="input" maxLength={60} autocomplete="off" autocapitalize="characters" spellcheck={false} value={value} onInput={(e) => onInput(e.currentTarget.value)} aria-describedby="ord-ref-hint" />
      <p class="land__fine" id="ord-ref-hint">
        {t('order.paid.referenceHint', { seller })}
      </p>
    </div>
  );
}

export function OrderMine({
  doors,
  code,
  session,
  o,
  limit,
  photo,
  stale,
  had,
  kept,
  onTake,
  onOut,
  onRead,
  onNew,
}: {
  doors: OrderDoors;
  code: string;
  session: string;
  o: Order;
  /** What not coming does; absent where the country asks nothing of the kind. */
  limit?: BuyerLimit;
  photo?: string;
  /** The server cannot be reached: how it stood at this moment. */
  stale?: string;
  /** They had ordered here already, and this is that order. */
  had: boolean;
  /** The shop, as it was chosen on this phone. */
  kept?: OrderShop;
  onTake: (o: Order) => void;
  /** The number is asked again; true where the refusal was that. */
  onOut: (e: SbgError) => boolean;
  /** Something else changed meanwhile: read again. */
  onRead: () => void;
  onNew?: () => void;
}) {
  const t = useT();
  const seller = o.seller;
  const sum = townPrice(o.total, o.currency);
  const [shop, setShop] = useState<OrderShop | null>(kept?.did === o.shopDid ? kept : null);
  const [looked, setLooked] = useState(false);
  const [reference, setReference] = useState('');
  const [adding, setAdding] = useState(false);
  const [no, setNo] = useState(false);
  const [why, setWhy] = useState<UnwantedWhy | ''>('');
  const [busy, setBusy] = useState<'paid' | 'no' | 'digits' | null>(null);
  /** Which of them was refused: said where it was pressed. */
  const [failed, setFailed] = useState<'paid' | 'no' | 'digits' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);

  // The shop is among those of the link, with its hours. Where that does not load, or no longer has it: as it was chosen here, or as the order says it.
  useEffect(() => {
    let live = true;
    void doors.shops(code).then((r) => {
      if (!live || !Array.isArray(r.data)) return;
      const found = r.data.find((s) => s.did === o.shopDid);
      if (found) setShop(found);
    });
    return () => {
      live = false;
    };
  }, [code, o.shopDid]);

  // Somewhere new in its journey: from the top, where the title says so. Read out as it changes.
  const was = useRef<OrderState | null>(null);
  useEffect(() => {
    if (was.current && was.current !== o.state) {
      window.scrollTo(0, 0);
      setError(null);
      setAdding(false);
      setNo(false);
    }
    was.current = o.state;
    title.current?.focus({ preventScroll: true });
  }, [o.state]);

  const act = async (what: 'paid' | 'no' | 'digits', ask: () => ReturnType<OrderDoors['paid']>) => {
    if (busy) return;
    setBusy(what);
    setError(null);
    const r = await ask();
    setBusy(null);
    if (r.data) {
      setNo(false);
      setAdding(false);
      setReference('');
      return onTake(r.data);
    }
    if (onOut(r.error)) return;
    setError(refusalSentence(r.error));
    setFailed(what);
    // Refused because it stands somewhere else by now: the page shows where.
    if (!unreachable(r.error)) onRead();
  };
  const paid = () => void act('paid', () => doors.paid(code, session, reference.trim() || undefined));
  const may = canSayNo(o);
  const unwanted = () => void act('no', () => doors.unwanted(code, session, may === 'leave' ? why || undefined : undefined));

  const steps = o.state === 'at_shop' || o.state === 'said_paid' || o.state === 'not_seen';
  const payOpen = maySeePay(o, looked);
  const said = o.state === 'said_paid';
  const over = isOver(o.state) || o.state === 'back' || o.state === 'unwanted';
  const close = () => {
    setNo(false);
    setError(null);
  };
  const digits = o.code ? <CodeCard label={t('order.step.digitsLabel')} code={o.code} sayLabel={t('order.step.digitsHear')} /> : null;
  // 2027-01-02 — closed by too many wrong ones: new ones here, where they read “Write to us” and waited for one of us at a counter.
  const closed = o.codeClosed ? (
    <>
      <p class="land__p">{t('order.step.locked')}</p>
      <Button chevron={false} busy={busy === 'digits'} onClick={() => void act('digits', () => doors.newDigits(code, session))}>
        {t('order.step.newDigits')}
      </Button>
      {error && failed === 'digits' ? <Said icon="warning" title={error} alert /> : null}
    </>
  ) : null;
  const at = shop ?? shopTold(o);
  const shopSaid = at ? <ShopCard shop={at} route /> : <p class="land__p">{t('order.facts.shopAway', { seller })}</p>;
  const wentWrong = error && failed !== 'digits' ? <Said icon="warning" title={error} alert /> : null;
  let n = 0;

  return (
    <>
      <header class="pg__head">
        <h1 class="land__title ord__at" ref={title} tabIndex={-1}>
          <Icon name={SIGN[o.state]} size={34} />
          <span>{t(TITLE[o.state], { seller })}</span>
        </h1>
        <div class="ord__lines" role="status">
          {linesOf(o, t).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </header>
      {stale ? <Said icon="offline" title={t('order.stale', { time: momentOf(stale) })} /> : null}
      {had ? <Said icon="info" title={t('order.again.had')} /> : null}
      {limit ? <NotCome o={o} limit={limit} /> : null}
      {o.staffNo ? (
        <Said icon="warning" title={t('order.staffNo')}>
          <p>{t('order.staffNoWhy', { reason: o.staffNo })}</p>
          <p>{t('order.staffNoNote')}</p>
          <WriteToUs topic="money" />
        </Said>
      ) : null}
      {o.staffYes ? (
        <Said icon="check" title={t('order.staffYes')}>
          <p>{t('order.staffNoWhy', { reason: o.staffYes })}</p>
        </Said>
      ) : null}
      {paidForNothing(o) ? (
        <Said icon="wallet" title={t('order.paidBack')}>
          <p>{t('order.paidBackNote', { seller })}</p>
          <WriteToUs topic="money" />
        </Said>
      ) : null}

      {steps ? (
        <section aria-label={t('order.step.title')}>
          <ol class="ord__steps">
            <Step n={++n} done={Boolean(o.shownAt)} title={t('order.step.go')}>
              {o.shownAt ? null : shopSaid}
              {limit && o.lookFirst && o.state === 'at_shop' && !o.shownAt && !o.missed && !o.pausedUntil ? <p class="land__p">{t('order.limit.come', { missed: limit.missed, days: limit.days })}</p> : null}
            </Step>
            <Step n={++n} done={Boolean(o.shownAt)} title={t('order.step.digits')}>
              {digits ?? closed}
              {digits && !o.shownAt ? <p class="land__fine">{t('order.step.digitsNote')}</p> : null}
              {digits || closed ? null : <WriteToUs topic="parcel" />}
            </Step>
            {o.lookFirst ? (
              <Step n={++n} done={o.state !== 'at_shop'} title={t('order.step.look')}>
                {o.state !== 'at_shop' ? null : <p class="land__p">{t('order.step.lookNote')}</p>}
                {payOpen ? null : (
                  <Button variant="link" icon="eye" full={false} onClick={() => setLooked(true)}>
                    {t('order.step.payShow')}
                  </Button>
                )}
              </Step>
            ) : null}
            <Step n={++n} done={said} title={t('order.step.pay', { seller, sum })}>
              {said ? (
                <>
                  {o.saidPaidAt ? <p class="land__p">{t('order.paid.saidAt', { time: momentOf(o.saidPaidAt) })}</p> : null}
                  {o.reference ? (
                    <p class="land__p">{t('order.paid.number', { reference: o.reference })}</p>
                  ) : adding ? (
                    <form
                      class="ord__form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (reference.trim()) paid();
                      }}
                    >
                      <ReferenceBox seller={seller} value={reference} onInput={setReference} />
                      <Button type="submit" chevron={false} busy={busy === 'paid'} disabled={!reference.trim()}>
                        {t('order.paid.send', { seller })}
                      </Button>
                    </form>
                  ) : (
                    <Button variant="link" icon="edit" full={false} onClick={() => setAdding(true)}>
                      {t('order.paid.add')}
                    </Button>
                  )}
                </>
              ) : payOpen ? (
                <>
                  <PayWay o={o} sum={sum} />
                  <form
                    class="ord__form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      paid();
                    }}
                  >
                    <ReferenceBox seller={seller} value={reference} onInput={setReference} />
                    {no ? null : wentWrong}
                    <Button type="submit" chevron={false} busy={busy === 'paid'}>
                      {t('order.paid.say', { sum })}
                    </Button>
                  </form>
                </>
              ) : (
                <p class="land__p">{t('order.step.payAfter')}</p>
              )}
              {said ? wentWrong : null}
            </Step>
            <Step n={++n} title={t('order.step.take')}>
              <p class="land__p">{t('order.step.takeNote', { seller })}</p>
            </Step>
          </ol>
          {o.saidPaidAt && !may ? <p class="land__p">{t('order.paid.wantBack', { seller })}</p> : null}
        </section>
      ) : null}
      {o.state === 'paid' && (digits || closed) ? <section aria-label={t('order.step.digits')}>{digits ?? closed}</section> : null}

      {may ? (
        <Button
          variant="link"
          icon="close"
          full={false}
          onClick={() => {
            setError(null);
            setNo(true);
          }}
        >
          {t('order.no')}
        </Button>
      ) : null}
      <Sheet open={no && Boolean(may)} onClose={close} title={t(may === 'cancel' ? 'order.no.cancelTitle' : 'order.no')}>
        <div class="fieldform">
          {may === 'leave' ? <Choice id="ord-why" label={t('order.no.why')} as="chips" value={why} onChange={(v) => setWhy(v as UnwantedWhy)} options={UNWANTED_WHY.map((w) => ({ value: w, label: t(`order.no.${w}`) }))} /> : null}
          <p class="t-body">{t(may === 'cancel' ? 'order.no.cancelNote' : 'order.no.leaveNote', { seller })}</p>
          {limit && may === 'leave' && !o.shownAt && !o.missed ? (
            <p class="t-body ord__warn">
              <Icon name="warning" size={20} /> <span>{t('order.limit.leave', { missed: limit.missed, days: limit.days })}</span>
            </p>
          ) : null}
          {error ? (
            <p class="t-body ord__warn" role="alert">
              <Icon name="warning" size={20} /> <span>{error}</span>
            </p>
          ) : null}
          <Button chevron={false} busy={busy === 'no'} disabled={may === 'leave' && !why} onClick={unwanted}>
            {t(may === 'cancel' ? 'order.no.cancel' : 'order.no.leave')}
          </Button>
          <Button variant="outline" onClick={close}>
            {t('order.no.keep')}
          </Button>
        </div>
      </Sheet>
      {onNew && isOver(o.state) && !paidForNothing(o) ? (
        <Button chevron={false} icon="repeat" onClick={onNew}>
          {t('order.new')}
        </Button>
      ) : null}
      {o.state === 'lost' && !paidForNothing(o) ? <WriteToUs topic="parcel" /> : null}

      <section class="land__sec">
        <h2 class="land__h2">{t('order.facts')}</h2>
        {photo ? <img class="ord__photo ord__photo--small" src={photo} alt={t('order.photoOf', { what: o.what })} /> : null}
        <div class="kv">
          <span>{t('order.facts.what')}</span>
          <b><bdi>{o.what}</bdi></b>
        </div>
        <div class="kv">
          <span>{t('order.facts.from')}</span>
          <b><bdi>{seller}</bdi></b>
        </div>
        {o.name ? (
          <div class="kv">
            <span>{t('order.facts.name')}</span>
            <b><bdi>{o.name}</bdi></b>
          </div>
        ) : null}
        {over && o.state !== 'done' ? null : (
          <div class="kv">
            <span>{t(o.state === 'done' || o.state === 'paid' ? 'order.facts.paid' : 'order.facts.total')}</span>
            <b>{sum}</b>
          </div>
        )}
        <div class="kv">
          <span>{t('order.facts.parcel')}</span>
          <b class="ord__mono" dir="ltr">
            {o.parcelId}
          </b>
        </div>
      </section>
      {/* At the counter the shop stands in the first step; what is over needs no way there. */}
      {(steps && !o.shownAt) || over ? null : (
        <section class="land__sec">
          <h2 class="land__h2">{t('order.facts.shop')}</h2>
          {shopSaid}
        </section>
      )}
    </>
  );
}
