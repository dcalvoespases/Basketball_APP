import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useNews } from '@/api/hooks';
import { enter, Swap } from '@/components/motion';
import { useProgressive } from '@/lib/progressive';
import { NewsRow } from '@/components/NewsViews';
import { Page, TabHeader, useRefresh } from '@/components/Screen';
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
  const shown = useProgressive(items.length, 6, 6, cat); // the first six at once, the rest in slices: no long freeze on opening

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title={t('news.title')} subtitle={t('news.subtitle', { n: news.data?.length ?? 0 })} refresh={refresh} />
      <Page refresh={refresh}>
        <Segmented<Cat> value={cat} onChange={setCat} options={CATS.map((c) => ({ key: c, label: t(`news.${c}`) }))} />
        {news.isPending ? <SkeletonRows n={5} height={92} />
          : !news.data ? <ErrorState onRetry={() => news.refetch()} />
          : !items.length ? <EmptyState text={t('news.empty')} />
          : <Swap k={cat} style={{ gap: space.sm, marginTop: space.sm }}>{items.slice(0, shown).map((n, i) => <Animated.View key={n.id} entering={enter(i)}><NewsRow n={n} /></Animated.View>)}</Swap>}
        <OfflineNotice offline={news.isError && !!news.data} />
      </Page>
    </View>
  );
}
