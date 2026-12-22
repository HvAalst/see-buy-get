import { Icon, Listing } from '../../../shared/ui';
import { formatDate, useT, readerLocale } from '../../../shared/i18n';
import { REASON_KEY, disputeLine, reportedText, reportsAgainst, reportsInOrder, shortHash, shortId } from '../reports';
import type { TowerActions, TowerState } from '../useTowerApp';

/**
 * CV1 — messages somebody reported in a conversation about a load.
 *
 * The console never reads a conversation. A party chose to show this one message, and that choice is the only
 * reason it is on this screen. So the table shows the message and who it came from — and, beside it, how many
 * DIFFERENT people have reported that party, because one angry shopkeeper is a bad day and five is a pattern.
 */
export function ReportsScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.reports ? reportsInOrder(state.reports) : null;

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.reports.title')}</h1>
        <p class="cons__lede">{t('tower.reports.lede')}</p>
      </header>

      <p class="cons__caveat">
        <Icon name="info" size={16} />
        <span>
          <b>{t('tower.reports.caveatT')}</b> {t('tower.reports.caveat')}
        </span>
      </p>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{rows === null ? t('tower.queues.loading') : t('tower.reports.count', { n: rows.length })}</span>
          <span class="twr-panelend">
            {state.readAt ? <span class="ctbl__sub">{t('tower.hazards.updatedAt', { time: new Date(state.readAt).toLocaleTimeString(readerLocale()) })}</span> : null}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void actions.refresh()} disabled={state.loading}>
              <Icon name="refresh" size={16} />
              {t('tower.hazards.refresh')}
            </button>
          </span>
        </div>

        {state.queueError ? (
          <p class="cerr" style="margin:12px 0">
            {state.queueError}
          </p>
        ) : null}

        {rows === null ? (
          <p class="cons__empty">{t('tower.queues.loading')}</p>
        ) : rows.length === 0 ? (
          <div class="cons__empty">
            <p class="cons__emptyt">{t('tower.reports.emptyTitle')}</p>
            <p>{t('tower.reports.emptyBody')}</p>
          </div>
        ) : (
          <Listing rows={rows} words={(r) => [r.reason, t(REASON_KEY[r.reason]), reportedText(r), r.conversationId, shortId(r.reportedDid), r.reportedDid, r.reportId]}>
            {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.reports.col.reason')}</th>
                <th>{t('tower.reports.col.message')}</th>
                <th>{t('tower.reports.col.from')}</th>
                <th class="ctbl__num">{t('tower.reports.col.reporters')}</th>
                <th>{t('tower.reports.col.when')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const against = reportsAgainst(state.reports ?? [], r.reportedDid);
                return (
                  <tr key={r.reportId}>
                    <td>
                      <span class={`ctag ${r.reason === 'scam' ? 'ctag--warn' : ''}`}>{t(REASON_KEY[r.reason])}</span>
                    </td>
                    <td><span class="ctbl__lbl">{t('tower.reports.col.message')}</span>
                      <div class="ctbl__strong" style="white-space:pre-wrap; overflow-wrap:anywhere">
                        {reportedText(r)}
                      </div>
                      <div class="ctbl__mono">
                        {r.conversationId} · #{r.seq}
                      </div>
                    </td>
                    <td class="ctbl__mono"><span class="ctbl__lbl">{t('tower.reports.col.from')}</span>{shortId(r.reportedDid)}</td>
                    {/* The number that separates a bad day from a pattern. */}
                    <td class="ctbl__num"><span class="ctbl__lbl">{t('tower.reports.col.reporters')}</span>{against}</td>
                    <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.reports.col.when')}</span>{formatDate(r.at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
            )}
          </Listing>
        )}
      </section>

      {/* CV3 — reports of chosen messages. A party decided what is shown; the copy is fixed and fingerprinted. */}
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">
            {state.disputeReports === null ? t('tower.queues.loading') : t('tower.reports.disputeCount', { n: state.disputeReports.length })}
          </span>
        </div>
        <p class="cons__lede" style="margin:12px 0">
          {t('tower.reports.disputeLede')}
        </p>
        {state.disputeReports === null ? null : state.disputeReports.length === 0 ? (
          <p class="cons__empty">{t('tower.reports.disputeEmpty')}</p>
        ) : (
          <Listing rows={state.disputeReports} words={(d) => [d.freightCode, d.reportId, d.conversationId, d.posterDid, d.askerDid, d.sharedBy, d.note]}>
            {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.reports.col.load')}</th>
                <th>{t('tower.reports.col.sharedBy')}</th>
                <th>{t('tower.reports.col.messages')}</th>
                <th>{t('tower.reports.col.fingerprint')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((d) => (
                <tr key={d.reportId}>
                  <td>
                    <div class="ctbl__strong">{d.freightCode}</div>
                    <div class="ctbl__sub">{formatDate(d.createdAt)}</div>
                    <div class="ctbl__mono">
                      {shortId(d.posterDid)} ↔ {shortId(d.askerDid)}
                    </div>
                  </td>
                  <td><span class="ctbl__lbl">{t('tower.reports.col.sharedBy')}</span>
                    <span class="ctag">{t(d.sharedBy === 'poster' ? 'tower.reports.sharedBy.poster' : 'tower.reports.sharedBy.asker')}</span>
                    {d.note ? <div class="ctbl__sub">“{d.note}”</div> : null}
                  </td>
                  <td><span class="ctbl__lbl">{t('tower.reports.col.messages')}</span>
                    {d.messages.map((m) => (
                      <div key={m.seq} class="ctbl__sub" style="overflow-wrap:anywhere">
                        <b>{t(m.from === 'poster' ? 'tower.reports.fromPoster' : 'tower.reports.fromAsker')}</b> · {formatDate(m.at)} — {disputeLine(m)}
                        {/* CV4 — the recording itself, fetched only when pressed. */}
                        {m.voiceId ? (
                          <button
                            type="button"
                            class="cbtn cbtn--ghost cbtn--sm"
                            style="margin-inline-start:6px"
                            onClick={async () => {
                              const blob = await actions.disputeVoice(d.reportId, m.voiceId!);
                              if (blob) void new Audio(URL.createObjectURL(blob)).play();
                            }}
                          >
                            {t('tower.reports.play')}
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </td>
                  <td class="ctbl__mono" title={d.fingerprint}><span class="ctbl__lbl">{t('tower.reports.col.fingerprint')}</span>
                    {shortHash(d.fingerprint)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
            )}
          </Listing>
        )}
      </section>
    </>
  );
}
