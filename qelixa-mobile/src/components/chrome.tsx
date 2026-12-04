import { useEffect, useId, useState, type ReactNode } from 'react';
import { Keyboard, Platform, Pressable, View } from 'react-native';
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
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.sp(10),
        paddingTop: insets.top + t.sp(6),
        paddingLeft: t.px(31),
        paddingRight: t.px(37),
        paddingBottom: t.sp(8),
        minHeight: insets.top + t.sp(44),
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Geri"
        onPress={onBack ?? (() => back())}
        hitSlop={14}
        style={({ pressed }) => ({ width: t.px(48.7), height: t.sp(28), alignItems: 'flex-start', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
      >
        <Icon name="arrowLeft" size={t.px(48.7)} color={t.c.text} strokeWidth={1.35} />
      </Pressable>
      <T v="title" style={{ flex: 1, fontSize: t.fs(14.5) }} numberOfLines={1} accessibilityRole="header">
        {title}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp(14) }}>{right}</View>
    </View>
  );
}

/** Menu + crown/bookmark/settings row of the home reference (three 58-px squares, 21 px apart). */
export function HomeHeader() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const ui = useUI();
  const { navigate } = useRouter();
  const box = t.px(58);
  const ink = t.dark ? '#F1F3F6' : t.c.text;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: insets.top + t.sp(6),
        paddingLeft: t.px(39),
        paddingRight: t.px(30),
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Menüyü aç"
        onPress={() => ui.setDrawerOpen(true)}
        hitSlop={12}
        style={({ pressed }) => ({ width: t.px(58), height: box, alignItems: 'flex-start', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
      >
        <Icon name="menu" size={t.px(56)} color={ink} strokeWidth={1.33} />
      </Pressable>
      <View style={{ flexDirection: 'row', gap: t.px(21) }}>
        <IconButton icon="crown" iconSize={t.px(33.5)} label="Qelixa Pro hakkında" onPress={() => navigate('about')} size={box} color={ink} />
        <IconButton icon="bookmark" iconSize={t.px(33.5)} label="Kaydedilenler" onPress={() => navigate('saved')} size={box} color={ink} />
        <IconButton icon="settings" iconSize={t.px(33.5)} label="Ayarlar" onPress={() => navigate('settings')} size={box} color={ink} />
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

/** Height of the navigation pill of the reference (118 px on the 941-px artwork). */
export const NAV_DESIGN_H = 118;
/** Kept for older call sites: pill height at 393 dp. Prefer `useNavSpace()`. */
export const NAV_HEIGHT = 50;

/**
 * Vertical space the floating navigation occupies above the bottom screen edge (pill + gap + safe area).
 * Tab screens add this to the bottom padding of their scroll content so nothing hides under the pill.
 */
export function useNavSpace(): { pill: number; bottom: number; total: number } {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const pill = Math.max(46, t.px(NAV_DESIGN_H));
  const bottom = Math.max(insets.bottom + t.sp(4), t.px(41));
  return { pill, bottom, total: pill + bottom + t.sp(8) };
}

/** Floating pill navigation (Ana Sayfa · Çeviri · Ayarlar) with the red glow on the active tab. */
export function BottomNav() {
  const t = useTheme();
  const { stack, reset } = useRouter();
  const root = stack[0]?.name;
  const top = stack[stack.length - 1]?.name;
  const keyboard = useKeyboardVisible();
  const space = useNavSpace();
  if (keyboard) return null;
  const idle = t.dark ? '#EEF1F5' : t.c.silver;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: t.px(13), paddingBottom: space.bottom }}>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          alignItems: 'stretch',
          height: space.pill,
          borderRadius: space.pill / 2,
          borderWidth: t.m.hair,
          borderColor: t.c.borderStrong,
          backgroundColor: t.c.navBg,
          overflow: 'hidden',
        }}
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
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', gap: t.sp(2), opacity: pressed ? 0.7 : 1 })}
            >
              {active ? <TabGlow height={space.pill} /> : null}
              <Icon name={tab.icon} size={t.px(52)} color={active ? t.c.accent : idle} strokeWidth={1.6} />
              <T v="nav" weight={active ? 'semibold' : 'medium'} color={active ? t.c.accent : idle} numberOfLines={1}>
                {tab.label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Soft red light on the top and bottom rim of the pill under the active tab (as in the settings reference). */
function TabGlow({ height }: { height: number }) {
  const t = useTheme();
  const id = `tg${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const w = 120;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' }}>
      <Svg width={w} height={height} viewBox={`0 0 ${w} ${height}`}>
        <Defs>
          <RadialGradient id={id} cx="0.5" cy="0.5" rx="0.5" ry="0.5">
            <Stop offset="0" stopColor={t.c.accent} stopOpacity={0.85} />
            <Stop offset="0.5" stopColor={t.c.accent} stopOpacity={0.22} />
            <Stop offset="1" stopColor={t.c.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={w / 2} cy={height} rx={w / 2} ry={7} fill={`url(#${id})`} />
        <Ellipse cx={w / 2} cy={height - 0.6} rx={w * 0.3} ry={0.9} fill={t.c.accent} />
        <Ellipse cx={w / 2} cy={0} rx={w * 0.42} ry={3.5} fill={`url(#${id})`} opacity={0.55} />
      </Svg>
    </View>
  );
}
