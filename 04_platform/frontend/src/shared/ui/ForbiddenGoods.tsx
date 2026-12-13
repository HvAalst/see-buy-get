import { Card } from './Card';
import { CheckGate } from './CheckGate';
import { useT } from '../i18n';

/**
 * 2026-12-13 — GOODS WE NEVER CARRY (backend forbidden-goods.ts; the UPU Convention's prohibitions as the baseline every post
 * keeps). Not in any parcel, to any place. Asked where a person makes a parcel: in the Send app the sender ticks that nothing
 * in it is on the list; at a walk-up the counter asks the sender and ticks that they said so. The server refuses either unsaid.
 */
export const FORBIDDEN_GOODS = [
  'common.forbidden.explosives',
  'common.forbidden.flammable',
  'common.forbidden.poison',
  'common.forbidden.drugs',
  'common.forbidden.animals',
  'common.forbidden.money',
  'common.forbidden.fake',
] as const;

export function ForbiddenGoods({ said, onChange, asker = 'sender' }: { said: boolean; onChange: (said: boolean) => void; asker?: 'sender' | 'counter' }) {
  const t = useT();
  return (
    <Card title={t('common.forbidden.title')} tone="soft">
      <p class="hint">{t('common.forbidden.lede')}</p>
      <ul class="bullets">
        {FORBIDDEN_GOODS.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ul>
      <CheckGate items={[{ key: 'none', label: t(asker === 'counter' ? 'common.forbidden.asked' : 'common.forbidden.none') }]} checked={said ? ['none'] : []} onChange={(keys) => onChange(keys.length > 0)} />
    </Card>
  );
}
