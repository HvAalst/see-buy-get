import type { ComponentChildren } from 'preact';
import { countryNameIn } from '../../documents/documents';
import { addEnglish, getLocale, readerLocale, useT, wordsOf } from '../../i18n';
import { enTowerAll } from '../../i18n/catalogs/en.tower';
import { cash } from '../../money';
import { Icon } from '../../ui';
import { ctag } from '../../ui/ctag';
import { Screen, type PictureSet } from '../pictures';

/*
 * 2026-12-14 — pictures for the staff lessons' pages (../pictures.tsx says what a picture is): the console's own screens
 * (apps/tower/screens), drawn with the console's classes (shared/console.css, which every console loads) and its own words,
 * with example people, places and amounts. A list the console draws as a table is drawn here as its rows stacked, the way a
 * narrow console shows it; the photographs staff read are drawn as their frames.
 */
addEnglish(enTowerAll);
wordsOf('tower', 'tower-business');

/** Example data: people, places and codes as the console shows them. Never words. */
const ASKED = 'Peter K.';
const ME = 'Amina W.';
const FLEET = 'Kilima Movers';
const DRIVER = 'Amos K.';
const SHOP = 'Duka la Amani';
const PARCEL = 'TRY001';
const nothing = () => undefined;

/** A moment as the console writes it, in the reader's language. */
const when = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });
/** A day as the console writes it. */
const day = (iso: string) => new Date(iso).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
const country = (code: string) => countryNameIn(code, getLocale());
const KES = (n: number) => cash(n, 'KES');

/** A photograph staff open, as its frame: what it shows is the person's own, never drawn here. */
function Shot({ icon }: { icon: 'person' | 'badge' | 'home' }) {
  return (
    <button type="button" class="cons__shot" onClick={nothing}>
      <Icon name={icon} size={82} />
    </button>
  );
}

/* ------------------------------------------------------------------------------------------ everybody's lesson -- */

/** "Files, and sharing outside": a file a colleague asked to share, waiting for a second member of staff (FileSheet). */
function FileOutside() {
  const t = useT();
  return (
    <Screen>
      <div class="twr-panelend">
        <span class={ctag('warn')}>{t('tower.files.tag.waiting')}</span>
        <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={nothing}>
          {t('tower.imports.paper.open')}
        </button>
      </div>
      <dl class="cons__facts">
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.files.f.kind')}</dt>
          <dd class="cons__factv">{t('tower.files.kind.poster')}</dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.files.fact.version')}</dt>
          <dd class="cons__factv">{`${t('tower.files.version', { n: 2 })} · PDF`}</dd>
        </div>
      </dl>
      <h3 class="cons__sub">{t('tower.files.outside.title')}</h3>
      <p class="cnote">{t('tower.files.outside.waiting', { n: 2, asked: ASKED, when: when('2026-12-10T09:30:00Z') })}</p>
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={nothing}>
          {t('tower.files.outside.approve')}
        </button>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
          {t('tower.files.outside.decline')}
        </button>
      </div>
    </Screen>
  );
}

/** "Hard choices, and stopping a fleet": the words the fleet reads, and the day we look again, before it can go (StopSteps, 2027-01-01). */
function FleetStop() {
  const t = useT();
  return (
    <Screen>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.st.titleOf', { name: FLEET })}</span>
          <span class={ctag('ok')}>{t('tower.fleets.step.active')}</span>
        </div>
        <h3 class="cons__sub">{t('tower.st.words')}</h3>
        <label class="cfield">
          <span class="cfield__label">{t('tower.st.reason')}</span>
          <textarea class="ctextarea" rows={2} readOnly />
        </label>
        <p class="chint">{t('tower.st.reason.hint')}</p>
        <label class="cfield">
          <span class="cfield__label">{t('tower.st.look')}</span>
          <input class="cinput" value={t('tower.st.days', { n: 7, day: day('2027-01-08T12:00:00Z') })} readOnly />
        </label>
        <p class="cnote">{t('tower.st.wants.reason')}</p>
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--danger cbtn--sm" disabled onClick={nothing}>
            {t('tower.st.do.fleet')}
          </button>
        </div>
      </section>
    </Screen>
  );
}

/* ------------------------------------------------------------------------------------- a country's administrator -- */

