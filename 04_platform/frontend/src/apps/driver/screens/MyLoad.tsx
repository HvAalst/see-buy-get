import { Fragment, type ComponentChildren } from 'preact';
import { Button, Card, DocumentButton, ErrorNote, HubReach, Icon, Note, OpenInMaps, Pill, Sheet, type IconName } from '../../../shared/ui';
import { FiscalCodeLines } from '../../../shared/ui/FiscalCodes';
import { hasInstructions } from '../../../shared/instructions';
import { InstructionsBlock } from '../../../shared/InstructionsBlock';
import { keepFile, keptFile } from '../../../shared/keptFiles';
import { invoicePaperRef, keepPaper, keptPaper, manifestPaperRef, noteMark } from '../../../shared/keptPapers';
import { LoadWorkSummary } from '../../../shared/load-work/LoadWorkSummary';
import { MessageAboutLoad } from '../../../shared/LoadContact';
import { packagesLine } from '../../../shared/packages/PackageList';
import { paidDirectLine } from '../../../shared/paidDirect';
import type { PassageKind } from '../../../shared/passages';
import { readerLocale, useT, type Translate } from '../../../shared/i18n';
import { cash, claimControl } from '../logic';
import { loadGroup, loadStep, loadWaits } from '../my-loads';
import type { Claimable } from '../types';
import type { DriverActions, DriverState } from '../useDriverApp';
import { DoorHoursRow } from './DoorHours';
import { heldNow, HeldStrip } from './HeldStrip';
import { lateOf, LateStrip } from './LateStrip';
import { PassageStrip } from './PassageStrip';
import { shopChoiceLine } from './ShopClosedSheet';

/*
 * 2026-12-27 — ONE LINE A LOAD, AND THE LOAD IN ITS SLIDE-UP (the owner: "In the driver app, the info of a freight is to much to list them
 * on the tab. Make it rather a list with a search filter and open the details in a slide up."). The common practice of a driver's app: a
 * list of jobs short enough to choose from, and the job on a tap. The line says which load it is, where to, what it pays, and the first
 * thing that waits. Everything else about it, what to do about it and its papers are on its sheet, with the one next step held at its foot.
 */

/** How many kilos, as the reader writes a number. */
const kilos = (kg: number) => `${kg.toLocaleString(readerLocale(), { maximumFractionDigits: 2 })} kg`;

/** 2026-12-12 (part 7's W3) — the release by customs as the load says it, with the clearing agent's company. */
export function releaseWords(r: NonNullable<Claimable['borderRelease']>, t: Translate): string {
  const date = new Date(r.at).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
  return r.place ? t('driver.loads.releasedAt', { place: r.place, date, reference: r.reference, agent: r.agent }) : t('driver.loads.released', { date, reference: r.reference, agent: r.agent });
}

/** Where it is from and where it goes. In the list each on one line, and one that is with the driver says only where to. */
function LoadWay({ claim: c, short = false }: { claim: Claimable; short?: boolean }) {
  const t = useT();
  const from = c.pickupLabel !== 'on board' && !(short && loadGroup(c) === 'aboard') ? c.pickupLabel : '';
  return (
    <span class={short ? 'loadway loadway--short' : 'loadway'}>
      {from ? (
        <>
          <span class="loadway__w">{t('driver.loads.from')}</span>
          <span class="loadway__at">{from}</span>
        </>
      ) : null}
      <span class="loadway__w">{t('driver.loads.to')}</span>
      <span class="loadway__at">{c.destLabel}</span>
    </span>
  );
}

/** A load in the list: one line to choose from, and a tap opens it. */
export function LoadRow({ claim: c, state, onOpen }: { claim: Claimable; state: DriverState; onOpen: () => void }) {
  const t = useT();
  const step = loadStep(c, t);
  const waits = loadWaits(c, state, t);
  const pays = c.lockedPrice != null ? cash(c.lockedPrice, c.currency ?? state.session.currency) : null;
  return (
    <button type="button" class="row loadrow" onClick={onOpen}>
      <span class="row__ic">
        <Icon name={c.kind === 'tote' ? 'box' : 'truck'} size={24} />
      </span>
      <span class="row__body">
        <span class="loadrow__top">
          <span class="load__ref">{c.code ?? c.ref}</span>
          <Pill tone={step.tone} dot>
            {step.say}
          </Pill>
        </span>
        <LoadWay claim={c} short />
        <span class="load__meta">{[kilos(c.weightKg), pays].filter(Boolean).join(' · ')}</span>
        {waits.length ? (
          <span class="loadrow__waits">
            <Icon name="warning" size={18} />
            <span>
              <span class="loadrow__say">{waits[0].say}</span>
              {waits.length > 1 ? <span class="loadrow__more">{t('driver.loads.moreWaits', { n: waits.length - 1 })}</span> : null}
            </span>
          </span>
        ) : null}
      </span>
      <span class="row__end">
        <Icon name="chevronRight" size={22} />
      </span>
    </button>
  );
}

