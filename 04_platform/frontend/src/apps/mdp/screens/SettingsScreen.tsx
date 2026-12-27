import { useEffect, useState } from 'preact/hooks';
import { Button, Card, ErrorNote, Note, Sheet } from '../../../shared/ui';
import type { GeoPoint } from '../../../shared/geo';
import { useT } from '../../../shared/i18n';
import { PlaceView } from '../../../shared/ui/PlaceView';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { feeAskLines, money } from '../logic';
import type { MdpActions, MdpState } from '../useMdpApp';
import { PeopleSheet } from '../../agent/screens/PeopleSheet';
import { LearnCard } from '../../../shared/learn/LearnCard';
import type { LessonAsk } from '../../../shared/learn/LearnPlayer';
import { addPictureGroup } from '../../../shared/learn/pictures';
import { HUB_PEOPLE_WORDS, HUB_PEOPLE_WORDS_SUPERVISOR } from '../staffWords';
import { handOnFloor, hubRoleWords, runsTheFloor } from '../people';
import { PeopleCountsCard } from './PeopleCountsCard';
import { YourNumbers } from '../../../shared/numbers/YourNumbers';
import { HubPaidCard } from './HubPaidCard';
import type { SbgClient } from '../../../lib/sbg';
import { HubReachCard } from './HubReachCard';
import { CarriersCard } from './CarriersCard';
import { ZonesServedCard } from './ZonesServedCard';
import { HubCounterCard } from './HubCounterCard';
import { HubToolsCard } from './HubToolsCard';
import { HubRoadCard } from './HubRoadCard';
import { HubBaysCard } from './HubBaysCard';
import { HubLevelCard } from './HubLevelCard';
import { HubCutOffsCard } from './HubCutOffsCard';
import { WallScreensCard, type ScreenAsk } from './WallScreensCard';
import { PEOPLE_LIVE } from '../hubLive';
import { SiteNameSheet } from '../../../shared/SiteNameSheet';
import { PinOnMap } from '../../../shared/ui/PinOnMap';

// This app's lesson pictures, and no other app's (shared/learn/pictures.tsx says why).
addPictureGroup('hub', () => import('../../../shared/learn/pictures/hub'));

export interface SettingsScreenProps {
  state: MdpState;
  actions: MdpActions;
  sbg?: SbgClient | null;
  /** 2026-12-05 — "People on the floor" asked for by its notice (`?go=people`), and when: opened once, then let go. */
  peopleAsk?: number | null;
  onPeopleShown?: () => void;
  /** 2026-12-09 — its name, asked for by the notice that SeeBuyGet refused a name (`?go=name`): opened once, then let go. */
  nameAsk?: number | null;
  onNameShown?: () => void;
  /** 2026-12-09 (w6-hub round 2) — its pin, asked for by the notice sent with its papers from its address (`?go=pin`): opened once. */
  pinAsk?: number | null;
  onPinShown?: () => void;
  /** 2026-12-10 — its clock, asked for by the notice that the clock its owner chose is no longer its country's (`?go=clock`). */
  clockAsk?: number | null;
  onClockShown?: () => void;
  /** 2026-12-15 — a lesson asked for by a link (a practice round coming back): Learn opens at it. */
  lessonAsk?: LessonAsk | null;
  /** 2026-12-24 — the code of a television, scanned with the phone's own camera: the sheet that connects it opens with it, once. */
  screenAsk?: ScreenAsk | null;
  onScreenShown?: () => void;
}

/**
 * 2026-12-08 — THE HUB'S SETTINGS, ON A SCREEN OF THEIR OWN (hub plan part 1: "Hub settings become one screen opened from the
 * account menu. Its cards read only when opened. Home keeps the work."): its bays, its place, what it does, its tools, the zones
 * it serves, its place on the road, its hours, its carriers, its people and its fee. Each card reads what it shows when this
 * screen opens — not every time the floor is looked at. Its people read them; its owner changes them.
 */
