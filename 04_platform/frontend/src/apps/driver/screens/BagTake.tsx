import { useEffect, useState } from 'preact/hooks';
import { Button, Note, RefusalNote, Sheet } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { BagReceiptFields } from '../../../shared/BagSealFields';
import { EMPTY_BAG_RECEIPT, receiptBody, takeReady, type BagReceiptForm } from '../../../shared/bagSeal';
import type { SbgError } from '../../../lib/sbg';
import type { Claimable } from '../types';
import type { DriverActions, DriverState } from '../useDriverApp';

/*
 * ROUND 37 — A DRIVER TAKES A BAG ON ITS SEAL (the user: "A driver takes a bag on its seal"). The number is read off the
 * seal — never shown here — the bag photographed as taken, and said to be as it was closed. Loading it themselves, the
 * reading is part of the load; a bag a counter loaded onto them by their pass is read afterwards (BagTakeSheet), and
 * received nowhere until it has been.
 *
 * 2026-12-03 — the reading is judged by the server only (the owner: "build a to e as with your recommendations"): the
 * phone held a check of the number it could be tried against until it fit, so it no longer gets one. A wrong number is
 * counted there; the third in a row holds the bag for SeeBuyGet operations, and this sheet says how many are left.
 */

export interface BagTake {
  form: BagReceiptForm;
  setForm: (f: BagReceiptForm) => void;
  ready: boolean;
}

export function useBagTake(claim: Claimable | null): BagTake {
  const [form, setForm] = useState<BagReceiptForm>(EMPTY_BAG_RECEIPT);
  const ref = claim?.ref ?? '';
  useEffect(() => setForm(EMPTY_BAG_RECEIPT), [ref]);
  const ready = Boolean(claim?.bagSeal) && takeReady(form, claim?.bagSeal?.closedWith, null);
  return { form, setForm, ready };
}

/** How many wrong seal numbers so far, and at how many the bag is held — as the server counted them. */
function wrongSoFar(refused: SbgError | null | undefined): { wrong: number; holdsAt: number } | null {
  if (refused?.code !== 'SEAL_MISMATCH') return null;
  const wrong = Number(refused.params?.wrong);
  const holdsAt = Number(refused.params?.holdsAt);
  return Number.isFinite(wrong) && Number.isFinite(holdsAt) && wrong > 0 && holdsAt > 0 ? { wrong, holdsAt } : null;
}

/** The reading itself: the shared fields, worded for taking, and what the server said of the last try. */
export function BagTakeFields({ claim, take, actions, busy, onReport, refused }: { claim: Claimable; take: BagTake; actions: DriverActions; busy: boolean; onReport: (numberRead?: string) => void; refused?: SbgError | null }) {
  const t = useT();
  if (!claim.bagSeal) return <Note tone="warn" icon="warning" title={t('driver.bag.notClosed')} />;
  const tries = wrongSoFar(refused);
  return (
    <>
      <BagReceiptFields
        id={`take-${claim.ref}`}
        take
        closedWith={claim.bagSeal.closedWith}
        value={take.form}
        onChange={take.setForm}
        upload={(f) => actions.uploadPhoto('seal', f)}
        onReport={() => onReport()}
        disabled={busy}
      />
      {/* 2026-11-10 — where the phone is goes with the photo and the time, as at a load's pickup. */}
      <p class="hint">{t('driver.loads.positionKept')}</p>
      {refused?.code === 'SEAL_MISMATCH' ? (
        <>
          <Note tone="warn" icon="warning" title={t('common.bag.mismatchTitle')} detail={t('common.bag.mismatchBody')} />
          {tries ? <p class="hint">{t('common.bag.wrongSoFar', { wrong: tries.wrong, holdsAt: tries.holdsAt })}</p> : null}
          <Button variant="link" full={false} disabled={busy} onClick={() => onReport(take.form.sealNumber.trim())}>
            {t('common.bag.mismatchReport')}
          </Button>
        </>
      ) : refused ? (
        <RefusalNote error={refused} />
      ) : null}
    </>
  );
}

/** A bag a counter loaded onto this driver by their pass: read now. */
export function BagTakeSheet({ claim, state, actions, onClose, onReport }: { claim: Claimable | null; state: DriverState; actions: DriverActions; onClose: () => void; onReport: (claim: Claimable, numberRead?: string) => void }) {
  const t = useT();
  const take = useBagTake(claim);
  const [refused, setRefused] = useState<SbgError | null>(null);
  const busy = !!claim && state.busy === `take:${claim.ref}`;
  useEffect(() => setRefused(null), [claim?.ref]);
  return (
    <Sheet open={!!claim} onClose={onClose} title={t('driver.bag.readTitle', { ref: claim?.code ?? claim?.ref ?? '' })}>
      {claim ? (
        <>
          <p class="t-body">{t('driver.bag.readBody')}</p>
          <BagTakeFields claim={claim} take={take} actions={actions} busy={busy} refused={refused} onReport={(n) => onReport(claim, n)} />
          <Button
            chevron={false}
            busy={busy}
            disabled={!take.ready}
            onClick={async () => {
              const done = await actions.takeBag(claim.ref, receiptBody(take.form));
              if (done === true) return onClose();
              // Held on the third wrong number: the server's own sentence says to keep it apart, as it is.
              setRefused(done);
            }}
          >
            {t('driver.bag.send')}
          </Button>
          <Button variant="link" onClick={onClose}>
            {t('driver.notYet')}
          </Button>
        </>
      ) : null}
    </Sheet>
  );
}
