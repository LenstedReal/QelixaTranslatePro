import { useId } from 'react';
import { Image, StyleSheet, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { BLOCK_BOX, GLOBE_BOX, ORBIT_BOX, SEAL_IMAGE, SEAL_PLACEMENT, type EmblemComposition } from './brandGeometry';

export type { EmblemComposition } from './brandGeometry';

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
  /** Reference-01 globe + orbit + bubbles, native 1254-px source (720x678 px); geometry in brandGeometry.ts. */
  emblemBody: require('../../assets/brand/emblem-body-01.png'),
  /** Reference-01 2027 seal (187x187 px). */
  seal2027: require('../../assets/brand/seal-2027.png'),
  /** Layers of the reference-01 body for the per-composition arrangement (native 1254-px source). */
  emblemGlobe: require('../../assets/brand/emblem-globe-01.png'),
  emblemOrbit: require('../../assets/brand/emblem-orbit-01.png'),
  emblemBubbles: require('../../assets/brand/emblem-bubbles-01.png'),
};

const pct = (n: number) => `${n}%` as const;

export const emblemLayerStyle = (layer: { left: number; top: number; width: number; height: number }): ImageStyle => ({
  position: 'absolute',
  left: pct(layer.left),
  top: pct(layer.top),
  width: pct(layer.width),
  height: pct(layer.height),
});

type Box = { x0: number; y0: number; x1: number; y1: number };
type LayerPct = { left: number; top: number; width: number; height: number };

/**
 * Layout of an emblem composition (unit = globe radius, origin = globe centre):
 * - aspect: width / height of the Emblem box (union of body and seal)
 * - widthInRadii: box width in globe radii (globe radius in dp = width / widthInRadii)
 * - globe: globe centre as % of the box; body / seal: layer boxes as % of the box (seal null for 'none').
 */
export function emblemComposition(composition: EmblemComposition): {
  aspect: number;
  widthInRadii: number;
  heightInRadii: number;
  globe: { cx: number; cy: number };
  globeLayer: LayerPct;
  orbit: LayerPct;
  bubbles: LayerPct;
  seal: LayerPct | null;
} {
  const block: Box = BLOCK_BOX[composition];
  const p = composition === 'none' ? null : SEAL_PLACEMENT[composition];
  const seal: Box | null = p
    ? { x0: p.dx + SEAL_IMAGE.x0 * p.d, y0: p.dy + SEAL_IMAGE.y0 * p.d, x1: p.dx + SEAL_IMAGE.x1 * p.d, y1: p.dy + SEAL_IMAGE.y1 * p.d }
    : null;
  const parts: Box[] = seal ? [GLOBE_BOX, ORBIT_BOX, block, seal] : [GLOBE_BOX, ORBIT_BOX, block];
  const box: Box = {
    x0: Math.min(...parts.map((q) => q.x0)),
    y0: Math.min(...parts.map((q) => q.y0)),
    x1: Math.max(...parts.map((q) => q.x1)),
    y1: Math.max(...parts.map((q) => q.y1)),
  };
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  const rel = (q: Box): LayerPct => ({
    left: ((q.x0 - box.x0) / w) * 100,
    top: ((q.y0 - box.y0) / h) * 100,
    width: ((q.x1 - q.x0) / w) * 100,
    height: ((q.y1 - q.y0) / h) * 100,
  });
  return {
    aspect: w / h,
    widthInRadii: w,
    heightInRadii: h,
    globe: { cx: (-box.x0 / w) * 100, cy: (-box.y0 / h) * 100 },
    globeLayer: rel(GLOBE_BOX),
    orbit: rel(ORBIT_BOX),
    bubbles: rel(block),
    seal: seal ? rel(seal) : null,
  };
}

/**
 * Globe + 文/A bubbles + red orbit + 2027 seal.
 * composition (optional; omitted = the previous generic layout, unchanged):
 *  'logo'    reference 01: seal detached (centre 1.455 R at -34 deg, gap 50 px on the 1254-px logo)
 *  'home'    reference 02: seal just outside the globe, nearly touching (1.43 R at -43 deg)
 *  'overlap' reference 06: seal overlapping the rim (1.169 R at -46 deg)
 *  'splash'  reference 03: seal overlapping the rim (1.198 R at -46 deg)
 *  'none'    reference 05: no seal
 * width = width of the whole box (body + seal); see emblemComposition() for the globe position inside it.
 */
