import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Card, Choice, Icon, Listing, Note, SkeletonCards } from '../../../shared/ui';
import { useT, readerLocale } from '../../../shared/i18n';
import { CLEARANCE_SPECIALISMS } from '../api';
import { countryChoices, countryNamer } from '../countryChoices';
import type { HomeActions, HomeState } from '../useHomeApp';
import { SendSearch, agentsSaid } from './SendSearch';
import { licenceSaid, type LicenceShown } from '../../../shared/licence';
import { CONDUCT_PATH } from '../pages';
import { keepLanguage } from '../sitePaths';

/**
 * FINDING A CLEARING AGENT — the market dynamic a page-per-participant could not supply on its own.
 *
 * The directory decision was a page each and never a ranked list, and that holds. But a page closes the
 * findability gap only for somebody who already has the handle; an importer looking for an agent who
 * clears vehicles at Mombasa had nowhere to start, and "ask around" is the out-of-band chasing this whole
 * epic exists to end. So this searches, and answers with pages.
 *
 * THREE THINGS ON THIS SCREEN ARE NOT COSMETIC.
 *
 * FIRST, THE ORDER IS ALPHABETICAL AND THE SCREEN SAYS SO. A list of people is read as a ranking unless it
 * tells you otherwise, and this network is the party an importer appoints an agent through — publishing an
 * ordering of them would be self-dealing. There is no relevance score either, because a relevance score is
 * the same league table under a name that hides it.
 *
 * SECOND, WHAT THEY SAY SITS NEXT TO WHAT WE HAVE SEEN, on every row. We do not check a claim, so an agent
 * who claims everything appears in every list — and that is fine, because the record beside the claim is
 * what a shipper actually weighs. Claiming more gets you seen; it does not get you credited.
 *
 * THIRD, AN EMPTY RECORD IS NOT A BAD RECORD, and the row says which it is. We count only consignments
 * that came through this network, and most of an agent's business never did. Letting silence read as
 * incompetence would be advertising our own coverage as somebody else's quality.
 *
 * 2026-12-09 — ON A PHONE (the owner: "the layout has a problem and the dropdown selector should open in a slide down
 * sheet. Also the Country should open a selector and not depend on writing"). The screen had no screen frame: its cards
 * sat flush under the top bar and against each other, the fields touched, and the results were a bulleted list indented
 * under its markers. Now it stands in the frame every screen uses; what needs clearing and the country are each a button
 * that opens the app's own sheet (the country in the reader's language, searchable, never typed); the results follow
 * each choice as it is made; and every agent is a card of its own.
 */
