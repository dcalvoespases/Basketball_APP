/// <reference types="node" />
// What closes the app on a phone the moment it opens, and neither the web preview nor the type checker notices. Both of these
// happened: a widget value the native side refuses (1.3.0), and an ordinary function called on the animation thread (1.2.0).
import { parse } from '@babel/parser';
import traverse, { type NodePath } from '@babel/traverse';
import type * as B from '@babel/types';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import type { Match } from '@/api/types';

/** The rule of Android's converter: null and undefined may only be direct values of the props, never deeper. */
function nativeAccepts(props: Record<string, unknown>) {
  const deep = (v: unknown): void => {
    if (v == null) throw new Error(`Value is ${v}, expected an Object`);
    if (typeof v === 'object') Object.values(v).forEach(deep);
  };
  Object.values(props).filter((v) => v != null).forEach(deep);
}

const mockSent = jest.fn();
const mockAccepts = nativeAccepts;
let mockLayout: unknown;
jest.mock('expo-widgets', () => ({
  widgetsDirectory: 'file:///widgets/',
  createWidget: (_name: string, layout: unknown, initial: Record<string, unknown>) => {
    mockLayout = layout;
    mockAccepts(initial);
    return { updateSnapshot: (p: Record<string, unknown>) => { mockAccepts(p); mockSent(p); } };
  },
}));
jest.mock('expo-file-system', () => ({ File: class { exists = false; static downloadFileAsync(): Promise<never> { return Promise.reject(new Error('offline')); } } }));
jest.mock('@expo/ui/jetpack-compose', () => ({}));
jest.mock('@expo/ui/jetpack-compose/modifiers', () => ({}));
jest.mock('expo-background-task', () => ({ BackgroundTaskResult: {} }));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));
jest.mock('@/api/client', () => ({}));
jest.mock('@/api/hooks', () => ({}));
jest.mock('@/state/prefs', () => ({}));
jest.mock('@/theme', () => ({}));
jest.mock('@/widgets/NextMatch', () => jest.requireActual('../widgets/NextMatch.android'));
jest.mock('react-native', () => ({ Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default }, Image: { resolveAssetSource: () => undefined } }));

describe('the widget only hands the phone values it accepts', () => {
  const team = (logo: string | null) => ({ id: 1, name: 'Team', short_name: 'T', abbr: 'TEA', logo, color: null, text_color: null });
  const game = (logo: string | null): Match => ({
    id: 5, round: 1, start_utc: '2026-01-10T19:30:00Z', date: '2026-01-10', time: null, status: '', state: 'scheduled', status_label: '', quarter: null,
    time_left: null, quarter_scores: [], home: { team: team(logo), score: null }, away: { team: null, score: null },
  });

  it('registers at start, before there is any data', () => {
    expect(() => jest.requireActual('../widgets/NextMatch.android')).not.toThrow();
  });
  it.each([['no crest', [game(null)]], ['a crest that cannot be downloaded', [game('https://x.test/1.png')]], ['nothing to play', []]])('sends a game with %s', async (_n, games) => {
    const { pushToWidget } = jest.requireActual('../widgets/sync') as typeof import('../widgets/sync');
    mockSent.mockClear();
    await pushToWidget(games, null, 'en', 'system');
    expect(mockSent).toHaveBeenCalledTimes(1);
  });
  it('still draws what an older version left on the home screen', () => {
    jest.requireActual('../widgets/NextMatch.android');
    const views = ['Box', 'Column', 'Image', 'Row', 'Spacer', 'Text'];
    const sizes = ['background', 'cornerRadius', 'fillMaxHeight', 'fillMaxSize', 'height', 'openURL', 'padding', 'paddingAll', 'size', 'width'];
    const modifier = (...values: unknown[]) => { if (values.some((v) => v == null)) throw new Error('a size without a number'); return values; };
    const element = (type: string, p: object) => ({ type, ...p });
    // The widget travels as text, so this runs what the phone runs, with only the names it has there.
    const draw = new Function('_jsx', '_jsxs', ...views, ...sizes, `return (${mockLayout as string})`)(element, element, ...views, ...sizes.map(() => modifier));
    const side = { name: 'Team', abbr: 'TEA', logo: 'file:///1.png' };
    const old = { empty: false, emptyText: '', home: side, away: side, time: '20:30', day: '02/01', url: 'x', theme: 'system', court: 'file:///c.png', digits: [{ uri: 'file:///2.png', width: 20 }] };
    const drawn = (props: object) => JSON.stringify(draw(props, { colorScheme: 'dark' }));
    expect(drawn(old)).toContain('"children":"20:30"');
    expect(drawn({ ...old, digitHeight: 11 })).toContain('[20,11]');
  });
});

