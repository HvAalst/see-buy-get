import { useState } from 'preact/hooks';
import { useLocale, useT } from '../../../shared/i18n';
import { Sheet } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { PastLink } from '../../../shared/ui/PastLink';
import { ConsoleDetail } from '../ConsoleDetail';
import { ConsolePick } from '../ConsolePick';
import { LEGAL_DAYS, LEVEL_WORDS, LINK_TONE, adviserSaid, changeSaid, firstWords, linkLine, nationsSaid, type LegalAdviser, type LegalBoard, type LegalDays } from '../legal';
import { Facts, Moments, Queue } from '../Queue';
import { stamp } from '../stamp';
import { LegalLink, LevelPick, QuestionTicks } from './LegalShareSheet';
import type { LegalClient, LegalSaid } from './LegalScreen';

/**
 * One adviser: what they were given, whether they opened it, and the ways to change it — what they may do, more days, other questions, or
 * the link withdrawn, which stops it at once. What they wrote stays with each question.
 */
export function LegalAdviserDetail({
  id,
  board,
  client,
  writer,
  by,
  areaSaid,
  onQuestion,
  onChanged,
  onClose,
}: {
  id: string;
  board: LegalBoard;
  client: LegalClient;
  writer: boolean;
  by: { by?: string };
  areaSaid: (key: string) => string;
  onQuestion: (id: string) => void;
  onChanged: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const api = client.api;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mailed, setMailed] = useState(false);
  const [ending, setEnding] = useState(false);
  const [choosing, setChoosing] = useState<string[] | null>(null);
  const a = board.advisers.find((x) => x.adviserId === id);
  if (!a) return null;
  // A withdrawn link stays withdrawn; one whose address is gone has nowhere to send its code.
  const changes = writer && a.state !== 'withdrawn' && Boolean(a.email);

  const act = async (call: Promise<unknown>, then?: () => void) => {
    setBusy(true);
    setMailed(false);
    const r = (await call) as LegalSaid<LegalAdviser>;
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    setError(null);
    then?.();
    onChanged();
  };
  const questions = board.questions.filter((q) => a.questionIds.includes(q.id));

  return (
    <ConsoleDetail openKey={id} title={adviserSaid(a)} onClose={onClose}>
      {error ? (
        <p class="cerr" role="alert">
          <Abbreviated text={error} />
        </p>
      ) : null}
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.legal.v.link')}</span>
          <span class={ctag(LINK_TONE[a.state])}>{linkLine(a, t)}</span>
        </div>
        <Facts
          rows={[
            [t('tower.legal.v.email'), a.email ?? t('tower.legal.v.emailGone')],
            [t('tower.legal.v.may'), t(LEVEL_WORDS[a.level])],
            [t('tower.legal.s.nations'), a.nations.length > 0 && nationsSaid(a.nations, locale, t)],
            [t('tower.legal.v.seen'), a.seenAt ? stamp(a.seenAt) : t('tower.legal.v.never')],
          ]}
        />
        {a.link ? <LegalLink link={a.link} /> : null}
        {mailed ? (
          <p class="cnote" role="status">
            {t('tower.legal.v.mailedNow', { email: a.email ?? '' })}
          </p>
        ) : null}
        {changes ? (
          <>
            <div class="twr-knobs__row">
              <LevelPick value={a.level} disabled={busy} onChange={(level) => void act(api.changeLegalShare(id, { level, ...by }))} />
              <ConsolePick label={t('tower.legal.v.more')} value="" hint={t('tower.legal.v.moreHint')} disabled={busy} onChange={(v) => void act(api.changeLegalShare(id, { days: Number(v) as LegalDays, ...by }))} options={LEGAL_DAYS.map((n) => ({ value: String(n), label: t('tower.legal.s.daysMany', { n }) }))} />
            </div>
            {ending ? (
              <div>
                <p class="cons__lede">{t('tower.legal.v.withdrawSure')}</p>
                <div class="twr-panelend">
                  <button type="button" class="cbtn cbtn--danger cbtn--sm" disabled={busy} onClick={() => void act(api.withdrawLegalShare(id, { ...by }), () => setEnding(false))}>
                    {t('tower.legal.v.withdrawDo')}
                  </button>
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setEnding(false)}>
                    {t('common.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <div class="twr-panelend">
                {a.link && board.mails ? (
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void act(api.mailLegalShare(id, { ...by }), () => setMailed(true))}>
                    {t('tower.legal.v.mailIt')}
                  </button>
                ) : null}
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setChoosing(a.questionIds)}>
                  {t('tower.legal.v.questions')}
                </button>
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setEnding(true)}>
                  {t('tower.legal.v.withdraw')}
                </button>
              </div>
            )}
          </>
        ) : null}
      </section>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.legal.v.theirs')}</span>
          <PastLink look="console" title={t('tower.legal.v.history')}>
            <Moments rows={[...a.changes].reverse().map((c) => ({ at: c.at, what: changeSaid(c, t) }))} />
          </PastLink>
        </div>
        <Listing rows={questions} words={(q) => [q.id, q.q, areaSaid(q.area)]}>
          {(shown) => (
            <Queue
              rows={shown}
              rowKey={(q) => q.id}
              onOpen={(q) => onQuestion(q.id)}
              cols={[
                { head: t('tower.legal.col.number'), lead: true, cell: (q) => q.id },
                { head: t('tower.legal.col.question'), words: true, cell: (q) => <span lang="en" dir="auto">{firstWords(q.q)}</span> },
                { head: t('tower.col.state'), cell: (q) => t(`tower.legal.state.${q.state}`) },
                { head: t('tower.legal.v.opened'), cell: (q) => t(a.read.includes(q.id) ? 'common.yes' : 'tower.legal.v.unopened') },
              ]}
            />
          )}
        </Listing>
      </section>

      {choosing ? (
        <Sheet open onClose={() => setChoosing(null)} title={t('tower.legal.v.questions')}>
          <h3 class="cons__sub">{t('tower.legal.s.questions', { n: choosing.length })}</h3>
          <QuestionTicks board={board} chosen={choosing} set={setChoosing} areaSaid={areaSaid} />
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !choosing.length} onClick={() => void act(api.changeLegalShare(id, { questionIds: choosing, ...by }), () => setChoosing(null))}>
              {t('tower.legal.v.keep')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setChoosing(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </Sheet>
      ) : null}
    </ConsoleDetail>
  );
}
