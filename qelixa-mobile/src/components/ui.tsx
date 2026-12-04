import { useEffect, useId, useRef, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { FONT_CAP } from '../theme/metrics';
import { useTheme } from '../theme/theme';
import { FONTS, TYPE, fontForWeight, type FontKey, type TextVariant } from '../theme/typography';
import { Icon, type IconName } from './Icon';

export { FONT_CAP } from '../theme/metrics';
export { FONTS, TYPE } from '../theme/typography';
export type { FontKey, TextVariant } from '../theme/typography';

/**
 * The only text component of the app. It applies the Inter family for the requested weight (never a
 * synthetic bold), the reference type scale, the user's in-app text size and the cap on Android's
 * system font scale. Pass `weight` (or a `fontWeight` in `style`) to change the weight.
 */
export function T({
  v = 'body',
  color,
  weight,
  style,
  children,
  ...rest
}: TextProps & { v?: TextVariant; color?: string; weight?: FontKey; style?: StyleProp<TextStyle>; children?: ReactNode }) {
  const t = useTheme();
  const s = TYPE[v];
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const family = FONTS[weight ?? fontForWeight(flat.fontWeight) ?? s.font];
  const size = typeof flat.fontSize === 'number' ? flat.fontSize : t.fs(s.size);
  const line = typeof flat.lineHeight === 'number' ? flat.lineHeight : typeof flat.fontSize === 'number' ? Math.round(size * 1.34) : t.fs(s.line);
  return (
    <Text
      maxFontSizeMultiplier={FONT_CAP}
      {...rest}
      style={[
        { color: color ?? t.c.text, letterSpacing: s.spacing, includeFontPadding: false },
        style,
        { fontFamily: family, fontWeight: 'normal', fontSize: size, lineHeight: line },
      ]}
    >
      {children}
    </Text>
  );
}

/**
 * The only text field of the app: same typeface, type scale and font-scale cap as `T`.
 * Use it instead of a raw `TextInput`.
 */
export function Input({
  v = 'input',
  style,
  ref,
  ...rest
}: Omit<TextInputProps, 'ref'> & { v?: TextVariant; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const t = useTheme();
  const s = TYPE[v];
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const family = FONTS[fontForWeight(flat.fontWeight) ?? s.font];
  return (
    <TextInput
      ref={ref}
      maxFontSizeMultiplier={FONT_CAP}
      placeholderTextColor={t.c.faint}
      selectionColor={t.c.accent}
      cursorColor={t.c.accent}
      underlineColorAndroid="transparent"
      {...rest}
      style={[
        { color: t.c.text, fontSize: t.fs(s.size), padding: 0, includeFontPadding: false },
        rest.multiline ? { lineHeight: t.fs(s.line), textAlignVertical: 'top' } : null,
        style,
        { fontFamily: family, fontWeight: 'normal' },
      ]}
    />
  );
}

/** Square outlined icon button (top-bar actions of the reference: 58 px ≈ 24 dp squares, thin silver rim). */
export function IconButton({
  icon,
  label,
  onPress,
  variant = 'outline',
  size,
  iconSize,
  color,
  disabled,
  active,
  style,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  variant?: 'outline' | 'ghost' | 'filled';
  size?: number;
  iconSize?: number;
  color?: string;
  disabled?: boolean;
  active?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const box = size ?? t.sp(26);
  const hit = Math.max(0, Math.ceil((42 - box) / 2));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!active }}
      onPress={onPress}
      disabled={disabled}
      hitSlop={hit}
      style={({ pressed }) => [
        {
          width: box,
          height: box,
          borderRadius: Math.round(box * 0.22),
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: variant === 'outline' ? t.m.hair : 0,
          borderColor: active ? t.c.accent : t.c.borderStrong,
          backgroundColor:
            variant === 'filled' ? t.c.surface : variant === 'outline' ? (t.dark ? 'rgba(255,255,255,0.025)' : t.c.panel) : 'transparent',
          opacity: disabled ? 0.38 : pressed ? 0.65 : 1,
        },
        style,
      ]}
    >
      <Icon name={icon} size={iconSize ?? Math.round(box * 0.52)} color={color ?? (active ? t.c.accent : t.c.silver)} />
    </Pressable>
  );
}

