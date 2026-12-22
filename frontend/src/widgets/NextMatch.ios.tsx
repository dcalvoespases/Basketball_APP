import { HStack, Image, Spacer, Text, VStack, ZStack, Circle } from '@expo/ui/swift-ui';
import { aspectRatio, background, containerBackground, cornerRadius, font, foregroundStyle, frame, lineLimit, padding, resizable, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { emptyProps, type NextMatchProps, type Side } from './data';

// Same rule as the Android file: this function is copied as text into the widget's own runtime, so it is self-contained.
const NextMatch = (props: NextMatchProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = (props.theme === 'system' ? environment.colorScheme : props.theme) !== 'light';
  const text = dark ? '#F5F5F2' : '#0A0A0A';
  const muted = dark ? '#9A9A94' : '#62625D';
  const wide = environment.widgetFamily === 'systemMedium';
  const root = [padding({ all: 14 }), frame({ maxWidth: 9999, maxHeight: 9999 }), containerBackground(dark ? '#141414' : '#FFFFFF', 'widget'), widgetURL(props.url)];
  const plateSize = wide ? 76 : 54;
  const crest = (team: Side) => (
    <ZStack modifiers={[frame({ width: plateSize, height: plateSize })]}>
      <Circle modifiers={[foregroundStyle(dark ? '#F5F5F2' : '#EEEEEB')]} />
      {team.logo
        ? <Image uiImage={team.logo} modifiers={[resizable(), aspectRatio({ contentMode: 'fit' }), frame({ width: plateSize * 0.74, height: plateSize * 0.74 })]} />
        : <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle('#0A0A0A')]}>{team.abbr}</Text>}
    </ZStack>
  );
  const when = (
    <VStack spacing={2} modifiers={[padding({ horizontal: 12, vertical: 8 }), background(dark ? '#1D1D1D' : '#EEEEEB'), cornerRadius(16)]}>
      <Text modifiers={[font({ size: wide ? 26 : 22, weight: 'bold' }), foregroundStyle(text), lineLimit(1)]}>{props.time}</Text>
      <Text modifiers={[font({ size: 14, weight: 'medium' }), foregroundStyle(muted)]}>{props.day}</Text>
    </VStack>
  );
  if (props.empty) return <VStack modifiers={root}><Text modifiers={[font({ size: 15, weight: 'medium' }), foregroundStyle(text)]}>{props.emptyText}</Text></VStack>;
  return wide ? (
    <HStack modifiers={root}>{crest(props.home)}<Spacer />{when}<Spacer />{crest(props.away)}</HStack>
  ) : ( // the small square is too narrow for three in a row: crests on top, time below
    <VStack spacing={10} modifiers={root}>
      <HStack>{crest(props.home)}<Spacer />{crest(props.away)}</HStack>
      {when}
    </VStack>
  );
};

export default createWidget<NextMatchProps>('NextMatch', NextMatch, emptyProps(() => ''));
