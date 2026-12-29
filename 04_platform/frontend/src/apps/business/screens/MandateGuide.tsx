import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { useT, type MessageKey } from '../../../shared/i18n';
import { Button, Icon, Note, QrBlock, Sheet, type IconName } from '../../../shared/ui';
import { LearnMoreSheet, type LearnStep } from '../../../shared/tv/LearnMore';
import { ShareLink } from '../../../shared/account/ShareLink';
import { channelsFor, countryOfLocale } from '../../../shared/device';
import { listingState, listingWhy, type DirectoryListingView } from '../../../shared/directoryListing';
import type { BusinessClient, BusinessView } from '../api';
import type { Section } from '../logic';

/*
 * 2026-12-29 — HOW A COMPANY GETS AN AUTHORISATION, AND WHERE IT STARTS (the owner: "authorization needs a bit more info in a slide up,
 * like connecting a screen. From here it is not clear how to obtain an authorization. If there is a way it should get started from
 * here and not a dead end").
 *
 * The step-through under Business details › Authorisations, for both sides: what it is, who answers to customs (tried on the drawing),
 * who signs and who accepts (tried too), and the start itself. A trader starts by choosing its agent; an agent by sending its client a
 * link that opens the signing on that agent. Both links are plain addresses sent from the person's own phone: we send nothing and keep
 * no record of who was asked.
 */

/** Where an agent's link leads: the Business app, on the authorisation for that agent (shared/launch.ts `authorise`). */
export function authoriseUrl(handle: string, origin: string = globalThis.location?.origin ?? ''): string {
  return `${origin}/business/?authorise=${encodeURIComponent(handle)}`;
}
/** Where an agent that is not with us yet signs up. */
export function agentSignUpUrl(origin: string = globalThis.location?.origin ?? ''): string {
  return `${origin}/business/`;
}

/** What the reader is: who gives authorisations, who holds them — a business may be both. */
export interface MandateSides {
  trader: boolean;
  agent: boolean;
}

/** One party in the drawing: its icon, its name, and at the end what is true of it on this step, or a button to try. */
function Party({ icon, name, children }: { icon: IconName; name: string; children?: ComponentChildren }) {
  return (
    <div class="mguide__who">
      <Icon name={icon} size={20} />
      <span class="mguide__name">{name}</span>
      {children}
    </div>
  );
}
function Joined({ says }: { says?: string }) {
  return (
    <div class="mguide__join">
      <Icon name="chevronDown" size={16} />
      {says ? <span>{says}</span> : null}
    </div>
  );
}
function Tag({ children }: { children: ComponentChildren }) {
  return (
    <span class="mguide__tag">
      <Icon name="check" size={14} /> {children}
    </span>
  );
}

const START: Record<keyof MandateSides, ReadonlyArray<{ icon: IconName; says: MessageKey }>> = {
  trader: [
    { icon: 'search', says: 'business.mandate.guide.start1' },
    { icon: 'edit', says: 'business.mandate.guide.start2' },
    { icon: 'check', says: 'business.mandate.guide.start3' },
  ],
  agent: [
    { icon: 'send', says: 'business.mandate.guide.ask1' },
    { icon: 'edit', says: 'business.mandate.guide.ask2' },
    { icon: 'check', says: 'business.mandate.guide.ask3' },
  ],
};