/** Functions Reanimated runs on the animation thread: everything they call must be a worklet too. */
const WORKLET_HOOKS = ['useAnimatedStyle', 'useAnimatedProps', 'useDerivedValue', 'useAnimatedReaction', 'useAnimatedScrollHandler', 'useFrameCallback', 'runOnUI', 'scheduleOnUI', 'withTiming', 'withSpring', 'withDelay', 'withRepeat'];
const SAFE_IMPORTS = ['react-native-reanimated', 'react-native-worklets'];
const isWorklet = (n: B.Node) => 'body' in n && !!n.body && 'directives' in (n.body as B.BlockStatement) && (n.body as B.BlockStatement).directives.some((d) => d.value.value === 'worklet');

/** Calls inside a worklet to a function that is not one, as "name (line)". */
function badWorkletCalls(code: string): string[] {
  const bad: string[] = [];
  const check = (fn: NodePath<B.Node>) => fn.traverse({
    CallExpression(call) {
      const callee = call.get('callee') as NodePath<B.Node>;
      if (!callee.isIdentifier()) return; // Math.max(...), array.map(...): part of the language
      const binding = call.scope.getBinding(callee.node.name);
      if (!binding || binding.path.findParent((p) => p === fn)) return; // a global, or made inside the worklet
      const def = binding.path;
      if (def.parentPath?.isImportDeclaration() && SAFE_IMPORTS.includes(def.parentPath.node.source.value)) return;
      const made = def.isVariableDeclarator() ? def.node.init : def.node;
      if (made && isWorklet(made)) return;
      bad.push(`${callee.node.name} (${call.node.loc?.start.line})`);
    },
  });
  traverse(parse(code, { sourceType: 'module', plugins: ['typescript', 'jsx'] }), {
    CallExpression(path) {
      const callee = path.node.callee;
      if (callee.type !== 'Identifier' || !WORKLET_HOOKS.includes(callee.name)) return;
      for (const a of path.get('arguments')) if (a.isFunction()) check(a);
    },
    Function(path) { if (isWorklet(path.node)) check(path); },
  });
  return bad;
}

describe('animations only call functions the animation thread can run', () => {
  const src = join(__dirname, '..');
  const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__'));

  it('notices the mistake that closed 1.2.0, and accepts its fix', () => {
    const code = (mark: string) => `const near = (v) => { ${mark} return 1 - v; }; const s = useAnimatedStyle(() => ({ opacity: near(at.value) }));`;
    expect(badWorkletCalls(code(''))).toEqual(['near (1)']);
    expect(badWorkletCalls(code("'worklet';"))).toEqual([]);
  });
  it('every file of the app', () => {
    expect(files.length).toBeGreaterThan(40);
    expect(files.flatMap((f) => badWorkletCalls(readFileSync(join(src, f), 'utf8')).map((b) => `${f}: ${b}`))).toEqual([]);
  });
});

// Expo Go has no widgets: a plain import there stops the app on opening. Only NextMatch may import it, and sync.ts loads that inside a try.
// (Checked in the text because Jest loads imports lazily and Metro does not.)
it('nothing but the widget itself imports the widget code at start', () => {
  const dir = join(__dirname, '../widgets');
  const eager = readdirSync(dir).filter((f) => /^import .*from '(expo-widgets|@expo\/ui|\.\/NextMatch)/m.test(readFileSync(join(dir, f), 'utf8')));
  expect(eager.sort()).toEqual(['NextMatch.android.tsx', 'NextMatch.ios.tsx']);
});
