import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { usePlayer } from '@/api/hooks';
import type { Player, Stats } from '@/api/types';
import { Court, CourtLegend, type CourtMode } from '@/components/Court';
import { GameTable } from '@/components/GameTable';
import { Icon } from '@/components/Icon';
import { Page, useRefresh } from '@/components/Screen';
import { Backend, Card, Chip, EmptyState, ErrorState, openLink, Section, Segmented, Skeleton, T, TeamLogo, UpdatedStamp } from '@/components/ui';
import { plusMinusColor, signed } from '@/lib/colors';
import { formatBirthDate, formatNumber } from '@/lib/format';
import { fgPct } from '@/lib/stats';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space, touch } from '@/theme/tokens';

function StatTile({ label, value, tone }: { label: string; value: string; tone?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: '31.5%', flexGrow: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, paddingVertical: space.md, alignItems: 'center', gap: 2 }}>
      <T v="title" num color={tone} style={{ fontSize: 24 }}>{value}</T>
      <T v="tiny" muted>{label}</T>
    </View>
  );
}

function Tiles({ s }: { s: Stats }) {
  const { t } = useTranslation();
  const lang = useLang();
  const n1 = (v: number | null) => formatNumber(v, lang, 1);
  const pct = (v: number | null) => (v == null ? '—' : `${formatNumber(v, lang, 1)}%`);
  const tiles: [string, string][] = [
    [t('stat.pts'), n1(s.points)], [t('stat.reb'), n1(s.rebounds)], [t('stat.ast'), n1(s.assists)],
    [t('stat.stl'), n1(s.steals)], [t('stat.blk'), n1(s.blocks)], [t('stat.min'), s.minutes ?? '—'],
    [t('stat.fg'), pct(fgPct(s))], [t('stat.fg3'), pct(s.fg3_pct)], [t('stat.ft'), pct(s.ft_pct)],
    [t('stat.val'), n1(s.valuation)], [t('stat.to'), n1(s.turnovers)], [t('stat.gp'), s.games == null ? '—' : String(s.games)],
  ];
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>{tiles.map(([l, v]) => <StatTile key={l} label={l} value={v} />)}</View>;
}

