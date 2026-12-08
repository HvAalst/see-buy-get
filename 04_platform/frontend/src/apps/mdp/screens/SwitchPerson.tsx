import type { StaffSession } from '../../agent/staff';
import { StaffSignIn } from '../../agent/screens/StaffSignIn';
import { mdpConfig } from '../api';
import { HUB_SWITCH_WORDS } from '../staffWords';

/**
 * 2026-12-08 — SWITCHING PERSON on the hub's shared phone (hub plan part 7): the next person's number and PIN, onto this hub only;
 * once in, the floor opens under their name, with no list to tap through. The hub stays signed in meanwhile, and whoever was on
 * the floor stays on it until the next person is in. What the one before kept on the phone with no signal stays theirs, sent when
 * they sign in again (the outbox). "Back to the floor" puts the screen down; so do the phone's Back and the tab bar (app.tsx).
 */
export function SwitchPerson({ hubDid, onCancel, onSession }: { hubDid: string; onCancel: () => void; onSession: (s: StaffSession) => Promise<void> }) {
  return <StaffSignIn place="hub" config={mdpConfig()} words={HUB_SWITCH_WORDS} onlyPlace={hubDid} onBack={onCancel} onSession={onSession} />;
}