/** Matte panel with the thin silver rim of the reference (source/result boxes, cards). */
export function Panel({ children, style, padded = true }: { children?: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const t = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: t.c.panel,
          borderColor: t.c.borderStrong,
          borderWidth: t.m.hair,
          borderRadius: t.radius.lg,
          padding: padded ? t.sp(12) : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Red-rimmed pill used for the main "translate" action – dark glass core, red rim, soft inner glow. */
export function GlowButton({
  onPress,
  label,
  icon,
  text,
  loading,
  disabled,
  width,
  height,
  style,
}: {
  onPress?: () => void;
  label: string;
  icon?: IconName;
  text?: string;
  loading?: boolean;
  disabled?: boolean;
  width?: number | `${number}%`;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const gid = `gb${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const h = height ?? t.sp(40);
  const w = width ?? t.px(423);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      hitSlop={4}
      style={({ pressed }) => [
        {
          width: w,
          height: h,
          borderRadius: h / 2,
          borderWidth: 1.2,
          borderColor: t.c.accent,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: t.sp(7),
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
          backgroundColor: t.dark ? '#0E0A0D' : t.c.accent,
        },
        style,
      ]}
    >
      {t.dark ? (
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={t.c.accent} stopOpacity={0.22} />
              <Stop offset="0.5" stopColor={t.c.accent} stopOpacity={0.05} />
              <Stop offset="1" stopColor={t.c.accent} stopOpacity={0.18} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill={`url(#${gid})`} />
        </Svg>
      ) : null}
      {loading ? (
        <ActivityIndicator size="small" color={t.dark ? '#FFFFFF' : t.c.onAccent} />
      ) : icon ? (
        <Icon name={icon} size={t.sp(19)} color={t.dark ? '#F4F6F9' : t.c.onAccent} strokeWidth={1.9} />
      ) : null}
      {text ? (
        <T v="label" weight="semibold" color={t.dark ? '#F4F6F9' : t.c.onAccent} numberOfLines={1}>
          {text}
        </T>
      ) : null}
    </Pressable>
  );
}

/** Filled red button ("Birincil Buton" of the UI kit). */
export function PrimaryButton({
  onPress,
  text,
  icon,
  disabled,
  loading,
  style,
}: {
  onPress?: () => void;
  text: string;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          minHeight: t.sp(38),
          paddingHorizontal: t.sp(16),
          borderRadius: t.radius.md,
          borderWidth: t.m.hair,
          borderColor: 'rgba(255,255,255,0.22)',
          backgroundColor: t.c.accent,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: t.sp(7),
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={t.c.onAccent} /> : icon ? <Icon name={icon} size={t.sp(16)} color={t.c.onAccent} /> : null}
      <T v="label" weight="semibold" color={t.c.onAccent} numberOfLines={1}>
        {text}
      </T>
    </Pressable>
  );
}

/** Outlined button ("İkincil Buton" of the UI kit). */
export function SecondaryButton({
  onPress,
  text,
  icon,
  disabled,
  danger,
  style,
}: {
  onPress?: () => void;
  text: string;
  icon?: IconName;
  disabled?: boolean;
  danger?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const fg = danger ? t.c.danger : t.c.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        {
          minHeight: t.sp(38),
          paddingHorizontal: t.sp(14),
          borderRadius: t.radius.md,
          borderWidth: t.m.hair,
          borderColor: danger ? t.c.danger : t.c.borderStrong,
          backgroundColor: t.dark ? 'rgba(255,255,255,0.03)' : t.c.panel,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: t.sp(7),
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={t.sp(16)} color={fg} /> : null}
      <T v="label" color={fg} numberOfLines={1}>
        {text}
      </T>
    </Pressable>
  );
}

