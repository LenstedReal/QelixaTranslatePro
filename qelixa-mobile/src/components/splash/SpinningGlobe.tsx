import { useMemo, useRef } from 'react';
import { Animated, View, type ImageSourcePropType } from 'react-native';

/**
 * The opening's live Earth: a dark glossy globe that turns west → east on an axis tilted 23.5°,
 * and can start as two hemispheres that slide together.
 *
 * How it is drawn (all on the native driver, no per-frame JS):
 * - assets/splash/globe-land.png holds two full turns of land; its rows are already placed at y = R·sin(latitude).
 * - The disc is cut into vertical strips of equal longitude. Each strip shows the texture squeezed to that strip's
 *   width, so the strips together follow x = R·sin(longitude) — an orthographic sphere — while the texture slides.
 * - assets/splash/globe-shade.png lays the night side, rim light and thin atmosphere over it; it does not turn.
 * Texture numbers must stay in step with docs/globe_assets.py (it makes both pictures and the native splash icon).
 */
const LAND = require('../../../assets/splash/globe-land.png') as ImageSourcePropType; // 3216×512 px
const SHADE = require('../../../assets/splash/globe-shade.png') as ImageSourcePropType; // 573×573 px

const RT = 256; // texture radius, px
const P = 1608; // texture px per turn (2π·RT)
const TW = 2 * P; // texture width: two turns
const STRIPS = 24;
const OCEAN = '#0D1117';
/** Pieces overlap by this much (dp) so no hairline shows where they meet. */
const OV = 1;

/** Axis tilt in degrees (north pole leans left). */
export const GLOBE_TILT = 23.5;
/** Gap between the hemispheres before they meet, in globe radii. */
export const GLOBE_GAP = 0.16;
/** Half-size of the drawn box (globe + rim light + atmosphere), in globe radii. */
export const GLOBE_GLOW = 1.12;

type Strip = { k: number; x0: number; w: number; s: number; base: number };

function makeStrips(R: number): Strip[] {
  const d = Math.PI / STRIPS;
  return Array.from({ length: STRIPS }, (_, k) => {
    const l0 = -Math.PI / 2 + k * d;
    const x0 = R * (1 + Math.sin(l0));
    const w = R * (1 + Math.sin(l0 + d)) - x0;
    const s = w / (RT * d); // dp per texture px in this strip
    return { k, x0, w, s, base: -s * (1.5 * P + RT * l0) };
  });
}

/**
 * radius: globe radius in dp. spin: turns (0 → 1 = one full turn, west → east).
 * merge: 0 = two hemispheres apart, 1 = one globe (omit for a whole globe).
 * onLoad: called once the land and the lighting are decoded.
 * The component is a square of 2·radius·GLOBE_GLOW with the globe in its centre.
 */
export function SpinningGlobe({ radius: R, spin, merge, onLoad }: { radius: number; spin: Animated.Value; merge?: Animated.Value; onLoad?: () => void }) {
  const whole = useRef(new Animated.Value(1)).current;
  const m = merge ?? whole;
  const box = 2 * R * GLOBE_GLOW;
  const pad = (box - 2 * R) / 2;
  const loads = useRef(0);
  const loaded = () => {
    loads.current += 1;
    if (loads.current === 2) onLoad?.();
  };

  const strips = useMemo(() => makeStrips(R), [R]);
  const slides = useMemo(
    () => strips.map((st) => spin.interpolate({ inputRange: [0, 1], outputRange: [st.base, st.base + st.s * P] })),
    [strips, spin],
  );
  const shift = R * (GLOBE_GAP / 2);
  const away = useMemo(
    () => ({
      L: m.interpolate({ inputRange: [0, 1], outputRange: [-shift, 0] }),
      R: m.interpolate({ inputRange: [0, 1], outputRange: [shift, 0] }),
      halves: m.interpolate({ inputRange: [0, 0.98, 1], outputRange: [1, 1, 0] }),
      single: m.interpolate({ inputRange: [0, 0.98, 1], outputRange: [0, 0, 1] }),
    }),
    [m, shift],
  );

  const shadeImage = (left: number, onShadeLoad?: () => void) => (
    <Animated.Image
      source={SHADE}
      fadeDuration={0}
      resizeMode="stretch"
      onLoad={onShadeLoad}
      style={{ position: 'absolute', left, top: 0, width: box, height: box, transform: [{ rotate: `${GLOBE_TILT}deg` }] }}
    />
  );

  const half = (side: 'L' | 'R') => {
    const left = side === 'L';
    const cx0 = left ? 0 : R - OV;
    const cw = left ? R : R + OV;
    const list = strips.filter((st) => (left ? st.x0 < R : st.x0 + st.w + OV > R - OV));
    return (
      <Animated.View key={side} style={{ position: 'absolute', left: 0, top: 0, width: 2 * R, height: 2 * R, transform: [{ translateX: left ? away.L : away.R }] }}>
        <View
          style={{
            position: 'absolute',
            left: cx0,
            top: 0,
            width: cw,
            height: 2 * R,
            overflow: 'hidden',
            backgroundColor: OCEAN,
            borderTopLeftRadius: left ? R : 0,
            borderBottomLeftRadius: left ? R : 0,
            borderTopRightRadius: left ? 0 : R,
            borderBottomRightRadius: left ? 0 : R,
          }}
        >
          {list.map((st) => (
            <View key={st.k} style={{ position: 'absolute', left: st.x0 - cx0, top: 0, width: st.w + OV, height: 2 * R, overflow: 'hidden' }}>
              <Animated.Image
                source={LAND}
                fadeDuration={0}
                resizeMethod="scale"
                resizeMode="stretch"
                onLoad={left && st.k === 0 ? loaded : undefined}
                style={{ position: 'absolute', left: 0, top: 0, width: TW * st.s, height: 2 * R, transform: [{ translateX: slides[st.k] ?? 0 }] }}
              />
            </View>
          ))}
        </View>
        {/* this hemisphere's share of the lighting (the whole-globe lighting takes over once they meet) */}
        <Animated.View
          style={{ position: 'absolute', left: left ? -pad : R, top: -pad, width: R + pad, height: box, overflow: 'hidden', opacity: away.halves }}
        >
          {shadeImage(left ? 0 : -(R + pad))}
        </Animated.View>
      </Animated.View>
    );
  };

  return (
    <View pointerEvents="none" style={{ width: box, height: box }}>
      <View style={{ position: 'absolute', left: pad, top: pad, width: 2 * R, height: 2 * R, transform: [{ rotate: `${-GLOBE_TILT}deg` }] }}>
        {half('L')}
        {half('R')}
        <Animated.View style={{ position: 'absolute', left: -pad, top: -pad, width: box, height: box, opacity: away.single }}>
          {shadeImage(0, loaded)}
        </Animated.View>
      </View>
    </View>
  );
}
