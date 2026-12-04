import { useId } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useRouter, type RouteName } from '../navigation/router';
import { useTheme } from '../theme/theme';
import { ASSETS, Emblem, Wordmark } from './Brand';
import { Icon, type IconName } from './Icon';
import { usePresence } from './overlays';
import { T } from './ui';

type Item = { route: RouteName; label: string; icon: IconName };

/* Item names are the ones of reference 05 (the destination screens' titles must match them). */
const MAIN: ReadonlyArray<Item> = [
  { route: 'home', label: 'Ana Sayfa', icon: 'house' },
  { route: 'history', label: 'Geçmiş', icon: 'history' },
  { route: 'saved', label: 'Kaydedilenler', icon: 'star' },
  { route: 'offline', label: 'Çevrimdışı', icon: 'cloudDownload' },
  { route: 'glossary', label: 'Sözlük', icon: 'bookOpen' },
  { route: 'tools', label: 'Araçlar', icon: 'grid' },
];

const SECONDARY: ReadonlyArray<Item> = [
  { route: 'settings', label: 'Ayarlar', icon: 'settings' },
  { route: 'about', label: 'Hakkında', icon: 'info' },
  { route: 'privacy', label: 'Gizlilik', icon: 'shieldCheck' },
];

/*
 * Geometry measured on reference 05 (941 × 1671 px), converted with t.px(). Values are relative to the
 * panel's top-left corner unless noted (the panel's outer rim sits at x 12…929, y 12…1655).
 */
const G = {
  insetX: 12,
  insetTop: 12,
  insetBottom: 16,
  radius: 44,
  rim: 2.4,
  close: { cxFromRight: 62.5, cy: 64.5, box: 57.6, stroke: 1.75 },
  // Emblem without the seal: globe centre (469.4, 178.5), R 93.5 → logo-crop image box.
  emblem: { left: 351, top: 76.4, width: 218.4, height: 209.1 },
  wordmark: { left: 319.5, top: 246, width: 277.5 },
  hair1: { y: 365.5, x0: 138, x1: 778, peak: 0.49 },
  listTop: 397.7, // first row's box top (row centre 446)
  pitchMain: 96.6,
  pitchSecondary: 93.3,
  hair2: { gapAbove: 61.5, gapBelow: 66, x0: 18, x1: 888, peak: 0.52 },
  pill: { inset: 52, height: 95, radius: 30, stroke: 2.2 },
  iconCx: 144.7,
  iconBox: 56,
  iconStroke: 1.9,
  labelX: 246,
  labelSize: 37.5,
  signature: { width: 271.4, bottomGap: 109.2, cxShift: 5 },
  footer: 175.3, // signature top → panel bottom
} as const;

