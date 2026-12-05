import { PARTNER_OWED_PATH, PartnerOwedCard } from '../../../shared/partnerOwed';
import { InviteRow } from '../../../shared/account/InviteRow';
import { mdpConfig } from '../api';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, ErrorNote, Listing, Note, PhotoField, ReadAloud, Sheet } from '../../../shared/ui';
import { BsnCoverNote } from '../../../shared/ui/IdNumberNote';
import { OpensSoonNote } from '../../../shared/opening/OpensSoonNote';
import { formatDate, useT } from '../../../shared/i18n';
import { PlaceView } from '../../../shared/ui/PlaceView';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { PlaceMark } from '../PlaceMark';
import { bagLine, feeAskLines, fillPercent, fillingBags, floorOpen, freeBags, homeSummary, hubPapersStep, money, swatchIndex, unsortedAt } from '../logic';
import type { MdpActions, MdpState } from '../useMdpApp';
import { PeopleSheet } from '../../agent/screens/PeopleSheet';
import { HUB_PEOPLE_WORDS } from '../staffWords';
import { DeclarationCard } from '../../../shared/DeclarationCard';
import type { SbgClient } from '../../../lib/sbg';
import { HubReachCard } from './HubReachCard';
import { CarriersCard } from './CarriersCard';
import { HubSpaceCard } from './HubSpaceCard';
import { ZonesServedCard } from './ZonesServedCard';
import { HubCounterCard } from './HubCounterCard';
import { HubDownCard } from './HubDownCard';
import { HubToolsCard } from './HubToolsCard';
import { HubRoadCard } from './HubRoadCard';
import { HubTransfersCard } from './HubTransfersCard';

export interface HomeScreenProps {
  state: MdpState;
  actions: MdpActions;
  /** Round 39 — for the security declaration, which the hub's owner signs. */
  sbg?: SbgClient | null;
  /** 2026-12-05 — "People on the floor" asked for by its notice (`?go=people`), and when: opened once, then let go. */
  peopleAsk?: number | null;
  onPeopleShown?: () => void;
}

/**
 * A HUB NOT YET APPROVED (the ISO 28000 check: "hubs are vetted"): what is wanted of it, and the way to send it — the
 * shop's papers card, in a hub's words. Papers with staff show that they are, and no button: sending them twice is not an
 * action. The hub's people are told whose move it is; the papers are the owner's, signed in as the hub.
 */
function HubPapers({ state, actions }: HomeScreenProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [idCopy, setIdCopy] = useState('');
  const [licence, setLicence] = useState('');
  const [premises, setPremises] = useState('');
  // 2026-11-04 — what was uploaded and not sent: found, shown, and in the sheet already (shared/papers.ts).
  const [waiting, setWaiting] = useState<{ count: number; until?: string } | null>(null);
  const step = hubPapersStep(state.hub);
  const asks = Boolean(step && step.kind !== 'with_staff' && !state.staff);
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
          <p class="t-body">{t('mdp.papers.sheetBody')}</p>
          {/* 2026-11-04 — taken, chosen from the phone, or a PDF (the owner: "to avoid the low memory issue"). */}
          <BsnCoverNote country={state.hub?.country} />
          <PhotoField id="papers-id" document value={idCopy} label={t('mdp.papers.idPhoto')} upload={(file) => actions.uploadPaper('kyc_id', file)} onCapture={setIdCopy} />
          <PhotoField id="papers-licence" document value={licence} label={t('mdp.papers.licencePhoto')} upload={(file) => actions.uploadPaper('kyc_licence', file)} onCapture={setLicence} />
          <PhotoField id="papers-premises" document value={premises} label={t('mdp.papers.premisesPhoto')} upload={(file) => actions.uploadPaper('shop', file)} onCapture={setPremises} />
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
          <Button variant="link" onClick={() => setOpen(false)}>
            {t('mdp.papers.notNow')}
          </Button>
        </Sheet>
      ) : null}
    </>
  );
}

/**
 * The floor at a glance: four tiles (the one that matters — TO SORT — first and alert
 * when non-zero), the loose inbound pile, the outbound destination bags with their fill
 * bars, and the hub's open-data sort fee.
 */
