import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { useNews } from '@/api/hooks';
import { NewsHero, NewsRow } from '@/components/NewsViews';
import { Page, TabHeader, useRefresh } from '@/components/Screen';
import { Chip, EmptyState, ErrorState, OfflineNotice, SkeletonRows } from '@/components/ui';
import { space } from '@/theme/tokens';

const CATS = ['all', 'injury', 'transfer', 'general'] as const;

/** News about every team, newest first, with the latest story shown large. */
export default function NewsScreen() {
  const { t } = useTranslation();
  const [cat, setCat] = useState<(typeof CATS)[number]>('all');
  const news = useNews();
  const refresh = useRefresh([news.refetch]);
  const items = useMemo(() => (news.data ?? []).filter((n) => cat === 'all' || n.category === cat), [news.data, cat]);
  const first = items.find((n) => n.image) ?? items[0]; // lead with a story that has a photo
  const rest = items.filter((n) => n !== first);

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title={t('news.title')} refresh={refresh} />
      <Page refresh={refresh}>
        <ScrollView horizontal bounces showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: space.lg }}>
          {CATS.map((c) => <Chip key={c} label={t(`news.${c}`)} active={cat === c} onPress={() => setCat(c)} />)}
        </ScrollView>
        {news.isPending ? <SkeletonRows n={5} height={92} />
          : !news.data ? <ErrorState onRetry={() => news.refetch()} />
          : !first ? <EmptyState text={t('news.empty')} />
          : (
            <View>
              <NewsHero n={first} />
              <View style={{ marginTop: space.sm }}>{rest.map((n) => <NewsRow key={n.id} n={n} />)}</View>
            </View>
          )}
        <OfflineNotice offline={news.isError && !!news.data} />
      </Page>
    </View>
  );
}
