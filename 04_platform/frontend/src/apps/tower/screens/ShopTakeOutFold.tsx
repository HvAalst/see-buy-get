import { useEffect, useState } from 'preact/hooks';
import { refusalSentence } from '../../../shared/ui';
import { readerLocale, useT, type MessageKey } from '../../../shared/i18n';
import { ConsoleFold } from '../ConsoleFold';
import { amount } from '../queues';
import type { TowerActions } from '../useTowerApp';

/** The setting as the server says it (backend shop-take-out.types.ts, ShopTakeOutSettingView). */
export interface ShopTakeOutSetting {
  entityId: string;
  country: string;
  on: boolean;
  way: string;
  canSwitchOn: boolean;
  onSince?: string;
  waitingSince?: string;
  waitingBy?: string;
  waitingByStaff?: boolean;
  waitingMine?: boolean;
  history: Array<{ at: string; act: ShopTakeOutAct; by?: string; byStaff?: boolean; least?: number; most?: number }>;
  /** 2026-12-16 (G-4) — the least and the most per take-out now, and the way's own bounds they are set within. */
  currency?: string;
  least?: number;
  most?: number;
  wayLeast?: number;
  wayMost?: number;
  /** A change of them waiting for a second person. */
  limitsWaitingLeast?: number;
  limitsWaitingMost?: number;
  limitsWaitingSince?: string;
  limitsWaitingBy?: string;
  limitsWaitingByStaff?: boolean;
  limitsWaitingMine?: boolean;
}

export type ShopTakeOutAct = 'proposed' | 'approved' | 'declined' | 'off' | 'limits_proposed' | 'limits_approved' | 'limits_declined';

const ACT_WORD: Record<ShopTakeOutAct, MessageKey> = {
  proposed: 'tower.shopTakeOut.act.proposed',
  approved: 'tower.shopTakeOut.act.approved',
  declined: 'tower.shopTakeOut.act.declined',
  off: 'tower.shopTakeOut.act.off',
  limits_proposed: 'tower.shopTakeOut.act.limitsProposed',
  limits_approved: 'tower.shopTakeOut.act.limitsApproved',
  limits_declined: 'tower.shopTakeOut.act.limitsDeclined',
};

/**
 * 2026-12-16 (G-4) — what is wrong with the least and the most typed, before anything is asked: whole numbers, within the way's own
 * bounds, the least no more than the most, and something changed. Null when they may be proposed. The server asks all of it again.
 */
export function limitsProblem(least: number, most: number, s: ShopTakeOutSetting): MessageKey | null {
  if (!Number.isInteger(least) || !Number.isInteger(most)) return 'tower.shopTakeOut.limits.whole';
  if ((s.wayLeast !== undefined && least < s.wayLeast) || (s.wayMost !== undefined && most > s.wayMost)) return 'tower.shopTakeOut.limits.outside';
  if (least > most) return 'tower.shopTakeOut.limits.leastAboveMost';
  if (least === s.least && most === s.most) return 'tower.shopTakeOut.limits.same';
  return null;
}

/** The headline of the fold: on since when, waiting for a second administrator, off — or not possible in this country. */
export function shopTakeOutState(s: ShopTakeOutSetting, t: (key: MessageKey, vars?: Record<string, unknown>) => string, when: (iso: string) => string): string {
  if (!s.canSwitchOn) return t('tower.shopTakeOut.stateNoWay');
  if (s.on) return t('tower.shopTakeOut.stateOn', { date: s.onSince ? when(s.onSince) : '' });
  if (s.waitingSince) return t('tower.shopTakeOut.stateWaiting');
  return t('tower.shopTakeOut.stateOff');
}

/**
 * 2026-12-15 (E2) — WHETHER THIS COMPANY'S SHOPS MAY TAKE OUT WHAT THEY EARNED, beside its other money settings.
 *
 * Off until switched on. Switching on is maker-checker, as every widening of what leaves the company's account: one
 * administrator proposes, a different one approves (the one who proposed is shown that, and has no approve button). Switching
 * off takes one, at once — narrowing a risk never waits for a second person — and stops new asks only: one already asked is
 * still paid, or refused on the Money screen. Where the country has no way to pay a shop's own number it cannot be switched on,
 * and the fold says why.
 */
