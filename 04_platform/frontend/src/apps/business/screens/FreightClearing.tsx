import { Fragment } from 'preact';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { readerLocale, useT, type MessageKey } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { pageGot, PaperSheet, usePaper } from '../../../shared/ui';
import { countryNameIn } from '../../../shared/documents/documents';
import { ConsoleDetail } from '../../tower/ConsoleDetail';
import { ParticipantPicker } from '../../tower/screens/ParticipantPicker';
import { agentRow, type DirectoryChoice } from '../../tower/directoryChoice';
import { FiataDirectoryHint } from '../../tower/screens/FblPanel';
import type { BusinessClient, BusinessView } from '../api';
import type { Authorise, FreightClearingView } from '../clearing';
import { AuthoriseStep } from './MandateParts';
import { FileClearingJob } from './ClearingJobParts';
import { ManifestPanel } from './LoadPapers';
import { FreightSides } from './FreightSides';

/*
 * 2026-12-12 — WHO CLEARS A ROAD LOAD ACROSS A BORDER (the clearing-agent plan, part 7; D7). The shipper appoints an agent for
 * each side of the border — the side it leaves and the side it enters — chosen from the agents' directory and authorised in
 * the same act, as on an export. The agent opens the load from its Clearing desk or its notice: it gives its side's numbers on
 * the Moyale manifest, and the import side's agent records the release by customs, which the shipper and the driver hear of.
 * 2026-12-12 — and each side's clearance, fee and payment reports, as on an import (FreightSides.tsx).
 */

export const SIDES = ['export', 'import'] as const;
export type Side = (typeof SIDES)[number];

const day = (iso: string) => new Date(iso).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short', year: 'numeric' });

/** The country a side clears in: the one the load leaves, or the one it enters. */
export function sideCountry(v: Pick<FreightClearingView, 'from' | 'to'>, side: Side): string {
  return (side === 'export' ? v.from : v.to) ?? '';
}

/** The release body as sent: its number trimmed; the place only when given. Undefined while it cannot be sent. */
export function releaseBody(form: { reference: string; place: string }): { reference: string; place?: string } | undefined {
  const reference = form.reference.trim();
  if (!reference) return undefined;
  const place = form.place.trim();
  return { reference, ...(place ? { place } : {}) };
}

/** The release as read: with its place where the agent gave one, without it where not. */
export function releaseLine(release: NonNullable<FreightClearingView['release']>): { key: MessageKey; params: Record<string, string> } {
  const params = { reference: release.reference, date: day(release.at), ...(release.place ? { place: release.place } : {}) };
  return { key: release.place ? 'business.freightAgents.releasedAt' : 'business.freightAgents.released', params };
}

function Released({ release }: { release: NonNullable<FreightClearingView['release']> }) {
  const t = useT();
  const line = releaseLine(release);
  return (
    <p class="chint" role="status">
      {t(line.key, line.params)}
    </p>
  );
}

