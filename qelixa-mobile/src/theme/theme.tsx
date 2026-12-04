import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';
import type { AccentKey, FontScale, ThemeMode } from '../lib/storage';
import { makeMetrics, type Metrics } from './metrics';

/** Brand palette of the Qelixa UI kit: graphite · raised surface · silver · red · blue. */
export const BRAND = {
  graphite: '#05070A',
  surface: '#1A1F26',
  silver: '#BFC5CE',
  red: '#D72638',
  blue: '#1173D4',
} as const;

export const ACCENTS: Record<AccentKey, { label: string; color: string; soft: string }> = {
  red: { label: 'Kırmızı', color: '#D72638', soft: 'rgba(215,38,56,0.16)' },
  blue: { label: 'Mavi', color: '#1173D4', soft: 'rgba(17,115,212,0.18)' },
  silver: { label: 'Gümüş', color: '#BFC5CE', soft: 'rgba(191,197,206,0.16)' },
  graphite: { label: 'Grafit', color: '#7C8796', soft: 'rgba(124,135,150,0.18)' },
};

/* Colours sampled from the reference screens (ground, panels, pills, navigation, hairlines). */
const DARK = {
  bg: '#05070A',
  bgAlt: '#080B10',
  panel: '#0D1118',
  panelHi: '#11151C',
  surface: '#1A1F26',
  border: 'rgba(191,197,206,0.14)',
  borderStrong: 'rgba(191,197,206,0.34)',
  text: '#F1F3F6',
  silver: '#C9CED6',
  muted: '#8A93A1',
  faint: '#5B6472',
  overlay: 'rgba(1,2,4,0.76)',
  blue: '#1173D4',
  blueText: '#58B0FF',
  danger: '#FF5A66',
  success: '#4CC38A',
  warning: '#F2B84B',
  navBg: 'rgba(14,18,24,0.97)',
};

const LIGHT: typeof DARK = {
  bg: '#F2F4F8',
  bgAlt: '#E9EDF3',
  panel: '#FFFFFF',
  panelHi: '#F7F9FC',
  surface: '#E6EAF0',
  border: 'rgba(26,31,38,0.12)',
  borderStrong: 'rgba(26,31,38,0.24)',
  text: '#10141A',
  silver: '#394150',
  muted: '#5E6A7A',
  faint: '#8C96A4',
  overlay: 'rgba(8,10,14,0.48)',
  blue: '#1173D4',
  blueText: '#0F5FB0',
  danger: '#C81E30',
  success: '#1E8A55',
  warning: '#9A6200',
  navBg: 'rgba(255,255,255,0.97)',
};

export type Colors = typeof DARK & { accent: string; accentSoft: string; onAccent: string };

export interface Theme {
  dark: boolean;
  c: Colors;
  /** Screen metrics: reference-pixel and dp-token converters (see theme/metrics.ts). */
  m: Metrics;
  /** Font size in dp for a size tuned at 393 dp: screen width factor × the user's in-app text size. */
  fs: (size: number) => number;
  /** Length in dp for a length tuned at 393 dp wide (spacing, icon and control sizes). */
  sp: (n: number) => number;
  /** Length in dp for a length measured on a 941-px-wide reference image. */
  px: (designPx: number) => number;
  radius: { sm: number; md: number; lg: number; xl: number; pill: number };
}

const ThemeContext = createContext<Theme | null>(null);

export function ThemeProvider({
  mode,
  accent,
  fontScale,
  children,
}: {
  mode: ThemeMode;
  accent: AccentKey;
  fontScale: FontScale;
  children: ReactNode;
}) {
  const system = useColorScheme();
  const { width, height } = useWindowDimensions();
  const dark = mode === 'system' ? system !== 'light' : mode === 'dark';
  const theme = useMemo<Theme>(() => {
    const base = dark ? DARK : LIGHT;
    const a = ACCENTS[accent];
    const onAccent = accent === 'silver' ? '#0B0E13' : '#FFFFFF';
    const user = fontScale / 100;
    const m = makeMetrics(width, height);
    return {
      dark,
      c: { ...base, accent: a.color, accentSoft: a.soft, onAccent },
      m,
      fs: (size: number) => Math.round(size * m.k * user * 10) / 10,
      sp: m.dp,
      px: m.px,
      radius: { sm: m.dp(7), md: m.dp(9), lg: m.dp(11), xl: m.dp(16), pill: 999 },
    };
  }, [dark, accent, fontScale, width, height]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(ThemeContext);
  if (!t) throw new Error('useTheme must be used inside ThemeProvider');
  return t;
}
