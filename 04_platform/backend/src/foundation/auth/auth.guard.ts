import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { IS_PUBLIC_KEY } from './public.decorator';
import { MIN_TIER_KEY, ROLES_KEY, SCOPES_KEY, SIGNED_IN_KEY } from './scopes.decorator';
import { hasScope } from './actor-scopes';
import { staffNetworkAllows } from './staff-network';
import { SETUP_KEY_KEY, isStaffAccount, setupKeyOutsideSandbox } from './setup-key';
import { STAFF_OUTSIDE_SANDBOX_KEY } from './engine-surface';
import { staffAreaOf, staffMay, staffRefusal } from './staff-roles';
import { staffGateHolds } from './staff-gate';
import { DEVELOPER_ONLY, FOR_THE_DEVELOPER_KEY, isStoreDeveloper } from './for-the-developer';
import { AT_THE_COUNTER_KEY, OWNER_ONLY, isShopStaff } from './at-the-counter';
import { FOR_THE_WALL_KEY, WALL_ONLY, isWallScreen } from './for-the-wall';
import { TO_LOOK_ALONG_KEY, isLookingAlong, readsOnly } from './looking-along';
import { isSandbox } from '../runtime/sandbox';
import { ActorRole, IntrospectionResult } from './auth.types';
import { Tier } from '../data-firewall/data-firewall.types';
import { refused } from '../../modules/pudo/notice-words/refuse';
import { said } from '../../modules/pudo/notice-words/say';

/** What a route with nothing written on it is told. Said to staff as well: nobody looked at it, so it is nobody's. */
export const NOBODY_SAID = 'This route does not say who it is for, so it is open to nobody';

/**
 * The ONE global guard (T-006, extended in S3). It authenticates, then authorizes — in a single
 * APP_GUARD. A second APP_GUARD would run in module-registration order and could see request.auth
 * undefined and fail OPEN, so roles/scopes/tier are folded in here after the claims are populated.
 */
/**
 * 2026-12-08 — WHO A RATE LIMIT COUNTS (hub plan part 0): a signed-in caller as their account; one of an account's people,
 * signed in as themselves, as that person, with the account as a whole as the ceiling over all of them (RateLimitGuard).
 */
