import { CallButton, Card, ErrorNote, Icon, Note, OpenInMaps, Pill, ReadAloud, SkeletonCards } from '../../../shared/ui';
import { HUB_WEEK, openNowLine } from '../../../shared/hubReach';
import { clockTime, spanSaid, weekDayName } from '../../../shared/shopWeek';
import { visitSpans } from '../../../shared/visitHours';
import type { ProfileView } from '../api';
import { addEnglish, useT, readerLocale } from '../../../shared/i18n';
import { enProfile } from '../../../shared/i18n/catalogs/en.profile';
import type { HomeActions, HomeState } from '../useHomeApp';
import { placeSaid } from '../../../shared/documents/documents';
import { ShopWeek } from '../../../shared/ui/ShopWeek';

// 2026-12-13 — a profile's own words come with this screen, never in the front page's first download (en.profile.ts).
addEnglish(enProfile);

export interface ProfileScreenProps {
  state: HomeState;
  actions: HomeActions;
}

/**
 * ONE PARTICIPANT'S PUBLIC PAGE — `seebuyget.com/@fedex`.
 *
 * THE DIRECTORY, AND DELIBERATELY NOT A LIST. Appointing a clearing agent used to mean typing a company id
 * somebody had to send you out of band, which is a poor answer for a network whose promise is that a trader
 * stops chasing people. A ranked list would have been a worse one: it imposes an ordering on people whether
 * or not anything went wrong, and while this network is the party appointing them, publishing that ordering
 * is self-dealing. A page per participant carries the same facts and manufactures no loser out of relative
 * position — which is also exactly the shape the agent-record work requires.
 *
 * WHAT THIS PAGE MAY SAY. It states what we KNOW and never what we vouch for, and the difference is the
 * whole design:
 *
 *   - THE PRESENCE LEVEL TRAVELS WITH THE NAME, spelled out rather than left as a word. A reader has no
 *     other way to learn that `matched` means we hold no money in that country and nothing on this network
 *     can pay a claim there. A page that lets itself be read as an endorsement is the self-dealing above
 *     wearing a new hat.
 *   - VERIFICATIONS ARE NAMED, NOT SCORED. What staff actually checked, with its date, so a reader can
 *     weigh it themselves. An empty list is a real answer and shows as one — it is not a bad mark, it is
 *     the absence of a check.
 *   - NO PERFORMANCE FIGURE YET. The mobilisation record is not built, and a zero would read as a bad
 *     score rather than as an unmeasured one. Silence is the honest placeholder.
 *
 * And nothing here comes out of the identity vault: a trading name, a country, a coarse pin and a date.
 */
