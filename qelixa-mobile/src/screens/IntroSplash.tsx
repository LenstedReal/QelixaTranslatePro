import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { ASSETS } from '../components/Brand';
import { BLOCK_BOX, ORBIT_BOX, SEAL_IMAGE, SEAL_PLACEMENT } from '../components/brandGeometry';
import { GLOBE_GLOW, SpinningGlobe } from '../components/splash/SpinningGlobe';

/**
 * Opening screen = reference 03 (941×1672 design px), built from the stable brand PNGs.
 * Every number below is measured on reference 03 (design px) unless noted.
 */
const WORDMARK = require('../../assets/brand/wordmark.png') as ImageSourcePropType; // 615×162
const SIGNATURE = require('../../assets/brand/signature.png') as ImageSourcePropType; // 813×198
const WORLD = require('../../assets/brand/world-dots.png') as ImageSourcePropType; // 1400×784

/** The splash stays while the app wakes up and opens as soon as it answers — at most 13 s in total. */
export const MAX_SPLASH_MS = 13000;
/** Counted from when the app's code starts, not from when this screen mounts. */
const BOOT_AT = Date.now();

const GROUND = '#05070A'; // same as the native splash (app.json) and the dark theme
const RED = '#E0283B';
const DW = 941;
const DH = 1672;
/** Reference-03 globe: centre and radius in design px. Orbit, bubbles and seal sit around it in globe radii (brandGeometry.ts). */
const GLOBE = { cx: 485.8, cy: 735.0, r: 244.2 };
/** Globe radius (dp) on the native splash: assets/splash-icon.png (768 px drawn 192 dp wide), made by docs/globe_assets.py. */
const NATIVE_R = 78;
/** One full turn of the Earth, and the time it takes to get up to speed. */
const TURN_MS = 16000;
const SPIN_RAMP_MS = 1400;
const SPIN_MS = MAX_SPLASH_MS;
/** Turns reached by the end of SPIN_MS (under one, so the texture never runs out). */
const SPIN_TURNS = (SPIN_MS - SPIN_RAMP_MS / 2) / TURN_MS;
/** Even acceleration for the first SPIN_RAMP_MS, then a steady turn. */
const spinEasing = (x: number) => {
  const t = x * SPIN_MS;
  const d = t < SPIN_RAMP_MS ? (t * t) / (2 * SPIN_RAMP_MS) : t - SPIN_RAMP_MS / 2;
  return d / (SPIN_MS - SPIN_RAMP_MS / 2);
};
const SEAL_P = SEAL_PLACEMENT.splash;
/** Layer boxes around the globe centre, in globe radii. */
const LAYER = {
  orbit: ORBIT_BOX,
  bubbles: BLOCK_BOX.splash,
  seal: {
    x0: SEAL_P.dx + SEAL_IMAGE.x0 * SEAL_P.d,
    y0: SEAL_P.dy + SEAL_IMAGE.y0 * SEAL_P.d,
    x1: SEAL_P.dx + SEAL_IMAGE.x1 * SEAL_P.d,
    y1: SEAL_P.dy + SEAL_IMAGE.y1 * SEAL_P.d,
  },
} as const;
/** Half-size (in globe radii) of the square the orbit turns in — its centre is the globe centre. */
const ORBIT_SWING = 1.4;
/** Layer boxes in design px (x, y, w, h). */
const BOX = {
  wordmark: [193, 917, 615 * 0.904, 162 * 0.904],
  signature: [337.7, 1092.7, 813 * 0.3325, 198 * 0.3325],
  bar: [233, 1249, 475, 19],
  world: [10, 140, 922, 922 / 1.7857],
} as const;
const RULE_Y = 1122;
const RULES = [
  [172, 293],
  [647, 766],
] as const;
const DOT_X = [429, 470, 511];
const DOT_Y = 1391;
const DOT_D = 20;

