import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useNews } from '@/api/hooks';
import { enter } from '@/components/motion';
import { NewsRow, newsType } from '@/components/NewsViews';
import { ListPage, TabHeader, useRefresh } from '@/components/Screen';
import { EmptyState, ErrorState, OfflineNotice, Segmented, SkeletonRows } from '@/components/ui';
import { space } from '@/theme/tokens';

const CATS = ['all', 'transfer', 'injury', 'general'] as const; // the Today feed filters use the same list
type Cat = (typeof CATS)[number];

/** News about every team, newest first, as a quiet text-first feed. */
export default function NewsScreen() {
  const { t } = useTranslation();
  const [cat, setCat] = useState<Cat>('all');
  const news = useNews();
  const refresh = useRefresh([news.refetch]);
  const items = useMemo(() => (news.data ?? []).filter((n) => cat === 'all' || n.category === cat), [news.data, cat]);

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title={t('news.title')} subtitle={t('news.subtitle', { n: news.data?.length ?? 0 })} refresh={refresh} />
      <ListPage refresh={refresh} data={items} keyExtractor={(n) => String(n.id)} getItemType={newsType} extraData={news.dataUpdatedAt}
        renderItem={({ item, index }) => <Animated.View entering={enter(index)}><NewsRow n={item} /></Animated.View>}
        ListHeaderComponent={(
          <View style={{ paddingBottom: space.md }}>
            <Segmented<Cat> value={cat} onChange={setCat} options={CATS.map((c) => ({ key: c, label: t(`news.${c}`) }))} />
          </View>
        )}
        ListEmptyComponent={news.isPending ? <SkeletonRows n={5} height={92} />
          : !news.data ? <ErrorState onRetry={() => news.refetch()} /> : <EmptyState text={t('news.empty')} />}
        ListFooterComponent={<OfflineNotice offline={news.isError && !!news.data} />} />
    </View>
  );
}
