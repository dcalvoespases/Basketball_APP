import { Box, Column, Row, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, paddingAll, size } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { emptyProps, type NextMatchProps } from './data';

// Same rule as the iOS file: this function is copied as text into the widget's own runtime, so it is self-contained.
const NextMatch = (props: NextMatchProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = environment.colorScheme !== 'light';
  const bg = dark ? '#141414' : '#FFFFFF';
  const text = dark ? '#F5F5F2' : '#141414';
  const muted = dark ? '#9A9A94' : '#62625D';
  const accent = dark ? '#FF6A13' : '#F2600C';
  const root = [fillMaxSize(), background(bg), cornerRadius(22), paddingAll(14)];
  const label = <Text color={accent} style={{ fontSize: 12, fontWeight: '600' }}>{props.label}</Text>;
  if (props.empty) {
    return (
      <Column modifiers={root} verticalArrangement={{ spacedBy: 6 }}>
        {label}
        <Text color={text} style={{ fontSize: 15, fontWeight: '600' }}>{props.emptyText}</Text>
      </Column>
    );
  }
  const team = (name: string, color: string) => (
    <Row verticalAlignment="center" horizontalArrangement={{ spacedBy: 8 }}>
      <Box modifiers={[size(10, 10), background(color), cornerRadius(5)]} />
      <Text color={text} maxLines={1} overflow="ellipsis" style={{ fontSize: 16, fontWeight: '600' }}>{name}</Text>
    </Row>
  );
  return (
    <Column modifiers={root} verticalArrangement="spaceBetween">
      <Column verticalArrangement={{ spacedBy: 6 }}>
        {label}
        {team(props.home, props.homeColor)}
        {team(props.away, props.awayColor)}
      </Column>
      <Row modifiers={[fillMaxWidth()]} verticalAlignment="bottom" horizontalArrangement="spaceBetween">
        <Text color={text} style={{ fontSize: 28, fontWeight: '700' }}>{props.time}</Text>
        <Text color={muted} style={{ fontSize: 14, fontWeight: '500' }}>{props.day}</Text>
      </Row>
    </Column>
  );
};

export default createWidget<NextMatchProps>('NextMatch', NextMatch, emptyProps((k) => k));