export function MandateGuideSheet({
  sides,
  owner,
  mayAsk,
  trades,
  onSign,
  onAsk,
  onGo,
  onClose,
}: {
  sides: MandateSides;
  owner: boolean;
  /** Whoever works here may send the agent's link; a viewer reads. */
  mayAsk: boolean;
  /** The business has Import & export, where agents are asked for an offer on a file. */
  trades: boolean;
  onSign: () => void;
  onAsk: () => void;
  onGo: (section: Section) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [kind, setKind] = useState<'direct' | 'indirect'>('direct');
  const [signed, setSigned] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const company = t('business.mandate.guide.company');
  const agent = t('business.mandate.guide.agent');
  const customs = t('business.mandate.guide.customs');
  const list = (lines: MessageKey[]) => (
    <ul class="learn__list">
      {lines.map((k) => (
        <li key={k}>{t(k)}</li>
      ))}
    </ul>
  );
  const steps: LearnStep[] = [
    {
      id: 'what',
      title: t('business.mandate.guide.whatTitle'),
      drawing: (
        <div class="mguide">
          <Party icon="home" name={company} />
          <Joined says={t('business.mandate.guide.paper')} />
          <Party icon="person" name={agent} />
          <Joined says={t('business.mandate.guide.clears')} />
          <Party icon="barrier" name={customs} />
        </div>
      ),
      body: list(['business.mandate.guide.what1', 'business.mandate.guide.what2', 'business.mandate.guide.what3']),
    },
    {
      id: 'kind',
      title: t('business.mandate.guide.kindTitle'),
      example: t('screens.learn.nothingSaved'),
      drawing: (
        <div class="mguide">
          <div class="mguide__pick">
            {(['direct', 'indirect'] as const).map((k) => (
              <button key={k} type="button" class={kind === k ? 'mguide__opt mguide__opt--on' : 'mguide__opt'} aria-pressed={kind === k} onClick={() => setKind(k)}>
                {kind === k ? <Icon name="check" size={16} /> : null}
                {t(k === 'direct' ? 'business.mandate.direct' : 'business.mandate.indirect')}
              </button>
            ))}
          </div>
          <Party icon="home" name={company}>
            <Tag>{t('business.mandate.guide.answers')}</Tag>
          </Party>
          <Party icon="person" name={agent}>
            {kind === 'indirect' ? <Tag>{t('business.mandate.guide.answers')}</Tag> : null}
          </Party>
        </div>
      ),
      body: (
        <>
          <p class="t-body" aria-live="polite">
            {t(kind === 'direct' ? 'business.mandate.guide.direct' : 'business.mandate.guide.indirect')}
          </p>
          <p class="hint">{t('business.mandate.guide.kindHint')}</p>
        </>
      ),
    },
    {
      id: 'accept',
      title: t('business.mandate.guide.acceptTitle'),
      example: t('screens.learn.nothingSaved'),
      drawing: (
        <div class="mguide">
          <Party icon="home" name={company}>
            {signed ? (
              <Tag>{t('business.mandate.guide.signed')}</Tag>
            ) : (
              <button type="button" class="mguide__try" onClick={() => setSigned(true)}>
                {t('business.mandate.sign')}
              </button>
            )}
          </Party>
          <Joined />
          <Party icon="person" name={agent}>
            {accepted ? (
              <Tag>{t('business.mandate.guide.accepted')}</Tag>
            ) : signed ? (
              <button type="button" class="mguide__try" onClick={() => setAccepted(true)}>
                {t('business.mandate.accept')}
              </button>
            ) : null}
          </Party>
          <p class="mguide__state" role="status">
            {signed ? t(accepted ? 'business.mandate.state.in_force' : 'business.mandate.state.awaiting_agent') : null}
          </p>
        </div>
      ),
      body: list(['business.mandate.guide.accept1', 'business.mandate.guide.accept2', 'business.mandate.guide.accept3']),
    },
    {
      id: 'start',
      title: t('business.mandate.guide.startTitle'),
      drawing: (
        <div class="mguide">
          {(['trader', 'agent'] as const)
            .filter((side) => sides[side])
            .map((side) => (
              <div key={side} class="mguide__side">
                {sides.trader && sides.agent ? <b>{t(side === 'trader' ? 'business.mandate.guide.asCompany' : 'business.mandate.guide.asAgent')}</b> : null}
                <ol class="mguide__steps">
                  {START[side].map((s, i) => (
                    <li class="mguide__who" key={s.says}>
                      <b class="mguide__n">{i + 1}</b>
                      <span class="mguide__name">{t(s.says)}</span>
                      <Icon name={s.icon} size={20} />
                    </li>
                  ))}
                </ol>
              </div>
            ))}
        </div>
      ),
      body: null,
    },
  ];
  return (
    <LearnMoreSheet
      title={t('business.mandate.guide.title')}
      steps={steps}
      onClose={onClose}
      final={
        <div class="mguide__final">
          {sides.trader && owner ? (
            <Button chevron={false} onClick={onSign}>
              {t('business.mandate.new')}
            </Button>
          ) : null}
          {sides.trader && !owner ? (
            <>
              <Note tone="info" icon="info" title={t('business.mandate.guide.notOwner')} />
              <Button variant="outline" chevron={false} onClick={() => onGo('people')}>
                {t('business.mandate.guide.toPeople')}
              </Button>
            </>
          ) : null}
          {sides.agent && mayAsk ? (
            <Button variant={sides.trader ? 'outline' : 'primary'} chevron={false} onClick={onAsk}>
              {t('business.mandate.askClient')}
            </Button>
          ) : null}
          {sides.trader && trades ? (
            <>
              <p class="hint">{t('business.mandate.guide.noAgent')}</p>
              <Button variant="link" icon="globe" onClick={() => onGo('trade')}>
                {t('business.mandate.guide.toTrade')}
              </Button>
            </>
          ) : null}
        </div>
      }
    />
  );
}

/**
 * AN AGENT ASKS ITS CLIENT: a link that opens the signing on this agent. Only an agent in the logistics directory has one — its client
 * chooses from that list — and one that is not in it reads why, with the way there.
 */
export function AskClientSheet({ client, business, onGo, onClose }: { client: BusinessClient; business: BusinessView; onGo: (where: 'home' | 'directory') => void; onClose: () => void }) {
  const t = useT();
  const [listing, setListing] = useState<DirectoryListingView | null | undefined>(undefined);
  useEffect(() => {
    void client.directory().then((r) => setListing(r.data ?? null));
  }, [client]);
  const state = listing ? listingState(listing) : null;
  const url = listing?.handle && state === 'shown' && listing.kinds.includes('clearing_agent') ? authoriseUrl(listing.handle) : null;
  const why = state ? listingWhy(state, 'business') : null;
  return (
    <Sheet open onClose={onClose} title={t('business.mandate.askClient')}>
      {listing === undefined ? (
        <p class="cons__empty">{t('business.loading')}</p>
      ) : url ? (
        <>
          <p class="share__lede">{t('business.mandate.ask.lede')}</p>
          <ShareLink text={t('business.mandate.ask.text', { business: business.name })} url={url} channels={channelsFor(business.country || countryOfLocale(globalThis.navigator?.language))} linkLine={t('account.invitation.link', { url })} />
          <p class="share__label">{t('account.invitation.scan')}</p>
          <QrBlock value={url} size={168} label={t('business.mandate.ask.qr')} />
        </>
      ) : (
        <>
          <Note tone="info" icon="info" title={t('business.mandate.ask.notShown')} detail={why ? t(why) : t('business.mandate.ask.notShownWhy')} />
          {/* Its papers stand on the overview; everything else that keeps it out of the list is said in the directory's own panel. */}
          <Button chevron={false} onClick={() => onGo(state === 'notChecked' ? 'home' : 'directory')}>
            {t(state === 'notChecked' ? 'business.invite.toPapers' : 'business.mandate.ask.toDirectory')}
          </Button>
        </>
      )}
      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}

/** A TRADER'S AGENT IS NOT IN THE LIST: a link for the agent to sign up with, sent by the trader. */
export function InviteAgentSheet({ business, onClose }: { business: BusinessView; onClose: () => void }) {
  const t = useT();
  const url = agentSignUpUrl();
  return (
    <Sheet open onClose={onClose} title={t('business.mandate.inviteAgent')}>
      <p class="share__lede">{t('business.mandate.inviteAgent.lede')}</p>
      <ShareLink text={t('business.mandate.inviteAgent.text', { business: business.name })} url={url} channels={channelsFor(business.country || countryOfLocale(globalThis.navigator?.language))} linkLine={t('account.invitation.link', { url })} />
      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}
