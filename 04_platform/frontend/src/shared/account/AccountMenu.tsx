import { ShareSheet } from './ShareSheet';
import { InstallGuideSheet, type InstallApp } from '../ui/InstallBar';
import type { ComponentChildren } from 'preact';
import { addressBody, missingPart, startingCountry, type AddressFormat, type AddressParts } from './address';
import { AddressFields, addressPartName } from './AddressFields';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useBackLayer } from '../nav';
import { onLaunch, type SettingsPage } from '../launch';
import { AuthImage } from '../ui/AuthImage';
import { Button } from '../ui/Button';
import { ErrorNote, Note, uploadFailureSentence } from '../ui/ErrorNote';
import { downscaleImage } from '../media';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import { ExplainerReset } from '../ui/Explainer';
import { HelpLink } from '../guide/HelpLink';
import { tapIsAway } from './menuAway';
import { isInvitingApp, onInviteAsked, type InviteWho } from './invites';
import { AppsSheet } from '../ui/AppLauncher';
import type { GuideApp } from '../guide/articles';
import { SettingsSheet, hasSettings } from './SettingsSheet';
import { useIsComputer } from './ComputerSignIn';
import { useComputerAsked } from './useComputerAsked';
import type { ShiftsDownloadApi } from './ShiftsDownload';
import { mollieBackOf, withoutMollieBack, type MollieBack } from './mollie';
import type { PinDevicesApi } from './devices';
import { useT, type MessageKey } from '../i18n';
import { publicPageUrl } from '../../lib/sbg/config';
import type { AccountApi } from './useAccount';
import { goToApp, type AppRole, type MyApp, type MyAppsApi } from './myApps';
import type { SbgError } from '../../lib/sbg';

export interface AccountMenuProps {
  api: AccountApi;
  /** Which app's help articles the Help row opens. Typed, so a menu cannot point at a guide that has
   *  no articles — the help link would then render a heading over nothing. */
  app: GuideApp;
  /** Sign out of THIS app — every app already knows how, and none of them do it the same way. */
  onSignOut: () => void;
  /**
   * Override where the public page opens. Almost never needed: the menu works it out from the handle
   * with `publicPageUrl`, which already knows the split-port sandbox has the site on another origin.
   */
  onOpenHandle?: (handle: string) => void;
  /** An app with its own invite flow passes it; the row is omitted where there is none. */
  onInvite?: () => void;
  /**
   * TWO CREDENTIALS, AND THEY ARE NOT THE SAME THING.
   *
   * A driver reopens their app with a 4-digit PIN held against the person. A shopkeeper and a hub sign in
   * with an email and a password held against the ACCOUNT. Both are real, some people have both, and a
   * menu that offered a PIN change to somebody who has never set one would send them to a sheet that can
   * only refuse them. So the PIN row appears when there is a PIN, and an app whose sign-in is a password
   * passes this to put its own change-password sheet in the same place — Settings, where both now live.
   */
  onChangePassword?: () => void;
  /** The phones an app's own sign-in works on — a shop's (shown in Settings, forgotten with the password). */
  devices?: PinDevicesApi;
  /** 2026-11-03 — "Your SeeBuyGet apps": the other kinds this email signs in to, opened here by a hand-over (myApps.ts). */
  myApps?: MyAppsApi;
  /** Anything the app wants at the foot of the menu — a read-aloud control, a shift-specific link. */
  extra?: ComponentChildren;
  /**
   * Rows about the PERSON that only one app knows — who a driver drives for. Same shape as the rows above, so the
   * menu looks the same wherever they are; the menu closes when one is chosen.
   */
  rows?: Array<{ key: string; icon: Parameters<typeof Icon>[0]['name']; label: string; sub?: string; onClick: () => void }>;
  /** 2026-12-18 — "Download my shifts" in Settings: the Driver app passes it (ShiftsDownload.tsx). */
  shifts?: ShiftsDownloadApi;
  /**
   * 2026-12-23 — whose tips "Show the tips I put away" brings back: the id the app's screens keep them under (the driver's, the
   * shop's, the hub's), which is not the person's own. The menu asked by the person and so never offered it.
   */
  tips?: string | null;
}

