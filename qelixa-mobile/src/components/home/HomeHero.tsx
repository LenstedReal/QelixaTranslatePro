import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../state/AppState';
import { ThemeProvider, useTheme } from '../../theme/theme';
import { Emblem, Signature, Streaks, Wordmark, WorldDots, emblemComposition } from '../Brand';
import { HomeHeader } from '../chrome';

/**
 * Brand header of reference 02 (menu + three squares, dotted map, red/blue streaks, emblem, wordmark,
 * signature). Every element sits at its measured design-px position; `origin` is the screen y of design y 0.
 * It always renders with the dark theme: the brand artwork is made for the dark ground (light theme = dark band).
 */
export function HomeHero({ height, origin, width }: { height: number; origin: number; width: number }) {
  const outer = useTheme();
  const { settings } = useApp();
  return (
    <ThemeProvider mode="dark" accent={settings.accent} fontScale={settings.fontScale}>
      <HeroBody height={height} origin={origin} width={width} band={!outer.dark} />
    </ThemeProvider>
  );
}

function HeroBody({ height, origin, width, band }: { height: number; origin: number; width: number; band: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const p = t.px;
  const left = (width - p(941)) / 2;
  const X = (n: number) => left + p(n);
  const Y = (n: number) => origin + p(n);
  // Emblem: globe centre (472.8, 206.1), radius 121.9 design px (measure/globes.json, reference 02).
  const g = emblemComposition('home');
  const ew = p(121.9) * g.widthInRadii;
  const eh = ew / g.aspect;
  const headerShift = Math.max(0, p(62) - insets.top - t.sp(6));
  return (
    <View
      style={{
        height,
        width,
        overflow: 'hidden',
        backgroundColor: band ? t.c.bg : 'transparent',
        borderBottomLeftRadius: band ? t.sp(22) : 0,
        borderBottomRightRadius: band ? t.sp(22) : 0,
      }}
    >
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
        {/* dotted map: dots span x 21–940, y 61–≈470 on the reference */}
        <WorldDots width={p(985)} height={p(528)} top={Y(20.6)} opacity={0.8} tint="#6F86A6" />
        <Streaks
          width={width}
          height={height}
          streaks={[
            { color: 'red', d: `M ${X(-30)} ${Y(222)} Q ${X(40)} ${Y(386)} ${X(260)} ${Y(462)}`, x1: X(-200), y1: Y(400), x2: X(240), y2: Y(400) },
            { color: 'blue', d: `M ${X(971)} ${Y(254)} Q ${X(851)} ${Y(396)} ${X(671)} ${Y(462)}`, x1: X(1141), y1: Y(400), x2: X(686), y2: Y(400) },
          ]}
        />
      </View>
      <Emblem
        composition="home"
        width={ew}
        style={{ position: 'absolute', left: X(472.8) - (g.globe.cx / 100) * ew, top: Y(206.1) - (g.globe.cy / 100) * eh }}
      />
      <Wordmark width={p(328.8)} style={{ position: 'absolute', left: X(306.7), top: Y(318.1) }} />
      <View style={{ position: 'absolute', left: X(5.2), width: p(941) - p(5.2), top: Y(408.8) }}>
        <Signature width={p(168.7)} lineWidth={p(94)} />
      </View>
      <View style={{ position: 'absolute', left, width: p(941), top: headerShift }}>
        <HomeHeader />
      </View>
    </View>
  );
}
