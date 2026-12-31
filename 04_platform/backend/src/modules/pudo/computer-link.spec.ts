import 'reflect-metadata';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { GlosError } from '../../foundation/http/glos-error';
import { COMPUTER_CODE_MS, COMPUTER_MOST_WAITING, ComputerLinkService } from './computer-link.service';
import { computerNameOf, type LinkedComputer } from './computer-link.types';
import { COMPUTER_ONCE_MS, DEVICE_UNUSED_DAYS, DeviceBook } from './person-devices';

/*
 * 2026-12-26 — A COMPUTER CONNECTED FROM THE PHONE (computer-link.service.ts): the codes and how long they live, who can say yes to
 * which app, that nothing is kept before every check passed, and what a remembered and a one-time computer are in the list.
 */

const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return (e as GlosError).code ?? (e as Error).message;
  }
  return undefined;
};

const NOW = Date.parse('2026-12-26T09:00:00.000Z');
const NJERI = 'did:glos:njeri';
const PHONE = 'dvc_njeris-phone';

/** The service over people and accounts that write down what was asked of them. */
function desk(over: { officeStill?: boolean; storeStill?: boolean } = {}) {
  const did: string[] = [];
  const person = { personDid: NJERI, roles: [{ role: 'fleet_manager', entityDid: 'did:fleet', status: over.officeStill === false ? 'ended' : 'active' }, { role: 'vendor', entityDid: 'did:hana', status: over.storeStill === false ? 'ended' : 'active' }] };
  const persons = {
    whichDevice: (_: string, keys?: string[]) => (keys ?? []).indexOf(PHONE),
    confirmPin: (_: string, pin: string) => {
      if (pin !== '48261') throw new GlosError('PIN_WRONG' as never, 'no');
      did.push('pin');
    },
    signInComputer: (who: string, computer: LinkedComputer) => {
      did.push(`computer:${computer.name}:${computer.kept}`);
      return { person, token: { access_token: `t-${who}-${computer.id}` }, device: 'dvc_the-computers' };
    },
    requireByDid: () => person,
    view: () => ({ personDid: NJERI, displayName: 'Njeri' }),
    forgetComputer: (_: string, id: string) => id === 'cmp_hers',
    mintForRole: (_: unknown, role: string, computer?: string) => ({ role, entityDid: 'did:hana', token: { access_token: `t-${role}-${computer}` } }),
  };
  const accounts = {
    knowsPhone: (_: string, key: string) => key === 'dvc_shop',
    confirmHolder: (_: string, proof: { password?: string }) => {
      if (proof.password !== 'duka') throw new GlosError('PASSWORD_WRONG' as never, 'no');
    },
    signInComputer: (who: string, computer: LinkedComputer) => ({ accountId: 'a', role: 'pudo', did: who, email: 'kona@shop.example', token: { access_token: `t-${who}-${computer.id}` }, device: 'dvc_shop-computer' }),
    forgetComputer: () => false,
  };
  const ended: string[] = [];
  const auth = { mintActorToken: (claims: Record<string, unknown>) => ({ access_token: JSON.stringify(claims) }), endComputer: (id: string) => ended.push(id) };
  const fleets = { requireSignInByDid: (f: string) => ({ did: f, companyName: 'Baobab' }) };
  const service = new ComputerLinkService(persons as never, accounts as never, fleets as never, { byDid: (did: string) => (did === 'did:hana' ? { vendorId: 'ven_hana', did, name: 'Hana Fashion', secret: 'never', seller: { personDid: NJERI, since: '' } } : undefined) } as never, auth as never);
  return { service, did, ended };
}

const consumer = { active: true, role: 'consumer', did: NJERI, personDid: NJERI } as IntrospectionResult;
const inBusiness = { active: true, role: 'business', did: 'did:biz', tenant: 'ent_1', personDid: NJERI } as IntrospectionResult;
const office = { active: true, role: 'fleet_manager', did: 'did:fleet', tenant: 'did:fleet', personDid: NJERI } as IntrospectionResult;
const shop = { active: true, role: 'agent', did: 'did:shop', personDid: NJERI } as IntrospectionResult;
const store = { active: true, role: 'genesis', did: 'did:store' } as IntrospectionResult;
/** The store of somebody who sells in a chat: opened by their own phone and PIN, with no account of its own. */
const seller = { active: true, role: 'genesis', did: 'did:hana', personDid: NJERI } as IntrospectionResult;
const staff = { active: true, role: 'operator', did: 'did:ops', personDid: 'did:ops' } as unknown as IntrospectionResult;

