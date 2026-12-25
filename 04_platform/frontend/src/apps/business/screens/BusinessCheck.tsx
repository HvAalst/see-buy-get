import { ctag, type CtagTone } from '../../../shared/ui/ctag';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { BsnCoverNote } from '../../../shared/ui/IdNumberNote';
import { Icon } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import { DOCUMENT_LABEL, type CompanyDocument } from '../../tower/company';
import type { BusinessView } from '../api';
import { uploadHint } from '../../../shared/upload';
import { quoteWho } from '../../../shared/quote';
import type { CheckStep } from '../logic';
import { CHECK_LABEL } from './ChooseScreen';
import { PaperAdded, PaperPicker, type PaperReady } from './PaperPicker';

/** The two papers the check is made from, in the order a business usually has them to hand. */
export const CHECK_PAPERS = ['certificate_of_incorporation', 'representative_id'] as const;
export type CheckPaper = (typeof CHECK_PAPERS)[number];

export const STEP_TEXT: Record<CheckStep, MessageKey> = {
  papers: 'business.home.step.papers',
  ask: 'business.home.step.ask',
  waiting: 'business.home.step.waiting',
  refused: 'business.home.step.refused',
  done: 'business.home.step.done',
};

/** The one button of the box, by what the check needs next. */
const BOX_CTA: Record<Exclude<CheckStep, 'done'>, MessageKey> = {
  papers: 'business.home.box.add',
  ask: 'business.home.box.ask',
  refused: 'business.home.box.putRight',
  waiting: 'business.home.box.see',
};

// `declared` is a paper one of OUR companies put on its own record; a customer's business never has one, and the
// tables still name it so that no status a paper can have is drawn as nothing.
const STATUS_TONE: Record<CompanyDocument['status'], CtagTone> = { awaiting_verification: 'info', verified: 'ok', rejected: 'warn', superseded: 'quiet', declared: 'ok', struck: 'warn' };
const STATUS_LABEL: Record<CompanyDocument['status'], MessageKey> = {
  awaiting_verification: 'business.paper.awaiting',
  verified: 'business.paper.verified',
  declared: 'business.paper.declared',
  struck: 'business.paper.struck',
  rejected: 'business.paper.rejected',
  superseded: 'business.paper.superseded',
};

/** How the check's state is tagged, wherever it is said. */
export const checkTone = (step: CheckStep, state: BusinessView['check']['state']): CtagTone => (step === 'done' ? 'ok' : state === 'refused' ? 'warn' : step === 'waiting' ? 'info' : 'quiet');

/**
 * 2026-12-25 — THE CHECK, ON THE START SCREEN, AS ONE BOX (the owner, of the two papers and their four buttons filling the
 * screen: "Hide this in a slide up and on the home page put a warning in colored box with a CTA"). Until the business is
 * checked: a box that says where the check stands and why it matters, with ONE button — what the check needs next — that
 * opens the papers in a sheet. A warning while the business has something to do; a quieter box while SeeBuyGet has it.
 * Never by its ground alone: an icon, the state in words, and a sentence. Somebody who is not an owner reads the same, is
 * told an owner does it, and may open the papers to read them.
 */
export function CheckBox({ business, step, owner, onOpen }: { business: BusinessView; step: Exclude<CheckStep, 'done'>; owner: boolean; onOpen: () => void }) {
  const t = useT();
  const waits = step === 'waiting';
  const acts = owner && !waits;
  return (
    <section class={`biz-attn biz-attn--${waits ? 'info' : 'warn'}`} data-check-box={step}>
      <Icon name={waits ? 'clock' : 'warning'} size={22} class="biz-attn__ic" />
      <div class="biz-attn__body">
        <p class="biz-attn__t">
          {t('business.home.checkTitle')}
          <span class="biz-attn__state">{t(CHECK_LABEL[business.check.state])}</span>
        </p>
        <p class="biz-attn__d">{t(STEP_TEXT[step])}</p>
        {/* 2026-12-15 — a refusal deletes the papers it was sent with, so the step is "papers" again: the reason stays in view. */}
        {business.check.state === 'refused' && business.check.reason ? <p class="biz-attn__d">{t('business.home.refusedBecause', { reason: business.check.reason })}</p> : null}
        {!owner ? <p class="biz-attn__d">{t('business.home.ownerDoes')}</p> : null}
        <button type="button" class={`cbtn ${acts ? 'cbtn--primary' : 'cbtn--ghost'}`} data-open-check onClick={onOpen}>
          {t(acts ? BOX_CTA[step] : 'business.home.box.see')}
        </button>
      </div>
    </section>
  );
}