/** Switch of the reference settings screen (55×30 px ≈ blue pill with a white knob). */
export function Toggle({ value, onChange, disabled, label }: { value: boolean; onChange?: (v: boolean) => void; disabled?: boolean; label: string }) {
  const t = useTheme();
  const w = t.sp(34);
  const h = t.sp(19);
  const pad = t.sp(2);
  const knob = h - pad * 2;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => onChange?.(!value)}
      hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }}
      style={{
        width: w,
        height: h,
        borderRadius: h / 2,
        padding: pad,
        justifyContent: 'center',
        backgroundColor: value ? t.c.blue : t.dark ? '#2A3038' : '#C9D0DA',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <View
        style={{
          width: knob,
          height: knob,
          borderRadius: knob / 2,
          backgroundColor: '#FFFFFF',
          transform: [{ translateX: value ? w - pad * 2 - knob : 0 }],
        }}
      />
    </Pressable>
  );
}

/** Icon segmented control (theme switch of the reference: blue pill on the active segment). */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<{ key: K; icon: IconName; label: string }>;
  value: K;
  onChange: (k: K) => void;
}) {
  const t = useTheme();
  const h = t.sp(24);
  return (
    <View
      accessibilityRole="radiogroup"
      style={{
        flexDirection: 'row',
        borderWidth: t.m.hair,
        borderColor: t.c.border,
        borderRadius: h / 2 + 2,
        padding: 1.5,
        backgroundColor: t.dark ? '#0A0D11' : t.c.bgAlt,
      }}
    >
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.key)}
            hitSlop={{ top: 9, bottom: 9 }}
            style={{
              width: t.sp(37),
              height: h,
              borderRadius: h / 2,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: active ? t.c.blue : 'transparent',
            }}
          >
            <Icon name={o.icon} size={t.sp(14)} color={active ? '#FFFFFF' : t.c.silver} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Filter pill ("Tümü · Kelime · İfade · Çeviri" of the glossary reference). */
export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8 }}
      style={{
        minHeight: t.sp(26),
        paddingHorizontal: t.sp(12),
        borderRadius: 999,
        justifyContent: 'center',
        borderWidth: t.m.hair,
        borderColor: active ? t.c.accent : t.c.border,
        backgroundColor: active ? t.c.accentSoft : t.dark ? '#0F1318' : t.c.panel,
      }}
    >
      <T v="small" weight={active ? 'semibold' : 'regular'} color={active ? t.c.text : t.c.silver} numberOfLines={1}>
        {label}
      </T>
    </Pressable>
  );
}

export function Badge({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'accent' | 'blue' | 'success' }) {
  const t = useTheme();
  const map = {
    neutral: { bg: t.dark ? 'rgba(191,197,206,0.10)' : 'rgba(26,31,38,0.06)', fg: t.c.muted, br: t.c.border },
    accent: { bg: t.c.accentSoft, fg: t.dark ? '#FF9AA4' : t.c.accent, br: t.c.accent },
    blue: { bg: 'rgba(17,115,212,0.16)', fg: t.c.blueText, br: 'rgba(17,115,212,0.55)' },
    success: { bg: 'rgba(76,195,138,0.14)', fg: t.c.success, br: 'rgba(76,195,138,0.45)' },
  }[tone];
  return (
    <View style={{ paddingHorizontal: t.sp(7), paddingVertical: 2, borderRadius: 999, borderWidth: t.m.hair, borderColor: map.br, backgroundColor: map.bg }}>
      <T v="caption" color={map.fg} numberOfLines={1}>
        {text}
      </T>
    </View>
  );
}