/** "Two people raise a country": a colleague's proposal waiting for a second person (PresenceScreen, Waiting). */
function Proposal() {
  const t = useT();
  return (
    <Screen>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.presence.waitingTitle')}</span>
          <span class={ctag('warn')}>{t('tower.presence.waitingCount', { n: 1 })}</span>
        </div>
        <div>
          <div class="ctbl__strong">{country('UG')}</div>
          <div class="ctbl__sub">UG</div>
          <div>{t('tower.presence.proposal.line', { level: t('tower.presence.level.matched'), gains: t('tower.presence.cap.takeIn') })}</div>
          <div class="ctbl__sub">{t('tower.presence.proposal.by', { who: ASKED, when: when('2026-12-13T08:15:00Z'), expires: when('2026-12-20T08:15:00Z') })}</div>
        </div>
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={nothing}>
            {t('tower.presence.approve')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
            {t('tower.presence.decline')}
          </button>
        </div>
      </section>
    </Screen>
  );
}

/** "A paper counts once a second person verified it": one verified, one of your own waiting for somebody else (CompanyRecordScreen). */
function PaperVerify() {
  const t = useT();
  return (
    <Screen>
      <section class="cons__panel cfold--open">
        <button type="button" class="cfold" aria-expanded="true" onClick={nothing}>
          <span class="cfold__body">
            <span class="cons__panelt">{t('tower.company.s.documents')}</span>
          </span>
          <Icon name="chevronRight" size={18} class="cfold__go" />
        </button>
        <div class="cfold__open">
          <div>
            <div class="ctbl__strong">LIC-2026-0412</div>
            <div class="ctbl__sub">{`${t('tower.company.docKind.licence')} · ${t('tower.company.doc.version', { n: 1 })}`}</div>
            <div class="ctbl__sub">{t('tower.company.doc.by', { who: ASKED, when: when('2026-12-08T10:00:00Z') })}</div>
            <span class={ctag('ok')}>{t('tower.company.doc.status.verified', { who: ME })}</span>
          </div>
          <div>
            <div class="ctbl__strong">POL-88213</div>
            <div class="ctbl__sub">{`${t('tower.company.docKind.insurance_policy')} · ${t('tower.company.doc.version', { n: 1 })}`}</div>
            <div class="ctbl__sub">
              <code>{t('tower.company.doc.fingerprint', { fp: '3f9a 1c07 b2e4 8d51…' })}</code>
            </div>
            <div class="ctbl__sub">{t('tower.company.doc.by', { who: ME, when: when('2026-12-14T07:40:00Z') })}</div>
            <span class={ctag('info')}>{t('tower.company.doc.status.awaiting')}</span>
            <div class="twr-panelend">
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
                {t('tower.company.doc.open')}
              </button>
              <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled onClick={nothing}>
                {t('tower.company.doc.verify')}
              </button>
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
                {t('tower.company.doc.reject')}
              </button>
            </div>
            <div class="chint">{t('tower.company.doc.ownUpload')}</div>
          </div>
        </div>
      </section>
    </Screen>
  );
}

/* ---------------------------------------------------------------------------------------------------- vetting -- */

/** "Letting a shop in": the shop's row with the papers it sent, "Let them in" pressed, the licence's last day typed as read (QueuesScreen, ApprovalRowView). */
function LetIn() {
  const t = useT();
  return (
    <Screen>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.approvals.title')}</span>
        </div>
        <div>
          <div class="ctbl__strong">{SHOP}</div>
          <div class="ctbl__sub">Kibera</div>
        </div>
        <dl class="cons__facts">
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.approvals.col.shelf')}</dt>
            <dd class="cons__factv">{t('tower.approvals.slots', { n: 24 })}</dd>
          </div>
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.approvals.col.docs')}</dt>
            <dd class="cons__factv">{t('tower.approvals.nDocs', { n: 3 })}</dd>
          </div>
        </dl>
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--primary cbtn--sm" aria-expanded="true" onClick={nothing}>
            {t('tower.approvals.approve')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
            {t('tower.approvals.refuse')}
          </button>
        </div>
        <div>
          <p class="chint">{t('tower.approvals.whatTheySent')}</p>
          <div class="cons__shots">
            <Shot icon="badge" />
            <Shot icon="person" />
            <Shot icon="home" />
          </div>
        </div>
        <label class="cfield">
          <span class="cfield__label">{t('tower.approvals.licenceUntil')}</span>
          <input class="cinput" type="date" value="2027-06-30" readOnly />
        </label>
        <p class="chint">{t('tower.approvals.licenceHint')}</p>
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={nothing}>
            {t('tower.approvals.approveConfirm')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
            {t('common.close')}
          </button>
        </div>
      </section>
    </Screen>
  );
}

/** "Six things every shop must meet": a shop's row, its own answers in "Kit", its record declared at the end (QueuesScreen, ApprovalRowView). */
function ShopKit() {
  const t = useT();
  const kit = [
    t('tower.approvals.android', { version: 12 }),
    t('tower.approvals.powerYes'),
    t('tower.approvals.hours', { from: '07:00', to: '19:00' }),
    t('tower.approvals.licence', { licence: 'TL-04417' }),
    t('tower.approvals.recordDeclared'),
  ].join(' · ');
  return (
    <Screen>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.approvals.title')}</span>
          <span class="ctbl__sub">{t('tower.approvals.count', { n: 1 })}</span>
        </div>
        <div>
          <div class="ctbl__strong">{SHOP}</div>
          <div class="ctbl__sub">Kibera</div>
        </div>
        <dl class="cons__facts">
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.approvals.col.shelf')}</dt>
            <dd class="cons__factv">{t('tower.approvals.slots', { n: 20 })}</dd>
          </div>
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.approvals.col.kit')}</dt>
            <dd class="cons__factv">{kit}</dd>
          </div>
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.approvals.col.docs')}</dt>
            <dd class="cons__factv">{t('tower.approvals.nDocs', { n: 3 })}</dd>
          </div>
        </dl>
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={nothing}>
            {t('tower.approvals.approve')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
            {t('tower.approvals.refuse')}
          </button>
        </div>
      </section>
    </Screen>
  );
}

/** "Drivers: the record check is a tick of yours": a courier's row, not cleared, "Let them in" held until the tick (QueuesScreen, DriverApplicationRow). */
function DriverTick() {
  const t = useT();
  return (
    <Screen>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.drivers.title')}</span>
          <span class="ctbl__sub">{t('tower.drivers.count', { n: 1 })}</span>
        </div>
        <div>
          <div class="ctbl__strong">{DRIVER}</div>
          <div class="ctbl__sub">{`heavy · KE · ${t('tower.drivers.recordNotClear')}`}</div>
        </div>
        <dl class="cons__facts">
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.drivers.col.licence')}</dt>
            <dd class="cons__factv">DL-558213 · 2029-03-31</dd>
          </div>
          <div class="cons__fact">
            <dt class="cons__factk">{t('tower.drivers.col.papers')}</dt>
            <dd class="cons__factv">{t('tower.drivers.sent', { date: '2026-12-13' })}</dd>
          </div>
        </dl>
        <div>
          <p class="chint">{t('tower.drivers.whatTheySent')}</p>
          <div class="cons__shots">
            <Shot icon="badge" />
            <Shot icon="badge" />
          </div>
        </div>
        <label class="cfield cfield--check">
          <input type="checkbox" checked={false} onChange={nothing} />
          <span>{t('tower.drivers.recordCleared')}</span>
        </label>
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled onClick={nothing}>
            {t('tower.approvals.approve')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
            {t('tower.approvals.refuse')}
          </button>
        </div>
      </section>
    </Screen>
  );
}

/** "Badge photos": the new face and the ID sent, the number typed as read on the card (QueuesScreen, BadgePhotoRowView). */
function BadgePhoto() {
  const t = useT();
  return (
    <Screen>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.badgePhotos.title')}</span>
          <span class="ctbl__sub">{t('tower.badgePhotos.count', { n: 1 })}</span>
        </div>
        <div>
          <div class="ctbl__strong">{DRIVER}</div>
          <div class="ctbl__sub">{`DRV-7CFC59B2 · ${country('KE')}`}</div>
          <div class="ctbl__sub">{`${day('2026-12-13T12:00:00Z')} · ${t('tower.badgePhotos.byOffice', { fleet: FLEET })}`}</div>
        </div>
        <div>
          <p class="chint">{t('tower.badgePhotos.whatWasSent')}</p>
          <div class="cons__shots">
            <Shot icon="person" />
            <Shot icon="badge" />
          </div>
        </div>
        <label class="cfield">
          <span class="cfield__label">{t('tower.badgePhotos.idNumberLabel')}</span>
          <input class="cinput" value="24681357" readOnly />
        </label>
        <p class="ctbl__sub">{t('tower.badgePhotos.idNumberHint')}</p>
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={nothing}>
            {t('tower.badgePhotos.accept')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
            {t('tower.badgePhotos.renewedAsk')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
            {t('tower.badgePhotos.notIt')}
          </button>
        </div>
      </section>
    </Screen>
  );
}

/* ------------------------------------------------------------------------------------------------------ money -- */

/** One payout as the console's list shows it on a narrow screen: payee, how, amount, state, who, and its one next step. */
function Payout({ payee, how, amount, state, who, children }: { payee: string; how: string; amount: string; state: { tone: 'quiet' | 'info'; words: string }; who: string; children: ComponentChildren }) {
  return (
    <div>
      <div class="ctbl__mono">{payee}</div>
      <div class="ctbl__sub">{how}</div>
      <div class="ctbl__strong">{amount}</div>
      <span class={ctag(state.tone)}>{state.words}</span>
      <div class="ctbl__sub">{who}</div>
      <div class="twr-panelend">{children}</div>
    </div>
  );
}

/** "Payouts: a run raises them, a second sends them": the company's cover, the morning run, and a payout to approve (MoneyScreen). */
function Payouts() {
  const t = useT();
  return (
    <Screen>
      <dl class="cons__facts">
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.money.held')}</dt>
          <dd class="cons__factv">{KES(120000)}</dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.money.owed')}</dt>
          <dd class="cons__factv">{KES(84500)}</dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.money.cover')}</dt>
          <dd class="cons__factv">{KES(35500)}</dd>
        </div>
      </dl>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.money.payoutsTitle', { name: 'SeeBuyGet Kenya' })}</span>
          <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={nothing}>
            {t('tower.money.run')}
          </button>
        </div>
        <Payout
          payee="did:sbg:agent:7f3a2c…"
          how={t('tower.money.how.mpesa', { number: '254712***678' })}
          amount={KES(4200)}
          state={{ tone: 'quiet', words: t('tower.money.state.requested') }}
          who={t('tower.money.who.morning')}
        >
          <button type="button" class="cbtn cbtn--sm cbtn--ghost" onClick={nothing}>
            {t('tower.money.act.submit')}
          </button>
        </Payout>
      </section>
    </Screen>
  );
}

/** "With the rail": one M-Pesa answers by itself; one paid by hand is marked by the rail's own answer (MoneyScreen). */
function WithTheRail() {
  const t = useT();
  const sent = { tone: 'info' as const, words: t('tower.money.state.submitted') };
  const who = t('tower.money.who.approved', { raised: ASKED, approved: ME });
  return (
    <Screen>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.money.payoutsTitle', { name: 'SeeBuyGet Kenya' })}</span>
        </div>
        <Payout payee="did:sbg:agent:7f3a2c…" how={t('tower.money.how.mpesa', { number: '254712***678' })} amount={KES(4200)} state={sent} who={who}>
          <span class="ctbl__sub">{t('tower.money.waitsForMpesa')}</span>
        </Payout>
        <Payout payee="did:sbg:fleet:91be04…" how={t('tower.money.how.byHand')} amount={KES(18750)} state={sent} who={who}>
          <button type="button" class="cbtn cbtn--sm cbtn--ghost" onClick={nothing}>
            {t('tower.money.act.settle')}
          </button>
          <button type="button" class="cbtn cbtn--sm cbtn--danger" onClick={nothing}>
            {t('tower.money.act.fail')}
          </button>
        </Payout>
      </section>
    </Screen>
  );
}

/* ---------------------------------------------------------------------------------------------------- support -- */

/** "Cases: take it, write it down, close it with why": a case nobody has yet, opened (CasesScreen, the case's detail). */
function CaseTake() {
  const t = useT();
  return (
    <Screen>
      <h2 class="sheet__title">{`${t('tower.cases.kind.Uncollected')} · ${PARCEL}`}</h2>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class={ctag('info')}>{t('tower.cases.severity.medium')}</span>
          <span class="ctbl__sub">{t('tower.cases.nobody')}</span>
        </div>
        <ol class="chint">
          <li>
            <span class="ctbl__sub">{when('2026-12-12T16:20:00Z')}</span> {t('tower.cases.act.opened')}
          </li>
        </ol>
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={nothing}>
            {t('tower.cases.take')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
            {t('tower.cases.closeCta')}
          </button>
        </div>
      </section>
      <section class="cons__panel">
        <label class="cfield">
          <span class="cfield__label">{t('tower.cases.noteLabel')}</span>
          <textarea class="cinput" rows={2} readOnly />
        </label>
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled onClick={nothing}>
            {t('tower.cases.addNote')}
          </button>
        </div>
      </section>
    </Screen>
  );
}

export const PICTURES: PictureSet = {
  fileOutside: () => <FileOutside />,
  fleetStop: () => <FleetStop />,
  proposal: () => <Proposal />,
  paperVerify: () => <PaperVerify />,
  letIn: () => <LetIn />,
  shopKit: () => <ShopKit />,
  driverTick: () => <DriverTick />,
  badgePhoto: () => <BadgePhoto />,
  payouts: () => <Payouts />,
  withTheRail: () => <WithTheRail />,
  caseTake: () => <CaseTake />,
};
