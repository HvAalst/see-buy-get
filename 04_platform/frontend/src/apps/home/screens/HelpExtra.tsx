import { useT } from '../../../shared/i18n';
import { ARTICLE_EXTRAS } from '../../../shared/guide/articles';

/**
 * 2026-12-10 — WHAT THE FRONT PAGE CARRIED, NOW ON A HELP PAGE (the owner: "What do you recommend for the many lines of
 * text towards the bottom of the homepage? … it's a bit of much scrolling now"). Built into the page's HTML at build
 * time like the rest of the article, so a search engine and an AI assistant still read it; its words are the article's
 * own (ARTICLE_EXTRAS, articles.ts), fetched with the help.
 *
 *  - The electronic note's page: a consignment note nobody retypes — the boxes filled from what happened, an example of
 *    the note, and its three ways: the Business app, checking a note, finding a clearing agent. Each a real address.
 *  - Signing up's page: how it works for everyone who helps it grow — where a SeeBuyGet company runs, and where SeeBuyGet
 *    only matches. The front page's "Who earns what" leads here (#grow).
 */
export function HelpExtra({ id }: { id: string }) {
  if (!ARTICLE_EXTRAS[id]) return null;
  if (id === 'electronic-note') return <FreightExample />;
  if (id === 'sign-up') return <WhereYouJoin />;
  return null;
}

/** Where on its page the block sits, and its heading: the page's "On this page" lists it. */
export const EXTRA_ANCHOR: Readonly<Record<string, { anchor: string; title: 'help.electronic-note.freightTitle' | 'help.sign-up.growTitle' }>> = {
  'electronic-note': { anchor: 'freight', title: 'help.electronic-note.freightTitle' },
  'sign-up': { anchor: 'grow', title: 'help.sign-up.growTitle' },
};

function FreightExample() {
  const t = useT();
  return (
    <section class="hc__extra" id="freight" aria-labelledby="hc-freight">
      <h2 id="hc-freight">{t('help.electronic-note.freightTitle')}</h2>
      <p>{t('help.electronic-note.freightLede')}</p>
      <ul class="hc__boxes">
        {(
          [
            ['13', 'help.electronic-note.box13', 'help.electronic-note.box13Body'],
            ['S', 'help.electronic-note.seals', 'help.electronic-note.sealsBody'],
            ['24', 'help.electronic-note.box24', 'help.electronic-note.box24Body'],
          ] as const
        ).map(([n, title, body]) => (
          <li key={n}>
            <span class="hc__boxn">{n}</span>
            <span>
              <b>{t(title)}</b>
              <span>{t(body)}</span>
            </span>
          </li>
        ))}
      </ul>
      <ExampleNote />
      <div class="hc__extraways">
        <a class="pbtn pbtn--primary" href="/business/">
          {t('help.electronic-note.freightOpen')}
        </a>
        <a class="pbtn" href="/?go=verify">
          {t('help.electronic-note.freightCheck')}
        </a>
        <a class="pbtn" href="/?go=agents">
          {t('help.electronic-note.freightAgents')}
        </a>
      </div>
    </section>
  );
}

/** Part of a consignment note, filled in: two parties in one country, the sender's instructions, a seal, the receipt. */
function ExampleNote() {
  const t = useT();
  const box = (n: string, label: string, value: string, extra?: { wide?: boolean; hand?: boolean; photo?: boolean }) => (
    <div class={`hc__cmrbox${extra?.wide ? ' hc__cmrbox--wide' : ''}`}>
      <span class="hc__cmrn">
        <b>{n}</b>
        {label}
      </span>
      <span class={extra?.hand ? 'hc__hand' : undefined}>
        {extra?.photo ? <span class="hc__photo" aria-hidden="true" /> : null}
        {value}
      </span>
    </div>
  );
  return (
    <div class="hc__cmr" role="group" aria-label={t('help.electronic-note.cmrAria')}>
      {box('1', t('help.electronic-note.cmrSender'), t('help.electronic-note.cmrSenderValue'))}
      {box('2', t('help.electronic-note.cmrConsignee'), t('help.electronic-note.cmrConsigneeValue'))}
      {box('13', t('help.electronic-note.cmrInstructions'), t('help.electronic-note.cmrInstructionsValue'), { wide: true, hand: true })}
      {box('S', t('help.electronic-note.cmrSeals'), t('help.electronic-note.cmrSealsValue'))}
      {box('24', t('help.electronic-note.cmrReceived'), t('help.electronic-note.cmrReceivedValue'), { photo: true })}
    </div>
  );
}

function WhereYouJoin() {
  const t = useT();
  return (
    <section class="hc__extra" id="grow" aria-labelledby="hc-grow">
      <h2 id="hc-grow">{t('help.sign-up.growTitle')}</h2>
      <p>{t('help.sign-up.growLede')}</p>
      <div class="hc__ways">
        <div class="hc__way">
          <h3>{t('help.sign-up.settles')}</h3>
          <p>{t('help.sign-up.settlesBody')}</p>
        </div>
        <div class="hc__way hc__way--match">
          <h3>{t('help.sign-up.matches')}</h3>
          <p>{t('help.sign-up.matchesBody')}</p>
        </div>
      </div>
    </section>
  );
}