function PlusMinus({ p }: { p: Player }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  if (typeof p.plus_minus === 'string') return <Backend value={p.plus_minus} v="caption" />;
  const v = p.plus_minus.per_game;
  return (
    <View>
      <T v="display" num color={plusMinusColor(v, colors)} style={{ fontSize: 40, lineHeight: 44 }}>{signed(v)}</T>
      <T v="caption" muted>{t('player.plusMinus')}</T>
      {p.plus_minus.total != null ? <T v="caption" muted num>{t('player.plusMinusTotal', { n: signed(p.plus_minus.total) })}</T> : null}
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
            <Pressable accessibilityRole="link" onPress={() => openLink(s.source_url!)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: touch }}>
              <Icon name="external" size={16} color={colors.accent} />
              <T v="label" color={colors.accent}>{t('player.source', { name: s.source ?? '' })}</T>
            </Pressable>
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
  const refresh = useRefresh([q.refetch]);
  const [mode, setMode] = useState<CourtMode>('fg');
  const [showShots, setShowShots] = useState(false);
  const [zone, setZone] = useState<string | null>(null);
  const p = q.data;
  const selected = useMemo(() => p?.hot_zones.zones.find((z) => z.zone === zone) ?? null, [p, zone]);

  if (q.isPending) return <View style={{ padding: space.lg, gap: space.md }}><Skeleton height={120} /><Skeleton height={180} /><Skeleton height={240} /></View>;
  if (!p) return <ErrorState onRetry={() => q.refetch()} />;
  const bio = p.bio;
  const avg = p.season.averages;

  return (
    <>
      <Stack.Screen options={{ title: p.name }} />
      <Page refresh={refresh}>
        <Card style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
            <View style={{ width: 112, height: 112, borderRadius: 56, overflow: 'hidden', backgroundColor: colors.surfaceAlt, borderWidth: 3, borderColor: colors.accent }}>
              {p.photo ? <Image source={{ uri: p.photo_transparent ?? p.photo }} style={{ width: 112, height: 112 }} contentFit="cover" contentPosition="top" transition={200} accessibilityLabel={p.name} /> : null}
            </View>
            <View style={{ flex: 1 }}><PlusMinus p={p} /></View>
          </View>
          <View style={{ gap: 4 }}>
            <T v="display" accessibilityRole="header" style={{ fontSize: 26 }}>{p.name}</T>
            <T muted num>{t('player.number', { n: p.number ?? '–' })}{p.position.label ? ` · ${p.position.label}` : ''}</T>
            {p.team ? (
              <Pressable accessibilityRole="link" onPress={() => router.push(`/team/${p.team!.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touch }}>
                <TeamLogo uri={p.team.logo} size={26} /><T v="label">{p.team.name}</T>
              </Pressable>
            ) : null}
            {bio ? <T v="caption" muted>{[bio.height_m ? `${t('player.bio.height')} ${bio.height_m} m` : '', bio.birth_date ? `${t('player.bio.born')} ${formatBirthDate(bio.birth_date, lang)}` : '', bio.nationality ?? ''].filter(Boolean).join(' · ')}</T> : null}
          </View>
        </Card>

        <Section title={t('player.season')}>{avg ? <Tiles s={avg} /> : <EmptyState text={t('player.noStats')} />}</Section>

        <Section title={`${t('player.zones')} · ${t('player.totalShots', { n: p.hot_zones.total_shots })}`}>
          {p.hot_zones.total_shots === 0 ? <EmptyState text={t('common.noData')} /> : (
            <Card style={{ gap: space.md }}>
              <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
                <View style={{ flex: 1 }}><Segmented<CourtMode> value={mode} onChange={setMode} options={[{ key: 'fg', label: t('player.modeFg') }, { key: 'volume', label: t('player.modeVolume') }]} /></View>
                <Chip label={t('player.showShots')} active={showShots} onPress={() => setShowShots((v) => !v)} />
              </View>
              <Court zones={p.hot_zones.zones} shots={p.hot_zones.shots} mode={mode} showShots={showShots} selected={zone} onSelect={setZone} />
              <CourtLegend mode={mode} />
              <T v="label" style={{ textAlign: 'center', minHeight: 20 }} muted={!selected} accessibilityLiveRegion="polite">
                {selected ? (selected.attempts ? t('player.zoneDetail', { zone: selected.label, made: selected.made, att: selected.attempts, pct: selected.pct == null ? '—' : `${formatNumber(selected.pct, lang, 1)}%` })
                  : t('player.zoneEmpty', { zone: selected.label })) : t('player.zonesHint')}
              </T>
              {showShots && (
                <View style={{ flexDirection: 'row', gap: space.lg, justifyContent: 'center' }}>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.positive }} /><T v="caption" muted>{t('player.made')}</T></View>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.negative }} /><T v="caption" muted>{t('player.missed')}</T></View>
                </View>
              )}
            </Card>
          )}
        </Section>

        <Section title={t('player.last5')} right={p.last5.length ? (
          <Pressable accessibilityRole="button" onPress={() => router.push(`/player/games/${pid}`)} style={{ minHeight: touch, justifyContent: 'center' }}>
            <T v="label" color={colors.accent}>{t('common.viewAll')}</T>
          </Pressable>) : undefined}>
          {p.last5.length ? <Card><GameTable games={p.last5} /></Card> : <EmptyState text={t('player.noGames')} />}
        </Section>

        <Section title={t('player.status')}><Status p={p} /></Section>
        <UpdatedStamp updatedAt={q.dataUpdatedAt} offline={q.isError} />
      </Page>
    </>
  );
}
