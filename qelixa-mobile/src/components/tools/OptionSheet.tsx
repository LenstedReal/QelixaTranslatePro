import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/theme';
import { Icon, type IconName } from '../Icon';
import { T } from '../ui';

export interface SheetOption {
  key: string;
  icon: IconName;
  label: string;
  hint?: string;
  danger?: boolean;
  onPress: () => void;
}

/** Bottom sheet with a short list of choices; show it with `ui.present(<OptionSheet … />)`. */
export function OptionSheet({ title, options, onClose }: { title: string; options: readonly SheetOption[]; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Kapat"
        onPress={onClose}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: t.c.overlay }}
      />
      <View
        accessibilityViewIsModal
        style={{
          backgroundColor: t.c.panel,
          borderTopLeftRadius: t.sp(20),
          borderTopRightRadius: t.sp(20),
          paddingTop: t.sp(10),
          paddingHorizontal: t.sp(8),
          paddingBottom: insets.bottom + t.sp(12),
          gap: t.sp(2),
        }}
      >
        <View style={{ alignSelf: 'center', width: t.sp(34), height: 4, borderRadius: 2, backgroundColor: t.c.border }} />
        <T v="heading" accessibilityRole="header" style={{ paddingVertical: t.sp(8), paddingHorizontal: t.sp(12), fontSize: t.fs(18) }}>
          {title}
        </T>
        {options.map((o) => (
          <Pressable
            key={o.key}
            accessibilityRole="button"
            accessibilityLabel={o.hint ? `${o.label}. ${o.hint}` : o.label}
            onPress={() => {
              onClose();
              o.onPress();
            }}
            style={({ pressed }) => ({
              minHeight: t.sp(56),
              flexDirection: 'row',
              alignItems: 'center',
              gap: t.sp(16),
              paddingHorizontal: t.sp(12),
              borderRadius: t.sp(12),
              backgroundColor: pressed ? t.c.panelHi : 'transparent',
            })}
          >
            <Icon name={o.icon} size={t.sp(22)} color={o.danger ? t.c.danger : t.c.muted} />
            <View style={{ flex: 1, minWidth: 0, paddingVertical: t.sp(6) }}>
              <T v="body" color={o.danger ? t.c.danger : t.c.text} numberOfLines={1} style={{ fontSize: t.fs(16) }}>
                {o.label}
              </T>
              {o.hint ? (
                <T v="small" color={t.c.muted} numberOfLines={2}>
                  {o.hint}
                </T>
              ) : null}
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