/**
 * THE AVATAR, AND EVERYTHING THAT BELONGS TO THE PERSON RATHER THAN THE JOB.
 *
 * The driver app's foot carried a read-aloud button, a help link, a "stop showing me tips" control and
 * "Not you? Sign out", loose, on two different faces of the same screen — and there was no way at all to
 * change a PIN or say where you live. Those are not shift controls. They belong to the human holding the
 * phone, who may also keep a shop and manage a fleet, and they belong in one place that looks the same
 * wherever they are. (The user, 2026-09-24: *"Now it's a bit messy on the bottom of the My Van page."*)
 *
 * IT LIVES IN THE TOP BAR, in the slot that answers "who am I". The tab bar went icons-only, so a name
 * had nowhere else to be; and the foot of a scrolling screen is the one place a person has to travel to.
 *
 * ROWS ARE OMITTED, NEVER DISABLED. A fleet driver has no public page, so there is no handle row for
 * them — not a greyed one. An app with no invite flow shows no invite row. A disabled row is a promise
 * the product is not keeping, and a menu of them reads as a list of things you are not allowed to do.
 */
export function AccountMenu({ api, app, onSignOut, onOpenHandle, onInvite, onChangePassword, extra, rows, devices, myApps, shifts, tips }: AccountMenuProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState<'profile' | 'settings' | 'address' | 'share' | 'install' | 'apps' | 'help' | null>(null);
  // 2026-11-02 — an app that installs keeps its guide here once the call to install has gone.
  const installs: InstallApp | null = app === 'agent' || app === 'mdp' || app === 'driver' || app === 'fleet' || app === 'vendor' ? app : null;
  const wrap = useRef<HTMLDivElement>(null);
  // 2026-12-01 — THE INVITATION, ASKED FOR FROM A HOME SCREEN (the owner's "1"): a row there names who; this menu, which
  // holds the person's account, opens the sheet with that person chosen. From the menu's own row nobody is named.
  const [inviting, setInviting] = useState<InviteWho | undefined>(undefined);
  useEffect(
    () =>
      onInviteAsked((who) => {
        setOpen(false);
        setInviting(who);
        if (onInvite) onInvite();
        else setSheet('share');
      }),
    [onInvite],
  );
  // 2026-11-02 — and the phone's Back closes it, as it closes a sheet, rather than leaving the screen under it.
  useBackLayer(open, () => setOpen(false));
  // 2026-11-02 — the bell's first notice opens the guide here, on one tap (`?guide=1`, shared/launch.ts; the owner: "a
  // tooltip on how to get more out of the app"). Installed already, the guide opens without its install step.
  useEffect(() => (installs ? onLaunch('guide', () => setSheet('install')) : undefined), [installs]);
  // 2026-11-26 — A PAGE OF SETTINGS ASKED BY A LINK (`?settings=payout|mollie`): a changed bank account's notice, or the Driver
  // app's board on a load paid upfront — Settings opens on that page, on one tap.
  const [startAt, setStartAt] = useState<SettingsPage | null>(null);
  useEffect(() => onLaunch('settings', (page) => { setStartAt(page); setSheet('settings'); }), []);
  // 2026-12-26 — A COMPUTER'S CODE, scanned with the phone's own camera: Settings opens on "Connect a computer" with it.
  const connects = app !== 'driver';
  const onComputer = useIsComputer();
  const openComputer = () => {
    setOpen(false);
    setStartAt('computer');
    setSheet('settings');
  };
  const computer = useComputerAsked(openComputer, connects && Boolean(api.account));
  // 2026-11-19 — BACK FROM MOLLIE'S SIGN-IN (the payments plan, part 2): Settings opens on Mollie once, saying how it ended,
  // and the address loses those words, so a reload does not say it again.
  const [mollieBack, setMollieBack] = useState<MollieBack | null>(() => (typeof location === 'undefined' ? null : mollieBackOf(location.search)));
  useEffect(() => {
    if (!mollieBack) return;
    setSheet('settings');
    try {
      history.replaceState(history.state, '', withoutMollieBack(location.href));
    } catch {
      /* an address that cannot be changed is only said twice */
    }
  }, []);

  // A drop-down that only closes by pressing its own button is a trap on a phone, where the rest of the
  // screen is the obvious way out. Escape too: a keyboard user must never be parked inside it.
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (tapIsAway(wrap.current, e.target)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const me = api.account;
  const name = me?.displayName?.trim() || t('account.menu.you');

  /*
   * NO PERSON, NO MENU — the omission rule applied to the whole thing rather than to a row.
   *
   * Not every sign-in is a human being. A store signs in with its own email and password — the STORE's account,
   * which whoever is at the counter uses; unless its operator gave their phone there is no photo, no PIN and no
   * address behind it, and the account surface says so with a 403. (Such a store still has Settings: the Store app
   * puts them behind its own button.) An avatar that opens onto "You are not allowed to do that"
   * is worse than no avatar: it tells somebody the product has an account for them and then refuses it.
   *
   * Only on FORBIDDEN, which is the server saying "this token is nobody". A network failure or an expired
   * token leaves the menu in place, because those are temporary and the sign-out inside it is exactly what
   * the person needs.
   */
  if (api.error?.code === 'FORBIDDEN' && !me) return null;
  const handleHref = me?.handle ? publicPageUrl(me.handle) : null;
  const openPage = () => {
    if (!me?.handle) return;
    if (onOpenHandle) return onOpenHandle(me.handle);
    // A new tab, not this one: a driver reading their own page must not lose the shift screen behind it.
    if (handleHref) window.open(handleHref, '_blank', 'noopener,noreferrer');
  };

  return (
    <div class="acct" ref={wrap}>
      <button
        type="button"
        class="acct__btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('account.menu.open', { name })}
        onClick={() => setOpen((v) => !v)}
      >
        <span class="acct__pic">
          <Face api={api} />
        </span>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={18} class="acct__caret" />
      </button>

      {open ? (
        <div class="acct__menu" role="menu">
          <div class="acct__head">
            <span class="acct__pic acct__pic--lg">
              <Face api={api} />
            </span>
            <span class="acct__who">
              <span class="acct__name">{name}</span>
              {/* The handle, where they have one. A fact first: most people never learn their own. */}
              {me?.handle ? <span class="acct__handle">@{me.handle}</span> : null}
            </span>
          </div>

          {api.error ? <ErrorNote error={api.error} /> : null}

          <MenuRow icon="camera" label={t('account.menu.photo')} sub={me?.avatarMediaId ? t('account.menu.photoSet') : t('account.menu.photoNone')} onClick={() => { setOpen(false); setSheet('profile'); }} />
          <MenuRow icon="pin" label={t('account.menu.address')} sub={me?.address || t('account.menu.addressNone')} onClick={() => { setOpen(false); setSheet('address'); }} />
          {/* SETTINGS: the PIN, the password, the recovery email and the phone number — how a person signs in and
              gets back in — live behind one row, in every app. Omitted when there is nothing in it: a store's
              counter credential has no PIN and no password of its own. */}
          {hasSettings(api, onChangePassword, devices) ? (
            <MenuRow icon="settings" label={t('account.settings.title')} sub={t(onChangePassword ? 'account.settings.subPassword' : 'account.settings.sub')} onClick={() => { setOpen(false); setSheet('settings'); }} />
          ) : null}
          {/* 2026-12-26 — a computer signed in from here, as a chat app's linked devices (the owner). Not offered on the computer itself. */}
          {connects && !onComputer && hasSettings(api, onChangePassword, devices) ? <MenuRow icon="tv" label={t('computer.row')} sub={t('computer.rowSub')} onClick={openComputer} /> : null}
          {/*
            * THEIR PUBLIC PAGE — and only for somebody who HAS one.
            *
            * An owner-driver is a party the network contracts with directly and answers on /@handle; a
            * fleet driver does not, because the fleet is the party. So the server sends a handle to the
            * first and nothing to the second, and this row simply is not there for them. Not greyed:
            * a disabled row is a promise the product is not keeping.
            *
            * `publicPageUrl` returns null for anything that is not a well-formed handle, which is the
            * one case where the name is worth showing with no door behind it rather than a door that
            * opens somewhere unintended — the header above already shows it.
            */}
          {handleHref ? <MenuRow icon="person" label={t('account.menu.page')} sub={`@${me!.handle}`} onClick={() => { setOpen(false); openPage(); }} /> : null}
          {/* 2026-11-01 — SHARE SEEBUYGET in every app (the owner): an app with its own invite flow passes it; every other
              opens the shared sheet — a link of the person's own, sent to contacts in the apps their country uses. */}
          <MenuRow icon="send" label={t('account.share.title')} sub={t('account.share.sub')} onClick={() => { setOpen(false); setInviting(undefined); if (onInvite) onInvite(); else setSheet('share'); }} />
          {installs ? <MenuRow icon="bell" label={t('install.menu')} sub={t('install.menuSub')} onClick={() => { setOpen(false); setSheet('install'); }} /> : null}
          {(rows ?? []).map((r) => (
            <MenuRow key={r.key} icon={r.icon} label={r.label} sub={r.sub} onClick={() => { setOpen(false); r.onClick(); }} />
          ))}
          {myApps ? <MyAppsRows api={myApps} /> : null}

          <div class="acct__foot">
            {/* 2026-12-01 — HELP IS A SHEET OF ITS OWN, like every other row's (the owner: "the help page closes immediately
                after I try to open a btn"). It was drawn from inside this menu while its sheet stood in the page: a tap on an
                article was a tap outside the menu, the menu closed, and the help went with it. */}
            <Button variant="link" icon="help" full={false} onClick={() => { setOpen(false); setSheet('help'); }}>
              {t('guide.link')}
            </Button>
            {/* An installed app has no address bar: this is its way to the other apps — their icons, the front page first. */}
            <Button variant="link" icon="grid" full={false} onClick={() => { setOpen(false); setSheet('apps'); }}>
              {t('common.allApps')}
            </Button>
            {/* Restoring dismissed teaching belongs to the person, not to a screen — and it renders
                nothing at all when they have not put anything away. */}
            <ExplainerReset who={tips ?? me?.personId} />
            {extra}
            <Button variant="link" icon="power" full={false} onClick={() => { setOpen(false); onSignOut(); }}>
              {t('account.menu.signOut')}
            </Button>
          </div>
        </div>
      ) : null}

      <HelpLink app={app} open={sheet === 'help'} onOpenChange={(next) => setSheet(next ? 'help' : null)} />
      <ProfileSheet open={sheet === 'profile'} onClose={() => setSheet(null)} api={api} />
      {/* 2026-11-04 — an app opened from here carries this sign-in's details to its sign-up: the Driver's and the Fleet's as the person. */}
      <AppsSheet open={sheet === 'apps'} onClose={() => setSheet(null)} myApps={myApps} carry={() => api.carry()} />
      <ShareSheet open={sheet === 'share'} onClose={() => setSheet(null)} api={api} app={isInvitingApp(app) ? app : undefined} who={inviting} />
      {installs ? <InstallGuideSheet open={sheet === 'install'} onClose={() => setSheet(null)} app={installs} /> : null}
      <AddressSheet open={sheet === 'address'} onClose={() => setSheet(null)} api={api} />
      {/* 2026-11-02 — messages in the car are the Driver app's alone (shown there only inside the Play app). */}
      <SettingsSheet open={sheet === 'settings'} onClose={() => { setSheet(null); setMollieBack(null); setStartAt(null); computer.done(); }} api={api} computers={connects} computerCode={computer.code} onSignOut={onSignOut} onChangePassword={onChangePassword} devices={devices} car={app === 'driver' ? api.car : undefined} emailPassword={app === 'fleet'} mollieBack={mollieBack} startAt={startAt} shifts={app === 'driver' ? shifts : undefined} />
    </div>
  );
}

/** The photo, or their initial, or nobody. Same three states at every size. */
function Face({ api }: { api: AccountApi }) {
  const t = useT();
  const me = api.account;
  if (me?.avatarMediaId) return <AuthImage mediaId={me.avatarMediaId} load={api.loadMedia} alt={t('account.menu.photoAlt')} />;
  const initial = me?.displayName?.trim()?.[0]?.toUpperCase();
  return initial ? <span class="avatar__initial">{initial}</span> : <Icon name="person" size={20} />;
}

const APP_ICON: Record<AppRole, Parameters<typeof Icon>[0]['name']> = { pudo: 'home', mdp: 'grid', vendor: 'bag' };

/**
 * 2026-11-03 — "YOUR SEEBUYGET APPS": the other kinds of account this email signs in to. Each linked one opens in its app on
 * this phone, signed in; one still waiting for "Yes, it is me" is said as waiting — a fact, not a greyed row. Nothing at all
 * for an address with one kind, which is almost every one: no heading over nothing.
 */
function MyAppsRows({ api }: { api: MyAppsApi }) {
  const t = useT();
  const [apps, setApps] = useState<MyApp[]>([]);
  const [busy, setBusy] = useState<AppRole | null>(null);
  const [failed, setFailed] = useState<SbgError | null>(null);
  useEffect(() => {
    let live = true;
    void api.list().then((r) => {
      if (live && r.data) setApps(r.data.apps);
    });
    return () => {
      live = false;
    };
  }, [api]);
  if (!apps.length) return null;
  const open = async (role: AppRole) => {
    setBusy(role);
    setFailed(null);
    const r = await api.open(role);
    setBusy(null);
    if (r.error) return setFailed(r.error);
    goToApp(r.data.href);
  };
  return (
    <>
      <p class="t-label acct__section">{t('account.apps.title')}</p>
      {apps.map((a) =>
        a.linked ? (
          <MenuRow key={a.role} icon={APP_ICON[a.role]} label={t(`account.apps.open.${a.role}` as MessageKey)} sub={busy === a.role ? t('account.apps.opening') : t('account.apps.sub')} onClick={() => void open(a.role)} />
        ) : (
          <Note key={a.role} tone="info" icon="clock" title={t(`account.apps.waiting.${a.role}` as MessageKey)} detail={t('account.apps.waitingSub')} />
        ),
      )}
      {failed ? <ErrorNote error={failed} /> : null}
    </>
  );
}

function MenuRow({ icon, label, sub, onClick, children }: { icon: Parameters<typeof Icon>[0]['name']; label: string; sub?: string; onClick: () => void; children?: ComponentChildren }) {
  return (
    <button type="button" class="row" role="menuitem" onClick={onClick}>
      <span class="row__ic">
        <Icon name={icon} size={22} />
      </span>
      <span class="row__body">
        <span class="row__t">{label}</span>
        {sub ? <span class="row__s">{sub}</span> : null}
        {children}
      </span>
      <span class="row__end">
        <Icon name="chevronRight" size={20} />
      </span>
    </button>
  );
}

/** Name and photo. One sheet, because a person setting one usually sets the other. */
function ProfileSheet({ open, onClose, api }: { open: boolean; onClose: () => void; api: AccountApi }) {
  const t = useT();
  const [name, setName] = useState('');
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setName(api.account?.displayName ?? '');
  }, [open, api.account?.displayName]);

  // Why the photo did not go, said here under the button that chose it (the owner, 2026-11-02: "It silently refused").
  const [photoSaid, setPhotoSaid] = useState<string | null>(null);
  const [shrinking, setShrinking] = useState(false);
  useEffect(() => {
    if (open) setPhotoSaid(null);
  }, [open]);

  const pick = async (f: File) => {
    setPhotoSaid(null);
    setShrinking(true);
    try {
      setPhotoSaid(await pickAvatar(f, api.saveAvatar));
    } finally {
      setShrinking(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('account.menu.photo')}>
      <div class="avatarpick">
        <span class="avatarpick__pic">
          <Face api={api} />
        </span>
        <div class="avatarpick__act">
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            data-upload="photo"
            disabled={api.busy || shrinking}
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              e.currentTarget.value = ''; // so picking the same file twice still fires
              if (f) void pick(f);
            }}
          />
          <Button variant="outline" chevron={false} busy={api.busy || shrinking} onClick={() => file.current?.click()}>
            {api.account?.avatarMediaId ? t('account.menu.changePhoto') : t('account.menu.addPhoto')}
          </Button>
          <p class="hint">{t('account.menu.photoHint')}</p>
        </div>
      </div>
      {photoSaid ? <Note tone="warn" icon="camera" title={photoSaid} /> : null}

      <div class="field">
        <label class="field__label" for="acct-name">
          {t('account.menu.name')}
        </label>
        <input id="acct-name" class="input" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder={t('account.menu.namePh')} />
        <p class="hint">{t('account.menu.nameHint')}</p>
      </div>

      {api.error ? <ErrorNote error={api.error} /> : null}
      <Button chevron={false} busy={api.busy} disabled={!name.trim()} onClick={async () => { if (await api.save({ displayName: name.trim() })) onClose(); }}>
        {t('common.save')}
      </Button>
      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.cancel')}
      </Button>
    </Sheet>
  );
}

