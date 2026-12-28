import { readPhone } from '../api';
import { HelpLink } from '../../../shared/guide/HelpLink';
import { AppsSheet } from '../../../shared/ui/AppLauncher';
import { ExplainerReset } from '../../../shared/ui/Explainer';
import { usePageCamera } from '../../../shared/ui/usePageCamera';
import { SettingsSheet } from '../../../shared/account/SettingsSheet';
import { useIsComputer } from '../../../shared/account/ComputerSignIn';
import type { SettingsPage } from '../../../shared/launch';
import type { AccountApi } from '../../../shared/account/useAccount';
import { useEffect, useRef, useState } from 'preact/hooks';
import { AuthImage, Button, ErrorNote, Icon, LanguageSwitcher, MediaLibrary, Note, OpensRow, Pill, ReadAloud, Sheet } from '../../../shared/ui';
import { LOCALE_ENDONYMS, getLocale, useT } from '../../../shared/i18n';
import { roleMeta } from '../logic';
import { ROLE_APPS } from '../api';
import { InviteSheet } from './InviteSheet';
import { PaymentsSheet } from './PaymentsSheet';
import { InstallGuideSheet } from '../../../shared/ui/InstallBar';
import type { PersonView, RoleLinkView } from '../types';
import type { SendActions, SendState } from '../useSendApp';

export interface AccountScreenProps {
  state: SendState;
  actions: SendActions;
  /** The person's account as every app sees it — what Settings reads and changes. */
  account: AccountApi;
  /** 2026-11-02 — the bell's welcome asked for the guide (`?guide=1`): it opens as this screen does, once. */
  guideAsked?: number;
  onGuideShown?: () => void;
  /** 2026-12-26 — a computer's code a link brought: Settings opens on "Connect a computer" with it. */
  computerCode?: string | null;
  onComputerDone?: () => void;
}

/**
 * The account home + role switcher (S21). "One person, one account, many roles" made visible: the
 * person sees every role they hold and can act as any of them — tapping a role hands its token to that
 * role's own app and opens it, so a sender who is also a driver never signs in twice. The PIN, the recovery
 * email and the phone number live in Settings — the same sheet as in every other app; sign-out is the outline action.
 */
