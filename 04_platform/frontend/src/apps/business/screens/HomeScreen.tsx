import { ctag, type CtagTone } from '../../../shared/ui/ctag';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { BsnCoverNote } from '../../../shared/ui/IdNumberNote';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { Button, Icon } from '../../../shared/ui';
import type { LessonAsk } from '../../../shared/learn/LearnPlayer';
import { LearnSheet } from '../../../shared/learn/LearnSheet';
import { addPictureGroup } from '../../../shared/learn/pictures';
import { InstallBar } from '../../../shared/ui/InstallBar';
import { useT, type MessageKey } from '../../../shared/i18n';
import { publicPageUrl } from '../../../lib/sbg/config';
import { DOCUMENT_LABEL, type CompanyDocument } from '../../tower/company';
import type { BusinessClient, BusinessView } from '../api';
import { uploadFailureSentence, refusalSentence } from '../../../shared/ui/ErrorNote';
import { uploadHint } from '../../../shared/upload';
import { quoteWho } from '../../../shared/quote';
import { checkStep, mayManage, sectionsFor, type Section } from '../logic';
import type { BusinessActions } from '../useBusinessApp';
import { CHECK_LABEL } from './ChooseScreen';
import { PaperAdded, PaperPicker, type PaperReady } from './PaperPicker';

// The pictures of the Business app's lessons: fetched when a page of a lesson first shows one, never at the start.
addPictureGroup('business', () => import('../../../shared/learn/pictures/business'));

/** The two papers the check is made from, in the order a business usually has them to hand. */
const CHECK_PAPERS = ['certificate_of_incorporation', 'representative_id'] as const;

const STEP_TEXT: Record<ReturnType<typeof checkStep>, MessageKey> = {
  papers: 'business.home.step.papers',
  ask: 'business.home.step.ask',
  waiting: 'business.home.step.waiting',
  refused: 'business.home.step.refused',
  done: 'business.home.step.done',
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

/**
 * THE OVERVIEW — where the check stands, what it needs from them, and the way into the work.
 *
 * The check leads until the business is verified, because it is the one thing only they can move: two papers, then
 * a request. Once verified the panel shrinks to a line and the work takes the top.
 */
export function HomeScreen({ business, actions, client, lessonAsk = null }: { business: BusinessView; actions: BusinessActions; client: BusinessClient | null; lessonAsk?: LessonAsk | null }) {
  const t = useT();
  const step = checkStep(business.check);
  const owner = mayManage(business.you.role);
  const [papers, setPapers] = useState<CompanyDocument[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A paper added on this visit, to be seen: the photo small, or a PDF's name (2026-11-02).
  const [added, setAdded] = useState<Partial<Record<(typeof CHECK_PAPERS)[number], { name: string; preview?: string }>>>({});

  const load = useCallback(async () => {
    if (!client) return;
    const r = (await client.api.companyRecord(business.entityId)) as unknown as { data?: unknown; error?: unknown };
    setPapers(r.error || !r.data ? [] : (((r.data as unknown as { documents?: CompanyDocument[] }).documents ?? []) as CompanyDocument[]));
  }, [client, business.entityId]);

  useEffect(() => {
    void load();
  }, [load]);

  /*
   * A PAPER, CHECKED HERE FIRST (2026-11-02, the owner: "if we put a filesize limit, it needs to show or tell"): a PDF over
   * the most is refused before it is sent, with its size and the most; a photo of the paper is made smaller to fit; and
   * whatever stops it — this phone, the server, the signal — is said in words. The picker (PaperPicker) reads it and says
   * what this phone refused; what the server or the signal refused is said here.
   */
  const upload = async (kind: (typeof CHECK_PAPERS)[number], { file, dataUrl }: PaperReady) => {
    if (!client) return;
    setBusy(kind);
    setError(null);
    try {
      const r = await client.api.uploadCompanyDocument(business.entityId, { kind, title: `${t(DOCUMENT_LABEL[kind])} — ${file.name}`, dataUrl });
      if (r.error) return setError(uploadFailureSentence(r.error));
      setAdded((a) => ({ ...a, [kind]: { name: file.name, preview: dataUrl } }));
      await load();
      await actions.reloadBusiness();
    } catch (e) {
      setError(uploadFailureSentence(e));
    } finally {
      setBusy(null);
    }
  };

  const ask = async () => {
    if (!client) return;
    setBusy('ask');
    setError(null);
    const r = await client.askForCheck();
    setBusy(null);
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || null);
    actions.setBusiness(r.data);
    actions.say(t('business.home.asked'));
  };

  const current = (kind: string) => (papers ?? []).find((d) => d.kind === kind && d.status !== 'superseded');
  const work = sectionsFor(business.activities, false, business.appointedOn ?? []).filter((s) => s === 'loads' || s === 'runs' || s === 'clients' || s === 'imports' || s === 'yard');

  return (
    <>
      {/* 2026-11-02 — the call to install, pinned under the mast until the app is installed (the owner: "can the business
          app also get the sticky 'install this app, how' … It works very well"). Only where this browser can install:
          a phone always, a desk where Chrome or Edge offers it. */}
      <InstallBar app="business" />
      <header class="cons__head">
        <h1 class="cons__title">{business.name}</h1>
        <p class="cons__lede">{t('business.home.lede', { country: business.country, reg: business.registrationNo })}</p>
      </header>

      <section class={`cons__panel biz-check biz-check--${step}`}>
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('business.home.checkTitle')}</span>
          <span class={ctag(step === 'done' ? 'ok' : business.check.state === 'refused' ? 'warn' : step === 'waiting' ? 'info' : 'quiet')}>{t(CHECK_LABEL[business.check.state])}</span>
        </div>
        <p class="cons__lede">{t(STEP_TEXT[step])}</p>
        {/* 2026-12-15 — a refusal deletes the papers it was sent with, so the step is "papers" again: the reason stays in view. */}
        {business.check.state === 'refused' && business.check.reason ? (
          <p class="cons__caveat">
            <Icon name="warning" size={16} />
            <span>{t('business.home.refusedBecause', { reason: business.check.reason })}</span>
          </p>
        ) : null}
        {step === 'done' && business.handle ? (
          <p class="chint">
            <a href={publicPageUrl(business.handle) ?? undefined} target="_blank" rel="noopener noreferrer">
              {t('business.home.page', { handle: business.handle })}
            </a>
          </p>
        ) : null}

        {step !== 'done' ? (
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
                      <PaperPicker paper={t(DOCUMENT_LABEL[kind])} small hint={false} primary={!doc} working={busy === kind} disabled={busy !== null && busy !== kind} onReady={(ready) => upload(kind, ready)} />
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        {step !== 'done' && owner ? <p class="chint">{uploadHint('document')}</p> : null}
        {step !== 'done' && owner ? <BsnCoverNote look="console" country={business.country} /> : null}
        {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
        {(step === 'ask' || step === 'refused') && owner ? (
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary" disabled={busy !== null} onClick={() => void ask()}>
              {t(step === 'refused' ? 'business.home.askAgain' : 'business.home.ask')}
            </button>
          </div>
        ) : null}
        {step !== 'done' && !owner ? <p class="chint">{t('business.home.ownerDoes')}</p> : null}
      </section>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('business.home.workTitle')}</span>
        </div>
        <div class="cdos">
          {work.map((s) => (
            <GoRow key={s} section={s} actions={actions} />
          ))}
          <GoRow section="people" actions={actions} />
          {sectionsFor(business.activities).includes('screens') ? <GoRow section="screens" actions={actions} /> : null}
          <GoRow section="details" actions={actions} />
        </div>
      </section>

      <LearnPanel business={business} client={client} ask={lessonAsk} />
    </>
  );
}

/**
 * 2026-12-25 — LEARN, IN THE BUSINESS APP (the owner: "We need training for business like how it is integrated in hubs"): the
 * app's lessons, for each of the business's people as themselves — its owner, a booker, finance, a viewer. Voluntary, as in every
 * app: nothing is withheld from whoever never opens it, and passing one gives the mark "Trained", which an owner sees beside the
 * person under People. A lesson's practice round opens this same app on an example business (../learn); `ask` is a round coming
 * back (`?lesson=<id>`), which opens the sheet at that lesson. Its examples are in the business's own country and money. Read when
 * opened, never at the start of the app.
 */
function LearnPanel({ business, client, ask }: { business: BusinessView; client: BusinessClient | null; ask: LessonAsk | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (ask) setOpen(true);
  }, [ask]);
  // With no sign-in to ask with there are no lessons to offer: nothing is drawn, rather than a button that fails.
  const sbg = client?.client?.sbg ?? null;
  if (!sbg) return null;
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('learn.title')}</span>
      </div>
      <p class="cons__lede">{t('learn.rowSub')}</p>
      <Button variant="link" icon="help" full={false} onClick={() => setOpen(true)}>
        {t('learn.open')}
      </Button>
      <LearnSheet open={open} onClose={() => setOpen(false)} sbg={sbg} who={business.you.memberId} app="business" country={business.country} currency={business.currency} ask={ask} />
    </section>
  );
}

