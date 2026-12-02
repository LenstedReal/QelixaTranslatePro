import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ASSETS, GEO, Signature, Streaks, WorldDots, emblemLayerStyle } from '../components/Brand';

const DESIGN_W = 941; // width of the splash artwork the layout was measured on
/** Intro animation length; the progress bar reaches 70 % here. */
const DURATION = 1750;
/**
 * The splash stays while the server and the free voice service wake up, and opens as soon as
 * they answer — at most 13 s in total (no skip button, as asked).
 */
export const MAX_SPLASH_MS = 13000;
const E = 0.002;
/** Which of the three dots is red for a given progress value (0–⅓, ⅓–⅔, ⅔–1). */
const DOT_RANGES = [
  { inputRange: [0, 1 / 3 - E, 1 / 3, 1], outputRange: [1, 1, 0, 0] },
  { inputRange: [0, 1 / 3 - E, 1 / 3, 2 / 3 - E, 2 / 3, 1], outputRange: [0, 0, 1, 1, 0, 0] },
  { inputRange: [0, 2 / 3 - E, 2 / 3, 1], outputRange: [0, 0, 1, 1] },
];

/**
 * Animated opening screen (in-app part, right after the native splash):
 * the emblem's two halves glide together, the 2027 seal pops in, the wordmark and
 * signature fade up while the red progress bar fills — then it fades into Home.
 */
