import { useT, type MessageKey } from '../i18n';
import { Icon } from '../ui/Icon';
import { INVITES_BY_APP, askInvite, useCanInvite, type InvitingApp } from './invites';

/**
 * THE INVITATION, ON AN APP'S HOME SCREEN (2026-12-01 — the owner's "1": put it where people are, not under the picture).
 *
 * One row, named for the person this app's user is likeliest to invite — a shop's customer, a driver's fellow driver —
 * that opens the same sheet the account menu does, with that person chosen. Drawn only where the sheet can open: a
 * shop's helper signed in at the counter has no account menu, and is shown no row that would do nothing.
 */
export function InviteRow({ app }: { app: InvitingApp }) {
  const t = useT();
  const can = useCanInvite();
  if (!can) return null;
  const who = INVITES_BY_APP[app][0];
  return (
    <button type="button" class="inviterow" data-invite={who} onClick={() => askInvite(who)}>
      <span class="inviterow__ic">
        <Icon name="send" size={24} />
      </span>
      <span class="inviterow__body">
        <span class="inviterow__t">{t(`account.invite.row.${who}` as MessageKey)}</span>
        <span class="inviterow__s">{t('account.invite.rowSub')}</span>
      </span>
      <span class="inviterow__end">
        <Icon name="chevronRight" size={22} />
      </span>
    </button>
  );
}