/** Side menu of reference 05: inset rounded panel, small emblem (no seal), nine items, signature, red light arc. */
export function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { route, open: openRoute } = useRouter();
  const { mounted, anim } = usePresence(open, 240);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (!mounted) return null;

  const p = t.px;
  const left = p(G.insetX) + insets.left;
  const top = insets.top + p(G.insetTop);
  const panelW = Math.min(width - left - p(G.insetX) - insets.right, 520);
  const panelH = height - top - insets.bottom - p(G.insetBottom);
  const radius = p(G.radius);
  const rim = Math.max(t.m.hair, p(G.rim));
  const current = route.name;
  const ink = t.dark ? '#F4F6F9' : t.c.text;

  /* Rows keep the reference pitch but never drop below a 38-dp touch height (small phones). */
  const rowH = (pitch: number) => Math.max(p(pitch), 38);
  const go = (r: RouteName) => {
    onClose();
    openRoute(r);
  };

  const row = (it: Item, pitch: number) => {
    const active = current === it.route;
    return (
      <Pressable
        key={it.route}
        accessibilityRole="button"
        accessibilityLabel={it.label}
        accessibilityState={{ selected: active }}
        onPress={() => go(it.route)}
        style={({ pressed }) => ({ height: rowH(pitch), justifyContent: 'center', opacity: pressed && !active ? 0.6 : 1 })}
      >
        {active ? <ActivePill uid={uid} rowHeight={rowH(pitch)} /> : null}
        <View style={{ position: 'absolute', left: p(G.iconCx - G.iconBox / 2), top: (rowH(pitch) - p(G.iconBox)) / 2 }}>
          <Icon name={it.icon} size={p(G.iconBox)} color={active ? '#FFFFFF' : ink} strokeWidth={G.iconStroke} />
        </View>
        <T
          v="label"
          weight={active ? 'semibold' : 'medium'}
          color={active ? '#FFFFFF' : ink}
          numberOfLines={1}
          style={{ marginLeft: p(G.labelX), marginRight: p(G.pill.inset + 12), fontSize: t.fs(G.labelSize * 0.4177) }}
        >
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
          left,
          top,
          width: panelW,
          height: panelH,
          borderRadius: radius,
          overflow: 'hidden',
          backgroundColor: t.dark ? '#030509' : t.c.panel,
          transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [-(panelW + left + 8), 0] }) }],
        }}
      >
        <PanelArt uid={uid} w={panelW} h={panelH} radius={radius} rim={rim} />
        {/* brand header: emblem without the seal, wordmark, fading hairline */}
        <View style={{ height: p(G.listTop) }}>
          {/* Reference 05 composition (no seal): box x362.4 y91.1 w216.3 on the screen = x350.4 y79.1 inside the panel. */}
          <Emblem composition="none" width={p(216.3)} style={{ position: 'absolute', left: p(350.4), top: p(79.1) }} />
          <Wordmark width={p(G.wordmark.width)} style={{ position: 'absolute', left: p(G.wordmark.left), top: p(G.wordmark.top) }} />
          <FadeRule uid={`${uid}h1`} top={p(G.hair1.y)} x0={p(G.hair1.x0)} x1={p(G.hair1.x1)} peak={G.hair1.peak} color={t.dark ? '#D9DEE5' : t.c.silver} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Menüyü kapat"
            onPress={onClose}
            hitSlop={10}
            style={({ pressed }) => ({
              position: 'absolute',
              right: p(G.close.cxFromRight) - 20,
              top: p(G.close.cy) - 20,
              width: 40,
              height: 40,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Icon name="x" size={p(G.close.box)} color={ink} strokeWidth={G.close.stroke} />
          </Pressable>
        </View>
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} bounces={false}>
          {MAIN.map((it) => row(it, G.pitchMain))}
          <View style={{ height: p(G.hair2.gapAbove + G.hair2.gapBelow) - p(G.pitchMain) / 2 - p(G.pitchSecondary) / 2 }}>
            <FadeRule
              uid={`${uid}h2`}
              top={p(G.hair2.gapAbove) - p(G.pitchMain) / 2}
              x0={p(G.hair2.x0)}
              x1={p(G.hair2.x1)}
              peak={G.hair2.peak}
              color={t.dark ? '#E4E8EE' : t.c.silver}
            />
          </View>
          {SECONDARY.map((it) => row(it, G.pitchSecondary))}
        </ScrollView>
        {/* footer: signature anchored to the bottom */}
        <View pointerEvents="none" style={{ height: p(G.footer), alignItems: 'center' }}>
          <Image
            source={ASSETS.signature}
            resizeMode="contain"
            accessibilityLabel="by lenstedreal"
            style={{
              width: p(G.signature.width),
              height: p(G.signature.width) / (813 / 198),
              marginTop: p(G.footer - G.signature.bottomGap) - p(G.signature.width) / (813 / 198),
              transform: [{ translateX: p(G.signature.cxShift) }],
              tintColor: t.dark ? undefined : t.c.muted,
            }}
          />
        </View>
      </Animated.View>
    </View>
  );
}

