import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';

import type { TeamBrief } from '@/api/types';

import { PressableScale } from './motion';

/** Wraps a team name/logo so tapping it opens the team screen; renders plain when there is no team or `disabled` (e.g. the team already on screen). */
export function TeamLink({ team, children, style, disabled, hitSlop = 4 }: { team: Pick<TeamBrief, 'id' | 'name'> | null | undefined; children: ReactNode; style?: StyleProp<ViewStyle>; disabled?: boolean; hitSlop?: number }) {
  const router = useRouter();
  const { t } = useTranslation();
  if (!team || disabled) return <View style={style}>{children}</View>;
  return (
    <PressableScale scaleTo={0.97} accessibilityRole="link" accessibilityLabel={t('team.open', { team: team.name })} hitSlop={hitSlop}
      onPress={() => router.push(`/team/${team.id}`)} style={style}>
      {children}
    </PressableScale>
  );
}
