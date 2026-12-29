import { Abbreviated } from '../../../shared/ui/Abbr';
import { Listing } from '../../../shared/ui/Listing';
import { useEffect, useState } from 'preact/hooks';
import { useT, type MessageKey } from '../../../shared/i18n';
import { ConsoleDetail } from '../ConsoleDetail';
import { CATEGORY_LABEL, categoryCounts, inCategory, isOurs, lastWrote, partsOf, waited, type MessagePart, type SupportCategory, type SupportMessage, type SupportStatus } from '../messages';
import { countryNameOf } from '../presence';
import type { TowerActions, TowerState } from '../useTowerApp';
import { stamp } from '../stamp';
import { Facts, Queue } from '../Queue';

const when = (iso: string) => stamp(iso);

/**
 * MESSAGES — what people wrote from the help's "Write to us" (the user, 2026-10-22: "a direct message field that is
 * sorted by category by the system for sbg staff"). Sorted by what it is about, what cannot wait first, then whoever
 * has waited longest. Opening one shows what was written, from where, and what was answered; staff answer by email, to
 * the address the person gave, and close it when it is done.
 *
 * 2026-12-29 — and what came by email to the address of a country. A partner that stands in for us there answers it in its own app: here it is
 * read under "With a partner", and it is ours too from the moment an answer is late or the partner passed it on.
 */