export function SettingsScreen({ state, actions, sbg, peopleAsk, onPeopleShown, nameAsk, onNameShown, pinAsk, onPinShown, clockAsk, onClockShown, lessonAsk = null, screenAsk = null, onScreenShown }: SettingsScreenProps) {
  const t = useT();
  const [priceOpen, setPriceOpen] = useState(false);
  const [nameOpen, setNameOpen] = useState(false);
  // 2026-12-09 — SeeBuyGet refused the hub's name: its notice opens the name here, in one tap, to choose another. The owner's.
  useEffect(() => {
    if (nameAsk == null) return;
    if (!state.staff) setNameOpen(true);
    onNameShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nameAsk]);
  // 2026-12-09 (w6-hub round 2) — its own pin: dropped or moved here; the notice sent with its papers from its address opens it.
  const [pinOpen, setPinOpen] = useState(false);
  // 2026-12-10 (w6-hub round 3) — its typed address, changed here: placed again by the same search as at sign-up.
  const [addressOpen, setAddressOpen] = useState(false);
  useEffect(() => {
    if (pinAsk == null) return;
    if (!state.staff) setPinOpen(true);
    onPinShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinAsk]);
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
  // 2026-12-08 — the hub's owner and its supervisors run the floor: its people and its cut-off times (hub plan part 7, D6).
  const hand = handOnFloor(state.staff);
  const runs = runsTheFloor(state.staff);
  const roleWords = hubRoleWords(t);
  // 2026-12-09 — made a clerk while the people were open (the hub's live view, weakness A): they close; the phone says why.
  useEffect(() => {
    if (!runs) setPeopleOpen(false);
  }, [runs]);

  return (
    <div class="scr">
      <h1 class="scr__title">{t('mdp.settings.title')}</h1>
      <p class="scr__lede">{t(state.staff ? 'mdp.settings.ledeStaff' : 'mdp.settings.lede')}</p>

      {/* 2026-12-09 — its name (hubs as shops): the owner's to change, once every 30 days; the former one beside it for 90 days. */}
      {state.staff ? null : (
        <Card title={t('mdp.name.card')}>
          <p class="card__note">{hub?.name ?? ''}</p>
          {hub?.formerly ? <p class="card__note">{t('shop.formerly', { name: hub.formerly })}</p> : null}
          <Button variant="link" icon="edit" full={false} onClick={() => setNameOpen(true)}>
            {t('mdp.name.open')}
          </Button>
        </Card>
      )}

      {/* 2026-12-08 — where the bags for each next stop stand, by the name the hub gives the place. */}
      <HubBaysCard sbg={sbg ?? null} mdpId={hub?.mdpId} hubName={hub?.name ?? ''} staff={Boolean(state.staff)} onPrint={actions.showPage} />
      {/* 2026-12-08 — by when the bags for each next stop leave, on each weekday (hub plan part 5, D9): beside its bays. */}
      <HubCutOffsCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={!runs} owner={!state.staff} clockAsk={clockAsk ?? null} {...(onClockShown ? { onClockShown } : {})} />
      {/* 2026-12-08 — its level and bag size (hub plan part 3): worked out, never chosen; doors and bag size said by its owner. */}
      <HubLevelCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={Boolean(state.staff)} />

      {hub?.location ? (
        <Card title={t('mdp.home.whereHub')}>
          {/* 2026-12-24 — its address first, as in the Store app: the three words under the map say the same place without a street.
              2026-12-10 (w6-hub round 3) — the one it typed, changed here by its owner and placed again as at sign-up. */}
          {hub.address ? <p class="t-body">{t('mdp.address.now', { address: hub.address })}</p> : null}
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
          {/* 2026-12-09 (w6-hub round 2) — placed from its address at sign-up: said, with its own pin one tap away (the owner's). */}
          {hub.locatedBy === 'address' ? <Note tone="info" icon="pin" title={t('mdp.pin.fromAddress')} /> : null}
          {/* 2026-12-13 — the town it stands in: what senders and receivers read with its name on a parcel's way. */}
          {hubTownOf(hub) ? <p class="card__note">{t('mdp.address.townNow', { town: hubTownOf(hub)! })}</p> : null}
          {state.staff ? null : (
            <div class="btnrow">
              <Button variant="link" icon="pin" full={false} onClick={() => setPinOpen(true)}>
                {t(hub.locatedBy === 'address' ? 'mdp.pin.drop' : 'mdp.pin.move')}
              </Button>
              <Button variant="link" icon="edit" full={false} onClick={() => setAddressOpen(true)}>
                {t('mdp.address.open')}
              </Button>
            </div>
          )}
        </Card>
      ) : null}

      <HubCounterCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={Boolean(state.staff)} currency={hub?.currency} />
      {/* 2026-11-13 — its tools: what its floor can lift and weigh decides what it takes (the owner: "shop and hub tools"). */}
      <HubToolsCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={Boolean(state.staff)} upload={(file) => actions.uploadPhoto(file, 'kyc_licence')} />

      {/* 2026-11-09 — the zones it serves (a net of hubs): the one it stands in, and zones near it its owner adds. */}
      <ZonesServedCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={Boolean(state.staff)} />
      {/* 2026-11-12 — its place on the road, once its country's road map of hubs is confirmed. */}
      <HubRoadCard sbg={sbg ?? null} mdpId={hub?.mdpId} />
      {/* When the hub is open and how to reach it: what drivers and stores working with it see; its owner writes it. */}
      <HubReachCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={Boolean(state.staff)} />

      {/* What it moves bags on to other hubs (D11): its pallets, cages and crates; what each holds is worked out. */}
      <CarriersCard sbg={sbg ?? null} mdpId={hub?.mdpId} staff={Boolean(state.staff)} />

      {/* The hub's people work the floor; its fee is the owner's, and its people the owner's and its supervisors' (the server
          refuses a clerk those doors). */}
      {runs ? (
        <Card title={t('mdp.people.row')}>
          <p class="card__note">{t(hand === 'supervisor' ? 'mdp.people.rowSubSupervisor' : 'mdp.people.rowSub')}</p>
          <Button variant="link" icon="person" full={false} onClick={() => setPeopleOpen(true)}>
            {t('mdp.people.open')}
          </Button>
        </Card>
      ) : null}
      {/* 2026-12-09 — the screens on the floor that show the wall board by themselves (weakness A2); 2026-12-24 — connected by the
          code they show. A clerk who scanned one is told who connects it. */}
      {runs ? <WallScreensCard sbg={sbg ?? null} owner={!state.staff} asked={screenAsk} {...(onScreenShown ? { onAsked: onScreenShown } : {})} /> : screenAsk ? <Note tone="info" icon="info" title={t('mdp.wallScreens.clerk')} /> : null}
      {/* 2026-12-27 — the hub's own numbers: a week, a month or a year of parcels in and out. Its owner's and its supervisors'; a clerk is refused and sees no row. */}
      {runs ? <YourNumbers sbg={sbg ?? null} kind="hub" id={hub?.mdpId} /> : null}
      {/* 2026-12-08 — who did how much on the floor (hub plan part 7, D8): everybody's for the owner and supervisors, a clerk's own. */}
      <PeopleCountsCard sbg={sbg ?? null} mdpId={hub?.mdpId} mine={!runs} />
      {/* 2026-12-14 — the hub's lessons, for its owner and each person on its floor as themselves (training, slice 2). */}
      {/* 2026-12-15 — with its practice rounds on these same screens, in the hub's country and money. */}
      <LearnCard sbg={sbg ?? null} who={state.staff?.memberId ?? hub?.mdpId} app="mdp" country={hub?.country} currency={hub?.currency} ask={lessonAsk} />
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
          <Button variant="link" icon="wallet" full={false} onClick={() => actions.go('rates')}>
            {t('mdp.home.feesNear')}
          </Button>
          <Button variant="link" icon="wallet" full={false} onClick={() => setPriceOpen(true)}>
            {t('mdp.home.changeFee')}
          </Button>
        </div>
      </Card>
      )}
      {/* 2026-12-14 — what the hub was paid, this week and last, read from its company's books: its owner's, as its fee is. */}
      {/* 2026-12-15 — and a supervisor's its owner let see it (E9): the server says whether; a clerk is never asked. */}
      {!state.staff || state.staff.role === 'supervisor' ? <HubPaidCard sbg={sbg ?? null} mdpId={hub?.mdpId} supervisor={Boolean(state.staff)} /> : null}

      <PriceSheet open={priceOpen} onClose={() => setPriceOpen(false)} state={state} actions={actions} />
      {state.staff ? null : <HubPinSheet open={pinOpen} onClose={() => setPinOpen(false)} state={state} actions={actions} />}
      {state.staff ? null : <HubAddressSheet open={addressOpen} onClose={() => setAddressOpen(false)} state={state} actions={actions} />}
      {state.staff ? null : (
        <SiteNameSheet
          open={nameOpen}
          onClose={() => setNameOpen(false)}
          current={hub?.name ?? ''}
          standing={{ ...(hub?.renameFrom ? { renameFrom: hub.renameFrom } : {}), ...(hub?.nameRefused ? { nameRefused: hub.nameRefused } : {}) }}
          busy={state.busy === 'name'}
          save={actions.renameHub}
          words={{ title: t('mdp.name.title'), label: t('mdp.name.label'), hint: t('mdp.name.hint'), save: t('mdp.name.save') }}
          doneLabel={t('mdp.wallScreens.done')}
        />
      )}
      <PeopleSheet
        open={peopleOpen}
        onClose={() => setPeopleOpen(false)}
        api={actions.people}
        words={hand === 'supervisor' ? HUB_PEOPLE_WORDS_SUPERVISOR : HUB_PEOPLE_WORDS}
        statePrefix="mdp.people.state"
        roles={{ as: hand === 'supervisor' ? 'supervisor' : 'owner', said: roleWords }}
        // 2026-12-09 — somebody added or taken out on another phone: the open list reads again (weakness A2, follow-up c).
        liveNames={PEOPLE_LIVE}
      />
    </div>
  );
}

