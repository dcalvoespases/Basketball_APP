import { Box, Column, Image, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, height, openURL, padding, paddingAll, size } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { emptyProps, type NextMatchProps, type Side } from './data';

// This function is copied as text into the widget's own runtime: it can only use what it imports here and what it declares
// inside itself. The colours are the app's (theme/tokens.ts), repeated because the widget cannot reach them.
const NextMatch = (props: NextMatchProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = (props.theme === 'system' ? environment.colorScheme : props.theme) !== 'light';
  const surface = dark ? '#141414' : '#FFFFFF';
  const plate = dark ? '#1D1D1D' : '#EEEEEB';
  const border = dark ? '#262626' : '#E3E3DF';
  const text = dark ? '#F5F5F2' : '#0A0A0A';
  const muted = dark ? '#9A9A94' : '#62625D';
  const crest = (team: Side) => (
    <Box modifiers={[size(64, 64), background(dark ? '#F5F5F2' : '#EEEEEB'), cornerRadius(32)]} contentAlignment="center">
      {team.logo
        ? <Image source={{ uri: team.logo }} contentDescription={team.name} modifiers={[size(47, 47)]} />
        : <Text color="#0A0A0A" style={{ fontSize: 16, fontWeight: '700' }}>{team.abbr}</Text>}
    </Box>
  );
  // Three layers over the court: a crest at each end and the time in the centre, so the centre stays put at any width.
  const layer = [fillMaxSize(), padding(12, 0, 12, 0)];
  return (
    <Box modifiers={[fillMaxSize(), background(border), cornerRadius(22), paddingAll(1), openURL(props.url)]}>
      <Box modifiers={[fillMaxSize(), background(surface), cornerRadius(21)]} contentAlignment="center">
        {props.court ? <Image source={{ uri: props.court }} contentScale="crop" tint={text} contentDescription={null} modifiers={[fillMaxSize()]} /> : null}
        {props.empty ? <Text color={text} style={{ fontSize: 15, fontWeight: '500' }}>{props.emptyText}</Text> : (
          <Box modifiers={[fillMaxSize()]} contentAlignment="center">
            <Box modifiers={layer} contentAlignment="centerStart">{crest(props.home)}</Box>
            <Box modifiers={layer} contentAlignment="centerEnd">{crest(props.away)}</Box>
            <Column modifiers={[background(plate), cornerRadius(16), padding(10, 9, 10, 8)]} horizontalAlignment="center">
              {props.digits.length
                ? <Row>{props.digits.map((d, i) => <Image key={i} source={{ uri: d.uri }} tint={text} contentDescription={i === 0 ? props.time : null} modifiers={[size(d.width, 20)]} />)}</Row>
                : <Text color={text} style={{ fontSize: 24, fontWeight: '700' }}>{props.time}</Text>}
              <Spacer modifiers={[height(4)]} />
              <Text color={muted} style={{ fontSize: 14, fontWeight: '500' }}>{props.day}</Text>
            </Column>
          </Box>
        )}
      </Box>
    </Box>
  );
};

export default createWidget<NextMatchProps>('NextMatch', NextMatch, emptyProps(() => ''));
