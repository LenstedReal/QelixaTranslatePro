import { useId } from 'react';
import { Image, StyleSheet, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

/* Layer geometry measured from the original logo artwork (scripts/extract_logo.py). */
export const GEO = {
  emblemAspect: 1.23554, // width / height of the full emblem box (globe + arc + bubbles + seal)
  emblem: { left: 0, top: 1.834, width: 82.991, height: 98.166 }, // % of the full emblem box
  seal: { left: 75.114, top: 0, width: 24.886, height: 30.889 },
  wordmarkAspect: 3.7963,
  signatureAspect: 4.10606,
  worldAspect: 1.78571,
} as const;

export const ASSETS = {
  emblem: require('../../assets/brand/emblem.png'),
  seal: require('../../assets/brand/seal.png'),
  wordmark: require('../../assets/brand/wordmark.png'),
  signature: require('../../assets/brand/signature.png'),
  world: require('../../assets/brand/world-dots.png'),
};

const pct = (n: number) => `${n}%` as const;

export const emblemLayerStyle = (layer: { left: number; top: number; width: number; height: number }): ImageStyle => ({
  position: 'absolute',
  left: pct(layer.left),
  top: pct(layer.top),
  width: pct(layer.width),
  height: pct(layer.height),
});

/** Globe + 文/A bubbles + red orbit + 2027 seal, exactly as in the logo artwork. */
export function Emblem({ width, style }: { width: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ width, height: width / GEO.emblemAspect }, style]} accessibilityRole="image" accessibilityLabel="Qelixa amblemi">
      <Image source={ASSETS.emblem} style={emblemLayerStyle(GEO.emblem)} resizeMode="stretch" />
      <Image source={ASSETS.seal} style={emblemLayerStyle(GEO.seal)} resizeMode="stretch" />
    </View>
  );
}

/** "QELIXA / TRANSLATE PRO" chrome wordmark. */
export function Wordmark({ width, style }: { width: number; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={ASSETS.wordmark}
      style={[{ width, height: width / GEO.wordmarkAspect }, style]}
      resizeMode="contain"
      accessibilityLabel="Qelixa Translate Pro"
    />
  );
}

/** Hand-written "by lenstedreal" with the thin silver rules on both sides. */
export function Signature({ width, lineWidth, color = '#BFC5CE' }: { width: number; lineWidth?: number; color?: string }) {
  const lw = lineWidth ?? width * 0.55;
  return (
    <View style={styles.sigRow} accessibilityLabel="by lenstedreal">
      <FadeLine width={lw} color={color} direction="right" />
      <Image source={ASSETS.signature} style={{ width, height: width / GEO.signatureAspect, marginHorizontal: width * 0.08 }} resizeMode="contain" />
      <FadeLine width={lw} color={color} direction="left" />
    </View>
  );
}

const useSvgId = (prefix: string) => `${prefix}${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

function FadeLine({ width, color, direction }: { width: number; color: string; direction: 'left' | 'right' }) {
  const id = useSvgId(`fade${direction}`);
  return (
    <Svg width={width} height={2}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={color} stopOpacity={direction === 'right' ? 0 : 0.75} />
          <Stop offset="1" stopColor={color} stopOpacity={direction === 'right' ? 0.75 : 0} />
        </LinearGradient>
      </Defs>
      <Path d={`M0 1 H${width}`} stroke={`url(#${id})`} strokeWidth={1} />
    </Svg>
  );
}

/** Dotted world map (sampled from the Qelixa artwork), tinted in brand blue. */
export function WorldDots({ width, height, top, opacity = 0.5, tint = '#3A78B8' }: { width: number; height?: number; top: number; opacity?: number; tint?: string }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top, left: 0, right: 0, alignItems: 'center', opacity }}>
      <Image source={ASSETS.world} style={{ width, height: height ?? width / GEO.worldAspect, tintColor: tint }} resizeMode="stretch" />
    </View>
  );
}

