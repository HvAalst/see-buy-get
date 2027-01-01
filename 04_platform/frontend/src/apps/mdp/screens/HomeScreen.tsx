import { CarrierPayCard } from '../../../shared/carrierPay';
import { PARTNER_OWED_PATH, PartnerOwedCard } from '../../../shared/partnerOwed';
import { InviteRow } from '../../../shared/account/InviteRow';
import { mdpConfig } from '../api';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, ErrorNote, Listing, Note, PhotoField, ReadAloud, Sheet } from '../../../shared/ui';
import { BsnCoverNote } from '../../../shared/ui/IdNumberNote';
import { OpensSoonNote } from '../../../shared/opening/OpensSoonNote';
import { formatDate, useT } from '../../../shared/i18n';
import { PlaceMark } from '../PlaceMark';
import { bagLine, fillPercent, fillingBags, floorOpen, freeBags, homeSummary, hubPapersStep, swatchIndex, unsortedAt } from '../logic';
import type { MdpActions, MdpState } from '../useMdpApp';
import { DeclarationCard } from '../../../shared/DeclarationCard';
import { RecordDeclarationCard } from '../../../shared/RecordDeclarationCard';
import { InvoiceDetailsFirst, useDetailsFirst } from '../../../shared/InvoiceDetailsFirst';
import type { SbgClient } from '../../../lib/sbg';
import { HubSpaceCard } from './HubSpaceCard';
import { HubDownCard } from './HubDownCard';
import { HubStoppedCard } from './HubStoppedCard';
import { HubTransfersCard } from './HubTransfersCard';
import { ComingCard } from './ComingCard';
import { CutOffHomeCard } from './CutOffHomeCard';
import { OpenLongerCard } from './OpenLongerCard';
import { AttentionHomeCard } from './AttentionScreen';
import { runsTheFloor } from '../people';
import { HubPinSheet } from './SettingsScreen';

export interface HomeScreenProps {
  state: MdpState;
  actions: MdpActions;
  /** Round 39 — for the security declaration, which the hub's owner signs. */
  sbg?: SbgClient | null;
}

/**
 * A HUB NOT YET APPROVED (the ISO 28000 check: "hubs are vetted"): what is wanted of it, and the way to send it — the
 * shop's papers card, in a hub's words. Papers with staff show that they are, and no button: sending them twice is not an
 * action. The hub's people are told whose move it is; the papers are the owner's, signed in as the hub.
 */