/**
 * THE ADDRESS, IN ITS COUNTRY'S PARTS (the owner, 2026-10-30: "the address field is poor, especially for countries that do
 * have formal physical addresses. We say it is used for invoicing"). The country first; then the parts that country's
 * addresses have, as the server says (AddressFields), which checks them too and keeps the one line every paper prints.
 */
function AddressSheet({ open, onClose, api }: { open: boolean; onClose: () => void; api: AccountApi }) {
  const t = useT();
  const [value, setValue] = useState<AddressParts>({ country: '' });
  const [format, setFormat] = useState<AddressFormat | null>(null);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!open) return;
    const saved = api.account?.addressParts;
    setValue(saved ? { ...saved } : { country: startingCountry(undefined, typeof navigator !== 'undefined' ? navigator.language : undefined) });
    setTried(false);
  }, [open, api.account?.addressParts]);
  const missing = missingPart(value, format);

  return (
    <Sheet open={open} onClose={onClose} title={t('account.menu.address')}>
      <p class="t-body">{t('account.menu.addressBody')}</p>
      {/* Typed as one line before: shown, so it can be put into its parts rather than lost. */}
      {api.account?.address && !api.account.addressParts ? <p class="t-body">{t('account.address.before', { address: api.account.address })}</p> : null}
      {open ? <AddressFields id="acct-address" value={value} onChange={setValue} loadFormat={api.addressFormat} loadCountries={api.countries} onFormat={setFormat} /> : null}
      {tried && missing ? <p class="hint">{t('account.address.missing', { part: addressPartName(t, missing).toLowerCase() })}</p> : null}
      {api.error ? <ErrorNote error={api.error} /> : null}
      <Button
        chevron={false}
        busy={api.busy}
        disabled={!value.country || !format}
        onClick={async () => {
          setTried(true);
          if (!format || missing) return;
          if (await api.save({ addressParts: addressBody(value.country, value, format) })) onClose();
        }}
      >
        {t('common.save')}
      </Button>
      {/* Taking it back is a real act with its own control, not something you discover by clearing a box. */}
      {api.account?.address ? (
        <Button variant="link" icon="trash" onClick={async () => { if (await api.save({ address: '' })) onClose(); }}>
          {t('account.menu.addressClear')}
        </Button>
      ) : null}
      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.cancel')}
      </Button>
    </Sheet>
  );
}

/**
 * A PHOTO PICKED FOR THE PROFILE: made smaller on this phone and sent — or the reason it cannot be, in words.
 *
 * It used to be made smaller by createImageBitmap alone, and ANY failure resolved null "so the caller shows nothing rather
 * than a stack trace" — and the caller then did nothing at all (the owner, 2026-11-02: "I wanted to upload a profile
 * image that was large. It silently refused."). A phone fails to open exactly the largest photos, and the kinds its
 * browser does not read. Now the shared preparation opens it by every way the browser has, makes it fit what the server
 * takes, and refuses only what this phone truly cannot open — with a sentence that says so. Resolves the words to show
 * under the button, or null: sent, or refused by the server (that is the account's error, shown in the sheet).
 */
export async function pickAvatar(f: File, saveAvatar: (dataUrl: string) => Promise<string | null>): Promise<string | null> {
  let dataUrl: string;
  try {
    // A 64-pixel circle: 512 on the long side is plenty, and is a few dozen kilobytes on the worst connection.
    ({ dataUrl } = await downscaleImage(f, { maxEdge: 512, quality: 0.82, thumbEdge: 0 }));
  } catch (e) {
    return uploadFailureSentence(e, 'photo');
  }
  await saveAvatar(dataUrl);
  return null;
}
