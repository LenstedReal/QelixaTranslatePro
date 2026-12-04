import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isRtl, languageName } from '../../lib/languages';
import { useTheme } from '../../theme/theme';
import { Icon, type IconName } from '../Icon';
import { Spinner, T } from '../ui';

/** Card of the Qelixa Clean home (source / result): one surface colour, radius 16, no border. */
export function useCardStyle() {
  const t = useTheme();
  return {
    marginHorizontal: t.sp(16),
    borderRadius: t.sp(16),
    backgroundColor: t.c.panel,
    overflow: 'hidden' as const,
  };
}

/** Small toolbar icon of the cards (22 dp glyph, 44 dp touch box). */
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
  const color = active ? t.c.accent : t.c.muted;
  const box = Math.max(44, t.sp(44));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!active, busy: !!loading }}
      onPress={onPress}
      disabled={disabled && !loading}
      style={({ pressed }) => ({
        width: box,
        height: box,
        borderRadius: box / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? t.c.surface : 'transparent',
        opacity: disabled && !loading ? 0.4 : 1,
      })}
    >
      {loading ? (
        <Spinner color={color} />
      ) : (
        <Icon name={icon} size={t.sp(22)} color={color} fill={active && icon !== 'square' ? t.c.accent : 'none'} />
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

/** Language row: two language chips with a swap button between them. */
export function LanguageBar({ source, target, onPick, onSwap }: { source: string; target: string; onPick: (w: 'source' | 'target') => void; onSwap: () => void }) {
  const t = useTheme();
  const box = Math.max(44, t.sp(44));
  return (
    <View style={{ marginHorizontal: t.sp(16), flexDirection: 'row', alignItems: 'center', gap: t.sp(6) }}>
      <LangPill label="Kaynak dil" code={source} onPress={() => onPick('source')} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dilleri değiştir"
        onPress={onSwap}
        style={({ pressed }) => ({ width: box, height: box, borderRadius: box / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.surface : 'transparent' })}
      >
        <Icon name="swap" size={t.sp(22)} color={t.c.text} />
      </Pressable>
      <LangPill label="Hedef dil" code={target} onPress={() => onPick('target')} />
    </View>
  );
}

function LangPill({ label, code, onPress }: { label: string; code: string; onPress: () => void }) {
  const t = useTheme();
  const name = languageName(code);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${name}`}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        minHeight: Math.max(48, t.sp(48)),
        borderRadius: t.sp(24),
        backgroundColor: pressed ? t.c.surface : t.c.panel,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: t.sp(14),
        gap: t.sp(4),
      })}
    >
      <T v="label" weight="medium" numberOfLines={1} ellipsizeMode="tail" style={{ flexShrink: 1, fontSize: t.fs(16), lineHeight: t.fs(21) }}>
        {name}
      </T>
      <Icon name="chevronDown" size={t.sp(16)} color={t.c.muted} />
    </Pressable>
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
          style={{ fontSize: t.fs(28), lineHeight: t.fs(37), textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' }}
        >
          {text}
        </T>
      </ScrollView>
    </View>
  );
}
