import { addEnglish, t, wordsOf } from '../../i18n';
import type { MessageKey } from '../../i18n';
import { enBusiness } from '../../i18n/catalogs/en.business';
import { enRefusal } from '../../i18n/catalogs/en.refusal';
import { enTowerBusiness } from '../../i18n/catalogs/en.tower-business';
import { linkRowSays } from '../../archive/documentLink';
import { refusalSays } from '../../refusal';
import { sealStory, sealWhat, type SealView } from '../../seals';
import { ctag, type CtagTone } from '../../ui/ctag';
import { StepList } from '../../ui/StepList';
import { DeskPanel } from '../../../apps/business/screens/DeskScreen';
import { linksTag } from '../../../apps/business/logic';
import type { DeskView } from '../../../apps/business/clearing';
import { Screen, type PictureSet } from '../pictures';

/*
 * 2026-12-25 — PICTURES FOR THE BUSINESS LESSONS' PAGES (../pictures.tsx says what a picture is): the Business app's own
 * screens, drawn from its parts and its classes with example data. The app's words come with them, so a picture shows in the
 * reader's language wherever it is shown (the console carries no Business words of its own). A picture drawn apart in the
 * console is given the console's sheets too (../picture-looks.ts), because these are the console's own classes.
 */
addEnglish({ ...enBusiness, ...enRefusal, ...enTowerBusiness });
wordsOf('business', 'refusal', 'tower-business');

/** Example data: names and codes as the app shows them. Never words. */
const AGENT = 'Kilima Traders';
const PICKUP = 'Noord Fruit';
const NUMBER = 'SL-48261';
const AMINA = 'Amina';

/** A moment so many days from now, as the server sends it: example dates that never look stale. */
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

/** A picture does nothing: a tap here is never asked for. */
const nothing = () => undefined;

const POST_STEPS = ['carrier', 'route', 'goods', 'when', 'value', 'day', 'check'] as const;

/** The paper rows of an export, as its list draws them (ExportsScreen paperRow): a name, a state tag, what was given. */
function paperRow(name: MessageKey, tone: CtagTone, word: MessageKey, sub?: string, who?: string) {
  return (
    <div class="crow">
      <span class="crow__body">
        <span class="crow__top">
          <span class="crow__name">{t(name)}</span>
          <span class={ctag(tone)}>{t(word)}</span>
        </span>
        {sub ? <span class="crow__sub">{sub}</span> : null}
        {who ? <span class="crow__sub">{t('business.exports.papers.accepted', { who })}</span> : null}
      </span>
    </div>
  );
}

const DESK: DeskView = {
  yours: 1,
  rows: [
    { kind: 'export', waiting: 'you', id: 'e1', code: 'EXP-4K7Q', title: 'Noord Fruit', party: AGENT, place: '', country: 'NL', step: 'check_papers', count: 2, since: inDays(-3) },
    { kind: 'import', waiting: 'customs', id: 'i1', code: 'IMP-2M9X', title: AGENT, party: PICKUP, place: '', country: 'KE', step: 'awaiting_release', since: inDays(-2) },
    { kind: 'import', waiting: 'them', id: 'i2', code: 'IMP-7C1D', title: PICKUP, party: AGENT, place: '', country: 'KE', step: 'fee_agreement', since: inDays(-5) },
    { kind: 'export', waiting: 'done', id: 'e2', code: 'EXP-9B3T', title: AGENT, party: PICKUP, place: '', country: 'NL', step: 'loaded', since: inDays(-9) },
  ],
} as unknown as DeskView;

const SEAL: SealView = { sealId: 's1', number: NUMBER, sealClass: 'H', appliedBy: 'sender', state: 'on', writtenAt: inDays(-1) };