export function HubPapers({ state, actions, sbg }: HomeScreenProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [idCopy, setIdCopy] = useState('');
  const [licence, setLicence] = useState('');
  const [premises, setPremises] = useState('');
  // 2026-11-04 — what was uploaded and not sent: found, shown, and in the sheet already (shared/papers.ts).
  const [waiting, setWaiting] = useState<{ count: number; until?: string } | null>(null);
  const step = hubPapersStep(state.hub);
  const asks = Boolean(step && step.kind !== 'with_staff' && !state.staff);
  // 2026-12-23 — what its invoices must carry comes before its papers: asked in the same sheet, read with this card.
  const detailsFirst = useDetailsFirst(sbg, 'hub', state.hub?.mdpId, asks, state.error?.code === 'INVOICE_DETAILS_NEEDED' ? 1 : 0);
  useEffect(() => {
    if (!asks) return;
    let live = true;
    void actions.unsentPapers().then((found) => {
      if (!live) return;
      if (found.idCopy) setIdCopy((v) => v || found.idCopy!);
      if (found.licence) setLicence((v) => v || found.licence!);
      if (found.shopFront) setPremises((v) => v || found.shopFront!);
      const count = [found.idCopy, found.licence, found.shopFront].filter(Boolean).length;
      setWaiting(count ? { count, until: found.until } : null);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asks]);
  if (!step) return null;
  if (step.kind === 'with_staff') return <Note tone="info" icon="check" title={t('mdp.papers.pendingTitle')} detail={t('mdp.papers.pendingBody')} />;
  if (state.staff) return <Note tone="warn" icon="badge" title={t('mdp.papers.notYetTitle')} detail={t('mdp.papers.staffBody')} />;

  return (
    <>
      {step.refusedWhy ? (
        <Note tone="danger" icon="warning" title={t('mdp.papers.refusedTitle')} detail={t('mdp.papers.refusedBody', { reason: step.refusedWhy })} />
      ) : (
        <Note tone="warn" icon="badge" title={t('mdp.papers.needTitle')} detail={t('mdp.papers.needBody')} />
      )}
      {waiting ? <Note tone="info" icon="clock" title={t('common.papers.waitingTitle', { count: waiting.count })} detail={t('common.papers.waitingBody', { day: waiting.until ? formatDate(waiting.until, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '' })} /> : null}
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t(step.refusedWhy ? 'mdp.papers.sendAgain' : 'mdp.papers.send')}
      </Button>

      {open ? (
        <Sheet open onClose={() => setOpen(false)} title={t('mdp.papers.send')}>
          <InvoiceDetailsFirst first={detailsFirst}>
          <p class="t-body">{t('mdp.papers.sheetBody')}</p>
          {/* 2026-11-04 — taken, chosen from the phone, or a PDF (the owner: "to avoid the low memory issue"). */}
          <BsnCoverNote country={state.hub?.country} />
          <PhotoField id="papers-id" document value={idCopy} label={t('mdp.papers.idPhoto')} upload={(file) => actions.uploadPaper('kyc_id', file)} onCapture={setIdCopy} />
          <PhotoField id="papers-licence" document hint={false} value={licence} label={t('mdp.papers.licencePhoto')} upload={(file) => actions.uploadPaper('kyc_licence', file)} onCapture={setLicence} />
          <PhotoField id="papers-premises" document hint={false} value={premises} label={t('mdp.papers.premisesPhoto')} upload={(file) => actions.uploadPaper('shop', file)} onCapture={setPremises} />
          <Button
            chevron={false}
            disabled={!(idCopy && licence && premises)}
            busy={state.busy === 'papers'}
            onClick={async () => {
              const sent = await actions.sendPapers({ idCopyRef: idCopy, licenceRef: licence, photoRefs: [premises] });
              if (!sent) return;
              setOpen(false);
              setIdCopy('');
              setLicence('');
              setPremises('');
            }}
          >
            {t('mdp.papers.submit')}
          </Button>
          <Button variant="link" icon="close" onClick={() => setOpen(false)}>
            {t('mdp.papers.notNow')}
          </Button>
          </InvoiceDetailsFirst>
        </Sheet>
      ) : null}
    </>
  );
}

/** 2026-12-10 (w6-hub round 3) — a hub placed from its address, not yet approved: why it waits, and its pin in one tap. */
export function PinHold({ state, actions }: Pick<HomeScreenProps, 'state' | 'actions'>) {
  const t = useT();
  const [pinOpen, setPinOpen] = useState(false);
  return (
    <>
      <Note tone="info" icon="pin" title={t('mdp.pin.fromAddress')} />
      {state.staff ? null : (
        <>
          <Button variant="outline" onClick={() => setPinOpen(true)}>
            {t('mdp.pin.drop')}
          </Button>
          <HubPinSheet open={pinOpen} onClose={() => setPinOpen(false)} state={state} actions={actions} />
        </>
      )}
    </>
  );
}

/**
 * The floor at a glance: four tiles (the one that matters — TO SORT — first and alert
 * when non-zero), the loose inbound pile, the outbound destination bags with their fill
 * bars, and the hub's open-data sort fee.
 */
export function HomeScreen({ state, actions, sbg }: HomeScreenProps) {
  const t = useT();
  const hub = state.hub;
  const unsorted = hub ? unsortedAt(state.inbound, hub.mdpId) : [];
  const filling = fillingBags(state.totes);
  const free = freeBags(state.totes);
  // Not yet approved: the floor is shut (the server refuses the work), so the papers stand where the floor would.
  const open = floorOpen(hub);

  return (
    <div class="scr">
      {state.error ? <ErrorNote error={state.error} onRetry={actions.refresh} /> : null}
      {/* 2026-12-09 — stopped by SeeBuyGet staff (the owner's S3): since when and why, never who. 2027-01-01 — at the top: its notice opens this
          screen, and the answer is the one thing to do. */}
      <HubStoppedCard hub={hub} sbg={sbg ?? null} staff={Boolean(state.staff)} />
      {/* Signed up before its country opened (COMING, 2026-10-25): why the floor does nothing yet, and when it will. */}
      <OpensSoonNote country={hub?.country} detail={t('opening.hub')} ask={state.staff ? undefined : { kind: 'hub', config: mdpConfig() }} />
      {/* Round 39 — the security declaration, while it asks for their hand: at joining, and every year. */}
      {state.staff ? null : <DeclarationCard sbg={sbg ?? null} />}
      {/* 2026-12-16 — the criminal record its country asks since it was let in: the owner's one tick, its work going on meanwhile. */}
      {state.staff || !hub ? null : <RecordDeclarationCard sbg={sbg ?? null} who={{ kind: 'hub', id: hub.mdpId }} />}
      {/* 2026-11-20 — where a partner company contracts and pays: what it owes this hub, named (the payments plan, 3a). */}
      {state.staff || !sbg ? null : <PartnerOwedCard fetchOwed={() => sbg.request((raw) => raw.GET(PARTNER_OWED_PATH as never, {} as never) as never)} />}
      {/* 2026-12-26 — where we only match: what a carrier owes this hub each week, and whether its payment came. */}
      {state.staff ? null : <CarrierPayCard sbg={sbg ?? null} />}

      {hub && !open ? <HubPapers state={state} actions={actions} sbg={sbg ?? null} /> : null}
      {/* 2026-12-10 (w6-hub round 3) — placed from its address: its approval waits for its own pin, said beside its papers, with
          the pin one tap away for its owner (the sheet its settings open). Its people read why; the pin is the owner's. */}
      {hub && !open && hub.locatedBy === 'address' ? <PinHold state={state} actions={actions} /> : null}
      {/* 2026-11-02 — its space, said before it is approved too: the owner can say it while its papers are with staff. */}
      {hub && !open ? <HubSpaceCard sbg={sbg ?? null} hub={hub} staff={Boolean(state.staff)} onSaved={() => void actions.refresh()} /> : null}

      {open ? (
      <>
      {/* 2026-12-24 — until when the hub is open today, and the one link that keeps it open longer on a busy day: its owner's and a
          supervisor's; a clerk reads the line. */}
      <OpenLongerCard sbg={sbg ?? null} mdpId={hub?.mdpId} mayMove={runsTheFloor(state.staff)} />
      <div class="tiles">
        <Tile value={unsorted.length} label={t('mdp.home.tileToSort')} alert={unsorted.length > 0} />
        <Tile value={filling.length} label={t('mdp.home.tileOutbound')} />
        <Tile value={free.length} label={t('mdp.home.tileEmpty')} />
        <Tile value={hub?.zones.length ?? 0} label={t('mdp.home.tileZones')} />
      </div>

      {/* 2026-11-02 — the floor against its space (the owner: "shouldn't a hub also declare its space?"). */}
      <HubSpaceCard sbg={sbg ?? null} hub={hub} staff={Boolean(state.staff)} onSaved={() => void actions.refresh()} />

      <Card
        title={t('mdp.home.inboundTitle')}
        aside={<span class="row__count">{unsorted.length}</span>}
      >
        {unsorted.length === 0 ? (
          <p class="hint">{t('mdp.home.nothingToSort')}</p>
        ) : (
          <Listing rows={unsorted} words={(p) => [p.parcelId, p.destZone]} pageSize={8}>
            {(shown) => (
              <div>
                {shown.map((p) => (
                  <div key={p.parcelId} class="kv">
                    <span class="mono">{p.parcelId}</span>
                    <b>{`→ ${p.destZone}`}</b>
                  </div>
                ))}
              </div>
            )}
          </Listing>
        )}
        <div class="btnrow">
          <Button variant="outline" full={false} onClick={() => actions.go('drop')}>
            {t('mdp.home.dropBag')}
          </Button>
          <Button full={false} chevron={false} disabled={unsorted.length === 0 && state.queue.length === 0} onClick={() => actions.go('sort')}>
            {t('mdp.home.sortParcels')}
          </Button>
        </div>
      </Card>

      {/* 2026-12-08 — a sort centre with no cut-off times told so; the half hour before one, close its bags (hub plan part 5). */}
      {/* 2026-12-08 — a supervisor sets the cut-off times as the owner does (hub plan part 7, D6); a clerk is told who does. */}
      <CutOffHomeCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={!runsTheFloor(state.staff)} go={actions.go} />
      {/* 2026-12-08 — how many things wait for the floor, one tap from the list (hub plan part 6; standard hub and sort centre). */}
      {floorOpen(hub) ? <AttentionHomeCard sbg={sbg ?? null} mdpId={hub?.mdpId} go={actions.go} /> : null}
      {/* 2026-12-08 — the bags on their way here, and who carries them (hub plan part 4). */}
      <ComingCard sbg={sbg ?? null} mdpId={hub?.mdpId} />

      <Card title={t('mdp.home.outboundTitle')} aside={<span class="hint">{t('mdp.home.openFree', { open: filling.length, free: free.length })}</span>}>
        {filling.length === 0 ? (
          <p class="hint">{t('mdp.home.noBagsYet')}</p>
        ) : (
          <Listing rows={filling} words={(bag) => [bag.code, bagLine(bag, t)]}>
            {(shown) => (
              <div class="bags">
                {shown.map((bag) => (
                  <div key={bag.code} class="bagrow bagrow--static">
                    <PlaceMark index={swatchIndex(bag.destinationNodeId)} />
                    <span class="bagrow__body">
                      <span class="bagrow__code">{bag.code}</span>
                      <span class="bagrow__dest">{bagLine(bag, t)}</span>
                      {bag.bay ? <span class="bagrow__dest">{t('mdp.bag.bayLine', { bay: bag.bay })}</span> : null}
                      <span class="fillbar" role="progressbar" aria-valuenow={fillPercent(bag.unitsUsed, bag.capacityUnits)} aria-valuemin={0} aria-valuemax={100} aria-label={t('mdp.bagFillAria', { code: bag.code })}>
                        <span style={`width:${fillPercent(bag.unitsUsed, bag.capacityUnits)}%`} />
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Listing>
        )}
        <div class="btnrow">
          <Button full={false} chevron={false} disabled={filling.length === 0} onClick={() => actions.go('load')}>
            {t('mdp.home.loadBag')}
          </Button>
          <Button variant="outline" full={false} onClick={() => actions.go('newtote')}>
            {t('mdp.home.newTote')}
          </Button>
        </div>
      </Card>
      </>
      ) : null}

      {/* 2026-11-11 — a hub down (ISO 28000 gap 12): said here, and open again here. */}
      <HubDownCard sbg={sbg ?? null} hub={hub} staff={Boolean(state.staff)} onChanged={() => void actions.refresh()} />
      {/* 2026-11-24 — the bags handed over here from another country, by name on both sides (corridor compliance, slice 4). */}
      <HubTransfersCard sbg={sbg ?? null} mdpId={hub?.mdpId} />

      {/* 2026-12-08 — the hub's settings, on a screen of their own (hub plan part 1): read when it is opened, not on every visit
          to the floor. Also in the account menu. */}
      <div class="linkcol">
        <Button variant="link" icon="settings" full={false} onClick={() => actions.go('settings')}>
          {t('mdp.settings.open')}
        </Button>
        {/* 2026-12-09 — bag tags, bay cards and load-out lists chosen and printed at once (hub plan part 8, D10). Also in the menu. */}
        {open ? (
          <Button variant="link" icon="printer" full={false} onClick={() => actions.go('print')}>
            {t('mdp.print.open')}
          </Button>
        ) : null}
      </div>

      {/* Signing out lives in the account menu, with the account's other actions (the owner, 2026-11-02: "that could
          live in the settings only"): a start screen is the hub's work, not a door out of it. */}
      <InviteRow app="mdp" />

      <div class="scr__foot">
        <ReadAloud text={() => homeSummary(unsorted.length, filling.length, t)} label={t('mdp.readAloud')} />
      </div>
    </div>
  );
}

function Tile({ value, label, alert }: { value: number; label: string; alert?: boolean }) {
  return (
    <div class={`tile${alert ? ' tile--alert' : ''}`}>
      <span class="tile__v">{value}</span>
      <span class="tile__l">{label}</span>
    </div>
  );
}
