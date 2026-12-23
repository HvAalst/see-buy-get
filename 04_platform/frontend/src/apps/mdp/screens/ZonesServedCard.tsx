import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createMdpApi, type SbgClient } from '../../../lib/sbg';
import { useT, type MessageKey, readerLocale } from '../../../shared/i18n';
import { Button, Card, Listing, Note, refusalSentence } from '../../../shared/ui';
import type { HubZoneLine, HubZonesView } from '../types';
import { ZonesGuideSheet } from './SettingsGuides';

/**
 * 2026-11-09 — THE ZONES A HUB SERVES (a net of hubs; the owner: "Own zone + hub adds"). The zone it stands in is always
 * its own; it adds zones near it and stops serving them; a zone SeeBuyGet's staff took away it cannot add back. Shops in a
 * zone send their parcels to the nearest of its hubs that has room. Its owner decides; its floor people read it. Nothing
 * where its country keeps no zones yet.
 */
export function ZonesServedCard({ sbg, mdpId, staff }: { sbg: SbgClient | null; mdpId?: string; staff: boolean }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<HubZonesView | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [learning, setLearning] = useState(false);
  // The zones near it, where the last step of "Learn more" brings the reader: to their first "Serve it", in one tap.
  const near = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!api || !mdpId) return;
    let live = true;
    void api.zonesServed(mdpId).then((r) => {
      if (live && r.data) setView(r.data as unknown as HubZonesView);
    });
    return () => {
      live = false;
    };
  }, [api, mdpId]);

  if (!view || view.mapVersion == null || !mdpId || !api) return null;

  const change = async (zone: HubZoneLine, serve: boolean) => {
    setBusy(zone.code);
    setSaid(null);
    const r = await api.serveZone(mdpId, zone.code, serve);
    setBusy(null);
    if (r.error) return setProblem(refusalSentence(r.error));
    setProblem(null);
    setView(r.data as unknown as HubZonesView);
    setSaid(t(serve ? 'mdp.zones.added' : 'mdp.zones.stopped', { zone: zone.name }));
  };
  const others = view.serves.filter((z) => z.code !== view.standsIn?.code);
  const km = (z: HubZoneLine) => (z.km != null ? t('mdp.zones.km', { km: z.km.toLocaleString(readerLocale()) }) : '');

  const toNear = () => {
    setLearning(false);
    setTimeout(() => {
      near.current?.scrollIntoView?.({ block: 'center' });
      near.current?.querySelector<HTMLButtonElement>('button')?.focus();
    }, 0);
  };

  return (
    <>
      <Card title={t('mdp.zones.title')}>
        {said ? <Note tone="ok" icon="check" title={said} /> : null}
        {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
        {view.standsIn ? <p class="t-body">{t(view.standsIn.how ? 'mdp.zones.standsIn' : 'mdp.zones.standsTaken', { zone: view.standsIn.name })}</p> : null}
        {others.length ? (
          <Listing rows={others} words={(z) => [z.name, z.code]}>
            {(shown) => (
              <ul class="hubzones">
                {shown.map((z) => (
                  <li key={z.code}>
                    <span>
                      <b>{z.name}</b> <span class="hint">{[km(z), z.how ? t(`mdp.zones.how.${z.how}` as MessageKey) : ''].filter(Boolean).join(' · ')}</span>
                    </span>
                    {!staff ? (
                      <Button variant="link" icon="close" full={false} busy={busy === z.code} onClick={() => void change(z, false)}>
                        {t('mdp.zones.stop')}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Listing>
        ) : null}
        {view.taken.length ? <p class="hint">{t('mdp.zones.taken', { zones: view.taken.map((z) => z.name).join(', ') })}</p> : null}
        {staff ? (
          <p class="hint">{t('mdp.zones.ownerDecides')}</p>
        ) : view.nearby.length ? (
          <div ref={near}>
            <p class="t-body">
              <b>{t('mdp.zones.nearTitle')}</b>
            </p>
            <Listing rows={view.nearby} words={(z) => [z.name, z.code]}>
              {(shown) => (
                <ul class="hubzones">
                  {shown.map((z) => (
                    <li key={z.code}>
                      <span>
                        {z.name} <span class="hint">{km(z)}</span>
                      </span>
                      <Button variant="link" icon="check" full={false} busy={busy === z.code} onClick={() => void change(z, true)}>
                        {t('mdp.zones.serve')}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Listing>
          </div>
        ) : null}
        {/* 2026-12-10 — the owner: in place of the explaining text, "learn more"; its last step brings the reader to the zones near. */}
        <div class="btnrow">
          <Button variant="link" icon="help" full={false} chevron={false} onClick={() => setLearning(true)}>
            {t('mdp.zonesGuide.learnMore')}
          </Button>
        </div>
      </Card>
      {learning ? (
        <ZonesGuideSheet
          canServe={!staff && view.nearby.length > 0}
          note={t(staff ? 'mdp.zones.ownerDecides' : 'mdp.zonesGuide.noneNear')}
          onClose={() => setLearning(false)}
          onServeNow={toNear}
        />
      ) : null}
    </>
  );
}