/** Rim (silver, brighter towards the middle of the top and bottom edges) and the red light arc of the bottom-right corner. */
function PanelArt({ uid, w, h, radius, rim }: { uid: string; w: number; h: number; radius: number; rim: number }) {
  const t = useTheme();
  const p = t.px;
  // Arc measured on 05: circle centre 430 px left / 463 px above the panel's bottom-right corner, R 477.
  const cx = w - p(430);
  const cy = h - p(463);
  const r = p(477);
  const xb = cx + Math.sqrt(Math.max(0, r * r - (h - cy) * (h - cy)));
  const yr = cy + Math.sqrt(Math.max(0, r * r - (w - cx) * (w - cx)));
  const arc = `M ${xb.toFixed(1)} ${(h + 1).toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 0 ${(w + 1).toFixed(1)} ${yr.toFixed(1)}`;
  const silver = t.dark ? '#C9CED6' : '#4A5363';
  const layers: ReadonlyArray<[number, number, string]> = [
    [p(30), 0.06, 'g'],
    [p(16), 0.12, 'g'],
    [p(7), 0.38, 'g'],
    [p(3.2), 0.9, 'g'],
    [p(1.4), 0.95, 'c'],
  ];
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={`${uid}rim`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={silver} stopOpacity={t.dark ? 0.5 : 0.35} />
          <Stop offset="0.5" stopColor={silver} stopOpacity={t.dark ? 0.9 : 0.55} />
          <Stop offset="1" stopColor={silver} stopOpacity={t.dark ? 0.45 : 0.35} />
        </LinearGradient>
        <LinearGradient id={`${uid}ag`} gradientUnits="userSpaceOnUse" x1={xb} y1={h} x2={w} y2={yr}>
          <Stop offset="0" stopColor="#D72638" stopOpacity={0} />
          <Stop offset="0.45" stopColor="#E0102A" stopOpacity={1} />
          <Stop offset="0.8" stopColor="#E0102A" stopOpacity={0.85} />
          <Stop offset="1" stopColor="#D72638" stopOpacity={0.1} />
        </LinearGradient>
        <LinearGradient id={`${uid}ac`} gradientUnits="userSpaceOnUse" x1={xb} y1={h} x2={w} y2={yr}>
          <Stop offset="0" stopColor="#FF6A78" stopOpacity={0} />
          <Stop offset="0.45" stopColor="#FF6A78" stopOpacity={1} />
          <Stop offset="0.85" stopColor="#FF6A78" stopOpacity={0.7} />
          <Stop offset="1" stopColor="#FF6A78" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {layers.map(([sw, op, kind], i) => (
        <Path key={i} d={arc} stroke={`url(#${uid}${kind === 'g' ? 'ag' : 'ac'})`} strokeWidth={sw} strokeOpacity={op} fill="none" />
      ))}
      <Rect x={rim / 2} y={rim / 2} width={w - rim} height={h - rim} rx={radius - rim / 2} ry={radius - rim / 2} fill="none" stroke={`url(#${uid}rim)`} strokeWidth={rim} />
    </Svg>
  );
}

/** Thin rule that fades out towards both ends (the two separators of reference 05). */
function FadeRule({ uid, top, x0, x1, peak, color }: { uid: string; top: number; x0: number; x1: number; peak: number; color: string }) {
  const w = Math.max(1, x1 - x0);
  return (
    <Svg pointerEvents="none" width={w} height={2} style={{ position: 'absolute', left: x0, top: top - 1 }}>
      <Defs>
        <LinearGradient id={uid} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={color} stopOpacity={0} />
          <Stop offset={String(peak * 0.5)} stopColor={color} stopOpacity={0.22} />
          <Stop offset={String(peak)} stopColor={color} stopOpacity={0.92} />
          <Stop offset={String(peak + (1 - peak) * 0.5)} stopColor={color} stopOpacity={0.3} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0.3} width={w} height={1.4} fill={`url(#${uid})`} />
    </Svg>
  );
}

/** Active item: deep-red gradient pill with a red rim, both fading from left to right (reference 05). */
function ActivePill({ uid, rowHeight }: { uid: string; rowHeight: number }) {
  const t = useTheme();
  const p = t.px;
  const { width } = useWindowDimensions();
  const insetL = p(G.pill.inset);
  const insets = useSafeAreaInsets();
  const panelW = Math.min(width - 2 * p(G.insetX) - insets.left - insets.right, 520);
  const w = panelW - 2 * insetL;
  const h = p(G.pill.height);
  const sw = Math.max(1, p(G.pill.stroke));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: insetL, top: (rowHeight - h) / 2, width: w, height: h }}>
      <Svg width={w} height={h}>
        <Defs>
          <LinearGradient id={`${uid}pf`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#B4000F" />
            <Stop offset="0.06" stopColor="#96000E" />
            <Stop offset="0.14" stopColor="#6E0111" />
            <Stop offset="0.24" stopColor="#4E0212" />
            <Stop offset="0.35" stopColor="#3D0511" />
            <Stop offset="0.5" stopColor="#320511" />
            <Stop offset="0.68" stopColor="#22050F" />
            <Stop offset="0.86" stopColor="#15040D" />
            <Stop offset="1" stopColor="#12030C" />
          </LinearGradient>
          <LinearGradient id={`${uid}pr`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#FF021C" />
            <Stop offset="0.17" stopColor="#EC0122" />
            <Stop offset="0.29" stopColor="#C50520" />
            <Stop offset="0.41" stopColor="#B30A27" />
            <Stop offset="0.5" stopColor="#9A0826" />
            <Stop offset="0.68" stopColor="#64061D" />
            <Stop offset="0.88" stopColor="#2C0615" />
            <Stop offset="1" stopColor="#240511" />
          </LinearGradient>
        </Defs>
        <Rect x={sw / 2} y={sw / 2} width={w - sw} height={h - sw} rx={p(G.pill.radius)} ry={p(G.pill.radius)} fill={`url(#${uid}pf)`} stroke={`url(#${uid}pr)`} strokeWidth={sw} />
      </Svg>
    </View>
  );
}
