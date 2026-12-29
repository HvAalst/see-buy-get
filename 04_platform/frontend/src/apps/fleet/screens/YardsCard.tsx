import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Card, ErrorNote, Icon, Listing, Note, Pill, Sheet } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import type { SbgClient } from '../../../lib/sbg';
import { OpenInMaps } from '../../../shared/ui/OpenInMaps';
import { listedBy, yardCall, yardsApi, type Yard, type YardArrival, type YardArrivalBody, type YardsApi } from '../yards';
import { YardVisitPlan } from './YardVisitPlan';

/**
 * YARDS WITH EMPTY CONTAINERS, in the Fleet app (2026-12-02 — the owner: "fix the weaknesses as recommended").
 *
 * The list a haulier needs before driving for an empty box: which yards say they hold any, when they said so, and a
 * button that rings them — never a printed number. And the other half of "both can correct it": a fleet that drove
 * there and found nothing, or a locked gate, says so here, under its own name, beside the yard's words. The yard is
 * told and has the last word.
 */
export function YardsCard({ sbg, api: given }: { sbg: SbgClient | null; api?: YardsApi }) {
  const t = useT();
  const api = useMemo(() => given ?? (sbg ? yardsApi(sbg) : null), [given, sbg]);
  const [yards, setYards] = useState<Yard[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  /** What this fleet announced, at any yard: read with the list, and again after each announcement. */
  const [mine, setMine] = useState<YardArrival[]>([]);
  const readMine = async () => {
    const r = await api?.mine?.();
    if (r && !r.error) setMine(r.data ?? []);
  };

  useEffect(() => {
    if (!api) return;
    let live = true;
    void api.list().then((r) => {
      if (!live) return;
      if (r.error) setError(r.error);
      else setYards(r.data ?? []);
    });
    void readMine();
    return () => {
      live = false;
    };
  }, [api]);

  const open = yards?.find((y) => y.entityId === openId) ?? null;

  return (
    <Card title={t('fleet.yards.title')}>
      <p class="hint">{t('fleet.yards.lede')}</p>
      {error ? <ErrorNote error={error as never} /> : null}
      {yards && yards.length === 0 ? <p class="hint">{t('fleet.yards.none')}</p> : null}
      {yards && yards.length > 0 ? (
        <Listing rows={yards} words={(y) => [y.placeLabel, y.country, y.note, ...(y.stock ?? []).flatMap((s) => [s.typeCode, s.typeLabel, s.line]), ...(y.profile?.lines ?? []), ...(y.profile?.services ?? []).map((s) => t(`fleet.yards.svc.${s}` as MessageKey))]} searchFrom={1} placeholder={t('fleet.yards.search')}>
          {(shown) => (
            <ul class="rows" data-yards>
              {shown.map((y) => (
                <li key={y.entityId}>
                  <button type="button" class="row" data-yard={y.entityId} onClick={() => setOpenId(y.entityId)}>
                    <span class="row__body">
                      <span class="row__t">
                        {y.placeLabel} · {y.country}
                      </span>
                      <span class="row__s">{t('fleet.yards.counts', { said: y.saidCount, inbound: y.inboundCount })}</span>
                    </span>
                    <span class="row__end">
                      {y.status === 'questioned' ? <Pill tone="warn">{t('fleet.yards.questioned')}</Pill> : null}
                      <Icon name="chevronRight" size={22} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Listing>
      ) : null}
      {open && api ? (
        <YardSheet
          yard={open}
          onClose={() => setOpenId(null)}
          onVisit={async (found, note) => {
            const r = await api.visit(open.entityId, { found, ...(note ? { note } : {}) });
            if (r.error) return r.error;
            // The yard's row as the server now has it: the account shows in the sheet it was given from.
            const now = r.data;
            if (now) setYards((list) => (list ?? []).map((y) => (y.entityId === now.entityId ? { ...y, ...now } : y)));
            return null;
          }}
          mine={mine.filter((a) => a.yardId === open.entityId)}
          onAnnounce={async (body) => {
            const r = await api.announce(open.entityId, body);
            if (r.error) return r.error;
            await readMine();
            return null;
          }}
          onCancel={async (id) => {
            const r = await api.cancel(id);
            if (r.error) return r.error;
            await readMine();
            return null;
          }}
        />
      ) : null}
    </Card>
  );
}

function YardSheet({
  yard,
  onClose,
  onVisit,
  mine,
  onAnnounce,
  onCancel,
}: {
  yard: Yard;
  onClose: () => void;
  onVisit: (found: 'nothing' | 'closed' | 'empties', note: string) => Promise<unknown>;
  mine: YardArrival[];
  onAnnounce: (body: YardArrivalBody) => Promise<unknown>;
  onCancel: (id: string) => Promise<unknown>;
}) {
  const t = useT();
  const [found, setFound] = useState<'nothing' | 'closed' | 'empties' | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);
  const call = yardCall(yard);
  const visits = yard.visits ?? [];

  return (
    <Sheet open onClose={onClose} title={yard.placeLabel}>
      <p>{t('fleet.yards.counts', { said: yard.saidCount, inbound: yard.inboundCount })}</p>
      <p class="hint">{t('fleet.yards.saidBy', { by: listedBy(yard, t), d: yard.saidAt.slice(0, 10) })}</p>
      {(yard.stock ?? []).length ? (
        <ul class="rows" data-yard-stock>
          {(yard.stock ?? []).map((s) => (
            <li key={`${s.typeCode ?? ''}|${s.line ?? ''}`} class="row row--static">
              <span class="row__body">
                <span class="row__t">{s.typeCode ? `${s.typeCode}${s.typeLabel ? ` · ${s.typeLabel}` : ''}` : t('fleet.yards.typeUnsaid')}</span>
                <span class="row__s">
                  {(['sound', 'damaged', 'repair', 'unstated'] as const)
                    .filter((k) => s[k] > 0)
                    .map((k) => t(`fleet.yards.stock.${k}` as MessageKey, { n: s[k] }))
                    .join(' · ')}
                  {s.line ? ` · ${s.line}` : ''}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {yard.profile ? (
        <ul class="rows" data-yard-offers>
          {(
            [
              ['lines', yard.profile.lines.join(', ')],
              ['services', yard.profile.services.map((s) => t(`fleet.yards.svc.${s}` as MessageKey)).join(', ')],
              ['lifting', yard.profile.lifting.map((s) => t(`fleet.yards.lift.${s}` as MessageKey)).join(', ')],
              ['trade', yard.profile.trade.map((s) => t(`fleet.yards.trade.${s}` as MessageKey)).join(', ')],
            ] as const
          )
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <li key={k} class="row row--static">
                <span class="row__body">
                  <span class="row__t">{t(`fleet.yards.o.${k}` as MessageKey)}</span>
                  <span class="row__s">{v}</span>
                </span>
              </li>
            ))}
        </ul>
      ) : null}
      {yard.contact?.hours ? <p class="hint">{yard.contact.hours}</p> : null}
      {/* A button that rings them, never a printed number. */}
      {call ? (
        <a class="btn btn--outline" href={call} data-yard-call>
          {t('fleet.yards.call')}
        </a>
      ) : (
        <p class="hint">{t('fleet.yards.noContact')}</p>
      )}
      {/* 2026-12-29 — the way to its gate, only where the yard itself put the pin: a town's middle is no gate. */}
      {yard.locationFrom === 'pin' ? <OpenInMaps point={yard.location} label={t('common.shop.navigate')} /> : null}

      {/* 2026-12-02 — before the truck leaves: announce the visit, and read the yard's answer. */}
      <YardVisitPlan yard={yard} mine={mine} onAnnounce={onAnnounce} onCancel={onCancel} />

      <p class="field__label">{t('fleet.yards.visits')}</p>
      {(yard.answered90 ?? 0) > 0 ? (
        <p class="hint" data-yard-answered>
          {t('fleet.yards.answered90', { n: yard.answered90 ?? 0 })}
        </p>
      ) : null}
      {visits.length === 0 ? (
        <p class="hint">{t('fleet.yards.visitNone')}</p>
      ) : (
        <ul class="rows" data-yard-visits>
          {visits.map((v) => (
            <li key={v.byId} class="row row--static">
              <span class="row__body">
                <span class="row__t">{t(`fleet.yards.visit.${v.found}` as MessageKey, { by: v.byName, d: v.at.slice(0, 10) })}</span>
                {v.note ? <span class="row__s">{v.note}</span> : null}
                {v.answeredAt ? <span class="row__s">{t('fleet.yards.visitAnswered', { d: v.answeredAt.slice(0, 10) })}</span> : null}
                {v.old ? <span class="row__s">{t('fleet.yards.visitOld')}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      )}

      <p class="field__label" id="yard-was-there">
        {t('fleet.yards.wasThere')}
      </p>
      <div class="chips" role="group" aria-labelledby="yard-was-there">
        {(['nothing', 'closed', 'empties'] as const).map((x) => (
          <button key={x} type="button" class={`chip chip--tap${found === x ? ' chip--on' : ''}`} aria-pressed={found === x} data-found={x} onClick={() => setFound(x)}>
            {t(`fleet.yards.found.${x}` as MessageKey)}
          </button>
        ))}
      </div>
      <label class="field">
        <span class="field__label">{t('fleet.yards.note')}</span>
        <input class="input" data-visit-note maxLength={300} value={note} onInput={(e) => setNote((e.target as HTMLInputElement).value)} />
      </label>
      <p class="hint">{t('fleet.yards.wasThereHint')}</p>
      {/* The server says why in the reader’s own language: shown, not replaced by a general sentence. */}
      {failed ? <ErrorNote error={failed as never} showDetail /> : null}
      {saved ? <Note tone="ok" icon="check" title={t('fleet.yards.saved')} /> : null}
      <Button
        chevron={false}
        busy={busy}
        disabled={!found}
        onClick={async () => {
          if (!found) return;
          setBusy(true);
          setFailed(null);
          setSaved(false);
          const why = await onVisit(found, note.trim());
          setBusy(false);
          if (why) return setFailed(why);
          setSaved(true);
          setFound(null);
          setNote('');
        }}
      >
        {t('fleet.yards.save')}
      </Button>
      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}
