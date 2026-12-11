import { ClearingExpirySweeper } from './clearing-expiry.sweeper';
import type { ClearingLicenceService } from './clearing-licence.service';
import type { ClearingMandateService } from './clearing-mandate.service';

/**
 * 2026-12-11 — the sweep that warns before a licence or an authorisation runs out (part 3's weaknesses): it asks both, at the
 * same moment, and says how many were told. What each tells is its own spec's (clearing-licence, clearing-mandate).
 */
describe('the clearing expiry sweep', () => {
  it('asks the licences and the authorisations at the same moment, and counts what each told', () => {
    const licences = { warnRunningOut: jest.fn(() => 2) };
    const mandates = { warnRunningOut: jest.fn(() => 1) };
    const sweeper = new ClearingExpirySweeper(licences as unknown as ClearingLicenceService, mandates as unknown as ClearingMandateService);
    const now = Date.parse('2026-12-11T10:00:00Z');
    expect(sweeper.sweep(now)).toEqual({ licences: 2, mandates: 1 });
    expect(licences.warnRunningOut).toHaveBeenCalledWith(now);
    expect(mandates.warnRunningOut).toHaveBeenCalledWith(now);
  });

  it('runs a minute after start, then every hour, and stops with the server', () => {
    jest.useFakeTimers();
    try {
      const licences = { warnRunningOut: jest.fn(() => 0) };
      const sweeper = new ClearingExpirySweeper(licences as unknown as ClearingLicenceService);
      sweeper.onApplicationBootstrap();
      jest.advanceTimersByTime(59_000);
      expect(licences.warnRunningOut).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1_000);
      expect(licences.warnRunningOut).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(3_600_000);
      expect(licences.warnRunningOut).toHaveBeenCalledTimes(2);
      sweeper.onModuleDestroy();
      jest.advanceTimersByTime(3_600_000);
      expect(licences.warnRunningOut).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });
});
