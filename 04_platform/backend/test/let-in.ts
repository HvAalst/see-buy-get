/**
 * 2027-01-01 — LET IN AS STAFF DO IT OUTSIDE A SANDBOX (join-desk.types.ts): what the card, the licence and the place say beside what they told
 * us, all of it the same. For the suites that run a server as it would be live, where one press no longer lets anybody in.
 */
export const joiningAt = (kind: 'shop' | 'hub' | 'driver', id: string): string => `/v1/sbg/joining/${encodeURIComponent(`${kind}~${id}`)}/let-in`;

export const allTheSame = (idNumber?: string, licenceUntil = '2099-12-31') => ({
  sameName: true,
  ...(idNumber ? { numberEnd: idNumber.slice(-4) } : {}),
  idValid: 'yes' as const,
  licenceSame: true,
  placeSame: true,
  licenceUntil,
});
