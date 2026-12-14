import { useEffect, useState } from 'preact/hooks';
import { createTrainingApi } from '../../lib/sbg';
import { useT } from '../../shared/i18n';
import { holds } from './staffRoles';
import { GATED_ROLES, gatedLessons, type MyLessonRow } from './training';
import type { TowerActions, TowerState } from './useTowerApp';

/**
 * 2026-12-14 (training, slice 2) — WHEN A LESSON KEEPS ONE'S SCREENS CLOSED, said on every screen of the console, not only
 * on the screen that refuses: "Some of your screens wait for a lesson", with the lesson and one tap to Training. Read only
 * for somebody who holds a role whose screens wait for its lesson (vetting, money); read again on leaving Training, where
 * it may just have been passed. Nothing is said when the server does not answer: the screens themselves still say why.
 */
export function TrainingGateNudge({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const client = actions.client();
  const onTraining = state.screen === 'training';
  const asks = state.creds?.mode === 'staff' && GATED_ROLES.some((r) => holds(state.who?.roles, r));
  const [lessons, setLessons] = useState<string[]>([]);

  useEffect(() => {
    if (!asks || !client || onTraining) return;
    let live = true;
    void createTrainingApi(client.client.sbg)
      .modules()
      .then((r) => {
        const rows = (r as { data?: { items?: MyLessonRow[] } }).data?.items;
        if (live && rows) setLessons(gatedLessons(rows));
      });
    return () => {
      live = false;
    };
  }, [asks, client, onTraining]);

  if (!asks || onTraining || !lessons.length) return null;
  return (
    <p class="cnote twr-nudge" role="status">
      <span>
        <b>{t('tower.training.gate.title')}</b> {t('tower.training.gate.detail', { lessons: lessons.join(', ') })}
      </span>
      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => actions.go('training')}>
        {t('tower.training.gate.open')}
      </button>
    </p>
  );
}
