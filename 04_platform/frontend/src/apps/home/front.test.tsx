import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { enFront } from '../../shared/i18n/catalogs/en.front';
import { enHelp } from '../../shared/i18n/catalogs/en.help';
import { PublicShell, Marked } from './screens/PublicShell';
import { WelcomeScreen } from './screens/WelcomeScreen';
import type { HomeActions } from './useHomeApp';
import { RolesScreen } from './screens/RolesScreen';
import { ROLES, roleMeta } from './logic';

/*
 * THE FRONT PAGE, RESTYLED. What is held to here: the page as it is built (no network, no device) states nothing the
 * network did not measure; its examples stay in one country; the foot leads to how SeeBuyGet treats your data and to
 * its cookies; the one orange phrase stays inside its sentence.
 */
const page = () =>
  renderToString(
    <PublicShell readAloud={() => ''}>
      <WelcomeScreen actions={{} as HomeActions} />
    </PublicShell>,
  );

/** Where a piece of the page starts, failing loudly when it is not there. */
const at0 = (html: string, s: string) => {
  const i = html.indexOf(s);
  if (i < 0) throw new Error(`not on the page: ${s}`);
  return i;
};

describe('the front page', () => {
  it('says where it is live and what it counted only once the server has said so', () => {
    const html = page();
    expect(html).not.toContain(t('front.live'));
    expect(html).not.toContain('class="fr__stats"');
  });

  it('keeps every example in one country — the label, the steps and the consignment note', () => {
    expect(enFront['front.cmr.senderValue']).toMatch(/, KE$/);
    expect(enFront['front.cmr.consigneeValue']).toMatch(/, KE$/);
    const places = [enFront['front.label.fromPlace'], enFront['front.label.toPlace'], enFront['front.ladder.example']].join(' ');
    for (const elsewhere of ['Kampala', 'Uganda', 'Tanzania', 'Dar es Salaam', 'Lilongwe', 'Kigali', 'Addis', ', UG', ', TZ']) expect(places).not.toContain(elsewhere);
  });

  it('names no towns, and says how it works for everyone who helps it grow — where SeeBuyGet only matches too', () => {
    const html = page();
    expect(html).not.toMatch(/href="\/towns\//);
    expect(html).toContain(t('front.grow.title'));
    expect(html).toContain(t('front.grow.settles'));
    expect(html).toContain(t('front.grow.matches'));
    // Where it only matches, the money is not SeeBuyGet's to set or pay — said here and in the help on who earns what alike.
    expect(enFront['front.grow.matchesBody']).toMatch(/price and the money stay between you and whoever you carry for/);
    expect(enHelp['help.sign-up.note10']).toMatch(/only matches/);
  });

  it('states no figure on who earns what: each country sets its own fees', () => {
    // 2026-12-10 — the board left the front page for the help about signing up (note 10); the journey says who works where.
    const board = [...Object.entries(enFront).filter(([k]) => k.startsWith('front.board.') || k.startsWith('front.earn.') || k.startsWith('front.journey.who.')), ['help.sign-up.note10', enHelp['help.sign-up.note10']]];
    expect(board.length).toBeGreaterThan(8);
    for (const [k, v] of board) expect(v, k).not.toMatch(/\d|KES|KSh|%/);
  });

  /*
   * 2026-12-10 — THE OWNER'S TOP BAR AND MIDDLE: "Welcome back" and its list of apps went into "Apps ›" in the top bar, the
   * language got a button there, and the six steps and the board gave way to one parcel's journey.
   */
  it('has no "Welcome back" strip, no six steps and no board; the earn sign leads to who earns what in the help', () => {
    const html = page();
    for (const gone of ['fr__back', 'fr__rail', 'fr__board', 'id="fr-ladder"']) expect(html, gone).not.toContain(gone);
    const sign = html.slice(at0(html, 'id="earn"'), html.indexOf('</section>', html.indexOf('id="earn"')));
    expect(sign).toContain(t('front.earn.sign'));
    expect(sign).toContain(t('front.earn.lede'));
    expect(sign).toMatch(new RegExp(`<a href="/help/sign-up/"[^>]*>${t('front.board.title')} →</a>`));
    expect(sign.match(/class="fr__join"/g)).toHaveLength(ROLES.length);
  });

  it('carries the journey’s six stops as words in the finished page, before the animation is fetched', () => {
    const html = page();
    expect(at0(html, 'class="fr__tiles"')).toBeLessThan(at0(html, 'id="fr-journey"'));
    expect(at0(html, 'id="fr-journey"')).toBeLessThan(at0(html, 'id="earn"'));
    const list = (html.match(/<ol class="fr__stops">([\s\S]*?)<\/ol>/) ?? ['', ''])[1];
    const stops = [...list.matchAll(/<b>([^<]+)<\/b>/g)].map((m) => m[1]);
    expect(stops).toEqual(['Booked', 'At the shop', 'On the bus', 'At the hub', 'On the shelf', 'Collected']);
    expect(html).toContain(t('front.journey.sub'));
    // How to move it is said by the journey itself, once it can be moved: the plain list cannot be.
    expect(html).not.toContain(t('front.journey.tap'));
    expect(html).not.toContain('class="jr');
  });

  it('as built, the bar offers the language by its code and "Sign in" — the apps are the browser’s to add', () => {
    const html = page();
    const bar = html.slice(at0(html, 'class="pub__top"'), html.indexOf('</header>'));
    // Its name starts with what it shows (round 13: label in name).
    expect(bar).toMatch(/<button (?=[^>]*class="pub__lang")(?=[^>]*aria-label="EN, Language: English")[^>]*>EN<\/button>/);
    // "Sign in →" in the box "Apps ›" will fill: the other word is only an attribute, drawn unseen by the sheet, so the bar
    // does not move when it turns, and the page's text holds only the word shown (round 14).
    expect(bar).toMatch(
      new RegExp(`<a (?=[^>]*href="/\\?go=signin")(?=[^>]*class="pub__signin pub__twin")(?=[^>]*data-other="${t('front.nav.apps')} ›")[^>]*><span>${t('front.nav.signIn')} →</span></a>`),
    );
    expect(bar).not.toContain('aria-hidden');
    expect(bar).not.toContain('pub__apps');
    // Track left the phone's bar (pub__wide is hidden on a phone, public.css): the tracking field leads the page itself.
    expect(bar).toMatch(/<a (?=[^>]*class="pub__wide")(?=[^>]*href="\/#track")[^>]*>/);
    expect(bar).not.toMatch(/<a href="\/#track">/);
  });

  it('leads from its foot to how SeeBuyGet treats your data and to its cookies', () => {
    const html = page();
    expect(html).toContain(`href="/privacy/">${t('front.foot.data')}<`);
    expect(html).toContain(`href="/cookies/">${t('front.foot.cookies')}<`);
  });

  it('tracks with a plain form that works before any script has run', () => {
    // Whatever order its attributes are in: preact/compat (the sheets' portal, 2026-11-02) puts `class` last.
    expect(page()).toMatch(/<form (?=[^>]*class="fr__track")(?=[^>]*id="track")(?=[^>]*action="\/send\/")(?=[^>]*method="get")[^>]*>[\s\S]*name="track"/);
  });

  it('puts every way in as a large tile in the first screen, each a real address that works with no script', () => {
    // 2026-12-09 — the owner: "these links are far down on a mobile version". As the page is built: no script has run.
    const html = page();
    const tiles = (html.match(/<nav [^>]*class="fr__tiles"[^>]*>([\s\S]*?)<\/nav>/) ?? ['', ''])[1];
    const hrefs = [...tiles.matchAll(/<a [^>]*href="([^"]+)"[^>]*>[\s\S]*?<span>([^<]+)<\/span>/g)].map((m) => [m[1], m[2]]);
    expect(hrefs).toEqual([
      ['/send/', t('front.tile.send')],
      ['#track', t('front.tile.track')],
      ['/?go=agents', t('front.tile.agents')],
      ['/?go=verify', t('front.tile.verify')],
      ['#earn', t('front.tile.earn')],
      ['/business/', t('front.tile.business')],
    ]);
    // Under the tracking field, before the steps, the sign and the freight — which keeps its own links too.
    const at = (s: string) => html.indexOf(s);
    expect(at('id="land-track"')).toBeLessThan(at('class="fr__tiles"'));
    expect(at('class="fr__tiles"')).toBeLessThan(at('id="fr-journey"'));
    expect(at('class="fr__tiles"')).toBeLessThan(at('id="earn"'));
    // The freight section alone — the foot names some of the same pages, and must not stand in for it.
    const freight = html.slice(at('id="freight"'), html.indexOf('</section>', at('id="freight"')));
    for (const href of ['/business/', '/?go=verify', '/?go=agents']) expect(freight).toContain(`href="${href}"`);
    // The tracking field asks the phone for a "go" key and plain text.
    expect(html).toMatch(/<input (?=[^>]*id="land-track")(?=[^>]*enterkeyhint="go")(?=[^>]*inputmode="text")[^>]*>/i);
  });

  it('draws the marked phrase in orange without cutting it out of its sentence', () => {
    expect(renderToString(<Marked text="No address. Just a shop, *a code*, and a price." />)).toBe('No address. Just a shop, <em>a code</em>, and a price.');
    expect(enFront['front.title'].match(/\*/g)).toHaveLength(2);
  });
});

/*
 * "WHAT ARE YOU?" — the cards "Sign me up" leads to. What is held to here: every kind of account is offered — each one
 * the front page signs up itself, and a business, which signs up in its own app (2026-10-25: the one kind it left out).
 */
describe('what are you?', () => {
  it('offers every kind of account, and a business opens the Business app to sign up in', () => {
    const html = renderToString(<RolesScreen actions={{} as HomeActions} />);
    for (const r of ROLES) expect(html, r.id).toContain(roleMeta(r, t).label);
    expect(html).toContain(t('home.role.business.label'));
    expect(html).toContain('href="/business/"');
  });
});