export function HomeScreen({ state, actions, sbg, peopleAsk, onPeopleShown }: HomeScreenProps) {
  const t = useT();
  const [priceOpen, setPriceOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  // 2026-12-05 — the hub's own sign-in typed too many wrong badge codes today: its notice opens "People on the floor" here, in
  // one tap, where each of its people is added to sign in as themselves. Not for one of those people: the sheet is the owner's.
  useEffect(() => {
    if (peopleAsk == null) return;
    if (!state.staff) setPeopleOpen(true);
    onPeopleShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peopleAsk]);
  const hub = state.hub;
  const unsorted = hub ? unsortedAt(state.inbound, hub.mdpId) : [];
  const filling = fillingBags(state.totes);
  const free = freeBags(state.totes);
  // Not yet approved: the floor is shut (the server refuses the work), so the papers stand where the floor would.
  const open = floorOpen(hub);

  return (
    <div class="scr">
      {state.error ? <ErrorNote error={state.error} onRetry={actions.refresh} /> : null}
      {/* Signed up before its country opened (COMING, 2026-10-25): why the floor does nothing yet, and when it will. */}
      <OpensSoonNote country={hub?.country} detail={t('opening.hub')} ask={state.staff ? undefined : { kind: 'hub', config: mdpConfig() }} />
      {/* Round 39 — the security declaration, while it asks for their hand: at joining, and every year. */}
      {state.staff ? null : <DeclarationCard sbg={sbg ?? null} />}
      {/* 2026-11-20 — where a partner company contracts and pays: what it owes this hub, named (the payments plan, 3a). */}
      {state.staff || !sbg ? null : <PartnerOwedCard fetchOwed={() => sbg.request((raw) => raw.GET(PARTNER_OWED_PATH as never, {} as never) as never)} />}

      {hub && !open ? <HubPapers state={state} actions={actions} /> : null}
      {/* 2026-11-02 — its space, said before it is approved too: the owner can say it while its papers are with staff. */}
      {hub && !open ? <HubSpaceCard sbg={sbg ?? null} hub={hub} staff={Boolean(state.staff)} onSaved={() => void actions.refresh()} /> : null}

      {open ? (
      <>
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
                      <span class="fillbar" role="progressbar" aria-valuenow={fillPercent(bag.unitsUsed)} aria-valuemin={0} aria-valuemax={100} aria-label={t('mdp.bagFillAria', { code: bag.code })}>
                        <span style={`width:${fillPercent(bag.unitsUsed)}%`} />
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

      {hub?.location ? (
        <Card title={t('mdp.home.whereHub')}>
          {/* The hub's three place words — what a new driver is told, address or not — under a small map of it where the
              connection can spare one (the owner, 2026-11-02: "I prefer the map if the connection is good"). */}
          <PlaceView
            point={hub.location}
            country={hub.country}
            mapLabel={t('mdp.home.whereHub')}
            aloud={(words) => t('mdp.home.hubWordsAloud', { words })}
            aloudLabel={t('mdp.home.sayWords')}
          />
          {hub.priceZone ? <p class="hubzone">{t('mdp.home.priceZone', { zone: hub.priceZone.name, group: hub.priceZone.groupName })}</p> : null}
          {/* 2026-11-09 — its GS1 location number, given by SeeBuyGet: what businesses can address goods to it by. */}
          {hub.gln ? <p class="hubzone"><Abbreviated text={t('mdp.home.gln', { gln: hub.gln })} /></p> : null}
        </Card>
      ) : null}

      {/* 2026-11-09 — what it does: sort only, or sort and hand out at its counter (a shop worked in the Shop app). */}
      {/* 2026-11-11 — a hub down (ISO 28000 gap 12): said here, and open again here. */}
      <HubDownCard sbg={sbg ?? null} hub={hub} staff={Boolean(state.staff)} onChanged={() => void actions.refresh()} />
      <HubCounterCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={Boolean(state.staff)} currency={hub?.currency} />
      {/* 2026-11-13 — its tools: what its floor can lift and weigh decides what it takes (the owner: "shop and hub tools"). */}
      <HubToolsCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={Boolean(state.staff)} upload={(file) => actions.uploadPhoto(file, 'kyc_licence')} />

      {/* 2026-11-09 — the zones it serves (a net of hubs): the one it stands in, and zones near it its owner adds. */}
      <ZonesServedCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={Boolean(state.staff)} />
      {/* 2026-11-12 — its place on the road, once its country's road map of hubs is confirmed. */}
      <HubRoadCard sbg={sbg ?? null} mdpId={hub?.mdpId} />
      {/* 2026-11-24 — the bags handed over here from another country, by name on both sides (corridor compliance, slice 4). */}
      <HubTransfersCard sbg={sbg ?? null} mdpId={hub?.mdpId} />

      {/* When the hub is open and how to reach it: what drivers and stores working with it see; its owner writes it. */}
      <HubReachCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={Boolean(state.staff)} />

      {/* What it moves bags on to other hubs (D11): its pallets, cages and crates; what each holds is worked out. */}
      <CarriersCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={Boolean(state.staff)} />

      {/* The hub's people work the floor; its fee and its people are the owner's (the server refuses them those doors). */}
      {state.staff ? null : (
        <Card title={t('mdp.people.row')}>
          <p class="card__note">{t('mdp.people.rowSub')}</p>
          <Button variant="link" full={false} onClick={() => setPeopleOpen(true)}>
            {t('mdp.people.open')}
          </Button>
        </Card>
      )}
      {state.staff ? null : (
      <Card title={t('mdp.home.yourFee')} aside={<b class="mono">{money(hub?.pricePerParcel, hub?.currency)}</b>}>
        <p class="card__note">{t('mdp.home.feeNote')}</p>
        {hub?.passOnFee != null ? <p class="card__note">{t('mdp.home.passOnFee', { fee: money(hub.passOnFee, hub.currency) })}</p> : null}
        {/* 2026-11-12 — the owner's D3: a fee above the country's ceiling waits for staff; one refused says why. */}
        {feeAskLines(hub, t).map((line) => (
          <p key={line} class="card__note">
            {line}
          </p>
        ))}
        <div class="btnrow">
          <Button variant="link" full={false} onClick={() => actions.go('rates')}>
            {t('mdp.home.feesNear')}
          </Button>
          <Button variant="link" full={false} onClick={() => setPriceOpen(true)}>
            {t('mdp.home.changeFee')}
          </Button>
        </div>
      </Card>
      )}

      {/* Signing out lives in the account menu, with the account's other actions (the owner, 2026-11-02: "that could
          live in the settings only"): a start screen is the hub's work, not a door out of it. */}
      <InviteRow app="mdp" />

      <div class="scr__foot">
        <ReadAloud text={() => homeSummary(unsorted.length, filling.length, t)} label={t('mdp.readAloud')} />
      </div>

      <PriceSheet open={priceOpen} onClose={() => setPriceOpen(false)} state={state} actions={actions} />
      <PeopleSheet open={peopleOpen} onClose={() => setPeopleOpen(false)} api={actions.people} words={HUB_PEOPLE_WORDS} statePrefix="mdp.people.state" />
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

function PriceSheet({ open, onClose, state, actions }: { open: boolean; onClose: () => void; state: MdpState; actions: MdpActions }) {
  const t = useT();
  // A number for the box to edit, not a sum said in words: no money beside it, no thousands separator.
  const [price, setPrice] = useState((Number(state.hub?.pricePerParcel) || 0).toFixed(2));
  const [passOn, setPassOn] = useState((Number(state.hub?.passOnFee) || 0).toFixed(2));
  const value = Number(price);
  const passOnValue = Number(passOn);
  return (
    <Sheet open={open} onClose={onClose} title={t('mdp.home.feeSheetTitle')}>
      <p class="t-body">{t('mdp.home.feeSheetBody')}</p>
      {state.hub?.feeCeiling ? <p class="hint">{t('mdp.home.feeCeiling', { sort: money(state.hub.feeCeiling.sort, state.hub.currency), passOn: money(state.hub.feeCeiling.passOn, state.hub.currency) })}</p> : null}
      <div class="field">
        <label class="field__label" for="fee">
          {state.hub?.currency ? t('mdp.home.feeSheetLabelIn', { currency: state.hub.currency }) : t('mdp.home.feeSheetLabel')}
        </label>
        <input
          id="fee"
          class="input"
          type="number"
          inputMode="decimal"
          min="0"
          step="0.05"
          value={price}
          onInput={(e) => setPrice(e.currentTarget.value)}
        />
      </div>
      {/* 2026-11-12 — a whole bag passed on unopened (Hubs on the Road, D5): its own fee for it, beside its sort fee. */}
      <div class="field">
        <label class="field__label" for="pass-on-fee">
          {state.hub?.currency ? t('mdp.home.passOnLabelIn', { currency: state.hub.currency }) : t('mdp.home.passOnLabel')}
        </label>
        <input id="pass-on-fee" class="input" type="number" inputMode="decimal" min="0" step="0.05" value={passOn} onInput={(e) => setPassOn(e.currentTarget.value)} />
        <p class="hint">{t('mdp.home.passOnHint')}</p>
      </div>
      <Button
        chevron={false}
        busy={state.busy === 'price'}
        disabled={!(value >= 0) || !(passOnValue >= 0)}
        onClick={() => {
          onClose();
          void actions.setPrice(Math.round(value * 100) / 100, Math.round(passOnValue * 100) / 100);
        }}
      >
        {t('mdp.home.feeSheetSave')}
      </Button>
      <Button variant="link" onClick={onClose}>
        {t('mdp.home.feeSheetKeep')}
      </Button>
    </Sheet>
  );
}
