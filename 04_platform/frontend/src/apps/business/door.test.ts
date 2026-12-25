import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { attemptDoorWords, attemptWords } from './screens/LoadDoor';

describe('at the door, as a business reads its load (the user, 2026-10-27: "Business sees attempts")', () => {
  it('says each door the driver could not hand over at: when, why, and the driver’s words', () => {
    expect(attemptWords({ outcome: 'absent', note: 'Gate locked', at: '2026-10-27T08:00:00.000Z' }, t)).toBe('27 Oct at 08:00 UTC — nobody was there to receive it: “Gate locked”');
    expect(attemptWords({ outcome: 'unreachable', at: '2026-10-27T09:30:00.000Z' }, t)).toBe('27 Oct at 09:30 UTC — the driver could not reach the place');
    expect(attemptWords({ outcome: 'refused', at: '2026-10-27T10:00:00.000Z' }, t)).toBe('27 Oct at 10:00 UTC — the receiver refused it');
  });

  /*
   * 2026-12-25 — the weakness: "a failed delivery does not record whether the driver came inside the stated hours". Where the
   * place keeps receiving hours, each attempt says it, with that day's hours: the fact behind who pays for the way back.
   */
  it('says whether the driver was there inside or outside the receiving hours the place keeps, with that day’s hours', () => {
    const at = '2026-10-27T08:00:00.000Z';
    expect(attemptWords({ outcome: 'absent', at, door: { inside: true, from: '08:00', to: '17:00' } }, t)).toBe('27 Oct at 08:00 UTC — nobody was there to receive it · inside the receiving hours the place keeps (08:00–17:00)');
    expect(attemptWords({ outcome: 'absent', note: 'Gate locked', at, door: { inside: false, from: '09:00', to: '12:00' } }, t)).toBe('27 Oct at 08:00 UTC — nobody was there to receive it: “Gate locked” · outside the receiving hours the place keeps (09:00–12:00)');
    // A day the place takes nothing; and a day it takes goods at any hour (it keeps closed days and no week).
    expect(attemptDoorWords({ inside: false }, t)).toBe('on a day the place receives no goods');
    expect(attemptDoorWords({ inside: true }, t)).toBe('on a day the place receives goods at any hour');
    // A place that kept no hours says nothing: never a guess.
    expect(attemptDoorWords(undefined, t)).toBeNull();
  });
});