export function AgentsScreen({ state, actions }: { state: HomeState; actions: HomeActions }) {
  const t = useT();
  const locale = readerLocale();
  const licenceWords = (l: LicenceShown) => {
    const { word, params } = licenceSaid(l, (iso) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }));
    return t(`home.agents.licence.${word}` as never, params);
  };
  const q = state.agentQuery;
  const [place, setPlace] = useState(q.place);

  // Opened, it answers at once — every agent, or the country it was opened on — and learns where agents are registered.
  useEffect(() => {
    if (state.agentsState === 'idle') void actions.findAgentsBy(q);
    if (q.specialism || q.place || q.country || state.agentsState !== 'idle') void actions.loadAgentCountries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** A choice changed: the results follow it, with whatever place is typed. */
  const ask = (change: Partial<HomeState['agentQuery']>) => void actions.findAgentsBy({ ...q, place, ...change });

  const specialisms = useMemo(
    () => [{ value: '', label: t('home.agents.anything') }, ...CLEARANCE_SPECIALISMS.map((s) => ({ value: s, label: t(`home.agents.spec.${s}` as never) }))],
    [t],
  );
  const countries = useMemo(
    () => countryChoices(locale, state.agentCountries ?? [], { any: t('home.agents.anyCountry'), registered: t('home.agents.registeredHere') }),
    [locale, state.agentCountries, t],
  );
  const countryName = useMemo(() => countryNamer(locale), [locale]);
  const rows = state.agents ?? [];
  const loading = state.agentsState === 'loading';

  return (
    <div class="scr">
      <h1 class="scr__title">{t('home.agents.title')}</h1>
      <p class="scr__lede">{t('home.agents.lede')}</p>

      <Card>
        <div class="agents__form">
          <div class="field">
            <Choice id="agent-specialism" as="sheet" label={t('home.agents.whatLabel')} options={specialisms} value={q.specialism} onChange={(specialism) => ask({ specialism })} />
          </div>

          <div class="field">
            <Choice id="agent-country" as="sheet" label={t('home.agents.countryLabel')} options={countries} value={q.country} onChange={(country) => ask({ country })} />
          </div>

          {/* The place stays typed — a port or a border post is not a list we hold — and is asked with Enter or the button. */}
          <form
            class="field"
            onSubmit={(e) => {
              e.preventDefault();
              ask({ place });
            }}
          >
            <label class="field__label" for="agent-place">
              {t('home.agents.whereLabel')}
            </label>
            <input id="agent-place" class="input" type="search" enterKeyHint="search" autoComplete="off" placeholder={t('home.agents.wherePh')} value={place} onInput={(e) => setPlace(e.currentTarget.value)} />
            <p class="card__note">{t('home.agents.whereHint')}</p>
            {/* 2026-12-10 — the card's one main action, drawn as one (as the market's "Show me the market"; ui/Button.tsx). */}
            <Button type="submit" busy={loading}>
              {t('home.agents.search')}
            </Button>
          </form>
        </div>
      </Card>

      {state.agentsState === 'error' ? <Note tone="danger" icon="warning" title={t('home.agents.failed')} detail={state.agentsError ?? undefined} /> : null}

      {/* 2026-12-10 — while the answer is on its way, the shape of it stands where it will be, and the wait is said in words
          (the owner: the front page's native feel, part 2): never an empty screen, never last answer's list as if it were this one's. */}
      {loading ? (
        <SkeletonCards label={t('home.agents.loading')} />
      ) : state.agents ? (
        <section class="agents__results" aria-live="polite" aria-label={t('home.agents.title')}>
          {/* The ordering, said out loud. Not a footnote: a list of people is read as a ranking unless it
              says otherwise, and we are the party an importer appoints through. */}
          {/* 2026-12-10 — its sign beside the first line of words, as the record's line on each card sits (.agents__seen). */}
          <p class="card__note agents__basis">
            <Icon name="info" size={16} />
            <span>{t('home.agents.basis', { n: rows.length })}</span>
          </p>

          {rows.length === 0 ? (
            <Note tone="info" icon="search" title={t('home.agents.noneTitle')} detail={t('home.agents.noneBody')} />
          ) : (
            <Listing rows={rows} words={(a) => [a.name, a.country ? countryName(a.country) : '', a.handle, ...(a.offer?.places ?? []), ...(a.offer?.specialisms ?? []).map((s) => t(`home.agents.spec.${s}` as never))]}>
              {(shown) => (
                <ul class="agents__list">
                  {shown.map((a) => (
                    <li key={a.entityId} class="card agents__card">
                      <h2 class="agents__name">{a.name}</h2>
                      {a.country ? <p class="card__note">{countryName(a.country)}</p> : null}

                      {/* WHAT THEY SAY. Marked as their words every time it is shown — this is the one thing
                          on the page we did not derive, and a reader must never take it for a finding. */}
                      {a.offer ? (
                        <div class="agents__says">
                          <p>{t('home.agents.says', { what: a.offer.specialisms.map((s) => t(`home.agents.spec.${s}` as never)).join(', ') })}</p>
                          {a.offer.places.length ? <p>{a.offer.places.join(', ')}</p> : null}
                          {a.offer.words ? <p>“{a.offer.words}”</p> : null}
                          <p class="card__note">{t('home.agents.saidOn', { on: new Date(a.offer.saidAt).toLocaleDateString(locale) })}</p>
                        </div>
                      ) : (
                        <p class="agents__says card__note">{t('home.agents.saysNothing')}</p>
                      )}

                      {/* WHAT WE HAVE SEEN, beside it. An empty record says which kind of empty it is. */}
                      <p class="agents__seen">
                        <Icon name="check" size={16} /> {a.appointed === 0 ? t('home.agents.seenNothing') : t('home.agents.seen', { appointed: a.appointed, cleared: a.cleared })}
                      </p>
                      {/* 2026-12-11 — its licence: what was checked, against which list, when — never a badge (part 3). */}
                      {a.licence ? <p class="agents__seen">{licenceWords(a.licence)}</p> : null}
                      {/* 2026-12-12 — that it agreed to the code, and when: a fact with the code a tap away, never a badge (part 6, W1). */}
                      {a.conductAgreed ? (
                        <p class="agents__seen">
                          <a href={keepLanguage(CONDUCT_PATH)}>{t('home.agents.conduct', { date: new Date(a.conductAgreed).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) })}</a>
                        </p>
                      ) : null}

                      {a.handle ? (
                        <Button variant="link" icon="home" full={false} onClick={() => void actions.openProfile(a.handle!)}>
                          {t('home.agents.open', { handle: a.handle })}
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </Listing>
          )}

          {/* Said once, under the list, because it applies to every row on it. */}
          <p class="card__note">{t('home.agents.foot')}</p>
          {/* 2026-12-10 — the search is in this page's address (homeNav.ts screenAddress): sent on in one tap, under what it found. */}
          <SendSearch title={t('home.agents.title')} text={agentsSaid(t, q, countryName)} />
        </section>
      ) : null}

      <Button variant="link" icon="chevronLeft" onClick={() => actions.go('welcome')}>
        {t('home.agents.back')}
      </Button>
    </div>
  );
}