export const PICTURES: PictureSet = {
  /** Post a load: the bar of its parts at the last one, and "Who will see it" before the button that sends it (PostLoad, CheckStep). */
  postSteps: () => (
    <Screen>
      <StepList title={t('business.post.bar')} steps={POST_STEPS.map((s) => t(`business.post.step.${s}` as MessageKey))} at={POST_STEPS.length - 1} />
      <h2 class="cons__panelt">{t('business.post.t.check')}</h2>
      <section class="biz-post__who">
        <h2 class="cons__panelt">{t('business.post.whoTitle')}</h2>
        <p>{t('business.post.seeBoardNow', { how: t('business.post.howInstant') })}</p>
        <p class="cnote">{t('business.loads.settleNote')}</p>
      </section>
    </Screen>
  ),

  /** A load's "Links to this note": one link that still works, and the button that makes one to pass on (NoteLinksPanel). */
  noteLinks: () => {
    const says = linkRowSays({ linkId: 'l1', state: 'ready', madeBy: AMINA, createdAt: inDays(-2), expiresAt: inDays(12), opened: 1, lastOpenedAt: inDays(-1) }, t);
    const tag = linksTag(1, t);
    return (
      <Screen>
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('archive.links.title')}</span>
            <span class={ctag(tag.tone)}>{tag.label}</span>
          </div>
          <p class="cons__lede">{t('archive.links.lede')}</p>
          <div class="crows">
            <div class="crow">
              <span class="crow__body">
                <span class="crow__top">
                  <span class="crow__name biz-link__name">{says.title}</span>
                </span>
                <span class="biz-loads__flags">
                  <span>
                    {says.state} · {says.used}
                  </span>
                </span>
                <span class="twr-panelend">
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
                    {t('archive.links.cancel')}
                  </button>
                </span>
              </span>
            </div>
          </div>
          <div class="twr-panelend biz-link__make">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={nothing}>
              {t('archive.links.make')}
            </button>
          </div>
          <p class="chint">{t('archive.links.makeHint')}</p>
        </section>
      </Screen>
    );
  },

  /** A load's "Seals" panel: one seal written, and the button to write another (LoadSeals). */
  seals: () => (
    <Screen>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('business.seals.title')}</span>
          <span class="chint">{t('business.seals.hint')}</span>
        </div>
        <div class="crows">
          <div class="crow">
            <span class="crow__body">
              <span class="crow__top">
                <span class="crow__name biz-seal__num">{SEAL.number}</span>
                <span class="ctag ctag--ok">{t('business.seals.state.on')}</span>
              </span>
              <span class="crow__sub">{sealWhat({ ...SEAL, number: undefined }, t)}</span>
              <span class="crow__sub">{sealStory(SEAL, t, () => '')}</span>
            </span>
            <span class="crow__tail">
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
                {t('business.seals.remove')}
              </button>
            </span>
          </div>
        </div>
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
            {t('business.seals.add')}
          </button>
        </div>
      </section>
    </Screen>
  ),

  /** Goods refused at the door: what happened, and the sender's three choices (LoadRefusal). */
  refusal: () => (
    <Screen>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('refusal.head')}</span>
          <span class="ctag ctag--warn">{t('refusal.status')}</span>
        </div>
        {refusalSays({ at: inDays(0), decideBy: inDays(2) }, PICKUP, t).map((line) => (
          <p class="cons__lede" key={line}>
            {line}
          </p>
        ))}
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={nothing}>
            {t('refusal.back', { pickup: PICKUP })}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
            {t('refusal.elsewhere')}
          </button>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
            {t('refusal.giveUp')}
          </button>
        </div>
      </section>
    </Screen>
  ),

  /** The clearing desk: its groups by whose move it is, one file in each (DeskPanel, the app's own). */
  desk: () => (
    <Screen>
      <DeskPanel view={DESK} error={null} onOpen={nothing} />
    </Screen>
  ),

  /** An export's "The papers": the three groups, each paper with its state tag (ExportsScreen). */
  exportPapers: () => (
    <Screen>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('business.exports.papers.title')}</span>
        </div>
        <h3 class="cons__sub">{t('business.exports.papers.groupNeeded')}</h3>
        <div class="crows">
          {paperRow('business.exports.paper.commercial_invoice', 'ok', 'business.exports.papers.given', 'INV-2026-0418')}
          {paperRow('business.exports.paper.packing_list', 'warn', 'business.exports.papers.missing')}
        </div>
        <h3 class="cons__sub">{t('business.exports.papers.groupAsked')}</h3>
        <div class="crows">{paperRow('business.exports.paper.certificate_of_origin', 'ok', 'business.exports.papers.acceptedTag', 'CO-5531', AMINA)}</div>
        <h3 class="cons__sub">{t('business.exports.papers.groupKept')}</h3>
        <div class="crows">{paperRow('business.exports.paper.bill_of_lading', 'quiet', 'business.exports.papers.noneKept')}</div>
      </section>
    </Screen>
  ),

  /** Authorising a clearing agent: the kind of representation, the last day, and the one button (AuthoriseStep). */
  authorise: () => (
    <Screen>
      <div class="twr-knobs__row">
        <h3 class="cons__sub">{t('business.mandate.signTitle', { agent: AGENT })}</h3>
        <p class="chint">{t('business.mandate.signLede')}</p>
        <div class="cfield">
          <span class="cfield__label">{t('business.mandate.representation')}</span>
          <div class="twr-panelend">
            <button type="button" aria-pressed="true" class="cbtn cbtn--sm cbtn--on" onClick={nothing}>
              {t('business.mandate.direct')}
            </button>
            <button type="button" aria-pressed="false" class="cbtn cbtn--sm cbtn--ghost" onClick={nothing}>
              {t('business.mandate.indirect')}
            </button>
          </div>
          <span class="chint">{t('business.mandate.directHint')}</span>
        </div>
        <label class="cfield">
          <span class="cfield__label">{t('business.mandate.validUntil')}</span>
          <input class="cinput" type="date" readOnly tabIndex={-1} value={inDays(365).slice(0, 10)} />
          <span class="chint">{t('business.mandate.validUntilHint')}</span>
        </label>
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={nothing}>
            {t('business.mandate.cancel')}
          </button>
          <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={nothing}>
            {t('business.mandate.signAndAppoint')}
          </button>
        </div>
      </div>
    </Screen>
  ),
};
