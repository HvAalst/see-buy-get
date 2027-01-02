import { useEffect, useRef, useState } from 'preact/hooks';
import { narrow, type SbgClient } from '../lib/sbg';
import { createMediaApi } from '../lib/sbg/personas/media';
import { receiptsApi, type OwnReceipt, type ReceiptPayer } from '../lib/sbg/personas/receipts';
import { useConnectivity } from './connectivity';
import { sitePage } from './frontDoor';
import { contactHash } from './guide/ask';
import { formatDate, useT, type MessageKey, type Translate } from './i18n';
import { downscaleImage } from './media';
import { cash } from './money';
import { AuthImage, Button, Icon, NeedsSignalNote, Note, PhotoField, refusalSentence, Sheet } from './ui';
import { uploadFailureSentence } from './ui/ErrorNote';
import type { Uploaded } from './upload';

/**
 * 2027-01-01 — FIND MY PAYMENT (the owner: "build the receipt number in the Shop app"). They paid with a wrong reference or none, and their money
 * stands where it stood. The number on the receipt finds the payment without anybody of ours (the server: own-receipt.types.ts). Every answer has
 * a way on: it is in, one of us looks, we keep looking, or "Write to us" with the number in it already.
 *
 * 2027-01-02 — WITH A PICTURE OF IT, AND IN THE STORE APP (the owner: "Can the agent send a screenshot? … This would happen via WhatsApp but we want
 * to contain proof. then build the same for the Store app"). As payment desks do everywhere, the picture helps whoever of us looks and never stands
 * in for the money: anybody can make one. So it is asked only where somebody does look, and nothing is credited on it.
 */
const LEAST = 6;
/** A phone's whole screen, sharp enough to read a date and a number on it. */
const PICTURE_EDGE = 1600;

/** Where the money lands has its own name in each app. */
const PLACE: Record<ReceiptPayer['kind'], { lede: MessageKey; here: MessageKey; looks: MessageKey; notYet: MessageKey; write: MessageKey }> = {
  agent: { lede: 'myPayment.lede', here: 'myPayment.here', looks: 'myPayment.looks', notYet: 'myPayment.notYet.body', write: 'myPayment.writeWords' },
  vendor: { lede: 'myPayment.lede.balance', here: 'myPayment.here.balance', looks: 'myPayment.looks.balance', notYet: 'myPayment.notYet.body.balance', write: 'myPayment.writeWords.balance' },
};

interface Said {
  tone: 'ok' | 'info' | 'warn';
  title: string;
  detail: string;
}

/** What became of it, said in two lines. */
export function receiptSaid(r: OwnReceipt, kind: ReceiptPayer['kind'], t: Translate): Said {
  const at = PLACE[kind];
  const sum = cash(r.amount, r.currency);
  switch (r.state) {
    case 'here': {
      // What it put there is what they paid less the top-up fee, and both are said: they look at the figure beside it.
      const fee = r.fee ?? 0;
      const how = r.found || !r.since ? t('myPayment.here.found') : t('myPayment.here.since', { day: formatDate(r.since) });
      return { tone: 'ok', title: t(at.here, { amount: fee > 0 ? cash((r.amount ?? 0) - fee, r.currency) : sum }), detail: fee > 0 ? `${how} ${t('myPayment.here.fee', { amount: sum, fee: cash(fee, r.currency) })}` : how };
    }
    case 'looks':
      return { tone: 'info', title: t('myPayment.arrived', { amount: sum }), detail: t(at.looks) };
    case 'checking':
      return { tone: 'info', title: t('myPayment.arrived', { amount: sum }), detail: t('myPayment.checking') };
    case 'notYet':
      return { tone: 'info', title: t('myPayment.notYet'), detail: t(r.picture ? 'myPayment.notYet.shown' : at.notYet) };
    case 'notFound':
      return r.why === 'elsewhere'
        ? { tone: 'warn', title: t('myPayment.elsewhere'), detail: t('myPayment.elsewhere.body') }
        : { tone: 'warn', title: t('myPayment.notFound'), detail: t('myPayment.notFound.body') };
    case 'other':
      return { tone: 'warn', title: t('myPayment.other'), detail: t('myPayment.other.body') };
    case 'back':
      return { tone: 'warn', title: t('myPayment.back'), detail: t('myPayment.back.body') };
    default:
      return { tone: 'warn', title: t('myPayment.refused'), detail: t('myPayment.refused.body') };
  }
}

