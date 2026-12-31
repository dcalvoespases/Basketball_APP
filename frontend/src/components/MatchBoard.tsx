import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Circle, Line, Path, Rect } from 'react-native-svg';

import type { Match, TeamBrief } from '@/api/types';
import { formatDayMonth, usualName } from '@/lib/format';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { maxContentWidth } from '@/theme/tokens';

import { EXPO_OUT } from './motion';
import { TeamLink } from './TeamLink';
import { T, TeamLogo } from './ui';

// A FIBA court in decimetres (15 m x 28 m), drawn lengthwise. Baskets sit 1.575 m in from each baseline.
const W = 150, H = 280, CX = 75, RIM = 15.75;
const THREE_R = 67.5, CORNER_X = 9;
const CORNER_Y = RIM + Math.sqrt(THREE_R ** 2 - (CX - CORNER_X) ** 2); // where the corner straights meet the arc

/** One end of the court; `flip` mirrors it to the far baseline. */
function End({ flip, ink }: { flip?: boolean; ink: string }) {
  const y = (v: number) => (flip ? H - v : v);
  const sweep = flip ? 1 : 0;
  const s = { stroke: ink, strokeWidth: 0.7, fill: 'none' };
  return (
    <>
      <Rect x={CX - 24.5} y={flip ? H - 58 : 0} width={49} height={58} {...s} />
      <Circle cx={CX} cy={y(58)} r={18} {...s} />
      <Path d={`M${CORNER_X} ${y(0)} V${y(CORNER_Y)} A${THREE_R} ${THREE_R} 0 0 ${sweep} ${W - CORNER_X} ${y(CORNER_Y)} V${y(0)}`} {...s} />
      <Path d={`M${CX - 12.5} ${y(RIM)} A12.5 12.5 0 0 ${sweep} ${CX + 12.5} ${y(RIM)}`} {...s} />
      <Circle cx={CX} cy={y(RIM)} r={2.25} {...s} />
      <Line x1={CX - 9} y1={y(12)} x2={CX + 9} y2={y(12)} {...s} />
    </>
  );
}

/** A full court standing upright, 150 x 280 (the landscape view, where there is room for all of it). */
export function CourtLines({ ink }: { ink: string }) {
  return (
    <>
      <Rect x={0.5} y={0.5} width={W - 1} height={H - 1} stroke={ink} strokeWidth={0.7} fill="none" />
      <Line x1={0} y1={H / 2} x2={W} y2={H / 2} stroke={ink} strokeWidth={0.7} />
      <Circle cx={CX} cy={H / 2} r={18} stroke={ink} strokeWidth={0.7} fill="none" />
      <End ink={ink} />
      <End flip ink={ink} />
    </>
  );
}

const RATIO = 280 / 150; // a whole court lies down: 28 m by 15 m

function Side({ team, score, dim, crest }: { team: TeamBrief | null; score: number | null; dim: boolean; crest: number }) {
  return (
    <TeamLink team={team} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 8 }}>
      <TeamLogo uri={team?.logo} size={crest} />
      <T v="label" muted={dim} numberOfLines={2} style={{ textAlign: 'center' }}>{usualName(team?.short_name)}</T>
      {score != null ? <T v="score" num muted={dim}>{score}</T> : null}
    </TeamLink>
  );
}

/** The centre circle of a game: the quarter and the clock inside an orange line while it is live, the time and the day before it, or the word Final. */
export function Clock({ m }: { m: Match }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const live = m.state === 'live', done = m.state === 'finished';
  const time = m.state === 'unscheduled' ? null : m.time; // a game with no date yet carries a placeholder time
  const day = m.date ? formatDayMonth(m.date) : '';
  return (
    <View style={{ width: 68, height: 68, borderRadius: 34, borderWidth: 2, borderColor: live ? colors.accentFill : colors.line, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
      {live ? (
        <>
          <T v="caption" color={colors.accent}>{m.quarter ? t('info.quarter', { n: m.quarter }) : t('info.live')}</T>
          <T v="label" num>{m.time_left ?? ''}</T>
        </>
      ) : done ? <T v="caption">{t('calendar.final')}</T> : (
        <>
          {time ? <T v="label" num>{time}</T> : <T v="caption" style={{ fontSize: 11, lineHeight: 14, textAlign: 'center' }}>{t('common.tbc')}</T>}
          {time && day ? <T v="caption" muted numberOfLines={1}>{day}</T> : null}
        </>
      )}
    </View>
  );
}

/** A game as a whole court lying down: one team on each half, the clock in the centre circle. Live: the quarter and the clock, and the
 * circle's line turns orange (the ball). Before the game: the time and the day. Finished: the word Final. The halfway line draws itself
 * when the board is first shown. `onPress` makes the centre circle open the game. A game you are going to has a tinted floor and says so. */
export function MatchBoard({ m, onPress }: { m: Match; onPress?: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const going = usePrefs().prefs.attending.includes(m.id);
  const reduced = useReducedMotion();
  const { width: screen } = useWindowDimensions();
  const width = Math.min(screen, maxContentWidth);
  const height = Math.round(Math.min(width / RATIO, 240));
  const grow = useSharedValue(reduced ? 1 : 0);
  useEffect(() => { if (!reduced) grow.value = withTiming(1, { duration: 480, easing: EXPO_OUT }); }, [reduced, grow]);
  const halfway = useAnimatedStyle(() => ({ transform: [{ scaleY: grow.value }] }));
  const [h, a] = [m.home.score, m.away.score];
  const done = m.state === 'finished', live = m.state === 'live', open = !live && !done;
  const time = m.state === 'unscheduled' ? null : m.time; // a game with no date yet carries a placeholder time
  const decided = done && h != null && a != null && h !== a;
  const crest = open ? 56 : 36;
  const day = m.date ? formatDayMonth(m.date) : '';
  const label = `${m.home.team?.name ?? ''} ${h ?? ''} - ${a ?? ''} ${m.away.team?.name ?? ''}. ${live ? `${t('info.live')}, ${m.quarter ? t('info.quarter', { n: m.quarter }) : ''} ${m.time_left ?? ''}` : done ? t('calendar.final') : `${time ? day : ''} ${time ?? t('common.tbc')}`}${going ? `. ${t('attend.on')}` : ''}`;
  const circle = <Clock m={m} />;
  return (
    <View accessible={!onPress} accessibilityLabel={onPress ? undefined : label} style={{ height, backgroundColor: going ? colors.going : colors.up }}>
      {/* only the lines that fit whole: the court's edge, the halfway line and the circle; names and scores stand where the lanes and hoops would be */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderWidth: 1, borderColor: colors.line }} />
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: '50%', marginLeft: -1, top: 0, bottom: 0, width: 2, backgroundColor: colors.line }, halfway]} />
      <View style={{ flex: 1, flexDirection: 'row', paddingHorizontal: 4 }}>
        <Side team={m.home.team} score={h} dim={decided && h! < a!} crest={crest} />
        <View style={{ width: 68 }} />
        <Side team={m.away.team} score={a} dim={decided && a! < h!} crest={crest} />
      </View>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
        {onPress ? <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}>{circle}</Pressable> : circle}
      </View>
      {going ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: height / 2 + 40, alignItems: 'center' }}><T v="caption" color={colors.accent} style={{ backgroundColor: colors.going, paddingHorizontal: 6 }}>{t('attend.on')}</T></View> : null}
    </View>
  );
}