type Streak = { d: string; color: 'red' | 'blue'; x1: number; y1: number; x2: number; y2: number; strength?: number };

const STREAK_COLORS = {
  red: { glow: '#D72638', core: '#FF7A86' },
  blue: { glow: '#2875B8', core: '#8CC9FF' },
};

/** Soft light streaks (layered strokes instead of blur so it renders identically on Android/iOS). */
export function Streaks({ width, height, streaks }: { width: number; height: number; streaks: Streak[] }) {
  const uid = useSvgId('s');
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        {streaks.map((s, i) => (
          <LinearGradient key={i} id={`${uid}g${i}`} gradientUnits="userSpaceOnUse" x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2}>
            <Stop offset="0" stopColor={STREAK_COLORS[s.color].glow} stopOpacity={0} />
            <Stop offset="0.28" stopColor={STREAK_COLORS[s.color].glow} stopOpacity={1} />
            <Stop offset="0.7" stopColor={STREAK_COLORS[s.color].glow} stopOpacity={0.9} />
            <Stop offset="1" stopColor={STREAK_COLORS[s.color].glow} stopOpacity={0} />
          </LinearGradient>
        ))}
        {streaks.map((s, i) => (
          <LinearGradient key={`c${i}`} id={`${uid}c${i}`} gradientUnits="userSpaceOnUse" x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2}>
            <Stop offset="0" stopColor={STREAK_COLORS[s.color].core} stopOpacity={0} />
            <Stop offset="0.35" stopColor={STREAK_COLORS[s.color].core} stopOpacity={1} />
            <Stop offset="0.65" stopColor={STREAK_COLORS[s.color].core} stopOpacity={0.85} />
            <Stop offset="1" stopColor={STREAK_COLORS[s.color].core} stopOpacity={0} />
          </LinearGradient>
        ))}
      </Defs>
      {streaks.map((s, i) => {
        const k = s.strength ?? 1;
        return [
          <Path key={`a${i}`} d={s.d} stroke={`url(#${uid}g${i})`} strokeWidth={26} strokeOpacity={0.05 * k} fill="none" strokeLinecap="round" />,
          <Path key={`b${i}`} d={s.d} stroke={`url(#${uid}g${i})`} strokeWidth={14} strokeOpacity={0.1 * k} fill="none" strokeLinecap="round" />,
          <Path key={`c${i}`} d={s.d} stroke={`url(#${uid}g${i})`} strokeWidth={6} strokeOpacity={0.32 * k} fill="none" strokeLinecap="round" />,
          <Path key={`d${i}`} d={s.d} stroke={`url(#${uid}g${i})`} strokeWidth={2.6} strokeOpacity={0.85 * k} fill="none" strokeLinecap="round" />,
          <Path key={`e${i}`} d={s.d} stroke={`url(#${uid}c${i})`} strokeWidth={1.1} strokeOpacity={0.95 * k} fill="none" strokeLinecap="round" />,
        ];
      })}
    </Svg>
  );
}

/** Backdrop of the brand header: dotted map + red (left) and blue (right) streaks. */
export function HeroBackdrop({ width, height, mapTop }: { width: number; height: number; mapTop: number }) {
  const w = width;
  const h = height;
  const mapW = Math.min(w, 600);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <WorldDots width={mapW} height={mapW * 0.5} top={mapTop} opacity={0.8} tint="#6F86A6" />
      <Streaks
        width={w}
        height={h}
        streaks={[
          { color: 'red', d: `M -12 ${h * 0.46} Q ${w * 0.1} ${h * 0.9} ${w * 0.46} ${h * 0.99}`, x1: -12, y1: h * 0.46, x2: w * 0.46, y2: h * 0.99 },
          { color: 'blue', d: `M ${w + 12} ${h * 0.46} Q ${w * 0.9} ${h * 0.9} ${w * 0.54} ${h * 0.99}`, x1: w + 12, y1: h * 0.46, x2: w * 0.54, y2: h * 0.99 },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sigRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
