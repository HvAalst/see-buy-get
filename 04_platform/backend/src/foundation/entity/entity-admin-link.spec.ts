import { Test } from '@nestjs/testing';
import { EntityService } from './entity.service';
import { COMPANY_FIRST_LINK_HOURS, COMPANY_FORGOT_AGAIN_MS, COMPANY_FORGOT_LINK_MINUTES, EntityAdminService } from './entity-admin.service';
import { AuthService } from '../auth/auth.service';
import { DidService } from '../did/did.service';
import { LedgerService } from '../ledger/ledger.service';
import { LEDGER_ADAPTER } from '../ledger/ledger.types';
import { InMemoryLedgerAdapter } from '../ledger/in-memory-ledger.adapter';
import { EventBus } from '../events/event-bus.service';
import { OperationalStore } from '../data-firewall/operational-store.service';
import { MailService } from '../mail/mail.service';
import { renderMail } from '../mail/mail.templates';
import { GlosError } from '../http/glos-error';
import { EntityAdmin } from './entity.types';

/**
 * 2026-12-25 — A COMPANY'S ADMINISTRATOR CHOOSES THEIR OWN PASSWORD, BY A LINK IN THEIR EMAIL.
 *
 * The owner made a login for themselves in the console, was shown no password, closed the box, and had no way in; they
 * took the login away to make it again and were told the address was taken. Their words: "the password can stay until it
 * has been changed by the new member and a forgot password link should be emailed".
 *
 * What these hold: the first email carries a link (two days, once) beside the first password, which works until the
 * holder has chosen their own; the link can be sent again until then; "Forgot your password?" sends one for an hour and
 * answers the same whatever was typed; and a login taken away leaves its address free.
 */
