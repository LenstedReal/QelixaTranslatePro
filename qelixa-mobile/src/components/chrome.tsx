import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, type RouteName } from '../navigation/router';
import { useTheme } from '../theme/theme';
import { Emblem } from './Brand';
import { Icon, type IconName } from './Icon';
import { useUI } from './overlays';
import { T } from './ui';

/** 40-dp borderless icon button used by the top bars (Qelixa Clean, §14). */
function BarIcon({ icon, label, onPress, size }: { icon: IconName; label: string; onPress: () => void; size?: number }) {
  const t = useTheme();
  const box = Math.max(40, t.sp(40));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({ width: box, height: box, borderRadius: box / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.surface : 'transparent' })}
    >
      <Icon name={icon} size={size ?? t.sp(22)} color={t.c.text} />
    </Pressable>
  );
}

/** Top bar of sub pages: plain back arrow + title (+ optional actions). */
export function PageHeader({ title, right, onBack }: { title: string; right?: ReactNode; onBack?: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { back } = useRouter();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.sp(6),
        paddingTop: insets.top + t.sp(4),
        paddingLeft: t.sp(6),
        paddingRight: t.sp(12),
        paddingBottom: t.sp(4),
        minHeight: insets.top + t.sp(56),
      }}
    >
      <BarIcon icon="arrowLeft" label="Geri" onPress={onBack ?? (() => back())} />
      <T v="title" weight="semibold" style={{ flex: 1, fontSize: t.fs(20), lineHeight: t.fs(26) }} numberOfLines={1} accessibilityRole="header">
        {title}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp(10) }}>{right}</View>
    </View>
  );
}

/** Compact home top bar: menu · small emblem + "Qelixa" · history / saved. */
export function HomeHeader() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const ui = useUI();
  const { navigate } = useRouter();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingTop: insets.top + t.sp(4),
        paddingHorizontal: t.sp(6),
        paddingBottom: t.sp(4),
        minHeight: insets.top + t.sp(56),
        gap: t.sp(4),
      }}
    >
      <BarIcon icon="menu" label="Menüyü aç" onPress={() => ui.setDrawerOpen(true)} />
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.sp(8), paddingLeft: t.sp(2) }}>
        <Emblem composition="none" width={t.sp(28)} />
        <T v="title" weight="semibold" style={{ fontSize: t.fs(20), lineHeight: t.fs(26) }} numberOfLines={1} accessibilityRole="header">
          Qelixa
        </T>
      </View>
      <BarIcon icon="history" label="Geçmiş" onPress={() => navigate('history')} />
      <BarIcon icon="bookmark" label="Kaydedilenler" onPress={() => navigate('saved')} />
    </View>
  );
}

const TABS: ReadonlyArray<{ route: RouteName; label: string; icon: IconName }> = [
  { route: 'home', label: 'Çeviri', icon: 'languages' },
  { route: 'tools', label: 'Araçlar', icon: 'grid' },
  { route: 'settings', label: 'Ayarlar', icon: 'settings' },
];

export function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

/** Kept for older call sites (design-px height of the old pill). Prefer `useNavSpace()`. */
export const NAV_DESIGN_H = 118;
/** Kept for older call sites: bar height at 393 dp. Prefer `useNavSpace()`. */
export const NAV_HEIGHT = 60;

/**
 * Vertical space the bottom bar occupies above the bottom screen edge (bar + safe area).
 * Tab screens add `total` to the bottom padding of their scroll content so nothing hides under the bar.
 */
export function useNavSpace(): { pill: number; bottom: number; total: number } {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const pill = Math.max(56, t.sp(NAV_HEIGHT));
  const bottom = insets.bottom;
  return { pill, bottom, total: pill + bottom + t.sp(8) };
}

/** Flat full-width bottom bar (Çeviri · Araçlar · Ayarlar): theme surface, top hairline, accent on the active tab. */
export function BottomNav() {
  const t = useTheme();
  const { stack, reset } = useRouter();
  const root = stack[0]?.name;
  const top = stack[stack.length - 1]?.name;
  const keyboard = useKeyboardVisible();
  const space = useNavSpace();
  if (keyboard) return null;
  return (
    <View
      accessibilityRole="tablist"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingBottom: space.bottom,
        backgroundColor: t.c.panel,
        borderTopWidth: t.m.hair,
        borderTopColor: t.c.border,
        flexDirection: 'row',
      }}
    >
      {TABS.map((tab) => {
        const active = (stack.length === 1 ? root : top) === tab.route || (stack.length > 1 && root === tab.route && top === tab.route);
        const color = active ? t.c.accent : t.c.muted;
        return (
          <Pressable
            key={tab.route}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: active }}
            onPress={() => reset(tab.route)}
            style={({ pressed }) => ({ flex: 1, height: space.pill, alignItems: 'center', justifyContent: 'center', gap: t.sp(3), opacity: pressed ? 0.7 : 1 })}
          >
            <Icon name={tab.icon} size={t.sp(22)} color={color} />
            <T v="nav" weight={active ? 'semibold' : 'medium'} color={color} numberOfLines={1} style={{ fontSize: t.fs(12), lineHeight: t.fs(15) }}>
              {tab.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
