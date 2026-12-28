import { useCallback, useEffect, useState } from 'preact/hooks';
import { formatDate, useT, type MessageKey } from '../../../shared/i18n';
import { Icon } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag } from '../../../shared/ui/ctag';
import { Listing } from '../../../shared/ui/Listing';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { InvitationSheet } from '../../../shared/account/InvitationSheet';
import type { BusinessClient, BusinessView, CarrierInvite, CarrierInviteList } from '../api';

/** Whose turn it is, in a word: the state itself, never a colour alone. */
const TAG: Record<CarrierInvite['state'], { tone: 'ok' | 'info' | 'quiet'; word: MessageKey; next: MessageKey }> = {
  sent: { tone: 'info', word: 'business.invite.sent', next: 'business.invite.sentNext' },
  papers: { tone: 'info', word: 'business.invite.papers', next: 'business.invite.papersNext' },
  checking: { tone: 'info', word: 'business.invite.checking', next: 'business.invite.checkingNext' },
  ready: { tone: 'ok', word: 'business.invite.ready', next: 'business.invite.readyNext' },
  ended: { tone: 'quiet', word: 'business.invite.ended', next: 'business.invite.endedNext' },
};

/**
 * 2026-12-28 — INVITE YOUR CARRIER (the owner: "a business can invite other businesses so that they are linked to his business once they
 * sign up from his link"). A carrier's name, and a link made for it, which whoever works here sends from their own phone. The carrier
 * reads who asks, signs its fleet up or signs in, and records the contract with this business filled in; that contract then stands
 * under "Offered to you" on this page, where an owner accepts it. Until then each invitation says whose turn it is.
 *
 * Only a business our staff checked may send one: whoever opens it must be able to trust the name on it. The others are told so, with
 * the way to their papers.
 */
export function InviteCarrier({ business, client, act, onPapers }: { business: BusinessView; client: BusinessClient | null; act: boolean; onPapers: () => void }) {
  const t = useT();
  const [list, setList] = useState<CarrierInviteList | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState<CarrierInvite | null>(null);

  const load = useCallback(async () => {
    if (!client) return;
    const r = await client.carrierInvites();
    if (r.error) return setError(refusalSentence(r.error));
    setList(r.data ?? null);
  }, [client]);
  useEffect(() => {
    void load();
  }, [load]);

  const invite = async (e: Event) => {
    e.preventDefault();
    if (!client || !name.trim() || busy) return;
    setBusy(true);
    setError(null);
    const r = await client.inviteCarrier(name.trim());
    setBusy(false);
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || null);
    setName('');
    setSharing(r.data);
    await load();
  };
  const takeBack = async (i: CarrierInvite) => {
    if (!client || busy) return;
    setBusy(true);
    setError(null);
    const r = await client.withdrawCarrierInvite(i.inviteId);
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    await load();
  };

  const items = list?.items ?? [];
  // Nothing to do here and nothing to read: a viewer of a business that invited nobody.
  if (!list || (!act && !items.length)) return error ? <p class="cerr"><Abbreviated text={error} /></p> : null;
  return (
    <section class="cons__panel" id="invite">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('business.invite.title')}</span>
      </div>
      <p class="cons__lede">{t('business.invite.lede')}</p>
      {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
      {!act ? null : list.mayInvite ? (
        <form onSubmit={(e) => void invite(e)}>
          <label class="cfield">
            <span class="cfield__label">{t('business.invite.name')}</span>
            <input class="cinput" maxLength={120} autocomplete="off" value={name} placeholder={t('business.invite.namePh')} onInput={(e) => setName(e.currentTarget.value)} />
            <span class="chint">{t('business.invite.nameHint')}</span>
          </label>
          <div class="twr-panelend">
            <button type="submit" class="cbtn cbtn--primary" disabled={busy || !name.trim()}>
              <Icon name="send" size={18} />
              {t('business.invite.cta')}
            </button>
          </div>
        </form>
      ) : (
        <>
          <p class="cnote">{t('business.invite.notYet')}</p>
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost" onClick={onPapers}>
              {t('business.invite.toPapers')}
            </button>
          </div>
        </>
      )}
      {items.length ? (
        <Listing rows={items} words={(i) => [i.carrierName, i.fleetName, t(TAG[i.state].word)]}>
          {(shown) => (
            <div class="crows crows--full">
              {shown.map((i) => {
                const says = TAG[i.state];
                const carrier = i.fleetName ?? i.carrierName;
                return (
                  <div class="crow" key={i.inviteId} data-invite={i.state}>
                    <span class="crow__body">
                      <span class="crow__top">
                        <span class="crow__name">{carrier}</span>
                        <span class={ctag(says.tone)}>{t(says.word)}</span>
                      </span>
                      <span class="crow__sub">{t(says.next, { name: carrier, date: formatDate(i.expiresAt) })}</span>
                      <span class="crow__sub">{t('business.invite.by', { who: i.createdBy, date: formatDate(i.createdAt) })}</span>
                      {act && (i.state === 'sent' || i.state === 'ended') ? (
                        <span class="twr-panelend">
                          {i.state === 'sent' ? (
                            <button type="button" class="cbtn cbtn--sm" disabled={busy} onClick={() => setSharing(i)}>
                              {t('business.invite.again')}
                            </button>
                          ) : null}
                          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void takeBack(i)}>
                            {t(i.state === 'sent' ? 'business.invite.takeBack' : 'business.invite.clear')}
                          </button>
                        </span>
                      ) : null}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Listing>
      ) : null}
      {sharing ? (
        <InvitationSheet
          open
          onClose={() => setSharing(null)}
          title={t('business.invite.sheetTitle', { name: sharing.carrierName })}
          lede={t('business.invite.sheetLede', { name: sharing.carrierName })}
          text={t('business.invite.text', { business: business.name, name: sharing.carrierName })}
          code={sharing.code}
          until={sharing.expiresAt}
          country={business.country}
        />
      ) : null}
    </section>
  );
}
