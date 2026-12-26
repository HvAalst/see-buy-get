import { useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { useT, type Translate } from '../../../shared/i18n';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { CompanyRecordView } from '../company';
import { ConsoleFold } from '../ConsoleFold';
import { reasonReady } from '../partners';
import { Facts } from '../Queue';
import { stamp, stampDay } from '../stamp';

/**
 * 2026-12-26 — A PARTNER ON HOLD, ON ITS OWN RECORD (the owner: "I recommend that staff can put the partner activities on hold"). One member
 * of staff, at once, with why in words the company reads; nothing new is taken in under its name, and what is on its way goes on and is
 * paid. Let go on by one as well. Taking a permission back stays another act: that ends it, and it has to be asked for again.
 */
type Held = CompanyRecordView['entity']['hold'];

/** The fold's inside, from what the record said — pure but for what is typed, for the test. `may`: this member of staff decides on it. */
export function PartnerHoldBody({ hold, may, busy = false, onHold, onLift, t }: { hold?: Held; may: boolean; busy?: boolean; onHold: (reason: string) => void; onLift: (note?: string) => void; t: Translate }) {
  const [words, setWords] = useState('');
  if (hold)
    return (
      <>
        <Facts
          rows={[
            [t('tower.partnerHold.f.since'), hold.by ? t('tower.sells.byAt', { by: hold.by, at: stamp(hold.at) }) : stamp(hold.at)],
            [t('tower.partnerHold.f.why'), hold.reason],
          ]}
        />
        <p class="chint">{t('tower.partnerHold.what')}</p>
        {may ? (
          <div class="twr-corridorform">
            <label class="cfield">
              <span class="cfield__label">{t('tower.partnerHold.f.note')}</span>
              <input class="cinput" maxLength={400} value={words} onInput={(e) => setWords(e.currentTarget.value)} />
            </label>
            <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => onLift(words.trim() || undefined)}>
              {t('tower.partnerHold.lift')}
            </button>
          </div>
        ) : null}
      </>
    );
  return (
    <>
      <p class="chint">{t('tower.partnerHold.lede')}</p>
      {may ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t('tower.partnerHold.f.reason')}</span>
            <textarea class="ctextarea" maxLength={400} value={words} onInput={(e) => setWords(e.currentTarget.value)} />
            <span class="chint">{t('tower.partnerHold.f.reasonHint')}</span>
          </label>
          <button type="button" class="cbtn cbtn--danger" disabled={busy || !reasonReady(words)} onClick={() => onHold(words.trim())}>
            {t('tower.partnerHold.now')}
          </button>
        </>
      ) : (
        <p class="chint">{t('tower.partnerHold.vetting')}</p>
      )}
    </>
  );
}

export interface HoldApi {
  holdPartner: (entityId: string, body: { reason: string; by?: string }) => Promise<Result<unknown>>;
  liftPartnerHold: (entityId: string, body: { note?: string; by?: string }) => Promise<Result<unknown>>;
}

export function PartnerHoldFold({ entity, api, may, by, onChanged }: { entity: CompanyRecordView['entity']; api: HoldApi; may: boolean; by?: string; onChanged: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // A draft does nothing yet: there is nothing of it to hold.
  if (entity.status === 'draft') return null;
  const who = by ? { by } : {};
  const say = async (call: () => Promise<Result<unknown>>) => {
    setBusy(true);
    setProblem(null);
    const r = await call();
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    onChanged();
  };
  return (
    <ConsoleFold title={t('tower.partnerHold.title')} hint={entity.hold ? t('tower.partnerHold.hintHeld', { date: stampDay(entity.hold.at) }) : t('tower.partnerHold.hintNot')} defaultOpen={Boolean(entity.hold)}>
      {problem ? <p class="cerr">{problem}</p> : null}
      <PartnerHoldBody
        key={entity.hold?.at ?? 'not'}
        hold={entity.hold}
        may={may}
        busy={busy}
        t={t}
        onHold={(reason) => void say(() => api.holdPartner(entity.entityId, { reason, ...who }))}
        onLift={(note) => void say(() => api.liftPartnerHold(entity.entityId, { ...(note ? { note } : {}), ...who }))}
      />
    </ConsoleFold>
  );
}
