import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { usePlayer, usePlayerGames, usePlayerNews } from '@/api/hooks';
import type { Player } from '@/api/types';
import { Court, CourtLegend, type CourtMode } from '@/components/Court';
import { PlayerStats, PointsChart, ZoneBars } from '@/components/PlayerStats';
import { GameTable } from '@/components/GameTable';
import { Icon } from '@/components/Icon';
import { PressableScale, Swap } from '@/components/motion';
import { NewsRow } from '@/components/NewsViews';
import { useProgressive } from '@/lib/progressive';
import { Frame, Page, RefreshButton, useRefresh } from '@/components/Screen';
import { Backend, Card, Chip, EmptyState, ErrorState, InfoChip, OfflineNotice, openLink, Pill, Section, Segmented, Skeleton, T, TeamLogo, TeamName } from '@/components/ui';
import { plusMinusColor, signed } from '@/lib/colors';
import { ageFromBirth, formatBirthDate, formatNumber } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { space, touch } from '@/theme/tokens';

function PlusMinus({ p }: { p: Player }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  if (typeof p.plus_minus === 'string') return <Backend value={p.plus_minus} v="caption" />;
  const v = p.plus_minus.per_game;
  return (
    <View>
      <T v="display" num color={plusMinusColor(v, colors)} style={{ fontSize: 40, lineHeight: 44 }}>{signed(v, lang)}</T>
      <T v="caption" muted>{t('player.plusMinus')}{p.plus_minus.total != null ? <>{' · '}<T v="caption" color={plusMinusColor(p.plus_minus.total, colors)}>{t('player.plusMinusTotal', { n: signed(p.plus_minus.total) })}</T></> : null}</T>
    </View>
  );
}

function Status({ p }: { p: Player }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const s = p.status;
  const bad = s.state === 'injured';
  return (
    <Card style={{ gap: space.sm, borderColor: bad ? colors.negative : colors.positive }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: bad ? colors.negative : colors.positive }} />
        <T v="heading" color={bad ? colors.negative : colors.positive}>{s.label}</T>
      </View>
      {bad && (
        <>
          {s.reason ? <T>{t('player.reason')}: {s.reason}</T> : null}
          {s.details ? <View style={{ flexDirection: 'row', gap: 4 }}><T muted>{t('player.details')}:</T><Backend value={s.details} /></View> : null}
          {s.source_url ? (
            <PressableScale accessibilityRole="link" onPress={() => openLink(s.source_url!)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: touch }}>
              <Icon name="external" size={16} color={colors.accent} />
              <T v="label" color={colors.accent}>{t('player.source', { name: s.source ?? '' })}</T>
            </PressableScale>
          ) : null}
        </>
      )}
    </Card>
  );
}