export function AccountScreen({ state, actions, account, guideAsked = 0, onGuideShown, computerCode, onComputerDone }: AccountScreenProps) {
  const t = useT(); // re-render this screen's translated strings when the language changes
  const [settingsOpen, setSettingsOpen] = useState(false);
  // 2026-12-26 — "Connect a computer", from its own row or a scanned code.
  const onComputer = useIsComputer();
  const [settingsAt, setSettingsAt] = useState<SettingsPage | null>(null);
  const known = Boolean(account.account);
  const openComputer = () => {
    setSettingsAt('computer');
    setSettingsOpen(true);
  };
  useEffect(() => {
    if (computerCode && known) openComputer();
  }, [computerCode, known]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [paymentsOpen, setPaymentsOpen] = useState(false);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [appsOpen, setAppsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(guideAsked > 0);
  useEffect(() => {
    if (!guideAsked) return;
    setGuideOpen(true);
    onGuideShown?.();
  }, [guideAsked]);
  const [nameDraft, setNameDraft] = useState('');
  const avatarInput = useRef<HTMLInputElement>(null);
  const avatarCamera = usePageCamera((f) => void actions.saveAvatar(f), { title: t('send.account.addPhoto'), facing: 'user' });
  const id = state.identity;
  if (!id) return null;

  const roles = id.roles;
  const others = roles.filter((r) => r.role !== 'consumer');
  const joined = state.invites?.joined ?? 0;

  useEffect(() => {
    if (state.invitesState === 'idle') void actions.loadInvites();
  }, [state.invitesState, actions]);

  useEffect(() => {
    if (state.mediaState === 'idle') void actions.loadMyMedia();
  }, [state.mediaState, actions]);

  return (
    <div class="scr">
      <h1 class="scr__title">{t('account.title')}</h1>

      {state.accountError ? <ErrorNote error={state.accountError} /> : null}
      {state.accountNote ? <Note tone="ok" icon="check" title={state.accountNote} /> : null}

      {/* 2026-12-23 — THE TAB IN GROUPS (the owner: "The send app settings tab became a bit messy, it needs rearranging, better
          distinctions and some horizontal separation lines"). As a phone's own settings have it: who is signed in, then groups of rows
          under a heading of their own with a line between, each row one thing that opens. What was a whole library, a language picker
          and two loose links on the screen itself opens from its row. Every group is a `sect` beside the next, which draws the line. */}
      <section class="sect" aria-label={t('send.account.profileTitle')}>
        {/* S29: the person's name + photo. The name is stored in the identity vault (PII), the photo is owner-gated media — both shown
            only to them and, as a name, on the invites they send ("Join Hans on SeeBuyGet"). */}
        <div class="rows">
          <button type="button" class="row" onClick={() => { setNameDraft(id.displayName ?? ''); setProfileOpen(true); }}>
            <span class="row__ic row__ic--avatar"><Avatar id={id} load={actions.loadMedia} /></span>
            <span class="row__body">
              <span class="row__t">{id.displayName || t('send.account.addYourName')}</span>
              <span class="row__s">{t('send.account.signedInAs', { phone: state.authPhone || t('send.account.yourPhoneFallback') })}</span>
            </span>
            <span class="row__end"><Icon name="chevronRight" size={22} /></span>
          </button>
        </div>
      </section>

      {/* Every role they hold, one tap from acting as it. With the sender's alone there is nothing to change to. */}
      {others.length ? (
        <section class="sect">
          <h2 class="sect__title">{t('send.account.actAs')}</h2>
          <div class="rows">
            <div class="row row--static">
              <span class="row__ic"><Icon name={roleMeta('consumer', t).icon} size={24} /></span>
              <span class="row__body">
                <span class="row__t">{roleMeta('consumer', t).label}</span>
                <span class="row__s">{roleMeta('consumer', t).blurb}</span>
              </span>
              <span class="row__end"><Pill tone="ok" dot>{t('send.account.thisIsYou')}</Pill></span>
            </div>
            {others.map((r) => (
              <RoleRow key={`${r.role}:${r.entityDid}`} link={r} busy={state.switchBusy === r.role} onSwitch={() => void actions.switchRole(r.role)} />
            ))}
          </div>
          <p class="hint">{t('send.account.tapRole')}</p>
        </section>
      ) : null}

      <section class="sect">
        <h2 class="sect__title">{t('send.account.moneyAndPhotos')}</h2>
        <div class="rows">
          {/* 2026-12-22 — everything paid, newest first, with a receipt for each (the money audit). */}
          <OpensRow icon="wallet" title={t('send.payments.title')} sub={t('send.payments.rowSub')} onOpen={() => setPaymentsOpen(true)} />
          {/* S27: all the person's photos in one place, grouped by how long each is kept. */}
          <OpensRow icon="camera" title={t('send.account.yourPhotos')} sub={t('send.account.photosRowSub')} count={state.media.length} onOpen={() => setPhotosOpen(true)} />
        </div>
      </section>

      <section class="sect">
        <h2 class="sect__title">{t('send.account.thisApp')}</h2>
        <div class="rows">
          <OpensRow icon="settings" title={t('account.settings.title')} sub={t('account.settings.sub')} onOpen={() => setSettingsOpen(true)} />
          {onComputer ? null : <OpensRow icon="tv" title={t('computer.row')} sub={t('computer.rowSub')} onOpen={openComputer} />}
          {/* The language now chosen, named in itself: found by somebody who cannot read the rest. */}
          <OpensRow icon="globe" title={t('common.language')} sub={LOCALE_ENDONYMS[getLocale()]} onOpen={() => setLanguageOpen(true)} />
          {/* 2026-11-02 — the install guide, kept once the call to install has gone: notifications turned off or held back
              by the battery long after the day it was installed (every other app has it in its account menu). */}
          <OpensRow icon="bell" title={t('install.menu')} sub={t('install.menuSub')} onOpen={() => setGuideOpen(true)} />
        </div>
      </section>

      <section class="sect">
        <h2 class="sect__title">{t('send.account.more')}</h2>
        <div class="rows">
          <OpensRow
            icon="person"
            title={t('send.account.inviteAFriend')}
            sub={joined > 0 ? t(joined === 1 ? 'send.account.joinedOne' : 'send.account.joinedMany', { count: joined }) : t('send.account.shareApp')}
            onOpen={() => { void actions.loadInvites(); setInviteOpen(true); }}
          />
          <OpensRow icon="help" title={t('guide.link')} sub={t('send.account.helpSub')} onOpen={() => setHelpOpen(true)} />
          <OpensRow icon="grid" title={t('common.allApps')} sub={t('send.account.allAppsSub')} onOpen={() => setAppsOpen(true)} />
        </div>
      </section>

      <section class="sect">
        <Button variant="outline" chevron={false} onClick={() => actions.signOut()}>
          {t('send.account.signOut')}
        </Button>
        <div class="scr__foot">
          {/* 2026-12-28 — what they put away (the notice for a business, on "Post a load"), back again; nothing while nothing is. */}
          <ExplainerReset who={id.personId} />
          <ReadAloud text={() => (roles.length === 1 ? t('send.account.aloudOne') : t('send.account.aloudMany', { count: roles.length }))} label={t('send.readAloud')} />
        </div>
      </section>

      <PaymentsSheet open={paymentsOpen} onClose={() => setPaymentsOpen(false)} load={actions.myPayments} />
      <InstallGuideSheet open={guideOpen} onClose={() => setGuideOpen(false)} app="send" />
      <HelpLink app="send" open={helpOpen} onOpenChange={setHelpOpen} />
      <AppsSheet open={appsOpen} onClose={() => setAppsOpen(false)} carry={() => account.carry(state.authPhone || readPhone() || undefined)} />

      <Sheet open={languageOpen} onClose={() => setLanguageOpen(false)} title={t('common.language')}>
        <LanguageSwitcher named />
        <Button variant="link" icon="check" onClick={() => setLanguageOpen(false)}>{t('common.done')}</Button>
      </Sheet>

      {/* The retention is visible and nothing feels hoarded; proof is view-only. The empty, loading and error states are said here too. */}
      <Sheet open={photosOpen} onClose={() => setPhotosOpen(false)} title={t('send.account.yourPhotos')}>
        {state.mediaState === 'error' ? (
          <>
            <p class="hint">{t('send.account.photosError')}</p>
            <Button variant="outline" chevron={false} onClick={() => void actions.loadMyMedia()}>{t('common.retry')}</Button>
          </>
        ) : state.mediaState !== 'ready' && state.media.length === 0 ? (
          <p class="hint">{t('send.account.photosLoading')}</p>
        ) : state.media.length > 0 ? (
          <>
            <p class="hint">{t('send.account.photosAuto')}</p>
            <MediaLibrary media={state.media} load={actions.loadMedia} onRemove={actions.removeMedia} removingId={state.mediaRemoving} />
          </>
        ) : (
          <p class="hint">{t('send.account.photosEmpty')}</p>
        )}
      </Sheet>

      {/* The Send app is handed a fresh sign-in when the PIN changes, so it stays signed in; everything else in
          Settings is the shared account, exactly as in the other apps. */}
      <SettingsSheet
        open={settingsOpen}
        onClose={() => { setSettingsOpen(false); setSettingsAt(null); onComputerDone?.(); void account.reload(); }}
        api={account}
        startAt={settingsAt}
        computerCode={computerCode}
        onSignOut={() => actions.signOut()}
        pin={readPhone() ? { change: actions.changePin, busy: state.accountBusy, error: state.accountError } : undefined}
      />

      <Sheet open={profileOpen} onClose={() => setProfileOpen(false)} title={t('send.account.profileTitle')}>
        {/* The avatar: pick a photo → it uploads and applies at once (the old one is purged server-side). */}
        <div class="avatarpick">
          {avatarCamera.view}
          <span class="avatarpick__pic"><Avatar id={id} load={actions.loadMedia} size={64} /></span>
          <div class="avatarpick__act">
            <input
              ref={avatarInput}
              class="photo__input"
              type="file"
              data-upload="photo"
              accept="image/*"
              capture="user"
              disabled={state.avatarBusy}
              onClick={avatarCamera.tap}
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                e.currentTarget.value = '';
                if (f) void actions.saveAvatar(f);
              }}
            />
            <Button variant="outline" chevron={false} busy={state.avatarBusy} onClick={() => avatarInput.current?.click()}>
              {id.avatarMediaId ? t('send.account.changePhoto') : t('send.account.addPhoto')}
            </Button>
            <p class="hint" style="margin-top:6px">{t('send.account.photoHelps')}</p>
          </div>
        </div>
        {state.avatarSaid ? <Note tone="warn" icon="camera" title={state.avatarSaid} /> : null}
        <p class="hint">{t(id.displayName ? 'send.account.nameOnInvites' : 'send.account.nameMakesPersonal')}</p>

        <div class="field">
          <label class="field__label" for="profile-name">{t('send.account.yourName')}</label>
          <input
            id="profile-name"
            class="input"
            type="text"
            autocomplete="name"
            maxLength={80}
            value={nameDraft}
            onInput={(e) => setNameDraft(e.currentTarget.value)}
            placeholder={t('send.account.namePlaceholder')}
          />
        </div>
        <Button
          chevron={false}
          disabled={!nameDraft.trim() || nameDraft.trim() === (id.displayName ?? '')}
          busy={state.savingProfile}
          onClick={async () => {
            // Close only on success — a failed save keeps the sheet + the typed name so it can be retried.
            if (await actions.saveDisplayName(nameDraft)) setProfileOpen(false);
          }}
        >
          {t('send.account.saveName')}
        </Button>
        <Button variant="link" icon="check" onClick={() => setProfileOpen(false)}>{t('common.done')}</Button>
      </Sheet>

      <InviteSheet open={inviteOpen} onClose={() => setInviteOpen(false)} state={state} actions={actions} />
    </div>
  );
}