/** The same in one line, where they look for their money. */
const inOneLine = (r: OwnReceipt, kind: ReceiptPayer['kind'], t: Translate): string =>
  r.state === 'looks' ? t('myPayment.row.looks') : r.state === 'notYet' ? t(r.picture ? 'myPayment.row.shown' : 'myPayment.row.notYet') : r.state === 'notFound' ? t('myPayment.row.notFound') : receiptSaid(r, kind, t).title;

/** The numbers they typed whose payment is not in yet, each a tap from what became of it. */
export function ReceiptRows({ receipts, kind, onOpen }: { receipts: OwnReceipt[]; kind: ReceiptPayer['kind']; onOpen: () => void }) {
  const t = useT();
  return (
    <>
      {receipts.map((r) => (
        <button key={r.receipt} type="button" class="row" onClick={onOpen}>
          <span class="row__ic">
            <Icon name="search" size={24} />
          </span>
          <span class="row__body">
            <span class="row__t">{t('myPayment.row', { receipt: r.receipt })}</span>
            <span class="row__s">{inOneLine(r, kind, t)}</span>
          </span>
          <span class="row__end">
            <Icon name="chevronRight" size={22} />
          </span>
        </button>
      ))}
    </>
  );
}

/** Paid, and not here: the way to the number on the receipt, where they wait for their money. Not where a payment page says by itself that it was paid. */
export function PaidNotHere({ byPhone, onReceipt }: { byPhone: boolean; onReceipt?: () => void }) {
  const t = useT();
  if (!onReceipt || !byPhone) return null;
  return (
    <Button variant="link" icon="search" onClick={onReceipt}>
      {t('myPayment.link')}
    </Button>
  );
}

export interface ReceiptSheetProps {
  open: boolean;
  onClose: () => void;
  sbg: SbgClient | null;
  payer: ReceiptPayer | null;
  currency?: string;
  /** What they typed before, and is not in yet. */
  receipts: OwnReceipt[];
  onReceipts: (receipts: OwnReceipt[]) => void;
  /** It is in: what stands behind the sheet is read again. */
  onArrived: () => void;
  /** 2027-01-02 — a store without an address gives it here first, as where it asks to pay: the invoice for what it paid carries it. */
  address?: { label: string; hint: string; keep: (address: string) => Promise<boolean> };
}