/**
 * 2026-12-09 (w6-hub round 2) — THE HUB'S OWN PIN, dropped on the map at its door (as a shop drops its own): where drivers are sent.
 * The map opens where the phone is; a pin is dropped by hand, never set for them. A hub that signed up from its address is approved
 * once it has dropped it.
 */
export function HubPinSheet({ open, onClose, state, actions }: { open: boolean; onClose: () => void; state: MdpState; actions: Pick<MdpActions, 'setHubLocation'> }) {
  const t = useT();
  const hub = state.hub;
  const [pin, setPin] = useState<GeoPoint | null>(null);
  useEffect(() => {
    if (open) setPin(null);
  }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title={t('mdp.pin.title')}>
      <p class="t-body">{t(hub?.locatedBy === 'address' ? 'mdp.pin.bodyFromAddress' : 'mdp.pin.body')}</p>
      <PinOnMap id="hub-pin-search" title={t('mdp.pin.title')} mapLabel={t('mdp.pin.mapLabel')} pin={pin} onPin={setPin} />
      <div class="scr__cta">
        <Button
          chevron={false}
          disabled={!pin}
          busy={state.busy === 'location'}
          onClick={async () => {
            if (pin && (await actions.setHubLocation(pin.lat, pin.lng))) onClose();
          }}
        >
          {t('mdp.pin.save')}
        </Button>
      </div>
      <Button variant="link" icon="check" onClick={onClose}>{t('mdp.wallScreens.done')}</Button>
    </Sheet>
  );
}

