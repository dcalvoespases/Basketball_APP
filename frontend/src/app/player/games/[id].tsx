import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { usePlayerGames } from '@/api/hooks';
import { GameTable } from '@/components/GameTable';
import { Page, useRefresh } from '@/components/Screen';
import { Card, EmptyState, ErrorState, SkeletonRows, UpdatedStamp } from '@/components/ui';

export default function AllGames() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const q = usePlayerGames(Number(id));
  const refresh = useRefresh([q.refetch]);
  return (
    <>
      <Stack.Screen options={{ title: t('player.allGames') }} />
      {q.isPending ? <SkeletonRows n={8} height={48} /> : !q.data ? <ErrorState onRetry={() => q.refetch()} />
        : !q.data.length ? <EmptyState text={t('player.noGames')} />
        : <Page refresh={refresh}><Card><GameTable games={q.data} /></Card><UpdatedStamp updatedAt={q.dataUpdatedAt} offline={q.isError} /></Page>}
    </>
  );
}
