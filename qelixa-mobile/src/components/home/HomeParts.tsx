import { PixelRatio, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isRtl, languageName } from '../../lib/languages';
import type { RouteName } from '../../navigation/router';
import { FONT_CAP } from '../../theme/metrics';
import { useTheme } from '../../theme/theme';
import { useNavSpace } from '../chrome';
import { Icon, type IconName } from '../Icon';
import { Spinner, T } from '../ui';

/** Reference 02 geometry in design px (941-px artwork); see AGENT_BRIEF §9 and the home report. */
export const R02 = {
  squaresTop: 62,
  rowTop: 493,
  rowH: 82,
  pillH: 76,
  pillR: 24,
  swapW: 85,
  swapR: 19,
  rowSide: 36.5,
  rowGap: 32,
  gapRowSrc: 29,
  srcH: 245,
  gapSrcPill: 35,
  glowW: 423,
  glowH: 87,
  gapPillRes: 30,
  resH: 225,
  gapResTiles: 50,
  tilesH: 129,
  gapTilesNav: 88,
  tileSide: 40,
  tileGap: 22,
  tileR: 22,
  tileIcon: 42,
  panelSide: 34.5,
  panelR: 28,
  padX: 38,
  padTop: 30,
  barH: 67,
  toolIcon: 37,
  toolPitch: 78,
  srcFirstIcon: 58.5,
  resLastIcon: 48.5,
} as const;

const half = (n: number) => Math.round(n * 2) / 2;

/**
 * Vertical layout of the home screen for a viewport height: header and fixed rows at the reference size,
 * extra height to the two panels (in the reference ratio 245 : 225), tiles kept 88 px above the navigation.
 * On short screens the tiles→navigation gap shrinks first (down to 12 dp), then the body scrolls.
 */
export function useHomeLayout(viewportH: number) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const nav = useNavSpace();
  const p = t.px;
  const origin = Math.max(p(R02.squaresTop), insets.top + t.sp(6)) - p(R02.squaresTop);
  const headerH = half(origin + p(R02.rowTop));
  const scale = Math.min(PixelRatio.getFontScale(), FONT_CAP);
  const capGap = Math.max(p(R02.gapResTiles), half(t.fs(14) * scale + t.sp(8)));
  const fixed = headerH + p(R02.rowH) + p(R02.gapRowSrc) + p(R02.gapSrcPill) + p(R02.glowH) + p(R02.gapPillRes) + capGap + p(R02.tilesH);
  const navTop = nav.pill + nav.bottom;
  const srcMin = p(R02.srcH);
  const resMin = p(R02.resH);
  const room = viewportH - fixed - navTop;
  let navGap = p(R02.gapTilesNav);
  let src = srcMin;
  let res = resMin;
  const extra = room - srcMin - resMin - navGap;
  if (extra > 0) {
    const a = half((extra * R02.srcH) / (R02.srcH + R02.resH));
    src += a;
    res += Math.floor((extra - a) * 2) / 2;
  } else navGap = Math.max(t.sp(12), room - srcMin - resMin);
  const srcTop = headerH + p(R02.rowH) + p(R02.gapRowSrc);
  const pillBottom = srcTop + src + p(R02.gapSrcPill) + p(R02.glowH);
  return { origin, headerH, src, res, capGap, navGap, bottomPad: navTop + navGap, srcTop, pillBottom };
}

/** Thin-rim panel of reference 02 (source / result boxes). */
export function usePanelStyle() {
  const t = useTheme();
  return {
    marginHorizontal: t.px(R02.panelSide),
    borderRadius: t.px(R02.panelR),
    borderWidth: t.m.hair,
    borderColor: t.c.borderStrong,
    backgroundColor: t.c.panel,
    overflow: 'hidden' as const,
  };
}

/** Toolbar icon of the panels (≈36 px Lucide glyph, 78 px pitch as in the reference). */
export function PanelIcon({
  icon,
  label,
  onPress,
  disabled,
  active,
  loading,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  active?: boolean;
  loading?: boolean;
}) {
  const t = useTheme();
  const color = active ? t.c.accent : t.dark ? '#E3E7EC' : t.c.silver;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!active, busy: !!loading }}
      onPress={onPress}
      disabled={disabled && !loading}
      hitSlop={{ top: 8, bottom: 8, left: 3, right: 3 }}
      style={({ pressed }) => ({
        width: t.px(R02.toolPitch),
        height: t.px(R02.barH),
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled && !loading ? 0.45 : pressed ? 0.6 : 1,
      })}
    >
      {loading ? (
        <Spinner color={color} />
      ) : (
        <Icon name={icon} size={t.px(R02.toolIcon)} color={color} fill={active && icon !== 'square' ? t.c.accent : 'none'} />
      )}
    </Pressable>
  );
}

/** Small text action inside a panel toolbar ("Anladım", "Tekrar Dene", "Dili Değiştir"). */
export function TextAction({ text, label, onPress, tone = 'blue', icon }: { text: string; label?: string; onPress: () => void; tone?: 'blue' | 'muted'; icon?: IconName }) {
  const t = useTheme();
  const color = tone === 'blue' ? t.c.blueText : t.c.muted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? text}
      onPress={onPress}
      hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: t.sp(4), minHeight: t.sp(24), opacity: pressed ? 0.6 : 1 })}
    >
      {icon ? <Icon name={icon} size={t.sp(13)} color={color} /> : null}
      <T v="small" weight={tone === 'blue' ? 'semibold' : 'medium'} color={color} numberOfLines={1}>
        {text}
      </T>
    </Pressable>
  );
}