const E = 0.002;
/** Which of the three dots is red for a given progress value (0–⅓, ⅓–⅔, ⅔–1). */
const DOT_RANGES = [
  { inputRange: [0, 1 / 3 - E, 1 / 3, 1], outputRange: [1, 1, 0, 0] },
  { inputRange: [0, 1 / 3 - E, 1 / 3, 2 / 3 - E, 2 / 3, 1], outputRange: [0, 0, 1, 1, 0, 0] },
  { inputRange: [0, 2 / 3 - E, 2 / 3, 1], outputRange: [0, 0, 1, 1] },
];

export function IntroSplash({ onDone, onReady, ready = true }: { onDone: () => void; onReady?: () => void; ready?: boolean }) {
  const { width: W, height: H } = useWindowDimensions();
  const [reduced, setReduced] = useState<boolean | null>(null);
  const [shown, setShown] = useState(false); // first frame decoded → native splash can hand over
  const done = useRef(false);
  const completing = useRef(false);
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const introDone = useRef(false);
  const creep = useRef<Animated.CompositeAnimation | null>(null);

  const merge = useRef(new Animated.Value(0)).current; // two hemispheres → one globe
  const move = useRef(new Animated.Value(0)).current; // globe: native splash place → reference place
  const spin = useRef(new Animated.Value(0)).current; // turns of the Earth
  const orbit = useRef(new Animated.Value(0)).current;
  const bubbles = useRef(new Animated.Value(0)).current;
  const seal = useRef(new Animated.Value(0)).current;
  const bg = useRef(new Animated.Value(0)).current;
  const word = useRef(new Animated.Value(0)).current;
  const sig = useRef(new Animated.Value(0)).current;
  const ui = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(1)).current;

  const finish = () => {
    if (done.current) return;
    done.current = true;
    Animated.timing(exit, { toValue: 0, duration: 240, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => onDone());
  };

  /** Fills the bar and leaves (≈500 ms). */
  const complete = () => {
    if (completing.current) return;
    completing.current = true;
    creep.current?.stop();
    Animated.timing(progress, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => finish());
  };

  /** Choreography finished: leave now if the app is ready, otherwise keep the bar creeping. */
  const afterIntro = () => {
    introDone.current = true;
    if (readyRef.current) {
      complete();
      return;
    }
    const left = Math.max(400, MAX_SPLASH_MS - 500 - (Date.now() - BOOT_AT));
    creep.current = Animated.timing(progress, { toValue: 0.96, duration: left, easing: Easing.out(Easing.quad), useNativeDriver: true });
    creep.current.start();
  };

  const shownRef = useRef(false);
  const show = () => {
    if (shownRef.current) return;
    shownRef.current = true;
    setShown(true);
    onReady?.();
  };

  useEffect(() => {
    if (ready && introDone.current) complete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Hard limit: gone by 13 s after the app started (500 ms of it is the fill + fade).
  useEffect(() => {
    const t = setTimeout(complete, Math.max(0, MAX_SPLASH_MS - 500 - (Date.now() - BOOT_AT)));
    // never wait long for the globe pictures: hand over from the native splash anyway
    const s = setTimeout(show, 700);
    return () => {
      clearTimeout(t);
      clearTimeout(s);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => {
        if (!cancelled) setReduced(r);
      })
      .catch(() => {
        if (!cancelled) setReduced(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (reduced === null || !shown) return;
    if (reduced) {
      [merge, move, orbit, bubbles, seal, bg, word, sig, ui].forEach((v) => v.setValue(1));
      const a = Animated.timing(progress, { toValue: 0.7, duration: 1200, easing: Easing.linear, useNativeDriver: true });
      a.start(({ finished }) => {
        if (finished) afterIntro();
      });
      return () => a.stop();
    }
    const ease = Easing.out(Easing.cubic);
    const glide = Easing.inOut(Easing.cubic);
    const turning = Animated.timing(spin, { toValue: SPIN_TURNS, duration: SPIN_MS, delay: 650, easing: spinEasing, useNativeDriver: true });
    const anim = Animated.parallel([
      Animated.timing(merge, { toValue: 1, duration: 750, delay: 120, easing: glide, useNativeDriver: true }),
      Animated.timing(move, { toValue: 1, duration: 900, delay: 250, easing: glide, useNativeDriver: true }),
      Animated.timing(bg, { toValue: 1, duration: 700, delay: 500, easing: ease, useNativeDriver: true }),
      Animated.timing(orbit, { toValue: 1, duration: 550, delay: 1000, easing: ease, useNativeDriver: true }),
      Animated.timing(bubbles, { toValue: 1, duration: 450, delay: 1100, easing: ease, useNativeDriver: true }),
      Animated.timing(seal, { toValue: 1, duration: 520, delay: 1350, easing: Easing.out(Easing.back(1.7)), useNativeDriver: true }),
      Animated.timing(word, { toValue: 1, duration: 450, delay: 1450, easing: ease, useNativeDriver: true }),
      Animated.timing(sig, { toValue: 1, duration: 450, delay: 1600, easing: ease, useNativeDriver: true }),
      Animated.timing(ui, { toValue: 1, duration: 350, delay: 1650, easing: ease, useNativeDriver: true }),
      Animated.timing(progress, { toValue: 0.7, duration: 1300, delay: 1650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    turning.start();
    anim.start(({ finished }) => {
      if (finished) afterIntro();
    });
    return () => {
      anim.stop();
      turning.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, shown]);

  // ---- layout: design px → dp; extra height of taller phones is spread between the blocks ----
  const u = Math.min(W, 460) / DW;
  const ox = (W - DW * u) / 2;
  const extra = Math.max(0, H - DH * u);
  const X = (x: number) => ox + x * u;
  const Y = (y: number, share: number) => y * u + extra * share;
  const box = (b: readonly number[], share: number) => ({
    position: 'absolute' as const,
    left: X(b[0] ?? 0),
    top: Y(b[1] ?? 0, share),
    width: (b[2] ?? 0) * u,
    height: (b[3] ?? 0) * u,
  });
  const S_BLOCK = 0.4;
  const S_BAR = 0.55;
  const S_DOTS = 0.62;

  // globe: starts exactly where and how big the native splash shows it (window centre, NATIVE_R dp), then settles
  const R = GLOBE.r * u;
  const gx = X(GLOBE.cx);
  const gy = Y(GLOBE.cy, S_BLOCK);
  const half = R * GLOBE_GLOW;
  const globeStyle = {
    position: 'absolute' as const,
    left: gx - half,
    top: gy - half,
    transform: [
      { translateX: move.interpolate({ inputRange: [0, 1], outputRange: [W / 2 - gx, 0] }) },
      { translateY: move.interpolate({ inputRange: [0, 1], outputRange: [H / 2 - gy, 0] }) },
      { scale: move.interpolate({ inputRange: [0, 1], outputRange: [NATIVE_R / R, 1] }) },
    ],
  };
  const around = (q: { x0: number; y0: number; x1: number; y1: number }, ox0 = gx, oy0 = gy) => ({
    position: 'absolute' as const,
    left: ox0 + q.x0 * R,
    top: oy0 + q.y0 * R,
    width: (q.x1 - q.x0) * R,
    height: (q.y1 - q.y0) * R,
  });
  const swing = ORBIT_SWING * R;

  const barW = BOX.bar[2] * u;
  const barH = Math.max(5, BOX.bar[3] * u);
  const dot = Math.max(6, DOT_D * u);

  return (
    <Animated.View
      accessible
      accessibilityLabel="Qelixa Translate Pro açılıyor"
      style={[StyleSheet.absoluteFill, styles.root, { opacity: exit }]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: bg }]}>
        <Image source={WORLD} fadeDuration={0} resizeMode="stretch" style={[box(BOX.world, 0.25), { tintColor: '#3F6E9E', opacity: 0.8 }]} />
        <LightArcs W={W} H={H} />
      </Animated.View>

      <Animated.View pointerEvents="none" style={globeStyle}>
        <SpinningGlobe radius={R} spin={spin} merge={merge} onLoad={show} />
      </Animated.View>

      {/* red orbit: swings in around the globe centre */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: gx - swing,
          top: gy - swing,
          width: 2 * swing,
          height: 2 * swing,
          opacity: orbit,
          transform: [{ rotate: orbit.interpolate({ inputRange: [0, 1], outputRange: ['-32deg', '0deg'] }) }],
        }}
      >
        <Image source={ASSETS.emblemOrbit} fadeDuration={0} resizeMode="stretch" style={around(LAYER.orbit, swing, swing)} />
      </Animated.View>

      <Animated.Image
        source={ASSETS.emblemBubbles}
        fadeDuration={0}
        resizeMode="stretch"
        style={[around(LAYER.bubbles), { opacity: bubbles, transform: [{ scale: bubbles.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }]}
      />

      {/* 2027 seal: stamped on last */}
      <Animated.Image
        source={ASSETS.seal2027}
        fadeDuration={0}
        resizeMode="stretch"
        style={[
          around(LAYER.seal),
          {
            opacity: seal.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
            transform: [{ scale: seal.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] }) }],
          },
        ]}
      />

      <Animated.Image source={WORDMARK} fadeDuration={0} resizeMode="stretch" style={[box(BOX.wordmark, S_BLOCK), { opacity: word }]} />

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: sig }]}>
        <Image source={SIGNATURE} fadeDuration={0} resizeMode="stretch" style={box(BOX.signature, S_BLOCK)} />
        <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="ruleL" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#C9CED6" stopOpacity="0" />
              <Stop offset="1" stopColor="#C9CED6" stopOpacity="0.9" />
            </LinearGradient>
            <LinearGradient id="ruleR" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#C9CED6" stopOpacity="0.9" />
              <Stop offset="1" stopColor="#C9CED6" stopOpacity="0" />
            </LinearGradient>
          </Defs>
          {RULES.map(([a, b], i) => (
            <Rect key={i} x={X(a)} y={Y(RULE_Y, S_BLOCK) - 0.5} width={(b - a) * u} height={1} fill={i === 0 ? 'url(#ruleL)' : 'url(#ruleR)'} />
          ))}
        </Svg>
      </Animated.View>

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: ui }]}>
        <View
          accessibilityRole="progressbar"
          style={{ position: 'absolute', left: X(BOX.bar[0]), top: Y(BOX.bar[1], S_BAR), width: barW, height: barH, borderRadius: barH / 2, backgroundColor: '#20252D', overflow: 'hidden' }}
        >
          <Animated.View
            style={{ width: barW, height: barH, borderRadius: barH / 2, backgroundColor: RED, transformOrigin: 'left center', transform: [{ scaleX: progress }] }}
          />
        </View>
        {DOT_X.map((x, i) => (
          <View
            key={i}
            style={{ position: 'absolute', left: X(x) - dot / 2, top: Y(DOT_Y, S_DOTS) - dot / 2, width: dot, height: dot, borderRadius: dot / 2, backgroundColor: '#3E444D' }}
          >
            <Animated.View
              style={[StyleSheet.absoluteFill, { borderRadius: dot / 2, backgroundColor: RED, opacity: progress.interpolate(DOT_RANGES[i] ?? DOT_RANGES[0]!) }]}
            />
          </View>
        ))}
      </Animated.View>
    </Animated.View>
  );
}

/** Soft red light arcs (top-left, bottom-left) and a blue one (bottom-right) — layered strokes, no blur. */
function LightArcs({ W, H }: { W: number; H: number }) {
  const arcs = [
    { c: RED, d: `M ${W * 0.3} -6 Q ${W * 0.09} ${H * 0.035} -6 ${H * 0.12}` },
    { c: RED, d: `M -6 ${H * 0.78} Q ${W * 0.13} ${H * 0.93} ${W * 0.42} ${H + 6}` },
    { c: '#2F7FD0', d: `M ${W + 6} ${H * 0.74} Q ${W * 0.86} ${H * 0.93} ${W * 0.58} ${H + 6}` },
  ];
  const layers = [
    { w: 34, o: 0.07 },
    { w: 18, o: 0.12 },
    { w: 8, o: 0.3 },
    { w: 2.4, o: 1 },
  ];
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
      {arcs.map((a, i) => layers.map((l, j) => <Path key={`${i}-${j}`} d={a.d} stroke={a.c} strokeOpacity={l.o} strokeWidth={l.w} strokeLinecap="round" fill="none" />))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: GROUND, zIndex: 100 },
});