/** What a load's sheet opens over itself: each is one of the loads screen's own sheets. */
export interface LoadActs {
  /** Take a bag on board: its tag and its seal. */
  take: () => void;
  /** The checks at the pickup or at the door; or straight to "I cannot take it" and "I could not deliver". */
  gate: (start?: 'hand' | 'fail') => void;
  temp: () => void;
  passage: (kind: PassageKind) => void;
  broken: () => void;
  authority: () => void;
  paid: () => void;
  tamper: () => void;
  readSeal: () => void;
  reportBag: () => void;
  showTag: () => void;
  shop: (shut: boolean) => void;
}

/** One thing a load says, with its sign. */
function Fact({ icon, children, warn = false }: { icon: IconName; children: ComponentChildren; warn?: boolean }) {
  return (
    <p class={warn ? 'meta meta--warn' : 'meta'}>
      <Icon name={icon} size={21} class="meta__ic" />
      <span>{children}</span>
    </p>
  );
}

/** What can be done, or read, about a load: a line each, one under another, under a heading where there is one. Nothing where there is none. */
function Acts({ title, children }: { title?: string; children: ComponentChildren }) {
  return (
    <section class="loadsheet__part">
      {title ? <h3 class="loadsheet__h">{title}</h3> : null}
      <div class="loadcard">
        <div class="loadcard__acts">{children}</div>
      </div>
    </section>
  );
}

