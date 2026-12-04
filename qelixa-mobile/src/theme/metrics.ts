import { PixelRatio } from 'react-native';

/** Width (px) of the 9:16 reference artwork every screen was designed on. */
export const DESIGN_W = 941;
/** Height (px) of the 9:16 reference artwork. */
export const DESIGN_H = 1672;
/** Screen width (dp) the fixed dp tokens were tuned on. */
export const BASE_W = 393;
/**
 * Android's system "font size" setting is honoured only up to this factor, so layouts keep the
 * reference proportions. Larger text is available inside the app (Ayarlar › Yazı Boyutu).
 */
export const FONT_CAP = 1.15;

export interface Metrics {
  /** Window width in dp. */
  W: number;
  /** Window height in dp. */
  H: number;
  /** dp per reference pixel (the reference is 941 px wide); capped so tablets do not blow the UI up. */
  u: number;
  /** Converts a length measured on a 941-px-wide reference image to dp on this screen. */
  px: (designPx: number) => number;
  /** Width factor for tokens tuned at 393 dp (0.9 on small phones … 1.15 on large ones). */
  k: number;
  /** Converts a length tuned at 393 dp wide to this screen, snapped to half dp. */
  dp: (n: number) => number;
  /** Thin line that stays crisp on every density (~0.7 dp snapped to device pixels, never below 1 px). */
  hair: number;
  /** True when the window is shorter than the 9:16 reference at this width (very short phones). */
  short: boolean;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function makeMetrics(W: number, H: number): Metrics {
  const u = Math.min(W, 460) / DESIGN_W;
  const k = clamp(W / BASE_W, 0.9, 1.15);
  const half = (n: number) => Math.round(n * 2) / 2;
  return {
    W,
    H,
    u,
    px: (designPx: number) => half(designPx * u),
    k,
    dp: (n: number) => half(n * k),
    hair: Math.max(1 / PixelRatio.get(), PixelRatio.roundToNearestPixel(0.7)),
    short: H < W * (DESIGN_H / DESIGN_W) - 1,
  };
}
