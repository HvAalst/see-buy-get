import { useStep } from '../../../shared/steps';
import { useEffect, useState } from 'preact/hooks';
import { BadgeHolder, Button, Card, ErrorNote, Explainer, Icon, Listing, Note, ReadAloud, ScanField } from '../../../shared/ui';
import { formatDate, useT } from '../../../shared/i18n';
import { BagCloseFields } from '../../../shared/BagSealFields';
import { closeReady, closureBody, EMPTY_BAG_CLOSE, type BagCloseForm } from '../../../shared/bagSeal';
import { heldLine } from '../../../shared/tamper';
import type { SbgClient } from '../../../lib/sbg';
import { bagLine, fillPercent, loadableBags, swatchIndex } from '../logic';
import { PlaceMark } from '../PlaceMark';
import type { MdpActions, MdpState } from '../useMdpApp';
import { LoadOutSheet, LoadOutsCard } from './LoadOutSheet';

export interface LoadScreenProps {
  state: MdpState;
  actions: MdpActions;
  sbg?: SbgClient | null;
}

/** When a hub held for its hours opens, as the reader's language says a weekday and a time. */
const opensWhen = (iso: string) => formatDate(iso, { weekday: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * LOAD A VEHICLE (2026-12-08, hub plan part 5: "the driver's pass is scanned once, then bag after bag by its tag. The list fills as
 * the clerk scans. Finish shows the load-out list"). The pass is kept while bags go on; each bag's tag scanned is loaded at once by
 * the load a counter always made — closed, not held, onto a driver who may take it — or tapped in the list and loaded by its
 * button. Finish keeps the list, sends it to the driver to confirm, and shows it to print. One scan moves the whole bag.
 */
export function LoadScreen({ state, actions, sbg }: LoadScreenProps) {
  const t = useT();
  const bags = loadableBags(state.totes);
  const f = state.form;
  // Round 36 — a bag leaves closed: its coded seal and a photograph, or a photograph alone. Closed here before the badge.
  const picked = bags.find((b) => b.code === f.loadCode);
  const [closing, setClosing] = useState<BagCloseForm>(EMPTY_BAG_CLOSE);
  const [tag, setTag] = useState('');
  useEffect(() => setClosing(EMPTY_BAG_CLOSE), [f.loadCode]);
  // 2026-11-02 — a bag held here for room at the hub it goes to is handed to no driver until it goes on by itself.
  const ready = Boolean(picked?.closedWith) && !picked?.held && !picked?.waitsForRoom;
  const passKept = Boolean(f.badge.trim()) && state.loaded.length > 0;
  useStep('hub-load', state.loaded.length ? 'finish' : picked ? 'bag' : Boolean(f.badge.trim()) && 'pass');
  const scanTag = (v: string) => {
    setTag('');
    void actions.loadScanned(v);
  };

  return (
    <div class="scr">
      <h1 class="scr__title">{t('mdp.load.title')}</h1>
      <Explainer who={state.hub?.did} id="mdp.load.how" text={t('mdp.load.lede')} />

      {state.error ? <ErrorNote error={state.error} asSaid /> : null}

      {/* FIRST THE DRIVER'S PASS, ONCE: kept for every bag after it, until the list is finished. */}
      <Card title={t('mdp.load.passTitle')}>
        {passKept ? (
          <p class="card__note">{t('mdp.load.passKept')}</p>
        ) : (
          <ScanField id="load-badge" label={t('mdp.load.driverBadge')} value={f.badge} onValue={(v) => actions.setForm({ badge: v })} expect="badge" placeholder={t('mdp.load.scanBadge')} upper />
        )}
        {/* 2026-12-04 — who the pass is: the face and name to match with the driver at the bay. */}
        <BadgeHolder shown={f.badge} read={actions.readBadge} checkId={actions.checkBadgeId} />
        {f.badge.trim() && !state.loaded.length ? (
          <Button variant="link" icon="repeat" full={false} onClick={actions.otherDriver}>
            {t('mdp.load.otherPass')}
          </Button>
        ) : null}
      </Card>

      {bags.length === 0 && !state.loaded.length ? (
        <Card>
          <p class="hint">{t('mdp.load.noBags')}</p>
        </Card>
      ) : null}

      {bags.length > 0 ? (
        <>
          {/* THEN BAG AFTER BAG BY ITS TAG: loaded at once where it is closed and may go. */}
          {f.badge.trim() ? (
            <Card>
              <ScanField id="load-bag" label={t('mdp.load.bagTag')} value={tag} onValue={setTag} expect="tote" placeholder="BAG-000" upper onScan={scanTag} onEnter={scanTag} continuous />
              <p class="card__note">{t('mdp.load.oneScan')}</p>
            </Card>
          ) : null}

          <Card label={t('mdp.load.pickBag')}>
            <Listing rows={bags} words={(bag) => [bag.code, bagLine(bag, t), bag.waitsForRoom?.hubName]}>
              {(shown) => (
                <div class="bags" role="group" aria-label={t('mdp.load.bagsGroup')}>
                  {shown.map((bag) => {
                    const on = f.loadCode === bag.code;
                    const wait = bag.waitsForRoom;
                    return (
                      <button key={bag.code} type="button" class={`bagrow${on ? ' bagrow--on' : ''}`} aria-pressed={on} onClick={() => actions.pickLoadCode(bag.code)}>
                        <PlaceMark index={swatchIndex(bag.destinationNodeId)} />
                        <span class="bagrow__body">
                          <span class="bagrow__code">{bag.code}</span>
                          <span class="bagrow__dest">{bagLine(bag, t)}</span>
                          {bag.bay ? <span class="bagrow__dest">{t('mdp.bag.bayLine', { bay: bag.bay })}</span> : null}
                          {bag.closedWith ? <span class="bagrow__dest">{t(bag.closedWith === 'seal' ? 'mdp.bag.closedLine' : 'mdp.bag.closedPhotoLine')}</span> : null}
                          {wait ? (
                            <span class="bagrow__dest">{wait.opensAt ? t('mdp.bag.waitsOpenLine', { hub: wait.hubName, when: opensWhen(wait.opensAt) }) : t('mdp.bag.waitsLine', { hub: wait.hubName })}</span>
                          ) : null}
                          <span class="fillbar" role="progressbar" aria-valuenow={fillPercent(bag.unitsUsed, bag.capacityUnits)} aria-valuemin={0} aria-valuemax={100} aria-label={t('mdp.bagFillAria', { code: bag.code })}>
                            <span style={`width:${fillPercent(bag.unitsUsed, bag.capacityUnits)}%`} />
                          </span>
                        </span>
                        {on ? (
                          <span class="bagrow__tick" aria-hidden="true">
                            <Icon name="check" size={22} />
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </Listing>
          </Card>

          {picked?.held ? <Note tone="warn" icon="warning" title={t('mdp.bag.heldTitle')} detail={`${heldLine(picked.held, t)} ${t('common.bag.heldNote')}`} /> : null}
          {picked?.waitsForRoom?.opensAt ? (
            <Note tone="info" icon="clock" title={t('mdp.bag.waitsOpenTitle', { hub: picked.waitsForRoom.hubName, when: opensWhen(picked.waitsForRoom.opensAt) })} detail={t('mdp.bag.waitsOpenBody')} />
          ) : picked?.waitsForRoom ? (
            <Note tone="info" icon="clock" title={t('mdp.bag.waitsTitle', { hub: picked.waitsForRoom.hubName })} detail={t('mdp.bag.waitsBody')} />
          ) : null}

          {picked && !picked.closedWith && !picked.held ? (
            <Card title={t('mdp.bag.closeFirst')}>
              <BagCloseFields id="load-close" value={closing} onChange={setClosing} upload={(file) => actions.uploadPhoto(file, 'seal')} disabled={state.busy === 'close'} />
              <div style="margin-top:12px">
                <Button chevron={false} busy={state.busy === 'close'} disabled={!closeReady(closing)} onClick={() => void actions.closeBag(picked.code, closureBody(closing))}>
                  {t('mdp.bag.closeCta')}
                </Button>
              </div>
            </Card>
          ) : null}

          <div class="scr__cta">
            <Button onClick={() => void actions.submitLoad()} disabled={!f.loadCode || !f.badge.trim() || !ready} busy={state.busy === 'load'}>
              {f.loadCode ? t('mdp.load.loadOnto', { code: f.loadCode }) : t('mdp.load.pickAbove')}
            </Button>
          </div>
        </>
      ) : null}

      {/* THE LIST FILLS AS THE CLERK SCANS; Finish keeps it and sends it to the driver. */}
      {state.loaded.length ? (
        <Card title={t('mdp.load.loadedTitle', { count: state.loaded.length })}>
          <ul class="moves">
            {state.loaded.map((b) => (
              <li key={b.code} class="moves__row">
                <span class="moves__body">
                  <span class="moves__what mono">{b.code}</span>
                  <span class="hint">{b.dest ? t('mdp.load.loadedTo', { dest: b.dest, count: b.parcels }) : t('mdp.load.loadedParcels', { count: b.parcels })}</span>
                </span>
              </li>
            ))}
          </ul>
          <Button chevron={false} busy={state.busy === 'loadOut'} onClick={() => void actions.finishLoadOut()}>
            {t('mdp.load.finish')}
          </Button>
          <p class="hint">{t('mdp.load.finishHint')}</p>
        </Card>
      ) : null}

      {/* 2026-12-08 — and a vehicle whose list was not finished, kept on the server: gone on with on this phone (part 5 follow-up). */}
      <LoadOutsCard
        sbg={sbg ?? null}
        mdpId={state.hub?.mdpId}
        seq={state.loadOut?.loadOutId ?? null}
        onPrint={actions.showPage}
        loadedHere={state.loaded.map((b) => b.code)}
        onResume={actions.resumeLoad}
      />
      {state.loadOut ? <LoadOutSheet o={state.loadOut} onClose={actions.closeLoadOut} onPrint={actions.showPage} /> : null}

      <div class="scr__foot">
        <ReadAloud
          text={() =>
            bags.length === 0
              ? t('mdp.load.aloudEmpty')
              : f.loadCode
                ? t('mdp.load.aloudPicked', { code: f.loadCode })
                : t('mdp.load.aloudPick')
          }
          label={t('mdp.readAloud')}
        />
      </div>
    </div>
  );
}