export function IntroSplash({ onDone, onReady, ready = true }: { onDone: () => void; onReady?: () => void; ready?: boolean }) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [reduced, setReduced] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const done = useRef(false);
  const completing = useRef(false);
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const introDone = useRef(false);
  const mountedAt = useRef(Date.now());
  const creep = useRef<Animated.CompositeAnimation | null>(null);

  const bg = useRef(new Animated.Value(0)).current;
  const merge = useRef(new Animated.Value(0)).current;
  const seal = useRef(new Animated.Value(0)).current;
  const word = useRef(new Animated.Value(0)).current;
  const sig = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(1)).current;

  const finish = () => {
    if (done.current) return;
    done.current = true;
    Animated.timing(exit, { toValue: 0, duration: 240, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => onDone());
  };

  /** Fills the bar and leaves. */
  const complete = () => {
    if (completing.current) return;
    completing.current = true;
    creep.current?.stop();
    Animated.timing(progress, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => finish());
  };

  /** Intro finished: leave now if the server is ready, otherwise keep the bar creeping and wait. */
  const afterIntro = () => {
    introDone.current = true;
    if (readyRef.current) {
      complete();
      return;
    }
    setWaiting(true);
    const left = Math.max(400, MAX_SPLASH_MS - (Date.now() - mountedAt.current));
    creep.current = Animated.timing(progress, { toValue: 0.96, duration: left, easing: Easing.out(Easing.quad), useNativeDriver: true });
    creep.current.start();
  };

  // Server answered while we were waiting.
  useEffect(() => {
    if (ready && introDone.current) complete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Hard limit: never longer than 13 s.
  useEffect(() => {
    const t = setTimeout(complete, MAX_SPLASH_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => {
        if (!cancelled) setReduced(r);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (reduced) {
      [bg, merge, seal, word, sig].forEach((v) => v.setValue(1));
      progress.setValue(0.7);
      const t = setTimeout(afterIntro, 700);
      return () => clearTimeout(t);
    }
    const ease = Easing.out(Easing.cubic);
    const anim = Animated.parallel([
      Animated.timing(bg, { toValue: 1, duration: 420, easing: ease, useNativeDriver: true }),
      Animated.timing(merge, { toValue: 1, duration: 720, delay: 60, easing: Easing.out(Easing.exp), useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(620),
        Animated.spring(seal, { toValue: 1, friction: 6, tension: 140, useNativeDriver: true }),
      ]),
      Animated.timing(word, { toValue: 1, duration: 420, delay: 640, easing: ease, useNativeDriver: true }),
      Animated.timing(sig, { toValue: 1, duration: 420, delay: 900, easing: ease, useNativeDriver: true }),
      Animated.timing(progress, { toValue: 0.7, duration: DURATION, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => {
      if (finished) afterIntro();
    });
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  // ---- layout (measured on the 941 px wide splash artwork, scaled to the screen width) ----
  const s = Math.min(W, 520) / DESIGN_W;
  const emblemW = 575 * s;
  const emblemH = emblemW / GEO.emblemAspect;
  const wordW = 520 * s;
  const sigW = 270 * s;
  const barW = 476 * s;
  const barH = Math.max(5, 15 * s);
  const dot = Math.max(6, 17 * s);
  const blockH = emblemH + 8 * s + wordW / GEO.wordmarkAspect + 46 * s + sigW / GEO.signatureAspect + 96 * s + barH + 120 * s + dot;
  const top = Math.max(insets.top + 70, (H - blockH) / 2 + 10);
  const mapW = W * 1.02;
  const mapTop = top - 330 * s;

  const half = emblemW * (GEO.emblem.width / 100);
  const leftShift = merge.interpolate({ inputRange: [0, 1], outputRange: [-0.16 * half, 0] });
  const rightShift = merge.interpolate({ inputRange: [0, 1], outputRange: [0.16 * half, 0] });
  const emblemOpacity = merge.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0.8, 1] });

  return (
    <Animated.View
      onLayout={() => onReady?.()}
      accessibilityLabel="Qelixa Translate Pro açılış ekranı"
      style={[StyleSheet.absoluteFill, styles.root, { opacity: exit }]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: bg }]}>
        <WorldDots width={mapW} top={mapTop} opacity={0.82} tint="#2F6AA6" />
        <Streaks
          width={W}
          height={H}
          streaks={[
            { color: 'red', d: `M ${W * 0.3} -8 Q ${W * 0.05} ${H * 0.07} -8 ${H * 0.22}`, x1: W * 0.3, y1: -8, x2: -8, y2: H * 0.22, strength: 1.1 },
            { color: 'red', d: `M -8 ${H * 0.79} Q ${W * 0.12} ${H * 0.97} ${W * 0.5} ${H + 8}`, x1: -8, y1: H * 0.79, x2: W * 0.5, y2: H + 8, strength: 1.1 },
            { color: 'blue', d: `M ${W + 8} ${H * 0.73} Q ${W * 0.86} ${H * 0.95} ${W * 0.58} ${H + 8}`, x1: W + 8, y1: H * 0.73, x2: W * 0.58, y2: H + 8, strength: 1.1 },
          ]}
        />
      </Animated.View>


      <View style={{ position: 'absolute', top, left: 0, right: 0, alignItems: 'center' }}>
        {/* emblem: two halves merge into one globe */}
        <Animated.View style={{ width: emblemW, height: emblemH, opacity: emblemOpacity }}>
          <View style={[emblemLayerStyle(GEO.emblem), { overflow: 'hidden' }]}>
            <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: '50%', height: '100%', overflow: 'hidden', transform: [{ translateX: leftShift }] }}>
              <Image source={ASSETS.emblem} style={{ width: half, height: '100%' }} resizeMode="stretch" />
            </Animated.View>
            <Animated.View style={{ position: 'absolute', right: 0, top: 0, width: '50%', height: '100%', overflow: 'hidden', transform: [{ translateX: rightShift }] }}>
              <Image source={ASSETS.emblem} style={{ position: 'absolute', right: 0, width: half, height: '100%' }} resizeMode="stretch" />
            </Animated.View>
          </View>
          <Animated.Image
            source={ASSETS.seal}
            resizeMode="stretch"
            style={[
              emblemLayerStyle(GEO.seal),
              {
                opacity: seal.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
                transform: [
                  { scale: seal.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) },
                  { rotate: seal.interpolate({ inputRange: [0, 1], outputRange: ['-24deg', '0deg'] }) },
                ],
              },
            ]}
          />
        </Animated.View>

        <Animated.Image
          source={ASSETS.wordmark}
          resizeMode="contain"
          accessibilityLabel="Qelixa Translate Pro"
          style={{
            width: wordW,
            height: wordW / GEO.wordmarkAspect,
            marginTop: 8 * s,
            opacity: word,
            transform: [{ translateY: word.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
          }}
        />

        <Animated.View style={{ marginTop: 46 * s, opacity: sig, transform: [{ scaleX: sig.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }}>
          <Signature width={sigW} lineWidth={127 * s} />
        </Animated.View>

        <View
          accessibilityRole="progressbar"
          style={{ width: barW, height: barH, borderRadius: barH / 2, backgroundColor: '#22272F', marginTop: 96 * s, overflow: 'hidden' }}
        >
          <Animated.View
            style={{
              width: barW,
              height: barH,
              borderRadius: barH / 2,
              backgroundColor: '#E0283B',
              transformOrigin: 'left center',
              transform: [{ scaleX: progress }],
            }}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: dot * 1.4, marginTop: 120 * s }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: '#4A515C' }}>
              <Animated.View
                style={{
                  ...StyleSheet.absoluteFillObject,
                  borderRadius: dot / 2,
                  backgroundColor: '#E0283B',
                  opacity: progress.interpolate(DOT_RANGES[i] as { inputRange: number[]; outputRange: number[] }),
                }}
              />
            </View>
          ))}
        </View>
        {waiting ? (
          <Text accessibilityLiveRegion="polite" style={{ marginTop: 22 * s + 10, color: '#8A929E', fontSize: 13, letterSpacing: 0.3 }}>
            Sunucu hazırlanıyor…
          </Text>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: '#05070A', zIndex: 100 },
});