export function MessagesScreen({ state, actions, asked, onPartner }: { state: TowerState; actions: TowerActions; /** The one a notice is about: opened, whoever answers it. */ asked?: { reference: string; seq: number } | null; /** To the page of the partner that answers it, for whoever has that page. */ onPartner?: (entityId: string) => void }) {
  const t = useT();
  const inbox = state.support;
  const [category, setCategory] = useState<SupportCategory | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [whose, setWhose] = useState<'us' | 'partner'>('us');
  const status = state.supportStatus;
  const all = inbox?.items ?? [];
  // Whose turn it is, is asked of what waits: what was answered or closed is one list.
  const ours = all.filter(isOurs);
  const theirs = all.filter((m) => !isOurs(m));
  const split = status === 'open' && theirs.length > 0;
  const mine = split ? (whose === 'us' ? ours : theirs) : all;
  const counts = categoryCounts(inbox, mine);
  // A category nobody of these is about any more is no filter: the list is never empty over a chip that is gone.
  const chosen = counts.some((c) => c.category === category) ? category : null;
  const rows = inCategory(mine, chosen);
  const placeOf = (m: SupportMessage) => (m.via === 'mail' ? `${m.country ? countryNameOf(m.country, state.catalogue) : ''} · ${t(DESK[m.desk ?? 'support'])}` : t('tower.messages.byApp'));
  useEffect(() => {
    if (asked) setOpen(asked.reference);
  }, [asked?.seq]);

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.messages.title')}</h1>
        <p class="cons__lede">{t('tower.messages.lede')}</p>
      </header>
      {state.queueError ? <p class="cerr"><Abbreviated text={state.queueError} /></p> : null}

      <div class="twr-tabs" role="tablist" aria-label={t('tower.messages.statusLabel')}>
        {(['open', 'answered', 'closed'] as SupportStatus[]).map((s) => (
          <button key={s} type="button" role="tab" aria-selected={status === s} class={`cbtn cbtn--sm ${status === s ? 'cbtn--on' : 'cbtn--ghost'}`} onClick={() => void actions.readSupport(s)}>
            {t(`tower.messages.status.${s}`)}
          </button>
        ))}
      </div>

      {split ? (
        <div class="twr-tabs" role="group" aria-label={t('tower.messages.whoseLabel')}>
          {(['us', 'partner'] as const).map((w) => (
            <button key={w} type="button" class={`cbtn cbtn--sm ${whose === w ? 'cbtn--on' : 'cbtn--ghost'}`} aria-pressed={whose === w} onClick={() => setWhose(w)}>
              {t(`tower.messages.whose.${w}`, { n: (w === 'us' ? ours : theirs).length })}
            </button>
          ))}
        </div>
      ) : null}

      {status === 'open' && inbox ? (
        <div class="twr-tabs" role="group" aria-label={t('tower.messages.categoryLabel')}>
          <button type="button" class={`cbtn cbtn--sm ${chosen === null ? 'cbtn--on' : 'cbtn--ghost'}`} aria-pressed={chosen === null} onClick={() => setCategory(null)}>
            {t('tower.messages.all', { n: mine.length })}
          </button>
          {counts.map((c) => (
            <button key={c.category} type="button" class={`cbtn cbtn--sm ${chosen === c.category ? 'cbtn--on' : 'cbtn--ghost'}`} aria-pressed={chosen === c.category} onClick={() => setCategory(c.category)}>
              {t(CATEGORY_LABEL[c.category])} · {c.n}
            </button>
          ))}
        </div>
      ) : null}

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t(`tower.messages.status.${status}`)}</span>
          {inbox ? <span class="chint">{t('tower.messages.count', { n: rows.length })}</span> : null}
        </div>
        {inbox === null ? (
          <p class="cons__empty">{t('tower.queues.loading')}</p>
        ) : rows.length === 0 ? (
          <p class="cons__empty">{t(status === 'open' ? 'tower.messages.noneOpen' : 'tower.messages.none')}</p>
        ) : (
          <Listing rows={rows} words={(m) => [m.reference, m.email, m.name, m.subject, m.category, m.message, m.about, m.from, placeOf(m), m.turn.name, ...m.replies.map((r) => r.text)]}>
            {(shown) => (
              <Queue
                rows={shown}
                rowKey={(m) => m.reference}
                openKey={open}
                onOpen={(m) => setOpen(m.reference)}
                cols={[
                  { head: t('tower.col.state'), cell: (m) => (m.urgent ? <span class="ctag ctag--danger">{t('tower.messages.urgent')}</span> : m.late ? <span class="ctag ctag--danger">{t('tower.messages.late')}</span> : null) },
                  { head: t('tower.col.kind'), lead: true, cell: (m) => t(CATEGORY_LABEL[m.category]), sub: (m) => m.subject ?? null },
                  { head: t('tower.col.ref'), cell: (m) => <span class="ctag ctag--quiet">{m.reference}</span> },
                  { head: t('tower.col.email'), cell: (m) => m.email, sub: (m) => m.name ?? null },
                  { head: t('tower.messages.col.to'), cell: placeOf },
                  { head: t('tower.messages.whoseLabel'), cell: (m) => (m.turn.kind === 'partner' ? m.turn.name : 'SeeBuyGet') },
                  { head: t('tower.col.waiting'), cell: (m) => waitedWords(m.replies[m.replies.length - 1]?.at ?? m.at, t), sub: (m) => (m.others > 0 ? t('tower.messages.others', { n: m.others }) : null) },
                  { head: t('tower.col.message'), words: true, cell: (m) => (lastWrote(m).length > 140 ? `${lastWrote(m).slice(0, 140)}…` : lastWrote(m)) },
                ]}
              />
            )}
          </Listing>
        )}
        <p class="chint">{t('tower.messages.kept', { days: inbox?.keptDays ?? 180 })}</p>
      </section>

      {open ? <MessageDetail message={all.find((m) => m.reference === open) ?? null} reading={inbox === null} reference={open} place={placeOf} actions={actions} onPartner={onPartner} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

/** Which address of a country it came to. */
const DESK: Record<'support' | 'finance', MessageKey> = { support: 'tower.messages.desk.support', finance: 'tower.messages.desk.finance' };

function waitedWords(iso: string, t: ReturnType<typeof useT>): string {
  const w = waited(iso);
  return t(`tower.messages.waited.${w.unit}`, { n: w.n });
}

/** One email or answer of a conversation: who wrote it, when, the words, and what to know before acting on it. */
function Part({ p, name }: { p: MessagePart; name: string }) {
  const t = useT();
  const who = p.who === 'them' ? t('tower.messages.answeredBy', { by: name, at: when(p.at) }) : p.partner ? t('tower.messages.answeredFor', { by: p.by, partner: p.partner, at: when(p.at) }) : t('tower.messages.answeredBy', { by: `${p.by} (SeeBuyGet)`, at: when(p.at) });
  return (
    <div class="twr-said">
      <p class="cfield__label">{who}</p>
      {p.who === 'them' && p.unconfirmed ? <p class="cerr">{t('tower.messages.unconfirmed')}</p> : null}
      <p class="cons__lede" dir="auto">
        {p.text}
      </p>
      {p.who === 'them' && p.cut ? <p class="chint">{t('tower.messages.cut')}</p> : null}
      {p.who === 'them' && p.files?.length ? <p class="chint">{t('tower.messages.files', { names: p.files.join(', ') })}</p> : null}
      {p.who === 'us' && !p.mailed ? <p class="chint">{t('tower.messages.inOutbox')}</p> : null}
    </div>
  );
}

function MessageDetail({ message: m, reading, reference, place, actions, onPartner, onClose }: { message: SupportMessage | null; /** The list itself is still being read. */ reading: boolean; reference: string; place: (m: SupportMessage) => string; actions: TowerActions; onPartner?: (entityId: string) => void; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'answer' | 'close' | null>(null);
  if (!m) {
    return (
      <ConsoleDetail openKey={reference} title={reference} onClose={onClose}>
        <p class="cons__empty">{t(reading ? 'tower.queues.loading' : 'tower.messages.gone')}</p>
      </ConsoleDetail>
    );
  }
  const answer = async () => {
    setBusy('answer');
    const ok = await actions.answerSupport(m.reference, text.trim());
    setBusy(null);
    if (ok) {
      setText('');
      onClose();
    }
  };
  const close = async () => {
    setBusy('close');
    await actions.closeSupport(m.reference);
    setBusy(null);
    onClose();
  };
  const { turn } = m;
  return (
    <ConsoleDetail openKey={m.reference} title={`${m.subject || t(CATEGORY_LABEL[m.category])} — ${m.reference}`} onClose={onClose}>
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.messages.wroteTitle')}</span>
          {m.urgent ? <span class="ctag ctag--danger">{t('tower.messages.urgent')}</span> : null}
          {m.late ? <span class="ctag ctag--danger">{t('tower.messages.late')}</span> : null}
        </div>
        <Facts
          rows={[
            [t('tower.messages.fact.from'), <FactValue v={m.name ? `${m.name} · ${m.email}` : m.email} hint={m.others > 0 ? t('tower.messages.others', { n: m.others }) : undefined} />],
            m.via === 'mail' ? [t('tower.messages.col.to'), place(m)] : null,
            [t('tower.messages.fact.at'), <FactValue v={when(m.at)} hint={waitedWords(m.at, t)} />],
            m.from ? [t('tower.messages.fact.app'), m.from] : null,
            m.about ? [t('tower.messages.fact.about'), m.about] : null,
            m.locale ? [t('tower.messages.fact.locale'), m.locale] : null,
          ]}
        />
        {/* Oldest first, theirs and ours together: a conversation read in the order it was had. */}
        {partsOf(m).map((p) => (
          <Part key={`${p.who}-${p.at}`} p={p} name={m.name || m.email} />
        ))}
      </section>

      {m.status === 'open' && turn.kind === 'partner' && m.dueAt ? (
        <section class="cons__panel">
          <p class={m.late ? 'cerr' : 'chint'} role="status">
            {t(m.late ? 'tower.messages.partnerLate' : 'tower.messages.partnerAnswers', { name: turn.name ?? '', at: when(m.dueAt) })}
          </p>
          {turn.entityId && onPartner ? (
            <div class="twr-panelend">
              <button type="button" data-waits class="cbtn cbtn--ghost cbtn--sm" onClick={() => onPartner(turn.entityId!)}>
                {t('tower.messages.openPartner', { name: turn.name ?? '' })}
              </button>
            </div>
          ) : null}
        </section>
      ) : null}
      {m.passedOn ? (
        <section class="cons__panel">
          <p class="chint">
            {t('tower.messages.passedOn', { by: m.passedOn.by, at: when(m.passedOn.at) })} <bdi>“{m.passedOn.why}”</bdi>
          </p>
        </section>
      ) : null}

      {m.status !== 'closed' ? (
        <section class="cons__panel">
          <label class="cfield">
            <span class="cfield__label">{t('tower.messages.answerLabel', { email: m.email })}</span>
            <textarea class="cinput" data-waits rows={5} maxLength={4000} value={text} disabled={busy !== null} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
            <span class="chint">{t('tower.messages.answerHint')}</span>
          </label>
          <div class="twr-panelend">
            <button type="button" data-waits class="cbtn cbtn--ghost" disabled={busy !== null} onClick={() => void close()}>
              {t('tower.messages.close')}
            </button>
            <button type="button" data-waits class="cbtn cbtn--primary" disabled={busy !== null || text.trim().length < 2} onClick={() => void answer()}>
              {t('tower.messages.send')}
            </button>
          </div>
        </section>
      ) : (
        <p class="chint">{t('tower.messages.closedBy', { by: m.closedBy ?? '', at: m.closedAt ? when(m.closedAt) : '' })}</p>
      )}
    </ConsoleDetail>
  );
}

function FactValue({ v, hint }: { v: string; hint?: string }) {
  return (
    <>
      {v}
      {hint ? <span class="chint">{hint}</span> : null}
    </>
  );
}
