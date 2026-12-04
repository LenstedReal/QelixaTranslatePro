import { Animated, Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, type RouteName } from '../navigation/router';
import { useTheme } from '../theme/theme';
import { ASSETS, Emblem } from './Brand';
import { Icon, type IconName } from './Icon';
import { usePresence } from './overlays';
import { T } from './ui';

type Item = { route: RouteName; label: string; icon: IconName };

/* Item names match the destination screens' titles. */
const MAIN: ReadonlyArray<Item> = [
  { route: 'home', label: 'Ana Sayfa', icon: 'house' },
  { route: 'history', label: 'Geçmiş', icon: 'history' },
  { route: 'saved', label: 'Kaydedilenler', icon: 'star' },
  { route: 'offline', label: 'Çevrimdışı', icon: 'cloudDownload' },
  { route: 'glossary', label: 'Sözlük', icon: 'bookOpen' },
  { route: 'tools', label: 'Araçlar', icon: 'grid' },
];

const SECONDARY: ReadonlyArray<Item> = [
  { route: 'about', label: 'Hakkında', icon: 'info' },
  { route: 'privacy', label: 'Gizlilik', icon: 'shieldCheck' },
];

/** Side menu (Qelixa Clean): full-height sheet, small brand on top, plain list, signature at the bottom. */
export function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { route, open: openRoute } = useRouter();
  const { mounted, anim } = usePresence(open, 240);
  if (!mounted) return null;

  const panelW = Math.min(width * 0.84, 360);
  const current = route.name;
  const go = (r: RouteName) => {
    onClose();
    openRoute(r);
  };

  const row = (it: Item) => {
    const active = current === it.route;
    return (
      <Pressable
        key={it.route}
        accessibilityRole="button"
        accessibilityLabel={it.label}
        accessibilityState={{ selected: active }}
        onPress={() => go(it.route)}
        style={({ pressed }) => ({
          minHeight: Math.max(52, t.sp(52)),
          marginHorizontal: t.sp(12),
          paddingHorizontal: t.sp(14),
          borderRadius: t.sp(26),
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.sp(16),
          backgroundColor: active ? t.c.accentSoft : pressed ? t.c.surface : 'transparent',
        })}
      >
        <Icon name={it.icon} size={t.sp(22)} color={active ? t.c.accent : t.c.muted} />
        <T v="label" weight={active ? 'semibold' : 'medium'} color={active ? t.c.accent : t.c.text} numberOfLines={1} style={{ flex: 1, fontSize: t.fs(16), lineHeight: t.fs(21) }}>
          {it.label}
        </T>
      </Pressable>
    );
  };

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.c.overlay, opacity: anim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Menüyü kapat" />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: panelW,
          backgroundColor: t.c.panel,
          borderTopRightRadius: t.sp(16),
          borderBottomRightRadius: t.sp(16),
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [-(panelW + 8), 0] }) }],
        }}
      >
        {/* brand: small emblem + name, close button */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp(10), paddingLeft: t.sp(24), paddingRight: t.sp(8), minHeight: t.sp(64) }}>
          <Emblem composition="none" width={t.sp(28)} />
          <T v="title" weight="semibold" style={{ flex: 1, fontSize: t.fs(20), lineHeight: t.fs(26) }} numberOfLines={1}>
            Qelixa
          </T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Menüyü kapat"
            onPress={onClose}
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.surface : 'transparent' })}
          >
            <Icon name="x" size={t.sp(22)} color={t.c.text} />
          </Pressable>
        </View>
        <View style={{ height: t.m.hair, backgroundColor: t.c.border, marginBottom: t.sp(8) }} />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: t.sp(2), paddingBottom: t.sp(8) }} showsVerticalScrollIndicator={false} bounces={false}>
          {MAIN.map(row)}
          <View style={{ height: t.m.hair, backgroundColor: t.c.border, marginVertical: t.sp(8), marginHorizontal: t.sp(24) }} />
          {SECONDARY.map(row)}
        </ScrollView>
        {/* footer: signature */}
        <View pointerEvents="none" style={{ alignItems: 'center', paddingVertical: t.sp(16) }}>
          <Image
            source={ASSETS.signature}
            resizeMode="contain"
            accessibilityLabel="by lenstedreal"
            style={{ width: t.sp(110), height: t.sp(110) / (813 / 198), tintColor: t.dark ? undefined : t.c.muted, opacity: 0.8 }}
          />
        </View>
      </Animated.View>
    </View>
  );
}
