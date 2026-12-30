import { useT } from '../i18n';
import { Card, Icon } from '../ui';
import { practiceHref, type PracticeFacts } from './learn';

/**
 * 2026-12-30 — WHILE A FLEET'S PAPERS ARE CHECKED (the owner, waiting for theirs: "Do fleet owners also get a training?"). They do, and it
 * stood on the dashboard of an app that stays closed until the papers are approved and the bond is recorded: whoever had the time had
 * no way to it. Its practice round needs no sign-in and reaches nothing (practice-boot.ts), so it is offered where a fleet waits: at the
 * end of the sign-up, on the list of what was signed up, and in the Fleet app's own list of fleets. The lesson with its test
 * follows in the app, under Learn.
 */
export function WhileWaiting({ country, currency }: PracticeFacts) {
  const t = useT();
  return (
    <Card title={t('waiting.title')}>
      <p class="card__note">{t('waiting.fleet.says')}</p>
      <a class="btn btn--outline btn--full" style="margin-top:14px" href={practiceHref('manager', null, { country, currency }, '/fleet/')} data-while-waiting>
        <Icon name="play" size={20} class="btn__ic" />
        <span>{t('waiting.fleet.open')}</span>
      </a>
    </Card>
  );
}