/** A load, opened from the list: what waits, what it is, what to do about it, its papers — and the next step at its foot. */
export function LoadSheet({ claim: c, state, actions, hasBadge, acts, onClose, children }: { claim: Claimable | null; state: DriverState; actions: DriverActions; hasBadge: boolean; acts: LoadActs; onClose: () => void; children?: ComponentChildren }) {
  const t = useT();
  if (!c) return null;
  const control = claimControl(c);
  const step = loadStep(c, t);
  const driving = control === 'deliver';
  const collecting = control === 'pickup';
  const code = c.code ?? c.ref;
  const money = c.currency ?? state.session.currency;
  const did = state.driver?.did;
  const packs = packagesLine(c, t);
  const late = driving && lateOf(c, state) !== null;
  const held = driving && heldNow(c, state) !== undefined;
  const cold = driving && c.tempBand ? <TempStrip claim={c} onLog={acts.temp} /> : null;
  const shopAsks = control === 'onboard' && c.kind === 'tote' && c.destShop && !c.shopChoice?.settled;
  const bagHere = c.kind === 'tote' && !c.held && control === 'onboard';
  const busy = state.busy === `freight:${c.ref}` || state.busy === `load:${c.ref}`;
  // THE ONE NEXT STEP, filled and always in sight. A load held under the tamper protocol opens its checks all the same: they say why it waits.
  const main =
    control === 'load' ? (
      <Button busy={busy} disabled={!hasBadge} onClick={acts.take}>
        {t('driver.loads.loadOn')}
      </Button>
    ) : collecting || driving ? (
      <Button busy={busy} onClick={() => acts.gate()}>
        {t(collecting ? 'driver.loads.pickup' : 'driver.loads.deliver')}
      </Button>
    ) : bagHere && c.bagSeal && !c.bagSeal.taken ? (
      <Button onClick={acts.readSeal}>{t('driver.bag.read')}</Button>
    ) : null;
  const papers = collecting || driving;

  return (
    <Sheet open onClose={onClose} title={code}>
      {/* Another load opened from here (a notice about it): the sheet stays, everything in it is the other load's. */}
      <Fragment key={c.ref}>
      <div>
        <Pill tone={step.tone} dot>
          {step.say}
        </Pill>
      </div>
      <LoadWay claim={c} />

      {/* WHAT WAITS STANDS FIRST, each with what to do about it. */}
      {loadWaits(c, state, t)
        .filter((w) => !w.own)
        .map((w) => (
          <Fact key={w.key} icon="warning" warn>
            {w.say}
          </Fact>
        ))}
      {collecting && c.fiscalCodes?.length && c.fiscalWordAwaited ? <Note tone="warn" icon="warning" title={t('driver.loads.senderWordTitle')} detail={t('driver.loads.senderWordDetail')} /> : null}
      {late || held || (cold && c.tempBreached) ? (
        <Acts>
          {late ? <LateStrip claim={c} state={state} actions={actions} onDeliver={() => acts.gate()} /> : null}
          {held ? <HeldStrip claim={c} state={state} actions={actions} onSay={acts.authority} /> : null}
          {c.tempBreached ? cold : null}
        </Acts>
      ) : null}
      {/* 2026-11-06 — its shop closed, or found shut: another shop near it, its buyers choosing from the driver's pick. */}
      {shopAsks ? (
        <Acts>
          {c.shopChoice ? (
            <p class="hint loadcard__part">{shopChoiceLine(c.shopChoice, t as never)}</p>
          ) : c.destShop!.closed ? (
            <>
              <div class="loadcard__part">
                <Note tone="warn" icon="warning" title={t('driver.shopClosed.title', { shop: c.destShop!.name })} detail={t('driver.shopClosed.detail')} />
              </div>
              <Button variant="link" icon="search" onClick={() => acts.shop(false)}>
                {t('driver.shopClosed.find')}
              </Button>
            </>
          ) : (
            <Button variant="link" icon="home" onClick={() => acts.shop(true)}>
              {t('driver.shopClosed.shut')}
            </Button>
          )}
        </Acts>
      ) : null}

      {/* WHAT IT IS. */}
      <div class="loadsheet__facts">
        {/* S34 — the locked earning rides on the load, so a driver always sees what this job pays. */}
        {c.lockedPrice != null ? (
          <Fact icon="wallet">
            <b>{t('driver.loads.youEarn', { amount: cash(c.lockedPrice, money) })}</b>
          </Fact>
        ) : null}
        {/* A match: the shipper pays the driver directly — and, once said, that it did (2026-10-27). */}
        {c.paidByShipper ? <Fact icon="wallet">{c.paidDirect ? paidDirectLine(c.paidDirect, t, money) : t('driver.paidByShipper')}</Fact> : null}
        {/* …and what drivers say of this shipper that it answers. */}
        {c.shipperDisputed && !c.paidDirect ? <Fact icon="info">{t('common.paidDirect.shipperDisputed', { n: c.shipperDisputed })}</Fact> : null}
        {/* 2026-12-24 — how many packages, of what kind, and the floor they take: what to look for, and room for. */}
        <Fact icon="weight">{[kilos(c.weightKg), packs].filter(Boolean).join(' · ')}</Fact>
        {/* 2026-12-22 — who it is for: with several small packages aboard, which goes to whom. */}
        {c.forName && c.marking !== 'name' ? <Fact icon="person">{t('driver.loads.forWhom', { name: c.forName })}</Fact> : null}
        {/* …and how its packages are told apart: our label with this load's code, the receiver's name on each, or the sender's own labels. */}
        {c.labelled ? <Fact icon="box">{t('driver.loads.labelled', { code: c.code ?? '' })}</Fact> : null}
        {c.marking === 'name' && c.forName ? <Fact icon="box">{t('driver.loads.named', { name: c.forName })}</Fact> : null}
        {c.marking === 'own' ? <Fact icon="box">{t('driver.loads.ownLabels')}</Fact> : null}
        {/* 2026-12-25 — the door it goes to: when goods are received there, and whether it is open now. */}
        <DoorHoursRow door={c.destDoor} />
        {/* 2026-11-03 — a load kept cold, before it is collected: the range, so the body is cooled to it first. */}
        {collecting && c.tempBand ? <Fact icon="info">{t('driver.loads.tempBeforePickup', { min: c.tempBand.minC, max: c.tempBand.maxC })}</Fact> : null}
        {/* 2026-12-12 (part 7's W3) — released by customs at the border, so the driver goes on; box 13 of the kept note says it too. */}
        {c.borderRelease ? <Fact icon="check">{releaseWords(c.borderRelease, t)}</Fact> : null}
        {c.throughTo ? <Fact icon="route">{t('driver.loads.wholeBag', { final: c.throughTo })}</Fact> : null}
        {c.returnOf ? <Fact icon="repeat">{t('driver.loads.returnOf', { code: c.returnOf.code })}</Fact> : null}
        {/* FP5 — not their choice: said plainly, with whose it was. */}
        {c.assignedBy ? <Fact icon="person">{t('driver.loads.assignedBy', { name: c.assignedBy.name ?? t('driver.loads.theOffice') })}</Fact> : null}
      </div>
      {/* FP7 — what the sender wrote for the door, and the number to ring there. */}
      {hasInstructions(c.instructions) ? (
        <Card title={t('common.instructions.title')} tone="soft">
          <InstructionsBlock view={c.instructions} />
        </Card>
      ) : null}
      {/* 2026-11-13 — what it takes to move it (unusual loads). */}
      {c.work ? (
        <Card title={t('work.title')} tone="soft">
          <LoadWorkSummary work={c.work} />
        </Card>
      ) : null}

      {/* WHAT CAN BE DONE ABOUT IT, on the way. */}
      {papers || c.pickupLocation || c.pickupHub || c.destHub || bagHere ? (
        <Acts>
          {/* G3 — before pickup, turn-by-turn to the pickup point. */}
          {(collecting || control === 'load') && c.pickupLocation ? <OpenInMaps point={c.pickupLocation} label={t('driver.navigateTo', { label: c.pickupLabel })} /> : null}
          {/* A bag to collect at a hub, or going to one: whether it is open, who to ask for, where to come in, a button to call it. */}
          {control === 'load' && c.pickupHub ? <HubReach hub={c.pickupHub} /> : null}
          {control === 'onboard' && c.destHub ? <HubReach hub={c.destHub} /> : null}
          {/* 2026-12-23 — a word to whoever sent it, from when it is taken: the one chat about the load. */}
          {papers && c.canMessage ? <MessageAboutLoad chats={actions.chatApi} freightId={c.ref} to="sender" /> : null}
          {/* S33b — an in-transit cold-chain load: the band to keep, the last reading, and to log one. */}
          {c.tempBreached ? null : cold}
          {/* Round 14 — on the road: at a border post, cleared it, at a hub. */}
          {driving && c.passage ? <PassageStrip claim={c} state={state} onSay={acts.passage} onBroken={acts.broken} /> : null}
          {/* A match (the user, 2026-10-27: "Driver ticks 'paid'"): once the shipper has paid, the driver says so — on the record for both. */}
          {papers && c.paidByShipper && !c.paidDirect && c.lockedPrice != null ? (
            <Button variant="link" icon="wallet" onClick={acts.paid}>
              {t('common.paidDirect.ask')}
            </Button>
          ) : null}
          {/* 2026-12-04 — a bag's tag shown on this phone, for the shop or hub it is handed to when the one on the bag is lost or will not scan. */}
          {bagHere ? (
            <Button variant="link" icon="badge" onClick={acts.showTag}>
              {t('common.sticker.showTag')}
            </Button>
          ) : null}
        </Acts>
      ) : null}

      {papers ? (
        <Acts title={t('driver.loads.papersTitle')}>
          {/* 2026-11-23 — Romania's UIT or Bulgaria's UTN, to show at a check; one that ran out, said. */}
          {c.fiscalCodes?.length ? (
            <div class="loadcard__part">
              <FiscalCodeLines cards={c.fiscalCodes} title={t('common.fiscal.showTitle')} compliance={c.fiscalCompliance} />
            </div>
          ) : null}
          {/* FP2 — the consignment note travels with the load; the driver can show it at any gate. */}
          <DocumentButton label={t('common.cmr.open')} title={t('common.cmr.title')} fetch={() => actions.freightNote(c.ref)} kept={did ? { get: () => keptPaper(did, c.ref), put: (html) => keepPaper(did, c.ref, html, noteMark(c)) } : undefined} />
          {/* 2026-12-24 — the packing list its sender attached, kept on the phone with the note. */}
          {c.ownPackingList ? <DocumentButton label={t('packages.own.theirs')} title={t('packages.own.title', { code })} fetch={() => actions.freightPackingList(c.ref)} kept={did ? { file: () => keptFile(did, c.ref), putFile: (blob) => void keepFile(did, c.ref, blob, c.ownPackingList!.at) } : undefined} /> : null}
          {/* Round 38 — across a border, from pickup on: the invoice the officer asks for, kept on the phone with the note. */}
          {c.invoiceToShow ? <DocumentButton label={t('driver.invoice.open')} title={t('driver.invoice.title')} fetch={() => actions.freightInvoice(c.ref)} kept={did ? { get: () => keptPaper(did, invoicePaperRef(c.ref)), put: (html) => keepPaper(did, invoicePaperRef(c.ref), html, c.status) } : undefined} /> : null}
          {/* 2026-11-10 — between Kenya and Ethiopia, from pickup on: the border manifest for Moyale and the checkpoints. */}
          {c.borderManifest?.toShow ? <DocumentButton label={t('driver.manifest.open')} title={t('driver.manifest.title')} fetch={() => actions.freightManifest(c.ref)} kept={did ? { get: () => keptPaper(did, manifestPaperRef(c.ref)), put: (html) => keepPaper(did, manifestPaperRef(c.ref), html, c.status) } : undefined} /> : null}
        </Acts>
      ) : null}

      {papers || (bagHere && c.bagSeal) ? (
        <Acts title={t('driver.loads.wrongTitle')}>
          {/* Held by the police or customs on the road. Held now, it stands at the top with the way to say it was let go. */}
          {driving && !held ? <HeldStrip claim={c} state={state} actions={actions} onSay={acts.authority} /> : null}
          {/* Round 35 — the wrap cut, the load opened: held where it is, operations told. */}
          {papers && !c.held ? (
            <Button variant="link" icon="warning" onClick={acts.tamper}>
              {t('driver.tamper.open')}
            </Button>
          ) : null}
          {bagHere && c.bagSeal ? (
            <Button variant="link" icon="warning" onClick={acts.reportBag}>
              {t('driver.bag.report')}
            </Button>
          ) : null}
          {/* FP8, FP3b — the other two endings, where they are looked for: not only at the foot of the long form of the checks. */}
          {papers ? (
            <Button variant="link" icon={collecting ? 'close' : 'warning'} onClick={() => acts.gate(collecting ? 'hand' : 'fail')}>
              {t(collecting ? 'driver.loads.handBackOpen' : 'driver.loads.couldNotDeliver')}
            </Button>
          ) : null}
        </Acts>
      ) : null}

      <Button variant="link" icon="close" onClick={onClose}>
        {t('driver.close')}
      </Button>
      {main || state.error ? (
        <div class="loadsheet__foot">
          {/* What went wrong with the last thing done is said here, beside the button: the screen that says it is under this sheet. */}
          {state.error ? <ErrorNote error={state.error} onRetry={actions.refresh} /> : null}
          {main}
          {control === 'load' && !hasBadge ? <p class="hint">{t('driver.loads.noBadgeDetail')}</p> : null}
        </div>
      ) : null}
      </Fragment>
      {children}
    </Sheet>
  );
}

/** S33b — the cold-chain strip of an in-transit load: the safe band, the last reading, and a log control. */
function TempStrip({ claim, onLog }: { claim: Claimable; onLog: () => void }) {
  const t = useT();
  const band = claim.tempBand!;
  const breached = claim.tempBreached;
  return (
    <div class={`temp-strip${breached ? ' temp-strip--breach' : ''}`}>
      <span class="temp-strip__info">
        <Icon name={breached ? 'warning' : 'info'} size={20} class={breached ? 'temp-strip__ic' : 'passage-strip__ic'} />
        <span>
          {t(breached ? 'driver.loads.tempBreachedKeep' : 'driver.loads.tempKeep', { min: band.minC, max: band.maxC })}
          {claim.lastTempC != null ? t('driver.loads.tempLast', { temp: claim.lastTempC }) : ''}
        </span>
      </span>
      <Button variant="link" icon="edit" full={false} onClick={onLog}>
        {t('driver.loads.logTemp')}
      </Button>
    </div>
  );
}
