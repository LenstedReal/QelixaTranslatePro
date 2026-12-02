import { Animated, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { useRouter, type RouteName } from '../navigation/router';
import { useTheme } from '../theme/theme';
import { Emblem, Signature, Wordmark } from './Brand';
import { Icon, type IconName } from './Icon';
import { usePresence } from './overlays';
import { T } from './ui';

const MAIN: ReadonlyArray<{ route: RouteName; label: string; icon: IconName }> = [
  { route: 'home', label: 'Ana Sayfa', icon: 'house' },
  { route: 'history', label: 'Geçmiş', icon: 'history' },
  { route: 'saved', label: 'Kaydedilenler', icon: 'star' },
  { route: 'offline', label: 'Çevrimdışı', icon: 'cloudDownload' },
  { route: 'glossary', label: 'Sözlük', icon: 'bookOpen' },
  { route: 'tools', label: 'Araçlar', icon: 'grid' },
];

const SECONDARY: ReadonlyArray<{ route: RouteName; label: string; icon: IconName }> = [
  { route: 'settings', label: 'Ayarlar', icon: 'settings' },
  { route: 'about', label: 'Hakkında', icon: 'info' },
  { route: 'privacy', label: 'Gizlilik', icon: 'shieldCheck' },
];

export function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { route, open: openRoute } = useRouter();
  const { mounted, anim } = usePresence(open, 240);
  if (!mounted) return null;

  const panelW = Math.min(width, 430);
  const fullScreen = width < 520;
  const current = route.name;

  const go = (r: RouteName) => {
    onClose();
    openRoute(r);
  };

  const item = (it: { route: RouteName; label: string; icon: IconName }) => {
    const active = current === it.route;
    return (
      <Pressable
        key={it.route}
        accessibilityRole="button"
        accessibilityLabel={it.label}
        accessibilityState={{ selected: active }}
        onPress={() => go(it.route)}
        style={({ pressed }) => [
          styles.item,
          active && { borderColor: t.c.accent, backgroundColor: t.c.accentSoft },
          pressed && !active && { backgroundColor: t.dark ? 'rgba(255,255,255,0.04)' : t.c.bgAlt },
        ]}
      >
        {active ? <ActiveGlow /> : null}
        <Icon name={it.icon} size={25} color={active ? '#FFFFFF' : t.c.silver} strokeWidth={1.7} />
        <T v="heading" color={active ? '#FFFFFF' : t.c.text} style={{ fontWeight: active ? '700' : '500', fontSize: t.fs(18) }}>
          {it.label}
        </T>
      </Pressable>
    );
  };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.c.overlay, opacity: anim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Menüyü kapat" />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        style={[
          styles.panel,
          {
            width: panelW,
            height,
            paddingTop: insets.top + 12,
            paddingBottom: insets.bottom + 14,
            backgroundColor: t.dark ? '#070A0D' : t.c.bg,
            borderColor: t.dark ? 'rgba(191,197,206,0.28)' : t.c.borderStrong,
            borderRadius: fullScreen ? 0 : 28,
            borderWidth: fullScreen ? 0 : 1,
            transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [-panelW, 0] }) }],
          },
        ]}
      >
        <CornerGlow width={panelW} height={height} />
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Menüyü kapat" onPress={onClose} hitSlop={12} style={styles.close}>
            <Icon name="x" size={28} color={t.dark ? '#F1F3F6' : t.c.text} strokeWidth={1.8} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 12, flexGrow: 1 }} showsVerticalScrollIndicator={false}>
          <View style={{ alignItems: 'center', marginTop: -6 }}>
            <Emblem width={Math.min(panelW * 0.5, 210)} />
            <Wordmark width={Math.min(panelW * 0.62, 260)} style={{ marginTop: 4 }} />
          </View>
          <View style={[styles.rule, { backgroundColor: t.c.borderStrong }]} />
          <View style={{ gap: 6 }}>{MAIN.map(item)}</View>
          <View style={[styles.rule, { backgroundColor: t.c.border, marginVertical: 14 }]} />
          <View style={{ gap: 6 }}>{SECONDARY.map(item)}</View>
          <View style={{ flex: 1, minHeight: 28 }} />
          <View style={{ alignItems: 'center', paddingTop: 8 }}>
            {t.dark ? (
              <Signature width={Math.min(panelW * 0.5, 210)} lineWidth={0} />
            ) : (
              <T v="small" color={t.c.muted} style={{ fontStyle: 'italic' }}>
                by lenstedreal
              </T>
            )}
          </View>
        </ScrollView>
      </Animated.View>
    </Animated.View>
  );
}

function ActiveGlow() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100" pointerEvents="none">
      <Defs>
        <RadialGradient id="drawerActive" cx="18" cy="50" rx="90" ry="140" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#D72638" stopOpacity={0.55} />
          <Stop offset="1" stopColor="#D72638" stopOpacity={0.04} />
        </RadialGradient>
      </Defs>
      <Path d="M0 0 H100 V100 H0 Z" fill="url(#drawerActive)" />
    </Svg>
  );
}

function CornerGlow({ width, height }: { width: number; height: number }) {
  const w = width;
  const h = height;
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path d={`M ${w * 0.55} ${h + 6} Q ${w * 0.92} ${h * 0.95} ${w + 6} ${h * 0.82}`} stroke="#D72638" strokeOpacity={0.1} strokeWidth={22} fill="none" />
      <Path d={`M ${w * 0.55} ${h + 6} Q ${w * 0.92} ${h * 0.95} ${w + 6} ${h * 0.82}`} stroke="#D72638" strokeOpacity={0.35} strokeWidth={6} fill="none" />
      <Path d={`M ${w * 0.55} ${h + 6} Q ${w * 0.92} ${h * 0.95} ${w + 6} ${h * 0.82}`} stroke="#FF7A86" strokeOpacity={0.9} strokeWidth={1.4} fill="none" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  item: {
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 22,
    paddingHorizontal: 22,
    overflow: 'hidden',
  },
  rule: { height: 1, marginTop: 18, marginBottom: 14, opacity: 0.7 },
});
