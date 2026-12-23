import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Checklist, ErrorNote, Explainer, Note, QrBlock, ReadAloud, ScanField } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { checkPrinted, stickerScanned } from '../../../shared/sticker';
import type { MdpActions, MdpState } from '../useMdpApp';

export interface NewToteScreenProps {
  state: MdpState;
  actions: MdpActions;
}

/** Register a fresh laminated tote into this hub's pool; the code is shown for printing. */
export function NewToteScreen({ state, actions }: NewToteScreenProps) {
  const t = useT();
  const tote = state.lastTote;
  // 2026-11-09 — a bag this hub already has, its tag printed again: with its GRAI once SeeBuyGet's prefix is set.
  const [again, setAgain] = useState('');
  // 2026-12-03 — scanned, its tag's secret is no part of the number asked for.
  const againCode = stickerScanned(again).code.toUpperCase();
  const [renewing, setRenewing] = useState(false);
  // 2026-12-03 — whether five wrong check codes closed typing that bag's number: asked once the code stops changing, and
  // said beside "Make a new tag for this bag". A code from a bag elsewhere, or no signal, says nothing.
  const [closedFor, setClosedFor] = useState('');
  useEffect(() => {
    setClosedFor('');
    if (!againCode) return;
    let current = true;
    const wait = setTimeout(() => void actions.bagTypingClosed(againCode).then((closed) => current && closed && setClosedFor(againCode)), 400);
    return () => {
      current = false;
      clearTimeout(wait);
    };
  }, [againCode]);

  return (
    <div class="scr">
      <h1 class="scr__title">{t('mdp.newtote.title')}</h1>
      <Explainer who={state.hub?.did} id="mdp.tote.how" text={t('mdp.newtote.lede')} />

      {state.error ? <ErrorNote error={state.error} asSaid /> : null}

      <Card title={t('mdp.newtote.howTitle')} tone="soft">
        <Checklist items={[t('mdp.newtote.item1'), t('mdp.newtote.item2'), t('mdp.newtote.item3')]} />
      </Card>

      <div class="scr__cta">
        <Button onClick={() => void actions.submitNewTote()} busy={state.busy === 'newtote'}>
          {t('mdp.newtote.register')}
        </Button>
      </div>

      {tote ? (
        <section class="slotcard" aria-live="polite">
          <p class="slotcard__label">{t('mdp.newtote.printLaminate')}</p>
          <p class="slotcard__value mono">{tote.code}</p>
          {/* The laminated QR the bag carries for the rest of its life. It encodes the human
              CODE (BAG-###), because every bag endpoint — drop, receive, load — keys on the
              code, not the toteId; the printed code under it is the same value for when a
              scan fails. (S18 encoded the toteId here, which no endpoint could resolve.) */}
          {/* 2026-12-03 — the QR code with the bag's secret in it, and the check code under it (the owner: "a QR and a
              code that needs to match"): what is scanned, or typed with the number, to hand the bag on. 2026-12-04 — never a
              QR code of the number alone, which every screen then asks a check code for: a tag that did not load is said,
              and asked again (the review of 12-04). */}
          {tote.qr ? (
            <div style="margin-top:12px">
              <QrBlock value={tote.qr} size={200} caption={tote.code} label={t('mdp.newtote.qrLabel', { code: tote.code })} />
            </div>
          ) : (
            <>
              <Note tone="warn" icon="offline" title={t('common.sticker.tagNotLoaded')} />
              <Button variant="link" icon="refresh" full={false} onClick={() => void actions.reloadNewToteTag()}>
                {t('common.retry')}
              </Button>
            </>
          )}
          {tote.check ? (
            <p class="t-body">
              <strong>{t('common.sticker.checkLine', { check: checkPrinted(tote.check) })}</strong>
            </p>
          ) : null}
          <div style="margin-top:12px">
            <Button variant="outline" chevron={false} onClick={() => void actions.printBagTag(tote.code)}>
              {t('mdp.newtote.printTag')}
            </Button>
          </div>
          <div style="margin-top:8px">
            <Button variant="link" icon="download" full={false} busy={state.busy === `tag:${tote.code}`} onClick={() => void actions.thermalBagTag(tote.code)}>
              {t('mdp.newtote.thermalTag')}
            </Button>
          </div>
        </section>
      ) : null}

      {/* 2026-11-09 — the tag of a bag the hub already has: once SeeBuyGet's GS1 prefix is set, every bag's tag carries its
          GRAI — print it again and put it in the bag's pocket. */}
      <Card title={t('mdp.newtote.againTitle')}>
        <p class="hint">{t('mdp.newtote.againLede')}</p>
        <ScanField id="tag-again" label={t('mdp.drop.bagCode')} value={againCode} onValue={setAgain} expect="tote" placeholder="BAG-000" upper />
        <div style="margin-top:12px">
          <Button variant="outline" chevron={false} disabled={!againCode} onClick={() => void actions.printBagTag(againCode)}>
            {t('mdp.newtote.printTag')}
          </Button>
        </div>
        <div style="margin-top:8px">
          <Button variant="link" icon="download" full={false} disabled={!againCode} busy={state.busy === `tag:${againCode}`} onClick={() => void actions.thermalBagTag(againCode)}>
            {t('mdp.newtote.thermalTag')}
          </Button>
        </div>
        {closedFor && closedFor === againCode ? <Note tone="warn" icon="lock" title={t('common.sticker.bagClosedNow')} /> : null}
        {/* 2026-12-03 — a tag lost, worn, or photographed: a new one, and the one printed before stops working. */}
        {renewing ? (
          <>
            <Note tone="warn" icon="warning" title={t('mdp.newtote.renewTitle', { code: againCode })} detail={t('mdp.newtote.renewBody')} />
            <Button
              chevron={false}
              busy={state.busy === `renew:${againCode}`}
              onClick={async () => {
                if (await actions.renewBagTag(againCode)) {
                  setRenewing(false);
                  // A new tag opens typing again.
                  setClosedFor('');
                }
              }}
            >
              {t('mdp.newtote.renewYes')}
            </Button>
            <Button variant="link" icon="close" onClick={() => setRenewing(false)}>
              {t('common.cancel')}
            </Button>
          </>
        ) : (
          <div style="margin-top:8px">
            <Button variant="link" icon="badge" full={false} disabled={!againCode} onClick={() => setRenewing(true)}>
              {t('mdp.newtote.renew')}
            </Button>
          </div>
        )}
      </Card>

      <div class="scr__foot">
        <ReadAloud
          text={() => (tote ? t('mdp.newtote.aloudDone', { code: tote.code }) : t('mdp.newtote.aloudIdle'))}
          label={t('mdp.readAloud')}
        />
      </div>
    </div>
  );
}
