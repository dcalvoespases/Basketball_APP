import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNews } from '@/api/hooks';
import { Rise } from '@/components/motion';
import { NewsRow, newsType } from '@/components/NewsViews';
import { ListPage, useRefresh } from '@/components/Screen';
import { EmptyState, ErrorState, OfflineNotice, SkeletonRows } from '@/components/ui';
import { Words } from '@/components/Words';

const CATS = ['all', 'transfer', 'injury', 'general'] as const; // the Today feed filters use the same list
type Cat = (typeof CATS)[number];

/** News about every team, newest first, as a quiet text-first feed on the plain page. */
export default function NewsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [cat, setCat] = useState<Cat>('all');
  const news = useNews();
  const refresh = useRefresh([news.refetch]);
  const items = useMemo(() => (news.data ?? []).filter((n) => cat === 'all' || n.category === cat), [news.data, cat]);

  return (
    <View style={{ flex: 1 }}>
      <ListPage flush refresh={refresh} updated={news.dataUpdatedAt} data={items} keyExtractor={(n) => String(n.id)} getItemType={(n, i) => newsType(n, i === 0)}
        extraData={news.dataUpdatedAt}
        renderItem={({ item, index }) => (index < 9 ? <Rise i={index} id={cat}><NewsRow n={item} first={index === 0} /></Rise> : <NewsRow n={item} />)}
        ListHeaderComponent={(
          <View style={{ paddingTop: insets.top + 4, paddingBottom: 6 }}>
            <Words<Cat> big value={cat} onChange={setCat} options={CATS.map((c) => ({ key: c, label: t(`news.${c}`) }))} />
          </View>
        )}
        ListEmptyComponent={news.isPending ? <SkeletonRows n={5} height={88} />
          : !news.data ? <ErrorState onRetry={() => news.refetch()} /> : <EmptyState text={t('news.empty')} />}
        ListFooterComponent={<OfflineNotice offline={news.isError && !!news.data} />} />
    </View>
  );
}
