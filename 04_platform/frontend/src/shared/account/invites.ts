import { useEffect, useState } from 'preact/hooks';

/**
 * WHO A PERSON INVITES, AND WHERE THAT INVITATION LANDS (2026-12-01 — the owner: "I propose that not only the Send app
 * will have the 'invite a friend' functionality. Sharing across platforms should be made convenient will the platform
 * succeed"; then "1 2 and 5").
 *
 * Every app already had a link to share, under the person's picture, named "Share SeeBuyGet" — where its owner had not
 * found it in a month. And every link opened the general front page, whoever it was for. Three things here:
 *  1. it can be asked for from anywhere in an app (`askInvite`), so each app's home screen has a row for it;
 *  2. the invitation FITS THE PERSON INVITED: a shop invites its customers into the Send app, another shop into the
 *     shop's own sign-up, a driver into the driver's — the link opens there, still carrying the inviter's token;
 *  3. it has one name everywhere: "Invite", and who.
 */
export type InviteWho = 'customer' | 'shop' | 'driver' | 'fleet' | 'hub' | 'store' | 'business';
export type InvitingApp = 'agent' | 'mdp' | 'driver' | 'fleet' | 'vendor' | 'business';

/**
 * Who each app's person meets in their work, the likeliest first — the first is what its home screen's row offers.
 * A shop's counter faces customers; a hub faces shops; a driver knows drivers; a fleet needs drivers and the
 * businesses whose loads it carries; a store's buyers collect at shops; a business with loads needs carriers first
 * (2026-12-02: the Business app asks who, too).
 */
export const INVITES_BY_APP: Record<InvitingApp, InviteWho[]> = {
  agent: ['customer', 'shop', 'driver'],
  mdp: ['shop', 'driver', 'hub'],
  driver: ['driver', 'fleet', 'shop'],
  fleet: ['driver', 'business', 'fleet'],
  vendor: ['customer', 'store', 'shop'],
  business: ['fleet', 'driver', 'business'],
};

export function isInvitingApp(app: string): app is InvitingApp {
  return app in INVITES_BY_APP;
}

/**
 * Where an invitation opens: the app or the sign-up of the person invited. The front page's own sign-ups are asked for
 * by `?join=` (apps/home/logic.ts readDeepLink), the Send and Business apps open themselves; all of them keep the
 * token a link carries (shared/invite.ts) until that person signs up, wherever they do.
 */
const LANDING: Record<InviteWho, string> = {
  customer: '/send/',
  business: '/business/',
  shop: '/?join=pudo',
  driver: '/?join=driver',
  fleet: '/?join=fleet',
  hub: '/?join=mdp',
  store: '/?join=vendor',
};

/** The link for one kind of person: the inviter's token on it where there is one; a plain link still goes without. */
export function inviteUrlFor(origin: string, token: string | null, who: InviteWho): string {
  const to = LANDING[who];
  return token ? `${origin}${to}${to.includes('?') ? '&' : '?'}invite=${encodeURIComponent(token)}` : `${origin}${to}`;
}

/*
 * ASKED FOR FROM ANYWHERE. The sheet that shares the link lives with the account menu, which holds the person's
 * account; a row on a home screen asks for it here, and the menu — where one is drawn — opens it.
 */
type Hearer = (who: InviteWho | undefined) => void;
const hearers = new Set<Hearer>();
const watchers = new Set<() => void>();

/** Open the invitation, for this kind of person where one is named. False where nothing is there to open it. */
export function askInvite(who?: InviteWho): boolean {
  for (const h of hearers) h(who);
  return hearers.size > 0;
}

/** The account menu's part: hear an invitation asked for, while it is drawn. */
export function onInviteAsked(hear: Hearer): () => void {
  hearers.add(hear);
  for (const w of watchers) w();
  return () => {
    hearers.delete(hear);
    for (const w of watchers) w();
  };
}

/** Is there anything on this screen that can open an invitation? A row that could not is not drawn. */
export function useCanInvite(): boolean {
  const [can, setCan] = useState(hearers.size > 0);
  useEffect(() => {
    const see = () => setCan(hearers.size > 0);
    watchers.add(see);
    see();
    return () => void watchers.delete(see);
  }, []);
  return can;
}
