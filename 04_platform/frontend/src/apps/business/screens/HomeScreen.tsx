import { ctag } from '../../../shared/ui/ctag';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { Button, Icon, Sheet } from '../../../shared/ui';
import type { LessonAsk } from '../../../shared/learn/LearnPlayer';
import { LearnSheet } from '../../../shared/learn/LearnSheet';
import { addPictureGroup } from '../../../shared/learn/pictures';
import { InstallBar } from '../../../shared/ui/InstallBar';
import { useT, type MessageKey } from '../../../shared/i18n';
import { publicPageUrl } from '../../../lib/sbg/config';
import { DOCUMENT_LABEL, type CompanyDocument } from '../../tower/company';
import type { BusinessClient, BusinessView } from '../api';
import { uploadFailureSentence, refusalSentence } from '../../../shared/ui/ErrorNote';
import { checkStep, mayManage, sectionsFor, type Section } from '../logic';
import type { BusinessActions } from '../useBusinessApp';
import { CHECK_LABEL } from './ChooseScreen';
import { CheckBox, CheckPapers, STEP_TEXT, checkTone, type CheckPaper } from './BusinessCheck';
import type { PaperReady } from './PaperPicker';

// The pictures of the Business app's lessons: fetched when a page of a lesson first shows one, never at the start.
addPictureGroup('business', () => import('../../../shared/learn/pictures/business'));

/**
 * THE OVERVIEW — where the check stands, what it needs from them, and the way into the work.
 *
 * The check leads until the business is verified, because it is the one thing only they can move: two papers, then
 * a request. Once verified the panel shrinks to a line and the work takes the top.
 *
 * 2026-12-25 — until then it is ONE BOX with one button, and the papers are in a sheet that button opens (the owner: "Hide
 * this in a slide up and on the home page put a warning in colored box with a CTA"): the two papers and their four buttons
 * filled the start screen above the work. What is typed and added stays here, in the screen, so a camera that comes back
 * finds the sheet as it left it.
 */
export function HomeScreen({ business, actions, client, lessonAsk = null }: { business: BusinessView; actions: BusinessActions; client: BusinessClient | null; lessonAsk?: LessonAsk | null }) {
  const t = useT();
  const step = checkStep(business.check);
  const owner = mayManage(business.you.role);
  const [papers, setPapers] = useState<CompanyDocument[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A paper added on this visit, to be seen: the photo small, or a PDF's name (2026-11-02).
  const [added, setAdded] = useState<Partial<Record<CheckPaper, { name: string; preview?: string }>>>({});
  // 2026-12-25 — the papers, in their sheet: opened by the box's one button.
  const [checkOpen, setCheckOpen] = useState(false);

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
  const upload = async (kind: CheckPaper, { file, dataUrl }: PaperReady) => {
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
    // Asked: the sheet has done its work, and the box now says SeeBuyGet has it.
    setCheckOpen(false);
    actions.say(t('business.home.asked'));
  };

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

      {step === 'done' ? (
        <section class="cons__panel">
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('business.home.checkTitle')}</span>
            <span class={ctag(checkTone(step, business.check.state))}>{t(CHECK_LABEL[business.check.state])}</span>
          </div>
          <p class="cons__lede">{t(STEP_TEXT[step])}</p>
          {business.handle ? (
            <p class="chint">
              <a href={publicPageUrl(business.handle) ?? undefined} target="_blank" rel="noopener noreferrer">
                {t('business.home.page', { handle: business.handle })}
              </a>
            </p>
          ) : null}
        </section>
      ) : (
        <>
          <CheckBox business={business} step={step} owner={owner} onOpen={() => setCheckOpen(true)} />
          <Sheet open={checkOpen} onClose={() => setCheckOpen(false)} title={t('business.home.checkTitle')}>
            <CheckPapers business={business} step={step} owner={owner} papers={papers ?? []} added={added} busy={busy} error={error} onUpload={upload} onAsk={() => void ask()} />
          </Sheet>
        </>
      )}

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