export function ReceiptSheet({ open, onClose, sbg, payer, currency, receipts, onReceipts, onArrived, address }: ReceiptSheetProps) {
  const t = useT();
  const { online } = useConnectivity();
  const [typed, setTyped] = useState('');
  const [where, setWhere] = useState('');
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [answer, setAnswer] = useState<OwnReceipt | null>(null);
  useEffect(() => {
    if (!open) return;
    setTyped('');
    setRefusal(null);
    setAnswer(null);
  }, [open]);
  if (!sbg || !payer) return null;
  const { kind } = payer;
  // What stands there now, a picture added to it since it was typed with it.
  const found = answer ? (receipts.find((r) => r.receipt === answer.receipt) ?? answer) : null;
  const standing = receipts.filter((r) => r.receipt !== found?.receipt);
  const long = typed.replace(/[^A-Za-z0-9]/g, '').length >= LEAST;

  const find = async () => {
    setBusy(true);
    setRefusal(null);
    if (address && !(await address.keep(where.trim()))) return setBusy(false);
    const r = await receiptsApi(sbg, payer).say(typed.trim());
    setBusy(false);
    if (r.error) return setRefusal(refusalSentence(r.error));
    const now = narrow<OwnReceipt>(r.data);
    onReceipts([...(now.state === 'here' ? [] : [now]), ...receipts.filter((x) => x.receipt !== now.receipt)]);
    if (now.state === 'here') onArrived();
    setAnswer(now);
    setTyped('');
  };

  if (found?.state === 'here') {
    const said = receiptSaid(found, kind, t);
    return (
      <Sheet open={open} onClose={onClose} title={t('myPayment.title')}>
        <Note tone="ok" icon="check" title={said.title} detail={said.detail} />
        <Button chevron={false} onClick={onClose}>
          {t('common.done')}
        </Button>
      </Sheet>
    );
  }

  const one = (r: OwnReceipt, onGone?: () => void) => <Standing key={r.receipt} r={r} sbg={sbg} payer={payer} onReceipts={onReceipts} onGone={onGone} />;
  return (
    <Sheet open={open} onClose={onClose} title={t('myPayment.title')}>
      {found ? one(found, () => setAnswer(null)) : <p class="t-body">{t(PLACE[kind].lede)}</p>}
      {standing.map((r) => one(r))}
      {/* Where it stands, shown: a message as the service sends it, with the number marked by a frame and by words. */}
      {found ? null : (
        <div class="rcpt" aria-hidden="true">
          <p class="rcpt__msg">
            <bdi class="rcpt__no" dir="ltr">
              RKA1B2C3D4
            </bdi>{' '}
            {t('myPayment.sample', { amount: cash(2000, currency) })}
          </p>
          <p class="rcpt__this">
            <Icon name="arrowUp" size={16} />
            {t('myPayment.sampleThis')}
          </p>
        </div>
      )}
      {address ? (
        <div class="field">
          <label class="field__label" for="receipt-address">
            {address.label}
          </label>
          <input id="receipt-address" class="input" autocomplete="street-address" maxLength={200} value={where} onInput={(e) => setWhere(e.currentTarget.value)} />
          <p class="hint">{address.hint}</p>
        </div>
      ) : null}
      <div class="field">
        <label class="field__label" for="receipt-no">
          {t('myPayment.field')}
        </label>
        <input
          id="receipt-no"
          class="input"
          dir="ltr"
          autoComplete="off"
          autoCapitalize="characters"
          spellcheck={false}
          maxLength={40}
          value={typed}
          onInput={(e) => {
            setTyped(e.currentTarget.value);
            setRefusal(null);
          }}
        />
        <p class="hint">{t('myPayment.hint')}</p>
      </div>
      {refusal ? <Note tone="warn" icon="warning" title={refusal} /> : null}
      <NeedsSignalNote title={t('myPayment.signal')} detail={t('myPayment.signal.detail')} />
      <Button chevron={false} busy={busy} disabled={!long || !online || Boolean(address && !where.trim())} onClick={() => void find()}>
        {t('myPayment.title')}
      </Button>
      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}

interface OneProps {
  r: OwnReceipt;
  sbg: SbgClient;
  payer: ReceiptPayer;
  onReceipts: (receipts: OwnReceipt[]) => void;
  onGone?: () => void;
}

/** One number they typed, what became of it, and the way on from there. */
function Standing({ r, sbg, payer, onReceipts, onGone }: OneProps) {
  const t = useT();
  const [refusal, setRefusal] = useState<string | null>(null);
  const said = receiptSaid(r, payer.kind, t);
  const ours = r.state === 'looks' || r.state === 'checking';
  const forget = async () => {
    setRefusal(null);
    const gone = await receiptsApi(sbg, payer).forget(r.receipt);
    if (gone.error) return setRefusal(refusalSentence(gone.error));
    onGone?.();
    onReceipts(narrow<OwnReceipt[]>(gone.data) ?? []);
  };
  return (
    <div class="rcpt__one" data-receipt={r.state}>
      <p class="hint">{t('myPayment.row', { receipt: r.receipt })}</p>
      <Note tone={said.tone} icon={said.tone === 'warn' ? 'warning' : ours ? 'check' : 'clock'} title={said.title} detail={said.detail} />
      <Picture r={r} sbg={sbg} payer={payer} onReceipts={onReceipts} />
      {refusal ? <Note tone="warn" icon="warning" title={refusal} /> : null}
      {ours ? null : (
        <div class="linkcol">
          {r.state === 'notYet' ? null : (
            <a class="btn btn--link" href={`${sitePage('help/contact/')}?from=${payer.kind}${contactHash(t(PLACE[payer.kind].write, { receipt: r.receipt }))}`} target="_blank" rel="noopener">
              <Icon name="mail" size={20} />
              {t('myPayment.write')}
            </a>
          )}
          <Button variant="link" icon="trash" onClick={() => void forget()}>
            {t('myPayment.forget')}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Where one of us does look: it did not come, one of us looks first, or it went to another account. */
const SHOWS = new Set<OwnReceipt['state']>(['notYet', 'notFound', 'looks', 'other']);

/** The picture beside the number: chosen from the phone, where a screenshot is, or taken of the paper; large with a tap; and taken off again. */
function Picture({ r, sbg, payer, onReceipts }: Omit<OneProps, 'onGone'>) {
  const t = useT();
  const { online } = useConnectivity();
  const [large, setLarge] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const after = useRef<OwnReceipt[] | null>(null);
  const api = receiptsApi(sbg, payer);

  if (r.picture) {
    const off = async () => {
      setRefusal(null);
      const gone = await api.show(r.receipt);
      if (gone.error) return setRefusal(refusalSentence(gone.error));
      setLarge(false);
      onReceipts(narrow<OwnReceipt[]>(gone.data) ?? []);
    };
    const load = async (mediaId: string) => {
      const b = await createMediaApi(sbg).mediaBlob(mediaId);
      return { data: (b.data as unknown as Blob | null) ?? null, error: b.error };
    };
    return (
      <>
        <button type="button" class="rcpt__shot" aria-expanded={large} onClick={() => setLarge(!large)}>
          <AuthImage mediaId={r.picture} load={load} alt={t('myPayment.picture.alt', { receipt: r.receipt })} class={`rcpt__img${large ? ' rcpt__img--large' : ''}`} />
        </button>
        {refusal ? <Note tone="warn" icon="warning" title={refusal} /> : null}
        <div class="linkcol">
          <Button variant="link" icon="close" disabled={!online} onClick={() => void off()}>
            {t('myPayment.picture.off')}
          </Button>
        </div>
        {r.state === 'notFound' && r.why !== 'elsewhere' ? <p class="hint">{t('myPayment.picture.again')}</p> : null}
      </>
    );
  }
  // What went to another number never comes here: no picture changes that, and "Write to us" stands under it.
  if (!SHOWS.has(r.state) || r.why === 'elsewhere') return null;

  /** Sent, and put beside the number, in one: a picture that is with us and beside nothing helps nobody. */
  const upload = async (file: File): Promise<Uploaded> => {
    try {
      const { dataUrl, thumbDataUrl } = await downscaleImage(file, { maxEdge: PICTURE_EDGE });
      const sent = await createMediaApi(sbg).uploadMedia('payment_picture', dataUrl, thumbDataUrl);
      if (sent.error) return { failed: uploadFailureSentence(sent.error, 'photo') };
      const mediaId = narrow<{ mediaId: string }>(sent.data)?.mediaId;
      if (!mediaId) return { failed: t('upload.failed') };
      const beside = await api.show(r.receipt, mediaId);
      if (beside.error) return { failed: refusalSentence(beside.error) };
      after.current = narrow<OwnReceipt[]>(beside.data) ?? [];
      return mediaId;
    } catch (e) {
      return { failed: uploadFailureSentence(e, 'photo') };
    }
  };
  return (
    <div class="field">
      <PhotoField id={`receipt-picture-${r.receipt}`} value="" label={t('myPayment.picture.add')} upload={upload} earlier="first" disabled={!online} onCapture={() => after.current && onReceipts(after.current)} />
      <p class="hint">{t('myPayment.picture.hint')}</p>
      {r.state === 'notFound' ? <p class="hint">{t('myPayment.picture.again')}</p> : null}
    </div>
  );
}
