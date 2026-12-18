import { Circle, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, frame, lineLimit, minimumScaleFactor, padding, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { emptyProps, type NextMatchProps } from './data';

// The layout below is copied as plain text into the widget's own runtime: it can only use what it imports here and what it
// declares inside itself (no helpers from this file, no translations, no fetching). The app hands it everything in `props`.
const NextMatch = (props: NextMatchProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = environment.colorScheme !== 'light';
  const bg = dark ? '#141414' : '#FFFFFF';
  const text = dark ? '#F5F5F2' : '#141414';
  const muted = dark ? '#9A9A94' : '#62625D';
  const accent = dark ? '#FF6A13' : '#F2600C';
  const wide = environment.widgetFamily === 'systemMedium';
  const root = [padding({ all: 16 }), containerBackground(bg, 'widget'), widgetURL(props.url)];
  const team = (name: string, color: string) => (
    <HStack spacing={8} alignment="center">
      <Circle modifiers={[frame({ width: 10, height: 10 }), foregroundStyle(color)]} />
      <Text modifiers={[font({ size: wide ? 19 : 15, weight: 'semibold' }), foregroundStyle(text), lineLimit(1), minimumScaleFactor(0.7)]}>{name}</Text>
    </HStack>
  );
  const label = <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(accent)]}>{props.label}</Text>;
  if (props.empty) {
    return (
      <VStack alignment="leading" spacing={6} modifiers={root}>
        {label}
        <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(text)]}>{props.emptyText}</Text>
        <Spacer />
      </VStack>
    );
  }
  const when = (
    <VStack alignment={wide ? 'trailing' : 'leading'} spacing={2}>
      <Text modifiers={[font({ size: wide ? 34 : 28, weight: 'bold', design: 'rounded' }), foregroundStyle(text)]}>{props.time}</Text>
      <Text modifiers={[font({ size: 14, weight: 'medium' }), foregroundStyle(muted)]}>{props.day}</Text>
    </VStack>
  );
  return wide ? (
    <HStack alignment="center" modifiers={root}>
      <VStack alignment="leading" spacing={8}>
        {label}
        {team(props.home, props.homeColor)}
        {team(props.away, props.awayColor)}
      </VStack>
      <Spacer />
      {when}
    </HStack>
  ) : (
    <VStack alignment="leading" spacing={6} modifiers={root}>
      {label}
      {team(props.home, props.homeColor)}
      {team(props.away, props.awayColor)}
      <Spacer />
      {when}
    </VStack>
  );
};

export default createWidget<NextMatchProps>('NextMatch', NextMatch, emptyProps((k) => k));