/**
 * …AND THE PAPERS THEMSELVES, in the sheet that box opens: where the check stands, each paper with what was added or the two
 * ways to add it, what a file may be, and — once both are in — the ask. What it showed on the start screen, unchanged.
 */
export function CheckPapers({
  business,
  step,
  owner,
  papers,
  added,
  busy,
  error,
  onUpload,
  onAsk,
}: {
  business: BusinessView;
  step: Exclude<CheckStep, 'done'>;
  owner: boolean;
  papers: CompanyDocument[];
  added: Partial<Record<CheckPaper, { name: string; preview?: string }>>;
  busy: string | null;
  error: string | null;
  onUpload: (kind: CheckPaper, ready: PaperReady) => void | Promise<void>;
  onAsk: () => void;
}) {
  const t = useT();
  const current = (kind: string) => papers.find((d) => d.kind === kind && d.status !== 'superseded');
  return (
    <div class={`biz-check biz-check--${step}`} data-check-papers>
      <p class="cons__lede">
        <span class={ctag(checkTone(step, business.check.state))}>{t(CHECK_LABEL[business.check.state])}</span> {t(STEP_TEXT[step])}
      </p>
      {business.check.state === 'refused' && business.check.reason ? (
        <p class="cons__caveat">
          <Icon name="warning" size={16} />
          <span>{t('business.home.refusedBecause', { reason: business.check.reason })}</span>
        </p>
      ) : null}
      <div class="cdocs biz-papers">
        {CHECK_PAPERS.map((kind) => {
          const doc = current(kind);
          return (
            <div class="cdoc" key={kind}>
              <span class="cdoc__tile" aria-hidden="true">{doc ? <Icon name="check" size={16} /> : <Icon name="info" size={16} />}</span>
              <span class="cdoc__body">
                <span class="cdoc__name">{t(DOCUMENT_LABEL[kind])}</span>
                <span class="cdoc__meta">
                  {doc ? (
                    <>
                      <span class={ctag(STATUS_TONE[doc.status])}>{t(STATUS_LABEL[doc.status])}</span>{' '}
                      {doc.status === 'rejected' && doc.rejectionReason ? doc.rejectionReason : t('business.paper.added', { who: quoteWho(doc.uploadedBy, doc.uploadedByStaff, t), when: doc.uploadedAt.slice(0, 10) })}
                    </>
                  ) : (
                    t(kind === 'representative_id' ? 'business.paper.idHint' : 'business.paper.certHint')
                  )}
                </span>
                {added[kind] && doc ? <PaperAdded name={added[kind]!.name} preview={added[kind]!.preview} /> : null}
              </span>
              {/* 2026-11-02 — by camera, or a photo or PDF from the phone: two buttons, where one small "Add" opened
                  only the Files app on most Androids. */}
              {owner ? (
                <span class="cdoc__acts">
                  <PaperPicker paper={t(DOCUMENT_LABEL[kind])} small hint={false} primary={!doc} working={busy === kind} disabled={busy !== null && busy !== kind} onReady={(ready) => onUpload(kind, ready)} />
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      {owner ? <p class="chint">{uploadHint('document')}</p> : null}
      {owner ? <BsnCoverNote look="console" country={business.country} /> : null}
      {error ? (
        <p class="cerr">
          <Abbreviated text={error} />
        </p>
      ) : null}
      {(step === 'ask' || step === 'refused') && owner ? (
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--primary" data-ask-check disabled={busy !== null} onClick={onAsk}>
            {t(step === 'refused' ? 'business.home.askAgain' : 'business.home.ask')}
          </button>
        </div>
      ) : null}
      {!owner ? <p class="chint">{t('business.home.ownerDoes')}</p> : null}
    </div>
  );
}