/** On the shipper's load, under Papers: who clears each side, and the release once recorded. Nothing for a load inside one customs area. */
export function FreightAgentsPanel({ freightId, client, business, act }: { freightId: string; client: BusinessClient | null; business: BusinessView; act: boolean }) {
  const t = useT();
  const [v, setV] = useState<FreightClearingView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState<Side | null>(null);
  const [chosen, setChosen] = useState<{ side: Side; id: string; name: string } | null>(null);
  const [ending, setEnding] = useState<{ side: Side; reason: string } | null>(null);
  const read = useCallback(async () => {
    if (!client) return;
    const r = await client.freightClearing(freightId);
    setV(r.error ? null : (r.data ?? null));
  }, [client, freightId]);
  useEffect(() => void read(), [read]);
  if (!v?.crosses || !client) return null;
  const run = async (write: () => Promise<{ error?: unknown }>) => {
    setBusy(true);
    setError(null);
    const r = await write();
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error as never));
    await read();
  };
  const countryOf = (c: string) => countryNameIn(c, readerLocale() ?? 'en');
  const appointed = (side: Side) => v.agents.find((a) => a.side === side);
  const mayChange = v.mayAppoint && act;

  return (
    <div class="crows crows--full" style="margin-top:12px">
      <div class="crow">
        <span class="crow__body">
          <span class="crow__top">
            <span class="crow__name">{t('business.freightAgents.title')}</span>
          </span>
          <span class="crow__sub">{t('business.freightAgents.lede', { from: countryOf(v.from ?? ''), to: countryOf(v.to ?? '') })}</span>
        </span>
      </div>
      {SIDES.map((side) => {
        const a = appointed(side);
        return (
          <Fragment key={side}>
            <div class="crow">
              <span class="crow__body">
                <span class="crow__top">
                  <span class="crow__name">{t(side === 'export' ? 'business.freightAgents.side.export' : 'business.freightAgents.side.import', { country: countryOf(sideCountry(v, side)) })}</span>
                  {a ? <span class={ctag('ok')}>{a.name}</span> : <span class={ctag('quiet')}>{t('business.freightAgents.none')}</span>}
                  {a?.licenceWaived ? <span class={ctag('warn')}>{t('business.licence.waivedTag')}</span> : null}
                </span>
                {a ? <span class="crow__sub">{t('business.freightAgents.since', { date: day(a.appointedAt) })}</span> : null}
              </span>
              {mayChange ? (
                <span class="crow__tail">
                  {a ? (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setEnding({ side, reason: '' })}>
                      {t('business.freightAgents.end')}
                    </button>
                  ) : (
                    <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => setPicking(side)}>
                      {t('business.freightAgents.choose')}
                    </button>
                  )}
                </span>
              ) : null}
            </div>
            {/* 2026-12-28 — or the agents come to it: this side's clearing put out, and their offers. */}
            {v.mayAppoint && !a ? (
              <FileClearingJob
                clearing={client.clearing}
                fileKind="freight"
                fileId={`${freightId}:${side}`}
                act={act}
                onTaken={(words) => {
                  setSaid(words);
                  void read();
                }}
              />
            ) : null}
          </Fragment>
        );
      })}
      {said ? (
        <p class="chint" role="status">
          {said}
        </p>
      ) : null}
      {ending ? (
        <div class="crow">
          <span class="crow__body">
            <label class="field">
              <span class="field__label">{t('business.freightAgents.endReason')}</span>
              <input class="input" maxLength={200} value={ending.reason} onInput={(e) => setEnding({ ...ending, reason: e.currentTarget.value })} />
            </label>
          </span>
          <span class="crow__tail">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setEnding(null)}>
              {t('business.freightAgents.cancel')}
            </button>
            <button
              type="button"
              class="cbtn cbtn--primary cbtn--sm"
              disabled={busy}
              onClick={() => {
                const e = ending;
                setEnding(null);
                const reason = e.reason.trim();
                void run(() => client.endFreightAgent(freightId, { side: e.side, ...(reason ? { reason } : {}) }));
              }}
            >
              {t('business.freightAgents.end')}
            </button>
          </span>
        </div>
      ) : null}
      {v.release ? <Released release={v.release} /> : null}
      {/* 2026-12-12 (W1, W2) — each side's clearance, fee and payment reports, as on an import. */}
      <FreightSides v={v} client={client} act={act} shipper onChanged={read} />
      {mayChange ? <FiataDirectoryHint /> : null}
      <ParticipantPicker
        open={picking !== null}
        title={t('business.freightAgents.choose')}
        actionLabel={t('business.freightAgents.appoint')}
        onClose={() => setPicking(null)}
        kinds={[
          {
            key: 'agents',
            labelKey: 'business.exports.agent.kind',
            load: async () => {
              const r = await client.api.chooseFromDirectory('clearing_agent');
              const items = ((r.data as { items?: DirectoryChoice[] } | null | undefined)?.items ?? []).filter((x) => x.id !== business.entityId);
              return {
                basis: t('business.exports.agent.basis', { n: items.length }),
                rows: items.map((x) => agentRow(x, t, { seen: 'business.exports.agent.seen', fresh: 'business.exports.agent.new' })),
              };
            },
          },
        ]}
        onPick={(row) => {
          const side = picking;
          setPicking(null);
          if (side) setChosen({ side, id: row.id, name: row.name });
        }}
      />
      {chosen ? (
        <AuthoriseStep
          clearing={client.clearing}
          agent={{ id: chosen.id, name: chosen.name }}
          country={sideCountry(v, chosen.side)}
          inline
          busy={busy}
          onCancel={() => setChosen(null)}
          onSign={(authorise: Authorise | undefined) => {
            const c = chosen;
            setChosen(null);
            void run(() => client.appointFreightAgent(freightId, { side: c.side, agentEntityId: c.id, ...(authorise ? { authorise } : {}) }));
          }}
        />
      ) : null}
      {error ? (
        <p class="cerr">
          <Abbreviated text={error} />
        </p>
      ) : null}
    </div>
  );
}

