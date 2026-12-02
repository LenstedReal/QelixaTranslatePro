import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { useRouter, type RouteName } from '../navigation/router';
import { useTheme } from '../theme/theme';
import { Icon, type IconName } from './Icon';
import { useUI } from './overlays';
import { IconButton, T } from './ui';

/** Top bar of sub pages: back arrow + title (+ optional actions), as in the UI kit. */
export function PageHeader({ title, right, onBack }: { title: string; right?: ReactNode; onBack?: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { back } = useRouter();
  return (
    <View style={[styles.pageHeader, { paddingTop: insets.top + 6 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Geri"
        onPress={onBack ?? (() => back())}
        hitSlop={10}
        style={({ pressed }) => [styles.back, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Icon name="arrowLeft" size={24} color={t.c.text} strokeWidth={1.9} />
      </Pressable>
      <T v="title" style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">
        {title}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{right}</View>
    </View>
  );
}

/** Menu + crown/bookmark/settings row used on the home screen. */
export function HomeHeader() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const ui = useUI();
  const { navigate } = useRouter();
  return (
    <View style={[styles.homeHeader, { paddingTop: insets.top + 8 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Menüyü aç" onPress={() => ui.setDrawerOpen(true)} hitSlop={10} style={styles.menuBtn}>
        <Icon name="menu" size={28} color={t.dark ? '#F1F3F6' : t.c.text} strokeWidth={1.8} />
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <IconButton icon="crown" label="Qelixa Pro hakkında" onPress={() => navigate('about')} size={32} iconSize={18} color="#E6EAF0" />
        <IconButton icon="bookmark" label="Kaydedilenler" onPress={() => navigate('saved')} size={32} iconSize={18} color="#E6EAF0" />
        <IconButton icon="settings" label="Ayarlar" onPress={() => navigate('settings')} size={32} iconSize={18} color="#E6EAF0" />
      </View>
    </View>
  );
}

const TABS: ReadonlyArray<{ route: RouteName; label: string; icon: IconName }> = [
  { route: 'home', label: 'Ana Sayfa', icon: 'house' },
  { route: 'tools', label: 'Çeviri', icon: 'languages' },
  { route: 'settings', label: 'Ayarlar', icon: 'userCog' },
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

/** Floating pill navigation (Ana Sayfa · Çeviri · Ayarlar) with the red underline glow. */
export function BottomNav() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { stack, reset } = useRouter();
  const root = stack[0]?.name;
  const top = stack[stack.length - 1]?.name;
  const keyboard = useKeyboardVisible();
  if (keyboard) return null;
  return (
    <View pointerEvents="box-none" style={[styles.navWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View
        accessibilityRole="tablist"
        style={[
          styles.nav,
          {
            backgroundColor: t.c.navBg,
            borderColor: t.dark ? 'rgba(191,197,206,0.22)' : t.c.borderStrong,
          },
        ]}
      >
        {TABS.map((tab) => {
          const active = (stack.length === 1 ? root : top) === tab.route || (stack.length > 1 && root === tab.route && top === tab.route);
          return (
            <Pressable
              key={tab.route}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: active }}
              onPress={() => reset(tab.route)}
              style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.7 : 1 }]}
            >
              {active ? <TabGlow /> : null}
              <Icon name={tab.icon} size={25} color={active ? t.c.accent : t.dark ? '#E6EAF0' : t.c.silver} strokeWidth={1.7} />
              <T v="caption" color={active ? t.c.accent : t.dark ? '#E6EAF0' : t.c.silver} style={{ fontSize: t.fs(12), fontWeight: active ? '700' : '500' }}>
                {tab.label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function TabGlow() {
  const t = useTheme();
  return (
    <View pointerEvents="none" style={styles.glowWrap}>
      <Svg width={110} height={18} viewBox="0 0 110 18">
        <Defs>
          <RadialGradient id="tabGlow" cx="55" cy="9" rx="55" ry="9" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={t.c.accent} stopOpacity={0.9} />
            <Stop offset="0.45" stopColor={t.c.accent} stopOpacity={0.35} />
            <Stop offset="1" stopColor={t.c.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx="55" cy="9" rx="55" ry="9" fill="url(#tabGlow)" />
        <Ellipse cx="55" cy="9" rx="34" ry="1.2" fill={t.c.accent} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  pageHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 8 },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  homeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 12 },
  menuBtn: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  navWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingTop: 6 },
  nav: {
    flexDirection: 'row',
    borderRadius: 34,
    borderWidth: 1,
    height: 68,
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  glowWrap: { position: 'absolute', bottom: -6, left: 0, right: 0, alignItems: 'center' },
});

export const NAV_HEIGHT = 68;
