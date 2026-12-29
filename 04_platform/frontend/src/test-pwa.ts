/**
 * 2026-12-29 — THE SERVICE WORKER'S MODULE, IN A TEST. `virtual:pwa-register/preact` is made by the build and is no file, so a test
 * that draws a whole app (apps/partner/learn/practice-runs.test.tsx) could not be read at all. Here: no new version waits, and
 * nothing is registered. Only vitest.config.ts points at this; it is part of no app.
 */
export function useRegisterSW() {
  return { needRefresh: [false, () => undefined] as const, offlineReady: [false, () => undefined] as const, updateServiceWorker: async () => undefined };
}
