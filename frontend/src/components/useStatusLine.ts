import { useTranslation } from 'react-i18next';

import type { TableStatus } from '@/lib/insights';

/** "In the playoff places, 2 wins clear of 9th" and friends: a table position said in plain words. */
export function useStatusLine() {
  const { t } = useTranslation();
  return (s: TableStatus) => {
    const n = Math.abs(s.zone === 'relegation' ? s.safetyGap : s.playoffGap);
    if (s.zone === 'playoffs') return n ? t('insight.inPlayoffs', { count: n }) : t('insight.inPlayoffsLevel');
    if (s.zone === 'relegation') return n ? t('insight.inRelegation', { count: n }) : t('insight.inRelegationLevel');
    return n ? t('insight.outPlayoffs', { count: n }) : t('insight.outPlayoffsLevel');
  };
}
