import { useState } from 'preact/hooks';
import type { SbgClient } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { telOf } from '../../../shared/hubReach';
import { useIsComputer } from '../../../shared/isComputer';
import { practiceRun } from '../../../shared/learn/practice-boot';
import { Button, CallButton, Icon, refusalSentence } from '../../../shared/ui';

/**
 * 2026-12-30 — CALL THE DRIVER, FROM WHEREVER THE OFFICE READS ABOUT THEM (the owner, in the practice round: "call the driver could be a tap
 * away, but it is not now"). The app told the office to call, for a vehicle standing still, a phone gone silent or a breakdown, and had no
 * number to give.
 *
 * The number is asked for on the tap and never stands in a list: the server gives it to the driver's own fleet's office alone and writes down
 * who asked (`POST sbg/fleet/drivers/:did/number`). On a phone the phone app opens with it, and the button stays a plain call button after
 * that, for a browser that did not open it by itself or a line that was busy. A computer mostly has no app for calls: there the number is
 * shown, to dial on the telephone beside it. In a practice round nobody is called, and it says so.
 */
export function CallDriver({ sbg, did, name, variant = 'link', full = false }: { sbg: SbgClient | null; did: string | undefined; name: string | undefined; variant?: 'primary' | 'outline' | 'link'; full?: boolean }) {
  const t = useT();
  const computer = useIsComputer();
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  if (!sbg || !did) return null;
  const label = name ? t('common.hub.call', { name }) : t('fleet.call.driver');

  const ask = async () => {
    setSaid(null);
    if (practiceRun()) return setSaid(t('fleet.call.practice'));
    setBusy(true);
    const r = await sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/number', { params: { path: { did } } }));
    setBusy(false);
    if (r.error) return setSaid(refusalSentence(r.error));
    const number = (r.data as { phone?: string } | undefined)?.phone;
    if (!number) return setSaid(t('fleet.call.none'));
    setPhone(number);
    if (!computer) globalThis.location?.assign(telOf(number));
  };

  return (
    <span class={`calldriver${full ? ' calldriver--full' : ''}`} data-call-driver={did}>
      {phone && computer ? (
        <a class="btn btn--link" href={telOf(phone)} aria-label={`${label}: ${phone}`}>
          <Icon name="phone" size={20} class="btn__ic" />
          <bdi dir="ltr">{phone}</bdi>
        </a>
      ) : phone ? (
        <CallButton phone={phone} label={label} variant={variant} full={full} />
      ) : (
        <Button variant={variant} icon="phone" full={full} chevron={false} busy={busy} onClick={() => void ask()}>
          {label}
        </Button>
      )}
      {said ? (
        <span class="hint" role="status">
          {said}
        </span>
      ) : null}
    </span>
  );
}