export default function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pid = Number(id);
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { colors } = useTheme();
  const q = usePlayer(pid);
  const [mode, setMode] = useState<CourtMode>('fg');
  const [showShots, setShowShots] = useState(false);
  const [zone, setZone] = useState<string | null>(null);
  const [allGames, setAllGames] = useState(false);
  const [tab, setTab] = useState<'stats' | 'news'>('stats');
  const news = usePlayerNews(pid);
  const shownNews = useProgressive(news.data?.length ?? 0, 3, 3, tab); // the first stories at once, the rest in slices
  const games = usePlayerGames(pid, allGames);
  const refresh = useRefresh([q.refetch, news.refetch, () => (allGames ? games.refetch() : Promise.resolve())]);
  const p = q.data;
  const selected = useMemo(() => p?.hot_zones.zones.find((z) => z.zone === zone) ?? null, [p, zone]);

  const header = <Stack.Screen options={{ title: p?.name ?? '', headerRight: () => <RefreshButton refresh={refresh} /> }} />;
  if (q.isPending) return <Frame>{header}<Page refresh={refresh}><Skeleton height={120} /><Skeleton height={180} /><Skeleton height={240} /></Page></Frame>;
  if (!p) return <Frame>{header}<Page refresh={refresh}><ErrorState onRetry={() => q.refetch()} /></Page></Frame>;
  const hasNews = !!news.data?.length; // no news: the tab is not shown at all
  const showNews = hasNews && tab === 'news';
  const bio = p.bio;
  const avg = p.season.averages;
  const age = ageFromBirth(bio?.birth_date);
  const chips = [bio?.height_m ? `${bio.height_m} m` : '', bio?.birth_date ? formatBirthDate(bio.birth_date, lang) : '', age != null ? t('player.age', { n: age }) : ''].filter(Boolean);

  return (
    <Frame>
      {header}
      <Page refresh={refresh}>
        <Swap k="ready">
        <Card style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
            <View style={{ width: 104, height: 104, borderRadius: 52, overflow: 'hidden', backgroundColor: colors.surfaceAlt, borderWidth: 2, borderColor: colors.accentFill }}>
              {p.photo ? <Image source={{ uri: p.photo_transparent ?? p.photo }} style={{ width: 104, height: 104 }} contentFit="cover" contentPosition="top" transition={200} accessibilityLabel={p.name} /> : null}
            </View>
            <View style={{ flex: 1, gap: space.sm }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
                <Pill strong text={t('player.number', { n: p.number ?? '–' })} />
                {p.position.label ? <Pill text={p.position.label} /> : null}
              </View>
              <PlusMinus p={p} />
            </View>
          </View>
          <View style={{ gap: space.xs }}>
            <T v="display" accessibilityRole="header" style={{ fontSize: 22, lineHeight: 27, textTransform: 'uppercase' }}>{p.name}</T>
            {p.team ? (
              <PressableScale accessibilityRole="link" onPress={() => router.push(`/team/${p.team!.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touch }}>
                <TeamLogo uri={p.team.logo} size={24} /><TeamName team={{ ...p.team, short_name: null }} muted />
              </PressableScale>
            ) : null}
            {chips.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>{chips.map((c) => <InfoChip key={c} text={c} />)}</View> : null}
          </View>
        </Card>

        {hasNews ? <View style={{ marginTop: space.lg }}><Segmented<'stats' | 'news'> value={tab} onChange={setTab} options={[
          { key: 'stats', label: t('player.tabStats') }, { key: 'news', label: t('player.tabNews') }]} /></View> : null}

        <Swap k={showNews ? 'news' : 'stats'}>
        {showNews ? <View style={{ marginTop: space.sm, gap: space.sm }}>{news.data!.slice(0, shownNews).map((n) => <NewsRow key={n.id} n={n} />)}</View> : <>
        <Section title={t('player.season')} hint={t('player.seasonHint')}><PlayerStats s={avg ?? {}} /></Section>
        {p.last5.length ? <View style={{ marginTop: space.md }}><PointsChart games={allGames && games.data ? games.data : p.last5} /></View> : null}

        <Section title={t('player.zones')} hint={t('player.totalShots', { n: p.hot_zones.total_shots })}>
          {p.hot_zones.total_shots === 0 ? <EmptyState text={t('common.noData')} /> : (
            <Card style={{ gap: space.md }}>
              <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
                <View style={{ flex: 1 }}><Segmented<CourtMode> value={mode} onChange={setMode} options={[{ key: 'fg', label: t('player.modeFg') }, { key: 'volume', label: t('player.modeVolume') }]} /></View>
                <Chip label={t('player.showShots')} active={showShots} onPress={() => setShowShots((v) => !v)} />
              </View>
              <Court zones={p.hot_zones.zones} shots={p.hot_zones.shots} mode={mode} showShots={showShots} selected={zone} onSelect={(z) => setZone((cur) => (cur === z ? null : z))} />
              <CourtLegend mode={mode} maxAttempts={Math.max(0, ...p.hot_zones.zones.map((z) => z.attempts))} />
              <T v="label" style={{ textAlign: 'center', minHeight: 20 }} muted={!selected} accessibilityLiveRegion="polite">
                {selected ? (selected.attempts ? t('player.zoneDetail', { zone: selected.label, made: selected.made, att: selected.attempts, pct: selected.pct == null ? '—' : `${formatNumber(selected.pct, lang, 1)}%` })
                  : t('player.zoneEmpty', { zone: selected.label })) : t('player.zonesHint')}
              </T>
              {!showShots ? <Swap k={zone ?? 'all'}><ZoneBars zones={p.hot_zones.zones} only={zone} /></Swap> : null}
              {showShots && (
                <View style={{ flexDirection: 'row', gap: space.lg, justifyContent: 'center' }}>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.positive }} /><T v="caption" muted>{t('player.made')}</T></View>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.textMuted }} /><T v="caption" muted>{t('player.missed')}</T></View>
                </View>
              )}
            </Card>
          )}
        </Section>

        <Section title={allGames ? t('player.games') : t('player.last5')} right={p.last5.length ? (
          <PressableScale accessibilityRole="button" accessibilityState={{ expanded: allGames }} onPress={() => setAllGames((v) => !v)} style={{ minHeight: touch, justifyContent: 'center' }}>
            <T v="label" color={colors.accent}>{allGames ? t('common.showLess') : t('common.viewAll')}</T>
          </PressableScale>) : undefined}>
          {p.last5.length ? <Card><GameTable games={allGames && games.data ? games.data : p.last5} dates={allGames} /></Card> : <EmptyState text={t('player.noGames')} />}
        </Section>

        <Section title={t('player.status')}><Status p={p} /></Section>
        </>}
        </Swap>
        <OfflineNotice offline={q.isError} />
        </Swap>
      </Page>
    </Frame>
  );
}