export function ShopTakeOutFold({ entityId, editable, actions }: { entityId: string; editable: boolean; actions: TowerActions }) {
  const t = useT();
  const [setting, setSetting] = useState<ShopTakeOutSetting | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [least, setLeast] = useState('');
  const [most, setMost] = useState('');
  const when = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });

  useEffect(() => {
    let gone = false;
    setSetting(null);
    setFailed(false);
    setRefusal(null);
    void (async () => {
      const r = await actions.client()?.api.shopTakeOut(entityId);
      if (gone) return;
      if (!r || r.error) setFailed(true);
      else setSetting((r.data as ShopTakeOutSetting) ?? null);
    })();
    return () => {
      gone = true;
    };
  }, [entityId]);

  const act = async (ask: () => Promise<{ data?: unknown; error?: unknown } | undefined> | undefined) => {
    setBusy(true);
    setRefusal(null);
    const r = await ask();
    setBusy(false);
    if (!r) return;
    if (r.error) return setRefusal(refusalSentence(r.error as never));
    setSetting((r.data as ShopTakeOutSetting) ?? setting);
  };
  // The two boxes start at the figures in force, each time they change.
  useEffect(() => {
    setLeast(setting?.least !== undefined ? String(setting.least) : '');
    setMost(setting?.most !== undefined ? String(setting.most) : '');
  }, [setting?.least, setting?.most]);
  const api = () => actions.client()?.api;
  const who = (by: string | undefined, byStaff: boolean | undefined) => by ?? (byStaff ? t('tower.shopTakeOut.staff') : '—');

  if (failed) {
    return (
      <ConsoleFold title={t('tower.shopTakeOut.title')} hint={t('tower.shopTakeOut.failed')}>
        <p class="cerr" role="alert">{t('tower.shopTakeOut.failed')}</p>
      </ConsoleFold>
    );
  }
  if (!setting) return null;
  const waiting = Boolean(setting.waitingSince);
  const limitsWaiting = Boolean(setting.limitsWaitingSince);
  const money = (n: number | undefined) => (n === undefined ? '—' : amount(n, setting.currency));
  const typedProblem = limitsProblem(Number(least), Number(most), setting);

  return (
    <ConsoleFold title={t('tower.shopTakeOut.title')} hint={shopTakeOutState(setting, t as never, when)}>
      <div class="twr-knobs">
        <p class="chint">{t('tower.shopTakeOut.hint')}</p>
        {!setting.canSwitchOn ? <p class="chint">{t('tower.shopTakeOut.noWay')}</p> : null}
        {waiting ? (
          <p class="chint">
            {t('tower.shopTakeOut.waitingBy', { who: who(setting.waitingBy, setting.waitingByStaff), date: when(setting.waitingSince!) })}
            {setting.waitingMine ? ` ${t('tower.shopTakeOut.waitingMine')}` : ''}
          </p>
        ) : null}
        {refusal ? <p class="cerr" role="alert">{refusal}</p> : null}
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          {setting.canSwitchOn && !setting.on && !waiting ? (
            <button type="button" class="cbtn cbtn--primary" disabled={!editable || busy} onClick={() => void act(() => api()?.setShopTakeOut(entityId, true))}>
              {t('tower.shopTakeOut.propose')}
            </button>
          ) : null}
          {waiting && !setting.waitingMine ? (
            <button type="button" class="cbtn cbtn--primary" disabled={!editable || busy || !setting.canSwitchOn} onClick={() => void act(() => api()?.approveShopTakeOut(entityId))}>
              {t('tower.shopTakeOut.approve')}
            </button>
          ) : null}
          {waiting ? (
            <button type="button" class="cbtn cbtn--ghost" disabled={!editable || busy} onClick={() => void act(() => api()?.setShopTakeOut(entityId, false))}>
              {t(setting.waitingMine ? 'tower.shopTakeOut.withdraw' : 'tower.shopTakeOut.decline')}
            </button>
          ) : null}
          {setting.on ? (
            <button type="button" class="cbtn cbtn--danger" disabled={!editable || busy} onClick={() => void act(() => api()?.setShopTakeOut(entityId, false))}>
              {t('tower.shopTakeOut.switchOff')}
            </button>
          ) : null}
        </div>
        {/* 2026-12-16 (G-4) — the least and the most per take-out: changed by the same two people as switching it on. */}
        {setting.canSwitchOn && setting.least !== undefined && setting.most !== undefined ? (
          <section>
            <p class="twr-clear__t">{t('tower.shopTakeOut.limits.title')}</p>
            <p class="chint">
              {t('tower.shopTakeOut.limits.now', { least: money(setting.least), most: money(setting.most) })} {t('tower.shopTakeOut.limits.way', { least: money(setting.wayLeast), most: money(setting.wayMost) })}
            </p>
            {limitsWaiting ? (
              <>
                <p class="chint">
                  {t('tower.shopTakeOut.limits.waitingBy', { least: money(setting.limitsWaitingLeast), most: money(setting.limitsWaitingMost), who: who(setting.limitsWaitingBy, setting.limitsWaitingByStaff), date: when(setting.limitsWaitingSince!) })}
                  {setting.limitsWaitingMine ? ` ${t('tower.shopTakeOut.waitingMine')}` : ''}
                </p>
                <div style="display:flex;flex-wrap:wrap;gap:8px">
                  {!setting.limitsWaitingMine ? (
                    <button type="button" class="cbtn cbtn--primary" disabled={!editable || busy} onClick={() => void act(() => api()?.approveShopTakeOutLimits(entityId))}>
                      {t('tower.shopTakeOut.limits.approve')}
                    </button>
                  ) : null}
                  <button type="button" class="cbtn cbtn--ghost" disabled={!editable || busy} onClick={() => void act(() => api()?.declineShopTakeOutLimits(entityId))}>
                    {t(setting.limitsWaitingMine ? 'tower.shopTakeOut.withdraw' : 'tower.shopTakeOut.decline')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div style="display:flex;flex-wrap:wrap;gap:12px">
                  <label class="cfield" style="max-width:18ch">
                    <span class="cfield__label">{t('tower.shopTakeOut.limits.least')}</span>
                    <input id="take-out-least" class="cinput" inputMode="numeric" value={least} disabled={!editable || busy} onInput={(e) => setLeast((e.target as HTMLInputElement).value)} />
                  </label>
                  <label class="cfield" style="max-width:18ch">
                    <span class="cfield__label">{t('tower.shopTakeOut.limits.most')}</span>
                    <input id="take-out-most" class="cinput" inputMode="numeric" value={most} disabled={!editable || busy} onInput={(e) => setMost((e.target as HTMLInputElement).value)} />
                  </label>
                </div>
                {typedProblem && typedProblem !== 'tower.shopTakeOut.limits.same' ? <p class="cerr">{t(typedProblem, { least: money(setting.wayLeast), most: money(setting.wayMost) })}</p> : null}
                <button type="button" class="cbtn cbtn--primary" disabled={!editable || busy || Boolean(typedProblem)} onClick={() => void act(() => api()?.proposeShopTakeOutLimits(entityId, Number(least), Number(most)))}>
                  {t('tower.shopTakeOut.limits.propose')}
                </button>
              </>
            )}
          </section>
        ) : null}
        {setting.history.length ? (
          <section>
            <p class="twr-clear__t">{t('tower.shopTakeOut.history')}</p>
            <ul class="chint">
              {setting.history.map((h, i) => (
                <li key={`${h.at}-${i}`}>
                  {t('tower.shopTakeOut.historyLine', { date: when(h.at), act: t(ACT_WORD[h.act] ?? 'tower.shopTakeOut.act.declined', { least: money(h.least), most: money(h.most) }), who: who(h.by, h.byStaff) })}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </ConsoleFold>
  );
}