describe('a company administrator’s password, by a link', () => {
  const T0 = Date.parse('2026-12-25T09:00:00Z');
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const tokenOf = (link: string | undefined) => String(link).split('#password=')[1];
  const codeOf = (act: () => unknown): string | undefined => {
    try {
      act();
    } catch (err) {
      return (err as GlosError).code;
    }
    return undefined;
  };

  const build = async () => {
    const sent: Array<{ template: string; to: string; params: Record<string, unknown> }> = [];
    const moduleRef = await Test.createTestingModule({
      providers: [
        EntityService, EntityAdminService, AuthService, DidService, LedgerService, EventBus, OperationalStore,
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        { provide: MailService, useValue: { send: async (template: string, to: { address: string }, params: Record<string, unknown>) => (sent.push({ template, to: to.address, params }), true) } },
      ],
    }).compile();
    const entities = moduleRef.get(EntityService);
    entities.seed();
    const mails = (template: string) => sent.filter((m) => m.template === template);
    return { admins: moduleRef.get(EntityAdminService), auth: moduleRef.get(AuthService), entities, ke: entities.requireForJurisdiction('KE').entityId, et: entities.requireForJurisdiction('ET').entityId, sent, mails };
  };

  describe('a new login', () => {
    it('is emailed a link to choose a password, good for two days — and says so in what the list reads', async () => {
      const { admins, ke, mails } = await build();
      const made = admins.create(ke, { email: 'Ann@sbg.test', name: 'Ann Wanjiru' }, { byStaff: {} }, undefined, T0);
      expect(made.link).toMatch(/#password=[\w-]{32}$/);
      expect(made).toMatchObject({ passwordNotChosen: true, passwordLinkUntil: new Date(T0 + COMPANY_FIRST_LINK_HOURS * HOUR).toISOString() });
      expect(COMPANY_FIRST_LINK_HOURS).toBe(48);
      // The email carries the very link, and how long it works.
      const [mail] = mails('company-admin-added');
      expect(mail.to).toBe('ann@sbg.test');
      expect(mail.params).toMatchObject({ link: made.link, hours: 48 });
      const text = renderMail('company-admin-added', mail.params as never).text;
      expect(text).toContain(made.link);
      expect(text).toContain('Choose your own password with the button below. The link works once, for 48 hours.');
      // The list says the same, and never the link or anything it could be worked out from.
      const [listed] = admins.list(ke);
      expect(Object.keys(listed).sort()).toEqual(['adminId', 'createdAt', 'email', 'entityId', 'name', 'passwordLinkUntil', 'passwordNotChosen'].sort());
      expect(JSON.stringify([admins.list(ke), admins.listForStaff(ke)])).not.toContain(tokenOf(made.link));
      expect(JSON.stringify([admins.list(ke), admins.listForStaff(ke)])).not.toMatch(/"link"|"hash"|"salt"/);
    });

    it('signs in with the first password until its holder has chosen their own — then only with their own', async () => {
      const { admins, ke, mails } = await build();
      const made = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann Wanjiru' }, { byStaff: {} }, undefined, T0);
      // Handed over in person, the first password works: the link is the way in when it was not.
      expect(admins.login('ann@sbg.test', made.temporaryPassword).name).toBe('Ann Wanjiru');
      expect(admins.passwordLinkFor(tokenOf(made.link), T0 + HOUR)).toEqual({ email: 'ann@sbg.test', name: 'Ann Wanjiru', company: 'SeeBuyGet Kenya', first: true });
      expect(admins.choosePassword(tokenOf(made.link), 'a-much-longer-one', T0 + HOUR)).toEqual({ ok: true, email: 'ann@sbg.test' });
      expect(codeOf(() => admins.login('ann@sbg.test', made.temporaryPassword))).toBe('AUTH_FAILED');
      expect(admins.login('ann@sbg.test', 'a-much-longer-one').name).toBe('Ann Wanjiru');
      // Chosen: the list no longer offers a link, and the holder is told the password changed, with their own way back.
      expect(admins.list(ke)[0]).not.toHaveProperty('passwordNotChosen');
      expect(admins.list(ke)[0]).not.toHaveProperty('passwordLinkUntil');
      expect(mails('password-changed')[0].params).toMatchObject({ email: 'ann@sbg.test', app: 'console', recovery: 'self-link' });
    });

    it('the link works once, and not after its two days', async () => {
      const { admins, ke } = await build();
      const ann = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0);
      const joe = admins.create(ke, { email: 'joe@sbg.test', name: 'Joe' }, { byStaff: {} }, undefined, T0);
      admins.choosePassword(tokenOf(ann.link), 'a-much-longer-one', T0 + HOUR);
      expect(() => admins.passwordLinkFor(tokenOf(ann.link), T0 + HOUR)).toThrow(/has been used, or it has lapsed/);
      expect(codeOf(() => admins.choosePassword(tokenOf(ann.link), 'another-long-one-9', T0 + HOUR))).toBe('WINDOW_EXPIRED');
      expect(admins.login('ann@sbg.test', 'a-much-longer-one').name).toBe('Ann');
      // Joe's: good to the last moment of the second day, and not after.
      expect(admins.passwordLinkFor(tokenOf(joe.link), T0 + 48 * HOUR - 1).name).toBe('Joe');
      expect(codeOf(() => admins.passwordLinkFor(tokenOf(joe.link), T0 + 48 * HOUR))).toBe('WINDOW_EXPIRED');
      expect(codeOf(() => admins.choosePassword(tokenOf(joe.link), 'a-much-longer-one', T0 + 48 * HOUR))).toBe('WINDOW_EXPIRED');
      // A made-up link, and none, get the same answer.
      expect(codeOf(() => admins.passwordLinkFor('not-a-link-anybody-was-sent', T0))).toBe('WINDOW_EXPIRED');
      expect(codeOf(() => admins.passwordLinkFor('', T0))).toBe('WINDOW_EXPIRED');
    });

    it('a password that will not do is refused, and the link still works', async () => {
      const { admins, ke } = await build();
      const made = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0);
      const token = tokenOf(made.link);
      expect(() => admins.choosePassword(token, 'short', T0 + HOUR)).toThrow(/at least 10 characters/);
      expect(codeOf(() => admins.choosePassword(token, '1234567890', T0 + HOUR))).toBe('PASSWORD_GUESSABLE');
      // Nothing changed: the first password still works, and so does the link.
      expect(admins.login('ann@sbg.test', made.temporaryPassword).name).toBe('Ann');
      expect(admins.choosePassword(token, 'a-much-longer-one', T0 + HOUR).ok).toBe(true);
    });
  });

  describe('send the link again', () => {
    it('a new link to the login’s own address: the one before stops working', async () => {
      const { admins, ke, et, mails } = await build();
      const made = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0);
      const again = admins.sendLink(ke, made.adminId, T0 + 50 * HOUR);
      expect(again.link).not.toBe(made.link);
      expect(again).toMatchObject({ passwordNotChosen: true, passwordLinkUntil: new Date(T0 + 98 * HOUR).toISOString() });
      const [mail] = mails('company-password-link');
      expect(mail.to).toBe('ann@sbg.test');
      expect(mail.params).toMatchObject({ why: 'again', hours: 48, link: again.link, company: 'SeeBuyGet Kenya' });
      const text = renderMail('company-password-link', mail.params as never).text;
      expect(text).toContain(again.link);
      expect(text).toContain('The link sent before no longer works.');
      expect(text).toContain('The link works once, for 48 hours.');
      expect(codeOf(() => admins.passwordLinkFor(tokenOf(made.link), T0 + 50 * HOUR))).toBe('WINDOW_EXPIRED');
      expect(admins.passwordLinkFor(tokenOf(again.link), T0 + 51 * HOUR).first).toBe(true);
      // Another company's hand reaches nobody here.
      expect(() => admins.sendLink(et, made.adminId, T0 + 51 * HOUR)).toThrow(/No such administrator/);
    });

    it('is refused once the holder has chosen a password — they ask for themselves — and for a login taken away', async () => {
      const { admins, ke, mails } = await build();
      const ann = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0);
      admins.choosePassword(tokenOf(ann.link), 'a-much-longer-one', T0 + HOUR);
      expect(codeOf(() => admins.sendLink(ke, ann.adminId, T0 + 2 * HOUR))).toBe('INVALID_STATE');
      expect(() => admins.sendLink(ke, ann.adminId, T0 + 2 * HOUR)).toThrow(/Forgot your password\?/);
      const joe = admins.create(ke, { email: 'joe@sbg.test', name: 'Joe' }, { byStaff: {} }, undefined, T0);
      admins.revoke(ke, joe.adminId);
      expect(() => admins.sendLink(ke, joe.adminId, T0 + 2 * HOUR)).toThrow(/No such administrator/);
      expect(mails('company-password-link')).toHaveLength(0);
      // The first password changed by hand counts as chosen too.
      const sam = admins.create(ke, { email: 'sam@sbg.test', name: 'Sam' }, { byStaff: {} }, undefined, T0);
      admins.changePassword('sam@sbg.test', sam.temporaryPassword, 'a-much-longer-one');
      expect(codeOf(() => admins.sendLink(ke, sam.adminId, T0 + 2 * HOUR))).toBe('INVALID_STATE');
      // …and the link from the first email died with that change.
      expect(codeOf(() => admins.passwordLinkFor(tokenOf(sam.link), T0 + 2 * HOUR))).toBe('WINDOW_EXPIRED');
    });
  });

  describe('“Forgot your password?”', () => {
    it('one answer whatever was typed: a link is sent only to a sign-in that works', async () => {
      const { admins, ke, sent, mails } = await build();
      const ann = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0);
      admins.choosePassword(tokenOf(ann.link), 'a-much-longer-one', T0 + HOUR);
      const joe = admins.create(ke, { email: 'joe@sbg.test', name: 'Joe' }, { byStaff: {} }, undefined, T0);
      admins.revoke(ke, joe.adminId);
      const before = sent.length;
      // Nobody's address, one taken away, and nothing typed: the same answer, and no email.
      expect(admins.forgot('nobody@sbg.test', T0 + 2 * HOUR)).toEqual({ ok: true });
      expect(admins.forgot('joe@sbg.test', T0 + 2 * HOUR)).toEqual({ ok: true });
      expect(admins.forgot('', T0 + 2 * HOUR)).toEqual({ ok: true });
      expect(sent).toHaveLength(before);
      // A sign-in that works: the same answer — never the link, not even in a sandbox — and the email.
      expect(admins.forgot(' Ann@SBG.test ', T0 + 2 * HOUR)).toEqual({ ok: true });
      const [mail] = mails('company-password-link');
      expect(mail.to).toBe('ann@sbg.test');
      expect(mail.params).toMatchObject({ why: 'forgot', minutes: 60, company: 'SeeBuyGet Kenya', name: 'Ann' });
      expect(COMPANY_FORGOT_LINK_MINUTES).toBe(60);
      const text = renderMail('company-password-link', mail.params as never).text;
      expect(text).toContain(String(mail.params.link));
      expect(text).toContain('The link works once, for 60 minutes. Your password stays as it is until you choose a new one.');
      expect(text).toContain('Did you not ask for this?');
    });

    it('the link opens the sign-in: an hour, once; the old password stops and every session ends', async () => {
      const { admins, auth, ke, mails } = await build();
      const ann = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0);
      admins.choosePassword(tokenOf(ann.link), 'a-much-longer-one', T0 + HOUR);
      const session = admins.login('ann@sbg.test', 'a-much-longer-one').token.access_token;
      const asked = T0 + 5 * HOUR;
      admins.forgot('ann@sbg.test', asked);
      const token = tokenOf(String(mails('company-password-link')[0].params.link));
      // Asked for, and not used yet: the password they have still works.
      expect(admins.login('ann@sbg.test', 'a-much-longer-one').name).toBe('Ann');
      expect(admins.passwordLinkFor(token, asked + 60 * MIN - 1)).toEqual({ email: 'ann@sbg.test', name: 'Ann', company: 'SeeBuyGet Kenya', first: false });
      expect(codeOf(() => admins.passwordLinkFor(token, asked + 60 * MIN))).toBe('WINDOW_EXPIRED');
      expect(admins.choosePassword(token, 'the-new-one-they-chose', asked + 10 * MIN)).toEqual({ ok: true, email: 'ann@sbg.test' });
      expect(codeOf(() => admins.login('ann@sbg.test', 'a-much-longer-one'))).toBe('AUTH_FAILED');
      expect(admins.login('ann@sbg.test', 'the-new-one-they-chose').name).toBe('Ann');
      expect(auth.introspect(session)).toMatchObject({ active: false, reason: 'revoked' });
      expect(codeOf(() => admins.choosePassword(token, 'yet-another-long-one', asked + 11 * MIN))).toBe('WINDOW_EXPIRED');
    });

    it('asked again inside two minutes sends nothing new; after that a new link, and the one before stops working', async () => {
      const { admins, ke, mails } = await build();
      const ann = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0);
      admins.choosePassword(tokenOf(ann.link), 'a-much-longer-one', T0 + HOUR);
      const asked = T0 + 5 * HOUR;
      admins.forgot('ann@sbg.test', asked);
      expect(admins.forgot('ann@sbg.test', asked + COMPANY_FORGOT_AGAIN_MS - 1)).toEqual({ ok: true });
      expect(mails('company-password-link')).toHaveLength(1);
      const first = tokenOf(String(mails('company-password-link')[0].params.link));
      expect(admins.passwordLinkFor(first, asked + MIN).name).toBe('Ann');
      expect(admins.forgot('ann@sbg.test', asked + COMPANY_FORGOT_AGAIN_MS)).toEqual({ ok: true });
      expect(mails('company-password-link')).toHaveLength(2);
      const second = tokenOf(String(mails('company-password-link')[1].params.link));
      expect(second).not.toBe(first);
      expect(codeOf(() => admins.passwordLinkFor(first, asked + 3 * MIN))).toBe('WINDOW_EXPIRED');
      expect(admins.passwordLinkFor(second, asked + 3 * MIN).name).toBe('Ann');
    });

    it('lifts a lock from wrong passwords: the mailbox is the proof', async () => {
      const { admins, ke, mails } = await build();
      const ann = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0);
      admins.choosePassword(tokenOf(ann.link), 'a-much-longer-one', T0);
      for (let i = 0; i < 5; i += 1) expect(() => admins.login('ann@sbg.test', `wrong-${i}`)).toThrow();
      expect(codeOf(() => admins.login('ann@sbg.test', 'a-much-longer-one'))).toBe('PASSWORD_LOCKED');
      // The lock's email says the way back is theirs: the link, not a colleague.
      expect(mails('password-locked')[0].params).toMatchObject({ recovery: 'self-link', app: 'console' });
      expect(renderMail('password-locked', mails('password-locked')[0].params as never).text).toContain('tap “Forgot your password?” on the console’s sign-in screen');
      admins.forgot('ann@sbg.test', Date.now());
      const token = tokenOf(String(mails('company-password-link')[0].params.link));
      admins.choosePassword(token, 'the-new-one-they-chose', Date.now());
      expect(admins.login('ann@sbg.test', 'the-new-one-they-chose').name).toBe('Ann');
    });
  });

  describe('a login taken away', () => {
    it('leaves its address free: the login is made again, and the old record is kept beside it', async () => {
      const { admins, ke } = await build();
      const first = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, { name: 'Brian Ouma', byStaff: true }, T0);
      admins.revoke(ke, first.adminId, { byStaff: {} }, { name: 'Brian Ouma', byStaff: true });
      // What the owner ran into: made again, at once.
      const second = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann Wanjiru' }, { byStaff: {} }, undefined, T0 + HOUR);
      expect(second.adminId).not.toBe(first.adminId);
      expect(admins.list(ke).map((a) => a.adminId)).toEqual([second.adminId]);
      expect(admins.takenAwayForStaff(ke)).toMatchObject([{ adminId: first.adminId, name: 'Ann', revokedBy: { name: 'Brian Ouma', byStaff: true } }]);
      // The old password and the old link open nothing; the new ones do.
      expect(codeOf(() => admins.login('ann@sbg.test', first.temporaryPassword))).toBe('AUTH_FAILED');
      expect(codeOf(() => admins.passwordLinkFor(tokenOf(first.link), T0 + HOUR))).toBe('WINDOW_EXPIRED');
      expect(admins.login('ann@sbg.test', second.temporaryPassword).name).toBe('Ann Wanjiru');
      expect(admins.passwordLinkFor(tokenOf(second.link), T0 + 2 * HOUR).name).toBe('Ann Wanjiru');
    });

    it('taken away twice does nothing the second time — the login made since is untouched', async () => {
      const { admins, ke, mails } = await build();
      const first = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0);
      const gone = admins.revoke(ke, first.adminId);
      const second = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0 + HOUR);
      expect(admins.revoke(ke, first.adminId)).toEqual(gone);
      expect(mails('access-removed')).toHaveLength(1);
      expect(admins.list(ke).map((a) => a.adminId)).toEqual([second.adminId]);
      expect(admins.login('ann@sbg.test', second.temporaryPassword).name).toBe('Ann');
      // Taken away and made a third time: both old records are kept, the newest taken away first.
      admins.revoke(ke, second.adminId);
      const third = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0 + 2 * HOUR);
      expect(admins.takenAwayForStaff(ke).map((a) => a.adminId).sort()).toEqual([first.adminId, second.adminId].sort());
      expect(admins.list(ke).map((a) => a.adminId)).toEqual([third.adminId]);
      expect(admins.nameOf('ann@sbg.test')).toBe('Ann');
    });

    it('a login taken away BEFORE this change — its record still under its address — is moved aside when the login is made again', async () => {
      const { admins, ke, mails } = await build();
      const first = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0);
      // How the owner's own record lies in the store today: taken away, and still kept under the address.
      const kept = (admins as unknown as { admins: Map<string, EntityAdmin> }).admins;
      kept.set('ann@sbg.test', { ...kept.get('ann@sbg.test')!, revokedAt: new Date(T0 + MIN).toISOString(), link: undefined });
      expect(admins.list(ke)).toEqual([]);
      expect(codeOf(() => admins.login('ann@sbg.test', first.temporaryPassword))).toBe('AUTH_FAILED');
      // “Forgot your password?” sends nothing to it: it is nobody's sign-in.
      expect(admins.forgot('ann@sbg.test', T0 + 2 * MIN)).toEqual({ ok: true });
      expect(mails('company-password-link')).toHaveLength(0);

      const second = admins.create(ke, { email: 'ann@sbg.test', name: 'Ann Wanjiru' }, { byStaff: {} }, undefined, T0 + HOUR);
      expect(second.adminId).not.toBe(first.adminId);
      expect(admins.list(ke).map((a) => a.adminId)).toEqual([second.adminId]);
      expect(admins.takenAwayForStaff(ke).map((a) => a.adminId)).toEqual([first.adminId]);
      // The old record is kept whole, under a key of its own; the address now holds the new login.
      expect(kept.get('ann@sbg.test')?.adminId).toBe(second.adminId);
      expect([...kept.values()].filter((a) => a.adminId === first.adminId)).toHaveLength(1);
      expect(admins.login('ann@sbg.test', second.temporaryPassword).name).toBe('Ann Wanjiru');
      expect(codeOf(() => admins.login('ann@sbg.test', first.temporaryPassword))).toBe('AUTH_FAILED');
    });

    it('a working login still keeps its address: a second one on it is refused', async () => {
      const { admins, ke, et } = await build();
      admins.create(ke, { email: 'ann@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0);
      expect(codeOf(() => admins.create(et, { email: 'ANN@sbg.test', name: 'Ann' }, { byStaff: {} }, undefined, T0))).toBe('CONFLICT');
    });
  });
});
