import { useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { countryNameIn } from '../../../shared/documents/documents';
import { readerLocale, useT, type Translate } from '../../../shared/i18n';
import { Icon } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { ConsoleFold } from '../ConsoleFold';
import { applicationsAnswered, applicationsOpen, reasonReady, type PartnerApplication, type PartnerApplicationList } from '../partners';
import { choiceOf, type ContactChoice } from '../partnerCare';
import { Facts, Queue } from '../Queue';
import { stamp, stampDay } from '../stamp';
import { ContactPick } from './PartnerCare';

/**
 * 2026-12-26 — COMPANIES THAT APPLIED TO BECOME A PARTNER, from seebuyget.com/partner. Each is answered: go on with it — a draft company is
 * made and its person is invited to the Partner app — or not now, with why. Either way the company reads it by email, in its language.
 * Whoever may make a company decides; everybody else reads.
 */
const place = (a: Pick<PartnerApplication, 'country'>): string => countryNameIn(a.country, readerLocale() ?? 'en');

/** One application, open: what it said, whom to call, and the answer. */
function OneApplication({ a, may, busy, onDecide, t }: { a: PartnerApplication; may: boolean; busy: boolean; onDecide: (takeOn: boolean, note?: string, contact?: ContactChoice) => void; t: Translate }) {
  const [no, setNo] = useState(false);
  // 2026-12-29 — its contact at SeeBuyGet from the start: whoever answers, where they work in its country, until somebody else is chosen.
  const [contact, setContact] = useState<ContactChoice>(() => choiceOf(null, a.choices));
  const [note, setNote] = useState('');
  return (
    <>
      <Facts
        rows={[
          [t('tower.applied.f.about'), a.about],
          [t('tower.applied.f.contact'), a.contact],
          [
            t('tower.applied.f.reach'),
            <>
              <a class="cbtn cbtn--ghost cbtn--sm" href={`tel:${a.phone.replace(/\s/g, '')}`}>
                <Icon name="phone" size={16} /> {a.phone}
              </a>{' '}
              <a class="cbtn cbtn--ghost cbtn--sm" href={`mailto:${a.email}`}>
                <Icon name="mail" size={16} /> {a.email}
              </a>
            </>,
          ],
          a.decidedAt ? [t('tower.applied.f.answered'), t('tower.sells.byAt', { by: a.decidedBy ?? '', at: stamp(a.decidedAt) })] : null,
          a.note ? [t('tower.applied.f.note'), a.note] : null,
        ]}
      />
      {a.state !== 'open' ? null : may ? (
        <>
          {a.choices ? <ContactPick choices={a.choices} value={contact} onChange={setContact} disabled={busy} /> : null}
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => onDecide(true, undefined, contact)}>
              {t('tower.applied.takeOn')}
            </button>
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} aria-expanded={no} onClick={() => setNo(!no)}>
              {t('tower.applied.notNow')}
            </button>
          </div>
          <p class="chint">{t('tower.applied.takeOnHint')}</p>
          {no ? (
            <div class="twr-corridorform">
              <label class="cfield">
                <span class="cfield__label">{t('tower.applied.f.why')}</span>
                <input class="cinput" maxLength={400} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
              </label>
              <button type="button" class="cbtn cbtn--primary" disabled={busy || !reasonReady(note)} onClick={() => onDecide(false, note.trim())}>
                {t('tower.applied.sendNo')}
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <p class="chint">{t('tower.applied.adminOnly')}</p>
      )}
    </>
  );
}

const STATE: Record<PartnerApplication['state'], { word: 'tower.applied.state.open' | 'tower.applied.state.taken_on' | 'tower.applied.state.not_now'; tone: 'warn' | 'ok' | 'quiet' }> = {
  open: { word: 'tower.applied.state.open', tone: 'warn' },
  taken_on: { word: 'tower.applied.state.taken_on', tone: 'ok' },
  not_now: { word: 'tower.applied.state.not_now', tone: 'quiet' },
};

/** The list and the one opened — pure but for which is open, for the test. */
export function PartnerApplicationsBody({ list, may, busy = false, onDecide, onCompany, t }: { list: PartnerApplicationList; may: boolean; busy?: boolean; onDecide: (reference: string, takeOn: boolean, note?: string, contact?: ContactChoice) => void; onCompany: (entityId: string) => void; t: Translate }) {
  const rows = [...applicationsOpen(list), ...applicationsAnswered(list)];
  const [open, setOpen] = useState<string | null>(applicationsOpen(list)[0]?.reference ?? null);
  const one = rows.find((a) => a.reference === open);
  return (
    <>
      <p class="chint">{t('tower.applied.lede', { n: list.keptDays })}</p>
      <Listing rows={rows} words={(a) => [a.company, a.reference, a.country, place(a), a.contact, a.email]}>
        {(shown) => (
          <Queue
            rows={shown}
            rowKey={(a) => a.reference}
            openKey={open ?? undefined}
            onOpen={(a) => setOpen(open === a.reference ? null : a.reference)}
            cols={[
              { head: t('tower.col.state'), cell: (a) => <span class={ctag(STATE[a.state].tone)}>{t(STATE[a.state].word)}</span> },
              { head: t('tower.sells.list.company'), lead: true, cell: (a) => a.company, sub: (a) => a.reference },
              { head: t('tower.sells.list.country'), cell: (a) => place(a) },
              { head: t('tower.applied.col.sent'), num: true, cell: (a) => stampDay(a.at) },
            ]}
          />
        )}
      </Listing>
      {one ? (
        <section class="cons__panel" data-application={one.reference}>
          <div class="cons__panelhead">
            <span class="cons__panelt">{one.company}</span>
            {one.entityId ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => onCompany(one.entityId!)}>
                {t('tower.applied.record')}
              </button>
            ) : null}
          </div>
          <OneApplication key={one.reference} a={one} may={may} busy={busy} t={t} onDecide={(takeOn, note, contact) => onDecide(one.reference, takeOn, note, contact)} />
        </section>
      ) : null}
    </>
  );
}

export interface ApplicationsApi {
  decidePartnerApplication: (reference: string, body: { takeOn: boolean; note?: string; by?: string; leadId?: string; otherIds?: string[] }) => Promise<Result<unknown>>;
}

export function PartnerApplicationsFold({ list, api, may, by, onChanged, onCompany }: { list: PartnerApplicationList | null; api: ApplicationsApi | null; may: boolean; by?: string; onChanged: () => void; onCompany: (entityId: string) => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!list?.items.length || !api) return null;
  const waiting = applicationsOpen(list).length;
  const decide = async (reference: string, takeOn: boolean, note?: string, contact?: ContactChoice) => {
    setBusy(true);
    setProblem(null);
    const r = await api.decidePartnerApplication(reference, { takeOn, ...(note ? { note } : {}), ...(takeOn && contact?.leadId ? { leadId: contact.leadId, ...(contact.otherIds.length ? { otherIds: contact.otherIds } : {}) } : {}), ...(by ? { by } : {}) });
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    onChanged();
  };
  return (
    <ConsoleFold title={t('tower.applied.title')} hint={waiting ? t('tower.applied.hint', { n: waiting }) : t('tower.applied.hintNone')} defaultOpen={waiting > 0}>
      {problem ? <p class="cerr">{problem}</p> : null}
      <PartnerApplicationsBody list={list} may={may} busy={busy} t={t} onDecide={(reference, takeOn, note, contact) => void decide(reference, takeOn, note, contact)} onCompany={onCompany} />
    </ConsoleFold>
  );
}