/** 2026-12-13 — the town a hub stands in, as the server reads it (RoutingService.hubTown): its own, else the first zone it gave. */
export function hubTownOf(hub: { town?: string; zones?: string[] } | null | undefined): string | undefined {
  return hub?.town?.trim() || hub?.zones?.[0]?.trim() || undefined;
}

/**
 * 2026-12-10 (w6-hub round 3) — THE HUB'S ADDRESS, changed (as a shop changes its own): placed again by the same address search as at
 * sign-up. An address no search finds is refused, and the sheet stays open with the server's sentence, to type it fuller. A hub with
 * its own pin keeps it; one still placed from its address moves. An approved hub keeps working while SeeBuyGet staff look at it.
 */
export function HubAddressSheet({ open, onClose, state, actions }: { open: boolean; onClose: () => void; state: MdpState; actions: Pick<MdpActions, 'setHubAddress'> }) {
  const t = useT();
  const hub = state.hub;
  const [draft, setDraft] = useState('');
  // 2026-12-13 — the town it stands in, beside its address: said with its name on a parcel's way.
  const [townDraft, setTownDraft] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (open) {
      setDraft(hub?.address ?? '');
      setTownDraft(hubTownOf(hub) ?? '');
      setFailed(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const typed = draft.trim();
  const town = townDraft.trim().replace(/\s+/g, ' ');
  const townMoved = town !== (hubTownOf(hub) ?? '');
  return (
    <Sheet open={open} onClose={onClose} title={t('mdp.address.title')}>
      <div class="field">
        <label class="field__label" for="hub-address">{t('mdp.address.label')}</label>
        <input id="hub-address" class="input" value={draft} onInput={(e) => setDraft(e.currentTarget.value)} autocomplete="street-address" />
      </div>
      <div class="field">
        <label class="field__label" for="hub-town">{t('mdp.address.town')}</label>
        <input id="hub-town" class="input" maxLength={60} value={townDraft} onInput={(e) => setTownDraft(e.currentTarget.value)} autocomplete="address-level2" />
        <p class="hint">{t('mdp.address.townHint', { name: hub?.name ?? '' })}</p>
      </div>
      <p class="hint">{t(hub?.locatedBy === 'address' ? 'mdp.address.hintFromAddress' : 'mdp.address.hintPinned')}</p>
      {hub?.vetting?.state === 'approved' ? <p class="hint">{t('mdp.address.looked')}</p> : null}
      {/* The server's own sentence: it names the address no map found and what to type instead (street and town, or the nearest town). */}
      {failed && state.error ? <ErrorNote error={state.error} asSaid /> : null}
      <div class="scr__cta">
        <Button
          chevron={false}
          disabled={!typed || (townMoved && !town) || (typed === (hub?.address ?? '') && !townMoved)}
          busy={state.busy === 'address'}
          onClick={async () => {
            // Its town sent only when changed: an unchanged one is kept as it is.
            if (await actions.setHubAddress(typed, ...(townMoved ? [town] : []))) onClose();
            else setFailed(true);
          }}
        >
          {t('mdp.address.save')}
        </Button>
      </div>
      <Button variant="link" icon="check" onClick={onClose}>{t('mdp.wallScreens.done')}</Button>
    </Sheet>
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
      <Button variant="link" icon="close" onClick={onClose}>
        {t('mdp.home.feeSheetKeep')}
      </Button>
    </Sheet>
  );
}
