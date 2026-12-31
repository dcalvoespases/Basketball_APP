import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G } from 'react-native-svg';

import { useMatch } from '@/api/hooks';
import type { BoxPlayer, MatchDetail, SideCounters } from '@/api/types';
import { Icon } from '@/components/Icon';
import { Clock, CourtLines } from '@/components/MatchBoard';
import { DUR, EXPO_OUT } from '@/components/motion';
import { Frame } from '@/components/Screen';
import { Avatar, T, TeamLogo, TeamName } from '@/components/ui';
import { scoreColors } from '@/lib/colors';
import { shortName } from '@/lib/format';
import { closePage } from '@/lib/open';
import { useTheme } from '@/theme';
import { radius, space, touch } from '@/theme/tokens';

const BONUS = 5; // from a team's fifth foul in a quarter every foul gives free throws
const COUNT_W = 44;

// Where the home five stand on the full court, in percent, in box score order: point, wings, posts (clear of the clock
// in the centre circle). The away five mirror them.
const SPOTS: [number, number][] = [[34, 50], [25, 18], [25, 82], [10.5, 31], [10.5, 69]];

/** One team in a top corner: crest on the outside, its name over the live score. */
function Side({ m, side, color }: { m: MatchDetail; side: 'home' | 'away'; color: string }) {
  const { team, score } = m[side];
  const away = side === 'away';
  return (
    <View style={{ flex: 1, flexDirection: away ? 'row-reverse' : 'row', alignItems: 'center', gap: space.md }}>
      <TeamLogo uri={team?.logo} size={48} />
      <View style={{ flexShrink: 1, alignItems: away ? 'flex-end' : 'flex-start' }}>
        <TeamName team={team} />
        <T v="score" num color={color} style={{ fontSize: 36, lineHeight: 42 }}>{score ?? '–'}</T>
      </View>
    </View>
  );
}

/** Timeouts taken in this half: one mark per timeout allowed, filled once it is used (ink: the only orange here is the clock's). */
function Marks({ c }: { c: SideCounters }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: COUNT_W, flexDirection: 'row', justifyContent: 'center', gap: 4 }}>
      {Array.from({ length: c.timeouts_max }, (_, i) => (
        <View key={i} style={{ width: 12, height: 6, borderRadius: 3, backgroundColor: i < (c.timeouts ?? 0) ? colors.text : colors.line }} />
      ))}
    </View>
  );
}

/** Home value, what it is, away value. */
function Counters({ home, away }: { home: SideCounters; away: SideCounters }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const row = { flexDirection: 'row', alignItems: 'center', gap: space.sm } as const;
  const fouls = (c: SideCounters) => <T v="label" num color={(c.fouls ?? 0) >= BONUS ? colors.loss : undefined} style={{ width: COUNT_W, textAlign: 'center' }}>{c.fouls ?? '–'}</T>;
  const title = (text: string) => <T v="caption" muted style={{ minWidth: 88, textAlign: 'center' }}>{text}</T>;
  return (
    <View>
      <View style={row} accessible accessibilityLabel={`${t('live.fouls')}: ${home.fouls ?? '–'} - ${away.fouls ?? '–'}`}>
        {fouls(home)}{title(t('live.fouls'))}{fouls(away)}
      </View>
      {home.timeouts != null && away.timeouts != null ? (
        <View style={row} accessible accessibilityLabel={`${t('live.timeouts')}: ${home.timeouts}/${home.timeouts_max} - ${away.timeouts}/${away.timeouts_max}`}>
          <Marks c={home} />{title(t('live.timeouts'))}<Marks c={away} />
        </View>
      ) : null}
    </View>
  );
}

function OnCourt({ p, spot: [x, y], size }: { p: BoxPlayer; spot: [number, number]; size: number }) {
  const w = size + 40;
  return (
    <Animated.View entering={FadeIn.duration(DUR.base).easing(EXPO_OUT)}
      style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: w, marginLeft: -w / 2, marginTop: -(size + 16) / 2, alignItems: 'center', gap: 2 }}>
      <Avatar uri={p.photo} name={p.name ?? '?'} size={size} />
      <T v="caption" numberOfLines={1} maxFontSizeMultiplier={1.1}>{p.name ? shortName(p.name) : '–'}</T>
    </Animated.View>
  );
}

/** A live game with the phone on its side, the same picture as the game's page: a flat court from edge to edge with the clock in its
 * centre circle and the ten players on it, each team on the side of its score; above it the teams, the scores, the fouls and the timeouts. */
export default function LandscapeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const m = useMatch(Number(id)).data;

  // Android turns the screen itself. Elsewhere (an iPhone build that only allows portrait, a phone browser) the view is drawn sideways.
  const turned = Platform.OS !== 'android' && win.height > win.width;
  const width = turned ? win.height : win.width, height = turned ? win.width : win.height;
  const edge = Math.max(space.lg, ...(turned ? [insets.top, insets.bottom] : [insets.left, insets.right])); // the same on both sides: the clock stays centred
  const size = height >= 400 ? 46 : 36;

  const [hc, ac] = m?.state === 'finished' ? scoreColors(m.home.score, m.away.score, colors) : [colors.text, colors.text];
  const b = m?.boxscore;
  const five = (side: 'home' | 'away') => b?.[side].on_court.slice(0, 5) ?? [];
  const empty = !!m && !five('home').length && !five('away').length;
  return (
    <Frame>
      <StatusBar hidden />
      <View style={{ position: 'absolute', width, height, left: (win.width - width) / 2, top: (win.height - height) / 2, transform: turned ? [{ rotate: '90deg' }] : undefined,
        paddingTop: space.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 68, paddingHorizontal: edge }}>
          {m ? <>
            <Side m={m} side="home" color={hc} />
            {m.counters ? <Counters home={m.counters.home} away={m.counters.away} /> : null}
            <Side m={m} side="away" color={ac} />
          </> : null}
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', borderTopWidth: 2, borderColor: colors.line, backgroundColor: colors.up, paddingTop: space.sm, paddingBottom: Math.max(space.sm, turned ? 0 : insets.bottom) }}>
          <View style={{ height: '100%', maxWidth: '100%', aspectRatio: 280 / 150 }}>
            <View style={{ position: 'absolute', width: '100%', height: '100%' }} aria-hidden>
              <Svg width="100%" height="100%" viewBox="0 0 280 150">
                <G transform="translate(0 150) rotate(-90)"><CourtLines ink={colors.line} /></G>
              </Svg>
            </View>
            {m ? <View style={{ position: 'absolute', left: '50%', top: '50%', marginLeft: -34, marginTop: -34 }}><Clock m={m} /></View> : null}
            {five('home').map((p, i) => <OnCourt key={p.player_id} p={p} spot={SPOTS[i]} size={size} />)}
            {five('away').map((p, i) => <OnCourt key={p.player_id} p={p} spot={[100 - SPOTS[i][0], SPOTS[i][1]]} size={size} />)}
          </View>
          {empty ? <T v="caption" muted style={{ position: 'absolute', bottom: space.lg, maxWidth: '60%', textAlign: 'center', padding: space.md, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.bg }}>{t('live.pending')}</T> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={() => closePage(`/match/${id}`)} hitSlop={6}
            style={({ pressed }) => ({ position: 'absolute', left: edge - 11, top: space.xs, width: touch, height: touch, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
            <Icon name="chevronLeft" size={22} color={colors.text} />
          </Pressable>
        </View>
      </View>
    </Frame>
  );
}
