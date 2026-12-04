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
          backgroundColor: t.dark ? '#0A0E14' : t.c.panel,
          borderTopLeftRadius: t.radius.xl,
          borderTopRightRadius: t.radius.xl,
          borderWidth: t.m.hair,
          borderColor: t.c.borderStrong,
          paddingTop: t.sp(8),
          paddingHorizontal: t.px(37),
          paddingBottom: insets.bottom + t.sp(14),
          gap: t.sp(7),
        }}
      >
        <View style={{ alignSelf: 'center', width: t.sp(34), height: 4, borderRadius: 2, backgroundColor: t.c.border }} />
        <T v="heading" accessibilityRole="header" style={{ paddingVertical: t.sp(4) }}>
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
              minHeight: t.sp(46),
              flexDirection: 'row',
              alignItems: 'center',
              gap: t.sp(12),
              paddingHorizontal: t.sp(12),
              borderRadius: t.radius.md,
              borderWidth: t.m.hair,
              borderColor: t.c.border,
              backgroundColor: t.dark ? 'rgba(255,255,255,0.02)' : t.c.panelHi,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Icon name={o.icon} size={t.sp(18)} color={o.danger ? t.c.danger : t.c.silver} />
            <View style={{ flex: 1, minWidth: 0, paddingVertical: t.sp(6) }}>
              <T v="body" weight="medium" color={o.danger ? t.c.danger : t.c.text} numberOfLines={1}>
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