const GO: Record<Exclude<Section, 'home'>, { label: MessageKey; sub: MessageKey }> = {
  desk: { label: 'business.nav.desk', sub: 'business.home.go.desk' },
  loads: { label: 'business.nav.loads', sub: 'business.home.go.loads' },
  runs: { label: 'business.nav.runs', sub: 'business.home.go.runs' },
  parcels: { label: 'business.nav.parcels', sub: 'business.home.go.parcels' },
  contracts: { label: 'business.nav.contracts', sub: 'business.home.go.contracts' },
  clients: { label: 'business.nav.clients', sub: 'business.home.go.clients' },
  exports: { label: 'business.nav.exports', sub: 'business.home.go.exports' },
  imports: { label: 'business.nav.imports', sub: 'business.home.go.imports' },
  clearing: { label: 'business.nav.clearing', sub: 'business.home.go.clearing' },
  yard: { label: 'business.nav.yard', sub: 'business.home.go.yard' },
  inbound: { label: 'business.nav.inbound', sub: 'business.home.go.inbound' },
  people: { label: 'business.nav.people', sub: 'business.home.go.people' },
  screens: { label: 'screens.name', sub: 'business.screens.lede' },
  details: { label: 'business.nav.details', sub: 'business.home.go.details' },
};

function GoRow({ section, actions }: { section: Exclude<Section, 'home'>; actions: BusinessActions }) {
  const t = useT();
  return (
    <button type="button" class="cdo" onClick={() => actions.go(section)}>
      <span class="cdo__body">
        <span class="cdo__t">{t(GO[section].label)}</span>
        <span class="cdo__sub">{t(GO[section].sub)}</span>
      </span>
      <Icon name="chevronRight" size={16} class="cdo__go" />
    </button>
  );
}