export function Emblem({ width, style, composition }: { width: number; style?: StyleProp<ViewStyle>; composition?: EmblemComposition }) {
  if (!composition) {
    return (
      <View style={[{ width, height: width / GEO.emblemAspect }, style]} accessibilityRole="image" accessibilityLabel="Qelixa amblemi">
        <Image source={ASSETS.emblem} style={emblemLayerStyle(GEO.emblem)} resizeMode="stretch" />
        <Image source={ASSETS.seal} style={emblemLayerStyle(GEO.seal)} resizeMode="stretch" />
      </View>
    );
  }
  const g = emblemComposition(composition);
  return (
    <View style={[{ width, height: width / g.aspect }, style]} accessibilityRole="image" accessibilityLabel="Qelixa amblemi">
      <Image source={ASSETS.emblemGlobe} style={emblemLayerStyle(g.globeLayer)} resizeMode="stretch" />
      <Image source={ASSETS.emblemOrbit} style={emblemLayerStyle(g.orbit)} resizeMode="stretch" />
      <Image source={ASSETS.emblemBubbles} style={emblemLayerStyle(g.bubbles)} resizeMode="stretch" />
      {g.seal ? <Image source={ASSETS.seal2027} style={emblemLayerStyle(g.seal)} resizeMode="stretch" /> : null}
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

/**
 * Soft light sweeps of the header references: thick, low-intensity layered strokes (no bright core line),
 * fading out at both ends. Colours sampled from references 02 (home) and 06 (settings).
 */
function GlowSweeps({ width: w, height: h, variant }: { width: number; height: number; variant: 'home' | 'settings' }) {
  const uid = useSvgId('hg');
  const v =
    variant === 'settings'
      ? {
          red: { color: '#E8101E', d: `M ${-0.02 * w} ${0.45 * h} Q ${0.08 * w} ${0.88 * h} ${0.29 * w} ${0.95 * h}`, x1: -0.02 * w, y1: 0.45 * h, x2: 0.29 * w, y2: 0.95 * h },
          blue: { color: '#39A2FD', d: `M ${1.02 * w} ${0.21 * h} Q ${0.9 * w} ${0.8 * h} ${0.67 * w} ${0.94 * h}`, x1: 1.02 * w, y1: 0.21 * h, x2: 0.67 * w, y2: 0.94 * h },
        }
      : {
          red: { color: '#C80D1A', d: `M ${-0.02 * w} ${0.58 * h} Q ${0.06 * w} ${0.9 * h} ${0.23 * w} ${0.96 * h}`, x1: -0.02 * w, y1: 0.58 * h, x2: 0.23 * w, y2: 0.96 * h },
          blue: { color: '#4978B8', d: `M ${1.02 * w} ${0.33 * h} Q ${0.92 * w} ${0.85 * h} ${0.69 * w} ${0.95 * h}`, x1: 1.02 * w, y1: 0.33 * h, x2: 0.69 * w, y2: 0.95 * h },
        };
  const layers = [
    { k: 0.06, o: 0.1 },
    { k: 0.035, o: 0.2 },
    { k: 0.018, o: 0.42 },
    { k: 0.008, o: 0.6 },
  ];
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        {(['red', 'blue'] as const).map((key) => {
          const s = v[key];
          return (
            <LinearGradient key={key} id={`${uid}${key}`} gradientUnits="userSpaceOnUse" x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2}>
              <Stop offset="0" stopColor={s.color} stopOpacity={0} />
              <Stop offset="0.3" stopColor={s.color} stopOpacity={1} />
              <Stop offset="0.75" stopColor={s.color} stopOpacity={0.85} />
              <Stop offset="1" stopColor={s.color} stopOpacity={0} />
            </LinearGradient>
          );
        })}
      </Defs>
      {(['red', 'blue'] as const).flatMap((key) =>
        layers.map((l, i) => (
          <Path key={`${key}${i}`} d={v[key].d} stroke={`url(#${uid}${key})`} strokeWidth={Math.max(1, l.k * w)} strokeOpacity={l.o} fill="none" strokeLinecap="round" />
        )),
      )}
    </Svg>
  );
}

/**
 * Backdrop of the brand header (references 02 and 06): a dim grey dotted world map across the header and
 * soft red (left) / blue (right) light sweeps. `variant` picks the measured geometry of each reference.
 */
export function HeroBackdrop({
  width,
  height,
  mapTop,
  variant = 'home',
}: {
  width: number;
  height: number;
  mapTop: number;
  variant?: 'home' | 'settings';
}) {
  const mapW = width * 0.96;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <WorldDots width={mapW} height={mapW / GEO.worldAspect} top={mapTop} opacity={1} tint="#2D3542" />
      <GlowSweeps width={width} height={height} variant={variant} />
    </View>
  );
}

const styles = StyleSheet.create({
  sigRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
