import type { TextStyle } from 'react-native';

/**
 * UI typeface: Inter, embedded natively by the expo-font config plugin (app.json).
 * Each weight is its own file; on Android the family name is the file name, on iOS the PostScript
 * name — both are "Inter-<Weight>". Never combine these with `fontWeight` (Android would add a
 * synthetic bold on top): pick the family instead.
 */
export const FONTS = {
  regular: 'Inter-Regular',
  medium: 'Inter-Medium',
  semibold: 'Inter-SemiBold',
  bold: 'Inter-Bold',
} as const;

export type FontKey = keyof typeof FONTS;

export type TextVariant = 'display' | 'title' | 'heading' | 'input' | 'body' | 'bodyStrong' | 'label' | 'small' | 'caption' | 'nav';

/** Sizes in dp, tuned against the reference screens at 393 dp wide (see theme/metrics.ts). */
export const TYPE: Record<TextVariant, { size: number; line: number; font: FontKey; spacing?: number }> = {
  /** Large numbers / hero words (rare). */
  display: { size: 21, line: 27, font: 'bold', spacing: -0.2 },
  /** Screen titles: "Ayarlar", "Geçmiş". */
  title: { size: 18, line: 24, font: 'semibold', spacing: -0.1 },
  /** Section titles: "Görünüm", dialog titles. */
  heading: { size: 15.5, line: 20, font: 'semibold' },
  /** Text the user types or reads as a translation. */
  input: { size: 15, line: 21, font: 'regular' },
  /** Row labels and running text. */
  body: { size: 13.5, line: 19, font: 'regular' },
  bodyStrong: { size: 13.5, line: 19, font: 'semibold' },
  /** Buttons, language pills, side-menu items use this with their own size when the reference differs. */
  label: { size: 13, line: 17, font: 'medium' },
  small: { size: 12, line: 16, font: 'regular' },
  caption: { size: 11, line: 14, font: 'medium', spacing: 0.1 },
  /** Bottom navigation labels. */
  nav: { size: 11, line: 14, font: 'medium' },
};

/** Maps a CSS-like weight to the Inter family that carries it. */
export function fontForWeight(weight: TextStyle['fontWeight'] | undefined): FontKey | undefined {
  if (weight === undefined) return undefined;
  if (weight === 'normal') return 'regular';
  if (weight === 'bold') return 'bold';
  const n = typeof weight === 'number' ? weight : Number.parseInt(String(weight), 10);
  if (!Number.isFinite(n)) return undefined;
  if (n <= 400) return 'regular';
  if (n <= 500) return 'medium';
  if (n <= 600) return 'semibold';
  return 'bold';
}
