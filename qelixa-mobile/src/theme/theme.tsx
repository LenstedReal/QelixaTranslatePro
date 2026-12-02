import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import type { AccentKey, FontScale, ThemeMode } from '../lib/storage';

/** Brand palette taken from the Qelixa UI kit: #080A0E · #1A1F26 · #BFC5CE · #D72638 · #2875B8 */
export const BRAND = {
  graphite: '#080A0E',
  surface: '#1A1F26',
  silver: '#BFC5CE',
  red: '#D72638',
  blue: '#2875B8',
} as const;

export const ACCENTS: Record<AccentKey, { label: string; color: string; soft: string }> = {
  red: { label: 'Kırmızı', color: '#D72638', soft: 'rgba(215,38,56,0.16)' },
  blue: { label: 'Mavi', color: '#2875B8', soft: 'rgba(40,117,184,0.18)' },
  silver: { label: 'Gümüş', color: '#BFC5CE', soft: 'rgba(191,197,206,0.16)' },
  graphite: { label: 'Grafit', color: '#7C8796', soft: 'rgba(124,135,150,0.18)' },
};

const DARK = {
  bg: '#080A0E',
  bgAlt: '#0B0E13',
  panel: '#0E1217',
  panelHi: '#12171E',
  surface: '#1A1F26',
  border: 'rgba(191,197,206,0.15)',
  borderStrong: 'rgba(191,197,206,0.30)',
  text: '#E6EAF0',
  silver: '#BFC5CE',
  muted: '#8A93A1',
  faint: '#5B6472',
  overlay: 'rgba(2,3,5,0.74)',
  blue: '#2875B8',
  blueText: '#5AA7EA',
  danger: '#FF6B78',
  success: '#4CC38A',
  warning: '#F2B84B',
  navBg: 'rgba(14,18,24,0.96)',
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
  blue: '#2875B8',
  blueText: '#1F639E',
  danger: '#C81E30',
  success: '#1E8A55',
  warning: '#9A6200',
  navBg: 'rgba(255,255,255,0.97)',
};

export type Colors = typeof DARK & { accent: string; accentSoft: string; onAccent: string };

export interface Theme {
  dark: boolean;
  c: Colors;
  /** Scales a font size by the user's text size preference. */
  fs: (size: number) => number;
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
  const dark = mode === 'system' ? system !== 'light' : mode === 'dark';
  const theme = useMemo<Theme>(() => {
    const base = dark ? DARK : LIGHT;
    const a = ACCENTS[accent];
    const onAccent = accent === 'silver' ? '#0B0E13' : '#FFFFFF';
    const scale = fontScale / 100;
    return {
      dark,
      c: { ...base, accent: a.color, accentSoft: a.soft, onAccent },
      fs: (size: number) => Math.round(size * scale * 10) / 10,
      radius: { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 },
    };
  }, [dark, accent, fontScale]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(ThemeContext);
  if (!t) throw new Error('useTheme must be used inside ThemeProvider');
  return t;
}