/** Language pills + blue swap square of reference 02. */
export function LanguageBar({ source, target, onPick, onSwap }: { source: string; target: string; onPick: (w: 'source' | 'target') => void; onSwap: () => void }) {
  const t = useTheme();
  const p = t.px;
  return (
    <View style={{ height: p(R02.rowH), marginHorizontal: p(R02.rowSide), flexDirection: 'row', alignItems: 'center', gap: p(R02.rowGap) }}>
      <LangPill label="Kaynak dil" code={source} onPress={() => onPick('source')} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dilleri değiştir"
        onPress={onSwap}
        hitSlop={{ top: 4, bottom: 4 }}
        style={({ pressed }) => ({
          width: p(R02.swapW),
          height: p(R02.rowH),
          borderRadius: p(R02.swapR),
          borderWidth: t.m.hair,
          borderColor: 'rgba(40,117,184,0.85)',
          backgroundColor: t.dark ? 'rgba(40,117,184,0.10)' : 'rgba(40,117,184,0.08)',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon name="swap" size={p(50)} color={t.dark ? '#5AA7EA' : t.c.blue} strokeWidth={1.8} />
      </Pressable>
      <LangPill label="Hedef dil" code={target} onPress={() => onPick('target')} />
    </View>
  );
}

function LangPill({ label, code, onPress }: { label: string; code: string; onPress: () => void }) {
  const t = useTheme();
  const p = t.px;
  const name = languageName(code);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${name}`}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        height: p(R02.pillH),
        borderRadius: p(R02.pillR),
        borderWidth: t.m.hair,
        borderColor: t.c.borderStrong,
        backgroundColor: t.c.panelHi,
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: p(30),
        paddingRight: p(21),
        gap: p(6),
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <T v="label" numberOfLines={1} ellipsizeMode="tail" adjustsFontSizeToFit minimumFontScale={0.85} style={{ flex: 1, minWidth: 0 }}>
        {name}
      </T>
      <Icon name="chevronDown" size={p(37)} color={t.c.silver} />
    </Pressable>
  );
}

const TILES: ReadonlyArray<{ icon: IconName; label: string; route: RouteName }> = [
  { icon: 'history', label: 'Geçmiş', route: 'history' },
  { icon: 'star', label: 'Kaydedilenler', route: 'saved' },
  { icon: 'cloudDownload', label: 'Çevrimdışı', route: 'offline' },
  { icon: 'bookOpen', label: 'Sözlük', route: 'glossary' },
  { icon: 'grid', label: 'Araçlar', route: 'tools' },
];

/** The five shortcut squares of reference 02 (icons only, as in the reference; labels for TalkBack). */
export function ShortcutTiles({ onOpen }: { onOpen: (r: RouteName) => void }) {
  const t = useTheme();
  const p = t.px;
  return (
    <View style={{ height: p(R02.tilesH), marginHorizontal: p(R02.tileSide), flexDirection: 'row', gap: p(R02.tileGap) }}>
      {TILES.map((q) => (
        <Pressable
          key={q.route}
          accessibilityRole="button"
          accessibilityLabel={q.label}
          onPress={() => onOpen(q.route)}
          style={({ pressed }) => ({
            flex: 1,
            borderRadius: p(R02.tileR),
            borderWidth: t.m.hair,
            borderColor: t.c.borderStrong,
            backgroundColor: t.c.panel,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Icon name={q.icon} size={p(R02.tileIcon)} color={t.dark ? '#E6EAF0' : t.c.silver} />
        </Pressable>
      ))}
    </View>
  );
}

/** Full-screen view of the translation (large type, listen, close). */
export function FullscreenResult({
  text,
  lang,
  speaking,
  loading,
  onSpeak,
  onClose,
}: {
  text: string;
  lang: string;
  speaking: boolean;
  loading: boolean;
  onSpeak: () => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const rtl = isRtl(lang);
  return (
    <View style={{ flex: 1, backgroundColor: t.c.bg, paddingTop: insets.top + t.sp(6), paddingBottom: insets.bottom + t.sp(12) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.sp(16), gap: t.sp(10), minHeight: t.sp(44) }}>
        <T v="caption" color={t.c.muted} style={{ flex: 1 }} numberOfLines={1}>
          {languageName(lang).toLocaleUpperCase('tr-TR')}
        </T>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={speaking ? 'Durdur' : 'Çeviriyi dinle'}
          onPress={onSpeak}
          hitSlop={10}
          style={{ width: t.sp(40), height: t.sp(40), alignItems: 'center', justifyContent: 'center' }}
        >
          {loading ? <Spinner color={t.c.text} /> : <Icon name={speaking ? 'square' : 'volume'} size={t.sp(20)} color={speaking ? t.c.accent : t.c.text} />}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tam ekranı kapat"
          onPress={onClose}
          hitSlop={10}
          style={{ width: t.sp(40), height: t.sp(40), alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="x" size={t.sp(22)} color={t.c.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: t.sp(20), paddingVertical: t.sp(16) }}>
        <T
          selectable
          weight="semibold"
          style={{ fontSize: t.fs(27), lineHeight: t.fs(36), textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' }}
        >
          {text}
        </T>
      </ScrollView>
    </View>
  );
}
