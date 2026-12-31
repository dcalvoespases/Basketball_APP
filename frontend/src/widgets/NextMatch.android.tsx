import { Box, Column, Image, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxHeight, fillMaxSize, height, openURL, padding, paddingAll, size, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { emptyProps, type NextMatchProps, type Side } from './data';

// This function is copied as text into the widget's own runtime: it can only use what it imports here and what it declares
// inside itself. The colours are the app's (theme/tokens.ts), repeated because the widget cannot reach them.
const NextMatch = (props: NextMatchProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = (props.theme === 'system' ? environment.colorScheme : props.theme) !== 'light';
  const court = dark ? '#171918' : '#EFF1F0';
  const line = dark ? '#454B48' : '#BFC5C2';
  const page = dark ? '#0C0D0D' : '#FFFFFF';
  const text = dark ? '#F3F5F3' : '#101211';
  const muted = dark ? '#9BA19E' : '#5B615E';
  const crest = (team: Side) => (
    <Box modifiers={[size(56, 56), background(dark ? '#F3F5F3' : '#FFFFFF'), cornerRadius(28)]} contentAlignment="center">
      {team.logo
        ? <Image source={{ uri: team.logo }} contentDescription={team.name} modifiers={[size(42, 42)]} />
        : <Text color="#101211" style={{ fontSize: 15, fontWeight: '700' }}>{team.abbr}</Text>}
    </Box>
  );
  // The same court as a game in the app: a team on each half, the halfway line, and the time and day in the centre circle. Three
  // layers, so the circle stays in the middle at any width.
  const layer = [fillMaxSize(), padding(24, 0, 24, 0)];
  return (
    <Box modifiers={[fillMaxSize(), background(line), cornerRadius(22), paddingAll(1), openURL(props.url)]}>
      <Box modifiers={[fillMaxSize(), background(court), cornerRadius(21)]} contentAlignment="center">
        {props.empty ? <Text color={text} style={{ fontSize: 15, fontWeight: '500' }}>{props.emptyText}</Text> : (
          <Box modifiers={[fillMaxSize()]} contentAlignment="center">
            <Box modifiers={[width(2), fillMaxHeight(), background(line)]} />
            <Box modifiers={layer} contentAlignment="centerStart">{crest(props.home)}</Box>
            <Box modifiers={layer} contentAlignment="centerEnd">{crest(props.away)}</Box>
            <Box modifiers={[size(70, 70), background(line), cornerRadius(35)]} contentAlignment="center">
              <Box modifiers={[size(66, 66), background(page), cornerRadius(33)]} contentAlignment="center">
                <Column horizontalAlignment="center">
                  {/* A widget left by an older version has digits but no height until the next refresh: plain text then. */}
                  {props.digitHeight
                    ? <Row>{props.digits.map((d, i) => <Image key={i} source={{ uri: d.uri }} tint={text} contentDescription={i === 0 ? props.time : null} modifiers={[size(d.width, props.digitHeight)]} />)}</Row>
                    : <Text color={text} style={{ fontSize: 16, fontWeight: '700' }}>{props.time}</Text>}
                  <Spacer modifiers={[height(3)]} />
                  <Text color={muted} style={{ fontSize: 12, fontWeight: '500' }}>{props.day}</Text>
                </Column>
              </Box>
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
};

export default createWidget<NextMatchProps>('NextMatch', NextMatch, emptyProps(() => ''));
