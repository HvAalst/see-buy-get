import { useState } from 'preact/hooks';
import { CopyButton } from '../../../shared/CopyButton';
import { useLocale, useT } from '../../../shared/i18n';
import { Sheet } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { ConsolePick } from '../ConsolePick';
import { EVERY_NATION, LEGAL_DAYS, LEGAL_LEVELS, LEVEL_HINTS, LEVEL_WORDS, UNION, firstWords, nationSaid, nationsSaid, type LegalAdviser, type LegalBoard, type LegalDays, type LegalLevel } from '../legal';
import { NationTicks } from './LegalQuestionDetail';
import type { LegalClient, LegalSaid } from './LegalScreen';

/**
 * Giving an adviser outside a link to the questions that were ticked: who they are, what they may do, for how long. Made, the link is shown
 * to be sent by whoever made it, or emailed by us where they ticked that. The link alone opens nothing: a code goes to the address typed here.
 */
export function LegalShareSheet({ board, client, by, first, areaSaid, onMade, onClose }: { board: LegalBoard; client: LegalClient; by: { by?: string }; first: string[]; areaSaid: (key: string) => string; onMade: () => void; onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  const [name, setName] = useState('');
  const [firm, setFirm] = useState('');
  const [email, setEmail] = useState('');
  const [level, setLevel] = useState<LegalLevel>('collaborate');
  const [days, setDays] = useState<LegalDays>(30);
  const [ids, setIds] = useState<string[]>(first);
  const [nations, setNations] = useState<string[]>([]);
  const [mail, setMail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<LegalAdviser | null>(null);
  // The countries of the questions they get, with every question's own once.
  const choices = [...new Set(board.questions.filter((q) => ids.includes(q.id)).flatMap((q) => q.nations))].filter((n) => n !== EVERY_NATION && n !== UNION).sort((a, b) => nationSaid(a, locale, t).localeCompare(nationSaid(b, locale, t), locale));

  const share = async () => {
    setBusy(true);
    const r = (await client.api.shareLegal({
      name: name.trim(),
      ...(firm.trim() ? { firm: firm.trim() } : {}),
      email: email.trim(),
      level,
      days,
      questionIds: ids,
      nations: nations.filter((n) => choices.includes(n)),
      ...(mail ? { mail: true } : {}),
      ...by,
    })) as unknown as LegalSaid<LegalAdviser>;
    setBusy(false);
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || t('tower.conn.unread'));
    setError(null);
    setMade(r.data);
    onMade();
  };

  if (made) {
    return (
      <Sheet open onClose={onClose} title={t('tower.legal.s.doneTitle', { name: made.name })}>
        <p class="cons__lede">{t(mail ? 'tower.legal.s.mailed' : 'tower.legal.s.done', { name: made.name, email: made.email ?? '' })}</p>
        <LegalLink link={made.link ?? ''} />
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onClose}>
            {t('common.done')}
          </button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet open onClose={onClose} title={t('tower.legal.s.title')}>
      <p class="cons__lede">{t('tower.legal.s.lede')}</p>
      <label class="cfield">
        <span class="cfield__label">{t('tower.legal.s.name')}</span>
        <input class="cinput" maxLength={120} autocomplete="off" value={name} onInput={(e) => setName(e.currentTarget.value)} />
      </label>
      <label class="cfield">
        <span class="cfield__label">{t('tower.legal.s.firm')}</span>
        <input class="cinput" maxLength={120} autocomplete="off" value={firm} onInput={(e) => setFirm(e.currentTarget.value)} />
        <span class="chint">{t('tower.legal.s.optional')}</span>
      </label>
      <label class="cfield">
        <span class="cfield__label">{t('tower.legal.s.email')}</span>
        <input class="cinput" type="email" inputMode="email" maxLength={200} autocomplete="off" value={email} onInput={(e) => setEmail(e.currentTarget.value)} />
        <span class="chint">{t('tower.legal.s.emailHint')}</span>
      </label>
      <LevelPick value={level} onChange={setLevel} />
      <ConsolePick label={t('tower.legal.s.days')} value={String(days)} onChange={(v) => setDays(Number(v) as LegalDays)} options={LEGAL_DAYS.map((n) => ({ value: String(n), label: t('tower.legal.s.daysMany', { n }) }))} />
      {choices.length > 1 ? <NationTicks label={t('tower.legal.s.nations')} hint={t('tower.legal.s.nationsHint')} choices={choices} chosen={nations} set={setNations} said={(c) => nationSaid(c, locale, t)} /> : null}
      <h3 class="cons__sub">{t('tower.legal.s.questions', { n: ids.length })}</h3>
      {/* Only the ones ticked in the list: one can be taken out here, and another is ticked there. */}
      <QuestionTicks board={board} offered={first} chosen={ids} set={setIds} areaSaid={areaSaid} />
      {board.mails ? (
        <label class="cfield cfield--check">
          <input type="checkbox" checked={mail} onChange={(e) => setMail(e.currentTarget.checked)} />
          <span>{t('tower.legal.s.mail')}</span>
        </label>
      ) : (
        <p class="chint">{t('tower.legal.s.noMail')}</p>
      )}
      {error ? (
        <p class="cerr" role="alert">
          <Abbreviated text={error} />
        </p>
      ) : null}
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary" disabled={busy || !name.trim() || !email.trim() || !ids.length} onClick={() => void share()}>
          {t('tower.legal.s.do')}
        </button>
        <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={onClose}>
          {t('common.cancel')}
        </button>
      </div>
    </Sheet>
  );
}

export function LevelPick({ value, onChange, disabled }: { value: LegalLevel; onChange: (level: LegalLevel) => void; disabled?: boolean }) {
  const t = useT();
  return <ConsolePick label={t('tower.legal.s.level')} value={value} disabled={disabled} onChange={(v) => onChange(v as LegalLevel)} hint={t(LEVEL_HINTS[value])} options={LEGAL_LEVELS.map((l) => ({ value: l, label: t(LEVEL_WORDS[l]), sub: t(LEVEL_HINTS[l]) }))} />;
}

/** The link itself, to copy: its code stands after the #, which no server on the way is told. */
export function LegalLink({ link }: { link: string }) {
  const t = useT();
  return (
    <>
      <p class="twr-words mono-t">{link}</p>
      <CopyButton variant="primary" text={link} label={t('tower.legal.s.copy')} copied={t('tower.legal.s.copied')} />
    </>
  );
}

/** Questions to tick, with their number and first words. */
export function QuestionTicks({ board, offered, chosen, set, areaSaid }: { board: LegalBoard; /** Only these; all of them that are still asked when left out. */ offered?: readonly string[]; chosen: readonly string[]; set: (ids: string[]) => void; areaSaid: (key: string) => string }) {
  const t = useT();
  const locale = useLocale();
  const rows = board.questions.filter((q) => (offered ? offered.includes(q.id) : q.state !== 'dropped' || chosen.includes(q.id)));
  return (
    <Listing rows={rows} words={(q) => [q.id, q.q, areaSaid(q.area), nationsSaid(q.nations, locale, t)]} pageSize={10}>
      {(shown) => (
        <div>
          {shown.map((q) => (
            <label class="cfield cfield--check" key={q.id}>
              <input type="checkbox" checked={chosen.includes(q.id)} onChange={(e) => set(e.currentTarget.checked ? [...chosen, q.id] : chosen.filter((x) => x !== q.id))} />
              <span lang="en" dir="auto">
                <b>{q.id}</b> {firstWords(q.q, 110)}
              </span>
            </label>
          ))}
        </div>
      )}
    </Listing>
  );
}