/** Settings-style card of the reference: icon · red accent bar · title, rows inside. */
export function Section({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  const t = useTheme();
  return (
    <View
      style={{
        borderWidth: t.m.hair,
        borderColor: t.c.borderStrong,
        borderRadius: t.radius.lg,
        backgroundColor: t.dark ? '#070A0E' : t.c.panel,
        paddingHorizontal: t.sp(6),
        paddingBottom: t.sp(6),
        gap: t.sp(2),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp(8), paddingHorizontal: t.sp(5), height: t.sp(32) }}>
        <Icon name={icon} size={t.sp(15)} color={t.c.silver} />
        <View style={{ width: 1.5, height: t.sp(14), borderRadius: 1, backgroundColor: t.c.accent }} />
        <T v="heading" numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
          {title}
        </T>
      </View>
      {children}
    </View>
  );
}

/** One line of a settings card: icon · label (· hint) · control / chevron. */
export function Row({
  icon,
  label,
  hint,
  right,
  onPress,
  disabled,
  chevron,
  external,
  danger,
}: {
  icon?: IconName;
  label: string;
  hint?: string;
  right?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  chevron?: boolean;
  external?: boolean;
  danger?: boolean;
}) {
  const t = useTheme();
  const content = (
    <>
      {icon ? <Icon name={icon} size={t.sp(15)} color={danger ? t.c.danger : t.c.silver} /> : null}
      <View style={{ flex: 1, minWidth: 0, paddingVertical: hint ? t.sp(5) : 0 }}>
        <T v="body" color={danger ? t.c.danger : t.c.text} numberOfLines={1}>
          {label}
        </T>
        {hint ? (
          <T v="caption" weight="regular" color={t.c.muted} numberOfLines={2} style={{ marginTop: 1 }}>
            {hint}
          </T>
        ) : null}
      </View>
      {right}
      {chevron ? <Icon name="chevronRight" size={t.sp(14)} color={t.c.silver} /> : null}
      {external ? <Icon name="externalLink" size={t.sp(13.5)} color={t.c.silver} /> : null}
    </>
  );
  const base: ViewStyle = {
    minHeight: t.sp(32),
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.sp(10),
    paddingLeft: t.sp(10),
    paddingRight: t.sp(8),
    borderRadius: t.radius.sm,
    borderWidth: t.m.hair,
    borderColor: t.dark ? 'rgba(191,197,206,0.10)' : t.c.border,
    backgroundColor: t.dark ? 'rgba(255,255,255,0.012)' : t.c.panelHi,
  };
  if (!onPress) return <View style={[base, { opacity: disabled ? 0.5 : 1 }]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => [base, { opacity: disabled ? 0.5 : pressed ? 0.65 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

/** Search box of the UI kit ("Ara…"). */
export function SearchField({
  value,
  onChangeText,
  placeholder = 'Ara…',
  label = 'Ara',
  autoFocus,
  style,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  label?: string;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <View
      style={[
        {
          minHeight: t.sp(36),
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.sp(8),
          paddingHorizontal: t.sp(11),
          borderRadius: t.radius.md,
          borderWidth: t.m.hair,
          borderColor: t.c.borderStrong,
          backgroundColor: t.dark ? '#0A0D12' : t.c.panel,
        },
        style,
      ]}
    >
      <Icon name="search" size={t.sp(15)} color={t.c.silver} />
      <Input
        v="body"
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        accessibilityLabel={label}
        autoFocus={autoFocus}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={{ flex: 1, minWidth: 0, paddingVertical: t.sp(7) }}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Aramayı temizle" onPress={() => onChangeText('')} hitSlop={12}>
          <Icon name="x" size={t.sp(14)} color={t.c.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Thin red progress bar of the UI kit. `value` is 0…1. */
export function ProgressBar({ value, style }: { value: number; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const v = Math.min(1, Math.max(0, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={[{ height: t.sp(5), borderRadius: 999, backgroundColor: t.dark ? '#22272F' : '#D5DAE2', overflow: 'hidden' }, style]}
    >
      <View style={{ width: `${v * 100}%`, height: '100%', borderRadius: 999, backgroundColor: t.c.accent }} />
    </View>
  );
}

export function EmptyState({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: t.sp(28), paddingHorizontal: t.sp(22), gap: t.sp(8) }}>
      <View
        style={{
          width: t.sp(44),
          height: t.sp(44),
          borderRadius: t.sp(13),
          borderWidth: t.m.hair,
          borderColor: t.c.borderStrong,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={t.sp(20)} color={t.c.muted} />
      </View>
      <T v="heading" style={{ textAlign: 'center' }}>
        {title}
      </T>
      <T v="small" color={t.c.muted} style={{ textAlign: 'center' }}>
        {text}
      </T>
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ height: t.m.hair, backgroundColor: t.c.border }, style]} />;
}

/** Softly pulsing dot shown while the microphone is listening. */
export function PulseDot({ color, size = 8 }: { color: string; size?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.2] }) }],
      }}
    />
  );
}

/** Small spinner sized like an icon. */
export function Spinner({ color, size = 'small' }: { color: string; size?: 'small' | 'large' }) {
  return <ActivityIndicator color={color} size={size} />;
}
