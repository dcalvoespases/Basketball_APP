import { Modal, Pressable, View } from 'react-native';

import { useTheme } from '@/theme';
import { radius, space, touch } from '@/theme/tokens';

import { PressableScale } from './motion';
import { T } from './ui';

export type DialogAction = { label: string; onPress: () => void; tone?: 'accent' | 'danger' | 'plain' };

/** The app's own dialog (instead of the system's): a card in the app's style over a dimmed screen, one button per
 * action, the last one being the way out. Tapping outside it closes it too. */
export function ActionDialog({ visible, title, message, actions, onClose }: {
  visible: boolean; title: string; message?: string; actions: DialogAction[]; onClose: () => void;
}) {
  const { colors } = useTheme();
  const tint = { accent: colors.accent, danger: colors.negative, plain: colors.textMuted };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel={actions[actions.length - 1]?.label} onPress={onClose}
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: space.xl }}>
        <Pressable accessible={false} style={{ width: '100%', maxWidth: 360, backgroundColor: colors.surfaceRaised, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.lg, gap: space.md }}>
          <View style={{ gap: 4 }}>
            <T v="title" accessibilityRole="header">{title}</T>
            {message ? <T v="caption" muted>{message}</T> : null}
          </View>
          <View style={{ gap: space.sm }}>
            {actions.map((a) => (
              <PressableScale key={a.label} accessibilityRole="button" accessibilityLabel={a.label}
                onPress={() => { onClose(); a.onPress(); }}
                style={{ minHeight: touch, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt, paddingHorizontal: space.md }}>
                <T v="label" color={tint[a.tone ?? 'plain']}>{a.label}</T>
              </PressableScale>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