describe('the code a computer shows', () => {
  it('is its own, lives five minutes, and says nothing to the computer until somebody said yes', () => {
    const { service } = desk();
    const a = service.ask('business', 'Chrome, Windows', NOW);
    const b = service.ask('business', 'Firefox, Linux', NOW);
    expect(a.code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
    expect([a.code === b.code, a.secret === b.secret, a.seconds]).toEqual([false, false, 300]);
    expect(service.collect(a.secret, NOW)).toEqual({ state: 'waiting' });
    expect(service.collect('a-guess', NOW)).toEqual({ state: 'gone' });
    // The code itself is not the secret: whoever reads it off the screen collects nothing with it.
    expect(service.collect(a.code, NOW)).toEqual({ state: 'gone' });
    expect(service.collect(a.secret, NOW + COMPUTER_CODE_MS)).toEqual({ state: 'gone' });
    expect(codeOf(() => service.look(consumer, b.code, [PHONE], NOW + COMPUTER_CODE_MS))).toBe('NOT_FOUND');
  });

  it('holds only so many: the one waiting longest is let go, and the run-out ones are swept', () => {
    const { service } = desk();
    const first = service.ask('fleet', '', NOW);
    const second = service.ask('fleet', '', NOW);
    for (let i = 2; i < COMPUTER_MOST_WAITING; i++) service.ask('fleet', '', NOW);
    const last = service.ask('fleet', '', NOW);
    expect([first, second, last].map((x) => service.collect(x.secret, NOW).state)).toEqual(['gone', 'waiting', 'waiting']);
    service.ask('fleet', '', NOW + COMPUTER_CODE_MS);
    expect((service as unknown as { byKey: Map<string, unknown> }).byKey.size).toBe(1);
  });
});

describe('who can say yes', () => {
  it('a person connects the apps they open as themselves, a fleet only from its office, an account only from its own app — staff nothing', () => {
    const { service } = desk();
    const fits = (actor: IntrospectionResult) =>
      (['business', 'genesis', 'partner', 'fleet', 'agent', 'mdp', 'vendor'] as const).filter((app) => service.look(actor, service.ask(app, '', NOW).code, [], NOW).fits);
    expect(fits(consumer)).toEqual(['business', 'genesis', 'partner']);
    expect(fits(inBusiness)).toEqual(['business', 'genesis', 'partner']);
    expect(fits(office)).toEqual(['business', 'genesis', 'partner', 'fleet']);
    expect(fits(shop)).toEqual(['agent']);
    expect(fits(store)).toEqual(['vendor']);
    expect(fits(seller)).toEqual(['vendor']);
    // Staff's own sign-in is not one that has computers: refused before anything is said of the computer.
    const shows = service.ask('business', '', NOW);
    expect([codeOf(() => service.look(staff, shows.code, [PHONE], NOW)), codeOf(() => service.connect(staff, { code: shows.code, devices: [PHONE], secret: '48261' }, NOW))]).toEqual(['FORBIDDEN', 'FORBIDDEN']);
  });

  it('refuses another app, a phone the sign-in is not confirmed on and a wrong PIN, and keeps nothing: the code still works', () => {
    const { service, did } = desk();
    const ask = service.ask('agent', '', NOW);
    expect(codeOf(() => service.connect(consumer, { code: ask.code, devices: [PHONE], secret: '48261' }, NOW))).toBe('INVALID_STATE');
    const mine = service.ask('business', 'Chrome, Windows', NOW);
    expect(codeOf(() => service.connect(consumer, { code: mine.code, devices: ['dvc_other'], secret: '48261' }, NOW))).toBe('DEVICE_NOT_KNOWN');
    expect(codeOf(() => service.connect(consumer, { code: mine.code, devices: [PHONE], secret: '00000' }, NOW))).toBe('PIN_WRONG');
    expect([did, service.collect(mine.secret, NOW).state]).toEqual([[], 'waiting']);
    // As a person types it: small letters, a dash in the middle.
    const typed = `${mine.code.slice(0, 4)}-${mine.code.slice(4)}`.toLowerCase();
    expect(service.connect(consumer, { code: typed, devices: ['dvc_other', PHONE], secret: '48261' }, NOW)).toEqual({ connected: true, name: 'Chrome, Windows', app: 'business' });
    // Taken: no second phone connects it, and the computer is handed its sign-in once.
    expect(codeOf(() => service.connect(consumer, { code: mine.code, devices: [PHONE], secret: '48261' }, NOW))).toBe('NOT_FOUND');
    expect(service.collect(mine.secret, NOW).state).toBe('connected');
    expect(service.collect(mine.secret, NOW).state).toBe('gone');
  });
});

describe('what the computer is handed', () => {
  const connect = (actor: IntrospectionResult, app: 'business' | 'fleet' | 'agent', keep?: boolean, over = {}) => {
    const d = desk(over);
    const ask = d.service.ask(app, 'Edge, Windows', NOW);
    d.service.connect(actor, { code: ask.code, devices: app === 'agent' ? ['dvc_shop'] : [PHONE], secret: app === 'agent' ? 'duka' : '48261', keep, who: '712345678' }, NOW);
    return { ...d, ask };
  };

  it('its own key only where the person said it is theirs, and the business their phone had open', () => {
    const once = connect(inBusiness, 'business');
    const said = once.service.collect(once.ask.secret, NOW);
    expect(said).toMatchObject({ state: 'connected', openAt: 'ent_1', signIn: { personDid: NJERI } });
    expect([said.device, said.who, once.did]).toEqual([undefined, undefined, ['pin', 'computer:Edge, Windows:false']]);
    const kept = connect(consumer, 'business', true);
    const theirs = kept.service.collect(kept.ask.secret, NOW);
    expect([theirs.device, theirs.who, theirs.openAt, kept.did[1]]).toEqual(['dvc_the-computers', '712345678', undefined, 'computer:Edge, Windows:true']);
  });

  it('a fleet’s office session, in the person’s name and marked with the computer — and none once they left the office', () => {
    const d = connect(office, 'fleet');
    const { signIn } = d.service.collect(d.ask.secret, NOW);
    const claims = JSON.parse((signIn as { token: { access_token: string } }).token.access_token);
    expect(claims).toMatchObject({ role: 'fleet_manager', did: 'did:fleet', personDid: NJERI, revocationKey: NJERI, actorName: 'Njeri', computer: expect.stringMatching(/^cmp_/) });
    const left = connect(office, 'fleet', true, { officeStill: false });
    expect(codeOf(() => left.service.collect(left.ask.secret, NOW))).toBe('AUTH_FAILED');
    expect(left.did).toEqual(['pin']);
  });

  it('a shop’s own sign-in, by its password', () => {
    const d = connect(shop, 'agent', true);
    expect(d.service.collect(d.ask.secret, NOW)).toMatchObject({ state: 'connected', device: 'dvc_shop-computer', signIn: { did: 'did:shop', email: 'kona@shop.example' } });
    // For this one time: no key of its own, so nothing on that computer opens the shop again.
    const once = connect(shop, 'agent');
    const said = once.service.collect(once.ask.secret, NOW);
    expect(said).toMatchObject({ state: 'connected', signIn: { did: 'did:shop' } });
    expect(JSON.stringify(said)).not.toContain('dvc_');
  });

  it('2026-12-31 — the store of somebody who sells in a chat, by their own phone and PIN: marked with the computer, and none once it is theirs no more', () => {
    const go = (over = {}) => {
      const d = desk(over);
      const ask = d.service.ask('vendor', 'Edge, Windows', NOW);
      // Their phone's key is their own as a person: no account's.
      expect(d.service.look(seller, ask.code, ['dvc_other', PHONE], NOW)).toEqual({ app: 'vendor', name: 'Edge, Windows', fits: true, which: 1 });
      expect(codeOf(() => d.service.connect(seller, { code: ask.code, devices: ['dvc_shop'], secret: '48261' }, NOW))).toBe('DEVICE_NOT_KNOWN');
      expect(codeOf(() => d.service.connect(seller, { code: ask.code, devices: [PHONE], secret: 'duka' }, NOW))).toBe('PIN_WRONG');
      d.service.connect(seller, { code: ask.code, devices: [PHONE], secret: '48261', keep: true, who: '+254712345678' }, NOW);
      return { ...d, ask };
    };
    const d = go();
    const said = d.service.collect(d.ask.secret, NOW);
    expect(said).toMatchObject({ state: 'connected', device: 'dvc_the-computers', who: '+254712345678', signIn: { vendorId: 'ven_hana', did: 'did:hana', name: 'Hana Fashion', seller: true, token: { access_token: expect.stringMatching(/^t-vendor-cmp_/) } } });
    expect(JSON.stringify(said)).not.toContain('never');
    const left = go({ storeStill: false });
    expect(codeOf(() => left.service.collect(left.ask.secret, NOW))).toBe('AUTH_FAILED');
    expect(left.did).toEqual(['pin']);
    expect([d.service.disconnect(seller, 'cmp_hers'), d.ended]).toEqual([{ disconnected: true }, ['cmp_hers']]);
  });

  it('is ended by whose it is, and by nobody else', () => {
    const { service, ended } = desk();
    expect(service.disconnect(consumer, 'cmp_hers')).toEqual({ disconnected: true });
    expect(service.disconnect(consumer, 'cmp_somebody-elses')).toEqual({ disconnected: false });
    expect(service.disconnect(shop, 'cmp_hers')).toEqual({ disconnected: false });
    expect(codeOf(() => service.disconnect(staff, 'cmp_hers'))).toBe('FORBIDDEN');
    expect(ended).toEqual(['cmp_hers']);
  });
});

describe('a computer among a person’s phones and browsers', () => {
  const computer = (kept: boolean): LinkedComputer => ({ id: kept ? 'cmp_mine' : 'cmp_once', name: 'Chrome, Windows', kept });

  it('is remembered as long as any phone, or gone within the day; forgotten by its id, and only its own person’s', () => {
    const book = new DeviceBook(new Map());
    const mine = book.add(NJERI, NOW, computer(true));
    const once = book.add(NJERI, NOW, computer(false));
    const phone = book.add(NJERI, NOW);
    expect([mine, once, phone].map((key) => book.computerOf(NJERI, key, NOW))).toEqual(['cmp_mine', 'cmp_once', undefined]);
    expect(book.list(NJERI, phone, NOW).map((d) => d.computer?.id ?? (d.here ? 'here' : '')).sort()).toEqual(['cmp_mine', 'cmp_once', 'here']);
    const later = NOW + COMPUTER_ONCE_MS + 1;
    expect([mine, once, phone].map((key) => book.knows(NJERI, key, later))).toEqual([true, false, true]);
    expect(book.knows(NJERI, mine, NOW + (DEVICE_UNUSED_DAYS + 1) * 86_400_000)).toBe(false);
    const again = new DeviceBook(new Map());
    const hers = again.add(NJERI, NOW, computer(true));
    expect([again.forgetComputer('did:glos:baraka', 'cmp_mine'), again.forgetComputer(NJERI, ''), again.knows(NJERI, hers, NOW)]).toEqual([false, false, true]);
    expect([again.forgetComputer(NJERI, 'cmp_mine'), again.knows(NJERI, hers, NOW)]).toEqual([true, false]);
  });
});

describe('what a computer says it is', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', 'Chrome, Windows'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', 'Edge, Windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15', 'Safari, Mac'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', 'Firefox, Linux'],
    [undefined, ''],
    ['curl/8', ''],
  ])('%s', (ua, name) => expect(computerNameOf(ua)).toBe(name));
});