/** The agent's view of a load it clears, opened from its Clearing desk or a notice: its side's numbers, and the release. */
export function FreightClearingDetail({ freightId, client, act, onClose }: { freightId: string; client: BusinessClient | null; act: boolean; onClose: () => void }) {
  const t = useT();
  const [v, setV] = useState<FreightClearingView | null>(null);
  const [missing, setMissing] = useState(false);
  const [form, setForm] = useState({ reference: '', place: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const paper = usePaper();
  const read = useCallback(async () => {
    if (!client) return;
    const r = await client.freightClearing(freightId);
    if (r.error) {
      setV(null);
      return setMissing(true);
    }
    setMissing(false);
    setV(r.data ?? null);
  }, [client, freightId]);
  useEffect(() => void read(), [read]);
  const body = releaseBody(form);
  const countryOf = (c: string) => countryNameIn(c, readerLocale() ?? 'en');
  const print = (title: string, page: () => Promise<{ data?: string | null; error?: unknown }>) => paper.show(title, async () => pageGot(await page(), t('business.papers.gone')));

  return (
    <ConsoleDetail openKey={freightId} title={v ? `${v.code} · ${v.goods ?? ''}` : t('business.freightAgents.title')} onClose={onClose}>
      {missing ? <p class="cons__empty">{t('business.freightAgents.gone')}</p> : null}
      {v ? (
        <>
          <p class="cons__lede">{t('business.freightAgents.agentLede', { shipper: v.shipperName ?? '', from: countryOf(v.from ?? ''), to: countryOf(v.to ?? '') })}</p>
          <ul class="twr-checklist">
            {v.yourSides.map((s) => (
              <li key={s}>{t(s === 'export' ? 'business.freightAgents.yours.export' : 'business.freightAgents.yours.import', { country: countryOf(sideCountry(v, s)) })}</li>
            ))}
          </ul>
          {v.manifest ? <ManifestPanel client={client} freightId={freightId} act={act} print={print} /> : null}
          {v.release ? <Released release={v.release} /> : null}
          {client ? <FreightSides v={v} client={client} act={act} shipper={!v.yourSides.length} onChanged={read} /> : null}
          {v.mayRelease && act ? (
            <div class="crows" style="margin-top:12px">
              <div class="crow">
                <span class="crow__body">
                  <span class="crow__top">
                    <span class="crow__name">{t('business.freightAgents.releaseTitle')}</span>
                  </span>
                  <span class="crow__sub">{t('business.freightAgents.releaseHint')}</span>
                  <div class="grid2">
                    <div class="field">
                      <label class="field__label" for={`rel-ref-${freightId}`}>
                        {t('business.freightAgents.f.reference')}
                      </label>
                      <input id={`rel-ref-${freightId}`} class="input input--mono" maxLength={60} spellcheck={false} value={form.reference} onInput={(e) => setForm({ ...form, reference: e.currentTarget.value })} />
                    </div>
                    <div class="field">
                      <label class="field__label" for={`rel-place-${freightId}`}>
                        {t('business.freightAgents.f.place')}
                      </label>
                      <input id={`rel-place-${freightId}`} class="input" maxLength={80} value={form.place} onInput={(e) => setForm({ ...form, place: e.currentTarget.value })} />
                    </div>
                  </div>
                </span>
                <span class="crow__tail">
                  <button
                    type="button"
                    class="cbtn cbtn--primary cbtn--sm"
                    disabled={busy || !body || !client}
                    onClick={async () => {
                      if (!body || !client) return;
                      setBusy(true);
                      setError(null);
                      const r = await client.recordBorderRelease(freightId, body);
                      setBusy(false);
                      if (r.error) return setError(refusalSentence(r.error as never));
                      setForm({ reference: '', place: '' });
                      await read();
                    }}
                  >
                    {t('business.freightAgents.record')}
                  </button>
                </span>
              </div>
            </div>
          ) : null}
          {error ? (
            <p class="cerr">
              <Abbreviated text={error} />
            </p>
          ) : null}
        </>
      ) : null}
      <PaperSheet state={paper} look="console" />
    </ConsoleDetail>
  );
}