export function rateKeysOf(auth: Pick<IntrospectionResult, 'did' | 'personDid'>): { key?: string; ceiling?: string } {
  if (!auth.did) return {};
  if (auth.personDid && auth.personDid !== auth.did) return { key: `did:${auth.did}:person:${auth.personDid}`, ceiling: `did:${auth.did}:all` };
  return { key: `did:${auth.did}` };
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];

    // THE ENGINE UNDERNEATH (engine-surface.ts): outside a sandbox its own routes are for network staff only — one
    // marked @Public included, so that mark is read before "public" is.
    const engine = !isSandbox() && this.reflector.getAllAndOverride<boolean>(STAFF_OUTSIDE_SANDBOX_KEY, targets) === true;

    if (!engine && this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    // --- authenticate ---
    const request = context.switchToHttp().getRequest<Request & { auth?: IntrospectionResult; sbgRateKey?: string; sbgRateCeilingKey?: string }>();
    const token = AuthGuard.extractBearer(request.header('authorization'));
    if (!token) throw new UnauthorizedException('Missing Bearer token');

    const auth = this.authService.introspect(token);
    if (!auth.active) throw new UnauthorizedException(`Inactive token: ${auth.reason ?? 'unknown'}`);
    request.auth = auth;
    // 2026-12-04 — a signed-in caller is counted as themselves by a route's rate limit (RateLimitGuard), not by the address
    // they call from: shops on one mobile network share an address, and one of them trying codes must not stop the rest.
    // 2026-12-08 — and one of a hub's or a shop's people, signed in as themselves, as THEMSELVES (hub plan part 0): ten people
    // on one hub's floor shared one count, so the tenth scan in a busy minute was refused for all of them. The account's own
    // sign-in keeps its key; the guard also counts the account as a whole (sbgRateCeilingKey), the ceiling over all its people.
    const keys = rateKeysOf(auth);
    if (keys.key) request.sbgRateKey = keys.key;
    if (keys.ceiling) request.sbgRateCeilingKey = keys.ceiling;
    // A staff token works only from where staff work, when a deployment says where that is (GLOS_STAFF_NETWORKS).
    // 2026-12-29 — and so does the look they take along in a partner's app, which is theirs.
    if ((auth.role === 'operator' || isLookingAlong(auth)) && !staffNetworkAllows(request.ip)) throw refused('FORBIDDEN', said('refuse.staffNetwork.onlyFromStaffNetworks'));
    // THE SETUP KEY IS NOBODY. Outside a sandbox it sets network staff up and does nothing else: refused here, before
    // any role or scope is read, on every route that is not marked for it — the unlabelled ones included.
    if (setupKeyOutsideSandbox(auth) && !this.reflector.getAllAndOverride<boolean>(SETUP_KEY_KEY, targets)) {
      throw new ForbiddenException('The setup key only sets network staff up. Sign in with a staff account of your own for everything else.');
    }

    if (engine && !isStaffAccount(auth)) throw new ForbiddenException('Outside a sandbox this part of the server is for network staff only.');

    // --- authorize ---
    const requiredRoles = this.reflector.getAllAndOverride<ActorRole[]>(ROLES_KEY, targets);
    const requiredScopes = this.reflector.getAllAndOverride<string[]>(SCOPES_KEY, targets);
    const minTier = this.reflector.getAllAndOverride<Tier>(MIN_TIER_KEY, targets);
    // "Anybody signed in" is a policy too, when it is written down (@SignedIn): the route was looked at.
    const signedIn = this.reflector.getAllAndOverride<boolean>(SIGNED_IN_KEY, targets) === true;
    const labelled = Boolean(requiredRoles?.length || requiredScopes?.length || minTier || signedIn);
    const engineMarked = this.reflector.getAllAndOverride<boolean>(STAFF_OUTSIDE_SANDBOX_KEY, targets) === true;

    // THE DOOR, TURNED ROUND. A route with nothing written on it used to be let in with any valid sign-in and
    // trusted to decide inside; a setting could refuse it instead and was never switched on. Every route of the
    // product now says who it is for (modules/pudo/who-is-calling.spec.ts reads all of them), so one that says
    // nothing is one nobody looked at, and it is refused — to staff too. The engine underneath is the one exception,
    // and its own mark makes it: staff-only outside a sandbox (above), and on a laptop the demo it always was.
    if (!labelled && !engineMarked) throw new ForbiddenException(`${NOBODY_SAID}. It needs @Public, @Roles, @Scopes or @SignedIn.`);

    // 2026-12-09 — A HUB'S WALL SCREEN (for-the-wall.ts) signs in as the hub with a key that names nobody: let through the wall
    // board's doors and no other — asked before anything else can let it in, the engine's unwritten routes included. Read off the
    // handler alone, as the counter's mark is.
    if (isWallScreen(auth) && this.reflector.get<boolean>(FOR_THE_WALL_KEY, context.getHandler()) !== true) throw new ForbiddenException(WALL_ONLY);

    // 2026-12-29 — A MEMBER OF STAFF LOOKING ALONG IN A PARTNER'S APP (looking-along.ts) signs in as the partner: let through a door
    // marked for it, and only to read. Asked before anything else can let it in, off the handler alone, as the wall's mark is.
    if (isLookingAlong(auth) && (!readsOnly(request.method) || this.reflector.get<boolean>(TO_LOOK_ALONG_KEY, context.getHandler()) !== true)) {
      throw refused('FORBIDDEN', said('refuse.partnerLook.readOnly'), { reason: 'looking' });
    }

    // Round 38 — A MEMBER OF STAFF HOLDS ROLES (staff-roles.ts; the user: "Four roles"): each door staff pass is for
    // support, vetting, money or administration — or any of them — and a named member of staff passes only theirs. Asked
    // before any other label lets them through, the engine's unwritten routes included; a door the table does not name is
    // nobody's.
    if (isStaffAccount(auth)) {
      const area = staffAreaOf(context);
      if (!staffMay(auth.staffRoles, area)) throw new ForbiddenException(staffRefusal(area));
      // 2026-12-14 — and a vetting or money door opens once its role's lesson is passed (staff-gate.ts). Said with the lesson
      // and the way back: Training is a door of their own, always open, and an administrator can give more time.
      const owed = staffGateHolds(auth, area);
      if (owed) throw refused('FORBIDDEN', said('refuse.training.passFirst', { lesson: owed.title, minutes: owed.minutes }), { reason: 'training', moduleId: owed.moduleId });
    }

    // The engine's unwritten routes: past the marks above, open — to staff anywhere else, to a sign-in on a laptop.
    if (!labelled) return true;

    // THE PEOPLE AT A SHOP'S COUNTER (at-the-counter.ts) sign in as the shop: let through only a door marked for them.
    // Read off the handler alone — a mark on a whole controller would open a route added to it later without anybody deciding.
    if (isShopStaff(auth) && this.reflector.get<boolean>(AT_THE_COUNTER_KEY, context.getHandler()) !== true) throw new ForbiddenException(OWNER_ONLY);
    // 2026-11-15 — A STORE'S DEVELOPER (for-the-developer.ts) signs in as the store: through a door marked for them, and no other.
    if (isStoreDeveloper(auth) && this.reflector.get<boolean>(FOR_THE_DEVELOPER_KEY, context.getHandler()) !== true) throw new ForbiddenException(DEVELOPER_ONLY);

    // Operator satisfies everything — the `*` scope is granted only to operator tokens.
    const isOperator = auth.role === 'operator' || hasScope(auth.scopes, '*');
    if (isOperator) return true;

    if (requiredRoles?.length && (!auth.role || !requiredRoles.includes(auth.role))) {
      throw new ForbiddenException(`Requires role: ${requiredRoles.join(' | ')}`);
    }
    if (minTier && (auth.tier ?? 0) < minTier) {
      throw new ForbiddenException(`Requires assurance tier ${minTier}`);
    }
    if (requiredScopes?.length) {
      const missing = requiredScopes.filter((s) => !hasScope(auth.scopes, s));
      if (missing.length) throw new ForbiddenException(`Missing scope: ${missing.join(', ')}`);
    }
    return true;
  }

  private static extractBearer(header?: string): string | null {
    if (!header) return null;
    const [scheme, value] = header.split(' ');
    return scheme?.toLowerCase() === 'bearer' && value ? value : null;
  }
}
