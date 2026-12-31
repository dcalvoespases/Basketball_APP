import { useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useCalendar, useFormerPlayers, useRoster, useTeamNews } from '@/api/hooks';
import type { FormerPlayer, RosterPlayer, TeamBrief } from '@/api/types';
import { formatNumber, initialName } from '@/lib/format';
import { plusMinusColor, signed } from '@/lib/colors';
import { matchOfEntry } from '@/lib/matches';
import { openPage } from '@/lib/open';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { SIDE } from '@/theme/tokens';

import { Fold } from './Fold';
import { MatchCard } from './MatchViews';
import { NewsRow } from './NewsViews';
import { Heading, Row } from './Row';
import { useRefresh } from './Screen';
import { Avatar, EmptyState, ErrorState, OfflineNotice, SkeletonRows, T } from './ui';
import { Words } from './Words';

/** Refreshes everything shown for one team (header data, calendar, roster, news); only mounted queries refetch. */
export function useTeamRefresh(teamId: number) {
  const qc = useQueryClient();
  return useRefresh([() => qc.refetchQueries({ queryKey: ['team', teamId], type: 'active' })]);
}


/** The team's games: the next two and the last four, one line each, with the rest one tap away. */
export function GamesSection({ team }: { team: TeamBrief }) {
  const { t } = useTranslation();
  const cal = useCalendar(team.id);
  const [all, setAll] = useState(false);
  const { next, played } = useMemo(() => {
    const list = cal.data ?? [];
    return { next: list.filter((e) => e.state !== 'finished'), played: list.filter((e) => e.state === 'finished').reverse() };
  }, [cal.data]);
  if (cal.isPending) return <SkeletonRows n={5} height={52} />;
  if (!cal.data) return <ErrorState onRetry={() => cal.refetch()} />;
  const more = next.length > 2 || played.length > 4;
  const shown = (list: typeof next, n: number) => (all ? list : list.slice(0, n));
  return (
    <>
      {next.length ? <Heading>{t('team.upcoming')}</Heading> : null}
      {shown(next, 2).map((e, i) => <MatchCard key={e.match_id} m={matchOfEntry(e, team)} teamId={team.id} line={i > 0} />)}
      {played.length ? <Heading>{t('team.played')}</Heading> : null}
      {shown(played, 4).map((e, i) => <MatchCard key={e.match_id} m={matchOfEntry(e, team)} teamId={team.id} line={i > 0} />)}
      {!next.length && !played.length ? <EmptyState text={t('team.noMatches')} /> : null}
      {more ? <Row name={t(all ? 'common.showLess' : 'common.viewAll')} onPress={() => setAll((v) => !v)} /> : null}
      <OfflineNotice offline={cal.isError} />
    </>
  );
}

type Col = 'points' | 'rebounds' | 'assists' | 'plus_minus';
const COLS: { key: Col; label: string }[] = [
  { key: 'points', label: 'info.leadersPoints' }, { key: 'rebounds', label: 'info.leadersRebounds' },
  { key: 'assists', label: 'info.leadersAssists' }, { key: 'plus_minus', label: 'info.leadersPlusMinus' },
];

/** Why a player is no longer in the squad: the club he joined, "Traded" when a transfer story says he left, or just "left". */
function leftReason(p: FormerPlayer, t: TFunction): string {
  if (p.reason.type === 'team' && p.reason.team) return t('team.leftTo', { team: p.reason.team.short_name });
  return p.reason.type === 'news' ? t('team.traded') : t('team.leftUnknown');
}

/** The squad, one number each, chosen above the list; whoever is injured says so in red under the name. */
export function PlayersSection({ teamId }: { teamId: number }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const [col, setCol] = useState<Col>('points');
  const roster = useRoster(teamId);
  const former = useFormerPlayers(teamId);
  if (roster.isPending) return <SkeletonRows n={8} height={52} />;
  if (!roster.data) return <ErrorState onRetry={() => roster.refetch()} />;
  if (!roster.data.length) return <EmptyState text={t('team.noRoster')} />;
  const value = (p: RosterPlayer) => {
    const v = p.averages?.[col];
    if (v == null) return <T v="label" num>–</T>;
    return col === 'plus_minus' ? <T v="label" num color={plusMinusColor(v, colors)}>{signed(v, lang)}</T> : formatNumber(v, lang, 1);
  };
  const list = [...roster.data].sort((a, b) => (b.averages?.[col] ?? -Infinity) - (a.averages?.[col] ?? -Infinity));
  const row = (p: RosterPlayer, i: number, note?: string, noteColor?: string) => (
    <Row key={p.id} i={note ? undefined : i} line={i > 0} left={p.number ?? ''} leftWidth={24} name={initialName(p.name, p.first_name)} valueKey={col} value={value(p)}
      badge={<Avatar uri={p.photo} name={p.name} size={32} />}
      small={note ?? (p.status?.state === 'injured' ? t('team.injured') : p.position.code ? t(`pos.${p.position.code}`) : undefined)}
      smallColor={!note && p.status?.state === 'injured' ? colors.loss : noteColor}
      onPress={() => openPage(`/player/${p.id}`)} label={p.name} />
  );
  const left = former.data ?? [];
  return (
    <>
      <Words<Col> value={col} onChange={setCol} options={COLS.map((c) => ({ key: c.key, label: t(c.label) }))} />
      {list.map((p, i) => row(p, i))}
      {left.length ? (
        <Fold title={t('team.leftList')} short={String(left.length)}>
          <View style={{ marginHorizontal: -SIDE }}>{left.map((p, i) => row(p, i, leftReason(p, t), p.reason.type === 'news' ? colors.accent : undefined))}</View>
        </Fold>
      ) : null}
      <OfflineNotice offline={roster.isError} />
    </>
  );
}

/** The team's news on the plain page; the first stories at once. */
export function TeamNewsSection({ teamId }: { teamId: number }) {
  const { t } = useTranslation();
  const news = useTeamNews(teamId);
  if (news.isPending) return <SkeletonRows n={4} height={80} />;
  if (!news.data) return <ErrorState onRetry={() => news.refetch()} />;
  if (!news.data.length) return <EmptyState text={t('team.noNews')} />;
  return (
    <>
      {news.data.slice(0, 20).map((n, i) => <NewsRow key={n.id} n={n} first={i === 0} line={i > 0} />)}
      <OfflineNotice offline={news.isError} />
    </>
  );
}
