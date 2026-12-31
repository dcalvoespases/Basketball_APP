import { Circle, HStack, Image, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { aspectRatio, containerBackground, font, foregroundStyle, frame, lineLimit, padding, resizable, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { emptyProps, type NextMatchProps, type Side } from './data';

// Same rule as the Android file: this function is copied as text into the widget's own runtime, so it is self-contained.
const NextMatch = (props: NextMatchProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = (props.theme === 'system' ? environment.colorScheme : props.theme) !== 'light';
  const line = dark ? '#454B48' : '#BFC5C2';
  const text = dark ? '#F3F5F3' : '#101211';
  const muted = dark ? '#9BA19E' : '#5B615E';
  const wide = environment.widgetFamily === 'systemMedium';
  const root = [padding({ horizontal: wide ? 22 : 14, vertical: 0 }), frame({ maxWidth: 9999, maxHeight: 9999 }), containerBackground(dark ? '#171918' : '#EFF1F0', 'widget'), widgetURL(props.url)];
  const plateSize = wide ? 72 : 50, ring = wide ? 88 : 66;
  const crest = (team: Side) => (
    <ZStack modifiers={[frame({ width: plateSize, height: plateSize })]}>
      <Circle modifiers={[foregroundStyle(dark ? '#F3F5F3' : '#FFFFFF')]} />
      {team.logo
        ? <Image uiImage={team.logo} modifiers={[resizable(), aspectRatio({ contentMode: 'fit' }), frame({ width: plateSize * 0.74, height: plateSize * 0.74 })]} />
        : <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle('#101211')]}>{team.abbr}</Text>}
    </ZStack>
  );
  const circle = ( // the centre circle: the time and the day
    <ZStack modifiers={[frame({ width: ring, height: ring })]}>
      <Circle modifiers={[foregroundStyle(line)]} />
      <Circle modifiers={[foregroundStyle(dark ? '#0C0D0D' : '#FFFFFF'), frame({ width: ring - 4, height: ring - 4 })]} />
      <VStack spacing={1}>
        <Text modifiers={[font({ size: wide ? 22 : 17, weight: 'bold' }), foregroundStyle(text), lineLimit(1)]}>{props.time}</Text>
        <Text modifiers={[font({ size: wide ? 13 : 12, weight: 'medium' }), foregroundStyle(muted)]}>{props.day}</Text>
      </VStack>
    </ZStack>
  );
  if (props.empty) return <VStack modifiers={root}><Text modifiers={[font({ size: 15, weight: 'medium' }), foregroundStyle(text)]}>{props.emptyText}</Text></VStack>;
  return wide ? ( // the court of a game in the app: a team on each half, the halfway line and the centre circle
    <ZStack modifiers={root}>
      <Rectangle modifiers={[foregroundStyle(line), frame({ width: 2 })]} />
      <HStack>{crest(props.home)}<Spacer />{circle}<Spacer />{crest(props.away)}</HStack>
    </ZStack>
  ) : ( // the small square is too narrow for three in a row: crests on top, the circle below
    <VStack spacing={8} modifiers={root}>
      <HStack>{crest(props.home)}<Spacer />{crest(props.away)}</HStack>
      {circle}
    </VStack>
  );
};

export default createWidget<NextMatchProps>('NextMatch', NextMatch, emptyProps(() => ''));