/** The person's avatar as a round image (owner-gated media → AuthImage), or a placeholder when unset. */
function Avatar({ id, load, size = 42 }: { id: PersonView; load: SendActions['loadMedia']; size?: number }) {
  const t = useT();
  if (id.avatarMediaId) {
    return <AuthImage mediaId={id.avatarMediaId} load={load} alt={t('send.account.profilePhotoAlt')} />;
  }
  const initial = id.displayName?.trim()?.[0]?.toUpperCase() ?? '';
  return initial
    ? <span class="avatar__initial">{initial}</span>
    : <Icon name="person" size={Math.round(size * 0.55)} />;
}

function RoleRow({ link, busy, onSwitch }: { link: RoleLinkView; busy: boolean; onSwitch: () => void }) {
  const t = useT();
  const meta = roleMeta(link.role, t);
  const active = link.status === 'active';
  const canOpen = active && Boolean(ROLE_APPS[link.role]);
  return (
    <button type="button" class="row" disabled={!canOpen || busy} onClick={onSwitch}>
      <span class="row__ic"><Icon name={meta.icon} size={24} /></span>
      <span class="row__body">
        <span class="row__t">{meta.label}</span>
        <span class="row__s">{meta.blurb}</span>
      </span>
      <span class="row__end">
        {active ? null : <Pill tone="idle">{link.status === 'pending' ? t('send.pending') : t('send.paused')}</Pill>}
        <Icon name="chevronRight" size={22} />
      </span>
    </button>
  );
}