export function ProfileScreen({ state, actions }: ProfileScreenProps) {
  const t = useT();
  const p = state.profile;

  // 2026-12-10 — the shape of the page while it comes, the wait said in words (shared/ui/Skeleton.tsx).
  if (state.profileState === 'loading') return <SkeletonCards label={t('home.profile.loading')} count={2} />;

  // 2026-12-30 — a page that did not arrive is said as that: with no signal it read "Nobody holds that name", to a buyer sent there by a seller.
  if (state.profileError && state.profileError.code !== 'NOT_FOUND')
    return (
      <Card>
        <ErrorNote error={state.profileError} onRetry={() => void actions.openProfile(state.profileHandle ?? '')} />
      </Card>
    );
  if (state.profileState === 'error' || !p) {
    return (
      <Card>
        {/* A handle nobody holds is the ordinary case — somebody mistyped, or read it off a lorry. It is
            not an error to apologise for, and it must not imply the participant was removed. */}
        <Note tone="warn" icon="info" title={t('home.profile.notFoundTitle')} detail={t('home.profile.notFoundBody')} />
      </Card>
    );
  }

  return (
    <>
      <Card>
        <h1 class="t-screen">{p.name}</h1>
        <p class="card__note">
          @{p.handle}
          {p.country ? ` · ${p.country}` : ''}
          {p.area ? ` · ${p.area}` : ''}
        </p>
        {/* A handle does not follow a rename, so when the address and the heading disagree a reader is
            owed both rather than left wondering which is current. */}
        {p.formerly ? <p class="card__note">{t('home.profile.formerly', { name: p.formerly })}</p> : null}
        <p>{p.does}</p>
        <p class="card__note">{t('home.profile.since', { date: new Date(p.since).toLocaleDateString(readerLocale()) })}</p>
        {/* A getter, not a string: the component speaks state at the moment of the tap. */}
        <ReadAloud text={() => [p.name + '.', p.does, p.presence?.says].filter(Boolean).join(' ')} />
      </Card>

      {/* A HUB: when it is open and whether it is now; how to reach it where it chose. A COMPANY: its own contact entry. */}
      {p.hub ? <HubOnPage hub={p.hub} name={p.name} at={p.at} /> : null}
      {/* 2026-12-17 — A SHOP: its whole week, today marked, on its own clock; the closures it planned within a fortnight. */}
      {p.shopHours ? (
        <Card>
          <ShopWeek card={p.shopHours} />
        </Card>
      ) : null}
      {p.contact ? <ContactOnPage contact={p.contact} name={p.name} /> : null}

      {/* WHAT OUR PRESENCE THERE ACTUALLY PROMISES. Not a badge — a sentence. Omitted entirely when no
          country is recorded: the ladder answers 'observed' for an unknown jurisdiction, which would
          render as a confident claim about a country nobody named. */}
      {p.presence ? (
      <Card>
        <h2 class="t-card">{t('home.profile.standingTitle')}</h2>
        <p>
          <Pill tone={p.presence.level === 'established' ? 'ok' : p.presence.level === 'observed' ? 'idle' : 'warn'}>{p.presence.level}</Pill>
        </p>
        <p>{p.presence.says}</p>
      </Card>
      ) : null}

      {/* CL4 — THE MOBILISATION RECORD. Public on purpose: an operator-only signal does not remove our
          influence over who gets appointed, it conceals it, and the party sees these exact fields. */}
      {p.moves && p.movesMeasured ? (
        <Card>
          <h2 class="t-card">{t('home.profile.movesTitle')}</h2>
          {/* THE SENTENCE COMES FIRST, not in a footnote. This measure's failure mode is being read as a
              general endorsement, and the only defence is saying what it is not before the numbers. */}
          <p class="card__note">{p.movesMeasured}</p>

          <ul class="bullets">
            <li>{t('home.profile.movesTaken', { n: p.moves.claimed })}</li>
            {/* What happened, including the bad — a record that can only flatter protects nobody. */}
            <li>{t('home.profile.movesGaveBack', { n: p.moves.handedBack })}</li>
            <li>{t('home.profile.movesDelivered', { n: p.moves.delivered })}</li>
            {p.moves.inFlight > 0 ? <li>{t('home.profile.movesRunning', { n: p.moves.inFlight })}</li> : null}
          </ul>

          {/* The question the measure exists for: did they turn up when trucks were scarce? */}
          {p.moves.tightKept > 0 ? (
            <p>{t('home.profile.movesTight', { kept: p.moves.tightKept, delivered: p.moves.tightDelivered })}</p>
          ) : null}

          {/* RATES ONLY WHEN THE RECORD CAN CARRY THEM. Three loads shows three loads and no average:
              hiding it is a polish that flatters, and averaging it is the same untruth wearing the
              opposite sign. A newcomer reads as a newcomer, which is what they are. */}
          {p.moves.thin ? (
            <Note tone="info" icon="info" title={t('home.profile.movesThinTitle')} detail={t('home.profile.movesThinBody', { n: p.moves.ratesNeed })} />
          ) : (
            <p>
              {t('home.profile.movesRates', {
                kept: Math.round((p.moves.keptRate ?? 0) * 100),
                delivered: Math.round((p.moves.deliveredRate ?? 0) * 100),
              })}
            </p>
          )}

          {/* Per lane, because moving dry goods on one corridor is not the same job as three corridors. */}
          {p.moves.lanes.length > 0 ? (
            <>
              <h3 class="t-label">{t('home.profile.movesLanes')}</h3>
              <ul class="bullets">
                {p.moves.lanes.slice(0, 8).map((l) => (
                  <li key={l.key}>{t('home.profile.movesLane', { lane: l.key, taken: l.claimed, delivered: l.delivered })}</li>
                ))}
              </ul>
            </>
          ) : null}
        </Card>
      ) : null}

      {/* CL6 — WHAT THEY SAY THEY CLEAR. The one asserted thing on this page, and it comes FIRST: it is
          the answer to "can you handle my vehicles", which is what a shipper opened the page to ask, and
          the record below can only say what happened to come through us. Marked as their claim every
          time, because everything else here is derived and a reader must not mistake this for a finding. */}
      {p.offer ? (
        <Card>
          <h2 class="t-card">{t('home.profile.offerTitle')}</h2>
          <p class="card__note">{t('home.profile.offerNote')}</p>
          <ul class="bullets">
            {p.offer.specialisms.map((s) => (
              <li key={s}>{t(`home.agents.spec.${s}` as never)}</li>
            ))}
          </ul>
          {p.offer.places.length ? <p>{t('home.profile.offerPlaces', { places: p.offer.places.join(', ') })}</p> : null}
          {p.offer.words ? <p>“{p.offer.words}”</p> : null}
          {/* 2026-12-08 — a public page names no person: the company said it, or SeeBuyGet staff did for it (staff-names sweep, family D). */}
          <p class="card__note">{t('home.profile.offerSaid', { on: new Date(p.offer.saidAt).toLocaleDateString(readerLocale()), who: p.offer.saidByStaff ? t('common.seeBuyGetStaff') : p.name })}</p>

          {/* WHAT WE HAVE SEEN, beside the claim, and the two are allowed to disagree: an agent may
              advertise air freight and have no air consignment on our record. That is information. */}
          {p.clears && p.clears.modes.length > 0 ? (
            <>
              <h3 class="t-label">{t('home.profile.offerModes')}</h3>
              <ul class="bullets">
                {p.clears.modes.map((m) => (
                  <li key={m.key}>
                    {t('home.profile.offerMode', { mode: t(`home.profile.mode.${m.key}` as never), appointed: m.appointed, cleared: m.cleared })}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {/* 2026-12-12 — the server carries the caveat so no screen can show the counts without it; it is said here in the reader's language. */}
          {p.recordSays ? <p class="card__note">{t('home.profile.recordSays')}</p> : null}
        </Card>
      ) : null}

      {/* CL4 item 1 — THE CLEARANCE RECORD, for a company that has been appointed to clear a container.
          Two halves, and the line between them is the whole design: what this agent did with the work in
          front of them, and separately what the state did. Never one number, and never a border time. */}
      {p.clears && p.clearsMeasured ? (
        <Card>
          <h2 class="t-card">{t('home.profile.clearsTitle')}</h2>
          <p class="card__note">{t('home.profile.clearsMeasured')}</p>

          <ul class="bullets">
            <li>{t('home.profile.clearsAppointed', { n: p.clears.appointed })}</li>
            <li>{t('home.profile.clearsListed', { n: p.clears.listed, of: p.clears.listable ?? p.clears.appointed })}</li>
            <li>{t('home.profile.clearsCleared', { n: p.clears.cleared })}</li>
            {p.clears.inFlight > 0 ? <li>{t('home.profile.clearsRunning', { n: p.clears.inFlight })}</li> : null}
            {p.clears.ended ? <li>{t('home.profile.clearsEnded', { n: p.clears.ended })}</li> : null}
          </ul>

          {/* THE FOREKNOWLEDGE FIGURE, and the one a shipper should read first. A list that grew after the
              importer had started supplying is a paper they could not have had ready — the two-week story.
              Shown even on a thin record, because it is a count of what happened, not an average. */}
          {p.clears.listedLate > 0 ? (
            <Note
              tone="warn"
              icon="warning"
              title={t('home.profile.clearsLateTitle', { n: p.clears.listedLate })}
              detail={t('home.profile.clearsLateBody', { papers: p.clears.latePapers })}
            />
          ) : p.clears.appointed > 0 ? (
            <p>{t('home.profile.clearsNoLate')}</p>
          ) : null}

          {p.clears.thin ? (
            <Note tone="info" icon="info" title={t('home.profile.clearsThinTitle')} detail={t('home.profile.clearsThinBody', { n: p.clears.ratesNeed })} />
          ) : (
            <ul class="bullets">
              {p.clears.listHours != null ? <li>{t('home.profile.clearsListHours', { h: p.clears.listHours })}</li> : null}
              {p.clears.checkHours != null ? <li>{t('home.profile.clearsCheckHours', { h: p.clears.checkHours })}</li> : null}
              {p.clears.quoteHours != null ? <li>{t('home.profile.clearsQuoteHours', { h: p.clears.quoteHours })}</li> : null}
              {p.clears.declareHours != null ? <li>{t('home.profile.clearsDeclareHours', { h: p.clears.declareHours })}</li> : null}
            </ul>
          )}

          {/* 2026-12-12 (part 8) — by kind of work: imports, exports, road loads at a border, parcels at an airport. */}
          {(p.clears.kinds ?? []).some((k) => k.key !== 'import') ? (
            <>
              <h3 class="t-label">{t('home.profile.clearsKinds')}</h3>
              <ul class="bullets">
                {(p.clears.kinds ?? []).map((k) => (
                  <li key={k.key}>{t('home.profile.clearsKind', { kind: t(`home.profile.kind.${k.key}` as never), appointed: k.appointed, cleared: k.cleared })}</li>
                ))}
              </ul>
            </>
          ) : null}

          {/* Per port, because the papers a border asks for are that border's rather than the country's. */}
          {p.clears.ports.length > 0 ? (
            <>
              <h3 class="t-label">{t('home.profile.clearsPorts')}</h3>
              <ul class="bullets">
                {p.clears.ports.slice(0, 8).map((s) => (
                  <li key={s.key}>{t('home.profile.clearsPort', { port: placeSaid(s.key, readerLocale() ?? 'en'), appointed: s.appointed, cleared: s.cleared })}</li>
                ))}
              </ul>
            </>
          ) : null}

          {/* WHAT THE STATE DID, under its own heading and never folded into anything above. An inspection
              is not this agent's doing — and a hold the other party disputes is shown as disputed, because
              a page that could render the excuse without the contest would be an excuse box we published. */}
          {p.clears.holds.recorded > 0 ? (
            <>
              <h3 class="t-label">{t('home.profile.holdsTitle')}</h3>
              <p class="card__note">{t('home.profile.holdsNote')}</p>
              <ul class="bullets">
                <li>{t('home.profile.holdsCount', { holds: p.clears.holds.recorded, containers: p.clears.holds.containers })}</li>
                {p.clears.holds.disputed > 0 ? <li>{t('home.profile.holdsDisputed', { n: p.clears.holds.disputed })}</li> : null}
                {p.clears.holds.kinds.map((k) => (
                  <li key={k.key}>
                    {t(`home.profile.holdKind.${k.key}` as never)} · {k.times}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <h2 class="t-card">{t('home.profile.checkedTitle')}</h2>
        {p.verified.length === 0 ? (
          <Note tone="info" icon="info" title={t('home.profile.nothingCheckedTitle')} detail={t('home.profile.nothingCheckedBody')} />
        ) : (
          <ul class="bullets">
            {p.verified.map((v) => (
              <li key={`${v.what}-${v.at}`}>
                {v.what} · <span class="card__note">{new Date(v.at).toLocaleDateString(readerLocale())}</span>
              </li>
            ))}
          </ul>
        )}
        {/* Said once, plainly, on every profile: a check is not a recommendation. */}
        <p class="card__note">{t('home.profile.checkedFoot')}</p>
      </Card>

      {/* WHAT THEY SAY OF THEMSELVES, apart from what we checked. A company that is switched on puts its own papers on
          record and they count at once; listed under "what we have checked" this page would vouch for a paper nobody
          here has looked at. */}
      {p.onRecord?.length ? (
        <Card>
          <h2 class="t-card">{t('home.profile.onRecordTitle')}</h2>
          <ul class="bullets">
            {p.onRecord.map((v) => (
              <li key={`${v.what}-${v.at}`}>
                {v.what} · <span class="card__note">{new Date(v.at).toLocaleDateString(readerLocale())}</span>
              </li>
            ))}
          </ul>
          <p class="card__note">{t('home.profile.onRecordFoot')}</p>
        </Card>
      ) : null}
    </>
  );
}

/** Buttons side by side, wrapping on a narrow phone. */
const ACTIONS = 'display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 4px';

/**
 * A HUB ON ITS PAGE (the user, 2026-10-26): its week, Sunday to Saturday, and whether it is open now on its own clock —
 * always. Who to ask for, where to come in, a button that calls it and a way there — only where it ticked that they go on
 * its page. The number itself is never printed.
 */
function HubOnPage({ hub, name, at }: { hub: NonNullable<ProfileView['hub']>; name: string; at?: { lat: number; lng: number } }) {
  const t = useT();
  // 2026-12-17 — every time as the reader's locale writes one ("08:00", "8:00 AM"), as a shop's week on the same page says them.
  const locale = readerLocale();
  const now = openNowLine(hub.openNow, t, (hm) => clockTime(hm, locale));
  const buttons = Boolean(hub.phone || hub.phoneAlt || at);
  return (
    <Card>
      <h2 class="t-card">{t('home.profile.hoursTitle')}</h2>
      {now ? (
        <p>
          <Pill tone={hub.openNow?.open ? 'ok' : 'idle'}>{now}</Pill>
        </p>
      ) : null}
      {hub.openingHours ? (
        <ul class="bullets">
          {HUB_WEEK.map((d) => {
            const h = hub.openingHours?.[d];
            return (
              <li key={d}>
                {weekDayName(d, locale)} · {h ? spanSaid([h.open, h.close], locale, (from, to) => t('shopWeek.nextDay', { from, to })) : t('home.profile.closed')}
              </li>
            );
          })}
        </ul>
      ) : null}
      {hub.zoneName ? <p class="card__note">{t('home.profile.onClock', { zone: hub.zoneName })}</p> : null}
      {hub.askFor ? <p>{t('common.hub.askFor', { who: hub.askFor })}</p> : null}
      {hub.gate ? <p>{t('common.hub.gate', { gate: hub.gate })}</p> : null}
      {buttons ? (
        <div style={ACTIONS}>
          {hub.phone ? <CallButton phone={hub.phone} label={t('common.hub.call', { name })} /> : null}
          {hub.phoneAlt ? <CallButton phone={hub.phoneAlt} label={t('home.profile.callSecond')} /> : null}
          {at ? <OpenInMaps point={at} label={t('home.profile.navigate')} /> : null}
        </div>
      ) : null}
      <p class="card__note">{hub.basis}</p>
    </Card>
  );
}

/** Only an address on the web, never a script: a site without its scheme is taken as https. */
const siteOf = (website: string) => (/^https?:\/\//i.test(website) ? website : `https://${website.replace(/^[a-z]+:/i, '')}`);

/**
 * HOW TO REACH A COMPANY — its own entry, published by it (a yard, a clearing agent): who to ask for, where to come in,
 * when somebody is there; a button that calls it, one that writes to it, its site. Never verified, and said so.
 */
function ContactOnPage({ contact, name }: { contact: NonNullable<ProfileView['contact']>; name: string }) {
  const t = useT();
  // The days it receives visitors, grouped by the hours they keep: "Monday, Tuesday · 09:00–16:00; Saturday · 09:00–12:00".
  const locale = readerLocale();
  const visitors = visitSpans(contact)
    .map((s) => [s.days.map((d) => weekDayName(d, locale)).join(', '), s.from && s.to ? spanSaid([s.from, s.to], locale, (from, to) => t('shopWeek.nextDay', { from, to })) : ''].filter(Boolean).join(' · '))
    .join('; ');
  return (
    <Card>
      <h2 class="t-card">{t('home.profile.reachTitle')}</h2>
      {contact.contactName ? <p>{t('common.hub.askFor', { who: contact.contactName })}</p> : null}
      {contact.address ? <p>{t('common.hub.gate', { gate: contact.address })}</p> : null}
      {contact.hours ? <p>{t('home.profile.whenThere', { hours: contact.hours })}</p> : null}
      {visitors ? <p>{t('home.profile.visitors', { when: visitors })}</p> : null}
      <div style={ACTIONS}>
        {contact.phone ? <CallButton phone={contact.phone} label={t('common.hub.call', { name })} /> : null}
        {contact.phoneAlt ? <CallButton phone={contact.phoneAlt} label={t('home.profile.callSecond')} /> : null}
        {contact.email ? (
          <a class="btn btn--link" href={`mailto:${contact.email}`}>
            <Icon name="mail" size={20} class="btn__ic" />
            <span>{t('home.profile.writeTo', { name })}</span>
          </a>
        ) : null}
        {contact.website ? (
          <a class="btn btn--link" href={siteOf(contact.website)} target="_blank" rel="noopener noreferrer nofollow">
            <Icon name="globe" size={20} class="btn__ic" />
            <span>{t('home.profile.website')}</span>
          </a>
        ) : null}
        {/* 2026-12-29 — its gate, where it put a pin: the way there in one tap. */}
        {contact.location ? <OpenInMaps point={contact.location} label={t('home.profile.navigate')} /> : null}
      </div>
      <p class="card__note">{contact.basis}</p>
    </Card>
  );
}
