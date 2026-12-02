import { useEffect, useId, useRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../theme/theme';
import { Icon, type IconName } from './Icon';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'bodyStrong' | 'label' | 'small' | 'caption';

const VARIANTS: Record<Variant, { size: number; weight: TextStyle['fontWeight']; line: number; spacing?: number }> = {
  display: { size: 24, weight: '700', line: 30, spacing: 0.2 },
  title: { size: 20, weight: '700', line: 26 },
  heading: { size: 17, weight: '600', line: 22 },
  body: { size: 15, weight: '400', line: 21 },
  bodyStrong: { size: 15, weight: '600', line: 21 },
  label: { size: 14, weight: '500', line: 19 },
  small: { size: 13, weight: '400', line: 18 },
  caption: { size: 11.5, weight: '500', line: 15, spacing: 0.3 },
};

export function T({
  v = 'body',
  color,
  style,
  children,
  ...rest
}: TextProps & { v?: Variant; color?: string; style?: StyleProp<TextStyle>; children?: ReactNode }) {
  const t = useTheme();
  const s = VARIANTS[v];
  return (
    <Text
      {...rest}
      style={[
        { color: color ?? t.c.text, fontSize: t.fs(s.size), lineHeight: t.fs(s.line), fontWeight: s.weight, letterSpacing: s.spacing },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  variant = 'outline',
  size = 40,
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
  const hit = Math.max(0, (44 - size) / 2);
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
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.27),
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: variant === 'outline' ? 1 : 0,
          borderColor: active ? t.c.accent : t.c.borderStrong,
          backgroundColor:
            variant === 'filled' ? t.c.surface : variant === 'outline' ? (t.dark ? 'rgba(255,255,255,0.02)' : t.c.panel) : 'transparent',
          opacity: disabled ? 0.38 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <Icon name={icon} size={iconSize ?? Math.round(size * 0.5)} color={color ?? (active ? t.c.accent : t.c.silver)} />
    </Pressable>
  );
}

export function Panel({ children, style, padded = true }: { children?: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const t = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: t.c.panel,
          borderColor: t.c.border,
          borderWidth: 1,
          borderRadius: t.radius.lg,
          padding: padded ? 14 : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Red pill used for the main "translate" action – dark core, red rim, soft inner glow. */
export function GlowButton({
  onPress,
  label,
  icon,
  text,
  loading,
  disabled,
  width = 190,
  height = 50,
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          width,
          height,
          borderRadius: height / 2,
          borderWidth: 1.4,
          borderColor: t.c.accent,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
          backgroundColor: t.dark ? '#120A0D' : t.c.accent,
        },
        style,
      ]}
    >
      {t.dark ? (
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={t.c.accent} stopOpacity={0.34} />
              <Stop offset="0.55" stopColor={t.c.accent} stopOpacity={0.12} />
              <Stop offset="1" stopColor={t.c.accent} stopOpacity={0.26} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill={`url(#${gid})`} />
        </Svg>
      ) : null}
      {loading ? (
        <ActivityIndicator color={t.dark ? '#FFFFFF' : t.c.onAccent} />
      ) : icon ? (
        <Icon name={icon} size={22} color={t.dark ? '#F4F6F9' : t.c.onAccent} strokeWidth={2} />
      ) : null}
      {text ? (
        <T v="bodyStrong" color={t.dark ? '#F4F6F9' : t.c.onAccent}>
          {text}
        </T>
      ) : null}
    </Pressable>
  );
}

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
          minHeight: 46,
          paddingHorizontal: 16,
          borderRadius: t.radius.md,
          borderWidth: 1,
          borderColor: danger ? t.c.danger : t.c.borderStrong,
          backgroundColor: t.dark ? 'rgba(255,255,255,0.03)' : t.c.panel,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <T v="label" color={fg}>
        {text}
      </T>
    </Pressable>
  );
}

export function Toggle({ value, onChange, disabled, label }: { value: boolean; onChange?: (v: boolean) => void; disabled?: boolean; label: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => onChange?.(!value)}
      hitSlop={8}
      style={{
        width: 46,
        height: 26,
        borderRadius: 13,
        padding: 3,
        justifyContent: 'center',
        backgroundColor: value ? t.c.blue : t.dark ? '#2A303A' : '#C9D0DA',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          backgroundColor: '#FFFFFF',
          transform: [{ translateX: value ? 20 : 0 }],
        }}
      />
    </Pressable>
  );
}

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
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', borderWidth: 1, borderColor: t.c.border, borderRadius: 12, padding: 3, gap: 2, backgroundColor: t.dark ? '#0A0D11' : t.c.bgAlt }}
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
            style={{
              width: 46,
              height: 32,
              borderRadius: 9,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: active ? t.c.blue : 'transparent',
            }}
          >
            <Icon name={o.icon} size={17} color={active ? '#FFFFFF' : t.c.silver} />
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={{
        minHeight: 34,
        paddingHorizontal: 14,
        borderRadius: 999,
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: active ? t.c.accent : t.c.border,
        backgroundColor: active ? t.c.accentSoft : t.dark ? '#0F1318' : t.c.panel,
      }}
    >
      <T v="small" color={active ? t.c.text : t.c.silver} style={{ fontWeight: active ? '600' : '400' }}>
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
    blue: { bg: 'rgba(40,117,184,0.16)', fg: t.c.blueText, br: 'rgba(40,117,184,0.55)' },
    success: { bg: 'rgba(76,195,138,0.14)', fg: t.c.success, br: 'rgba(76,195,138,0.45)' },
  }[tone];
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: map.br, backgroundColor: map.bg }}>
      <T v="caption" color={map.fg}>
        {text}
      </T>
    </View>
  );
}

/** Settings style section: icon + red accent bar + title, rows inside. */
export function Section({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ borderWidth: 1, borderColor: t.c.border, borderRadius: t.radius.lg, backgroundColor: t.dark ? '#0B0F14' : t.c.panel, padding: 10, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6, paddingTop: 4, paddingBottom: 6 }}>
        <Icon name={icon} size={20} color={t.c.silver} />
        <View style={{ width: 2, height: 18, borderRadius: 1, backgroundColor: t.c.accent }} />
        <T v="heading">{title}</T>
      </View>
      {children}
    </View>
  );
}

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
      {icon ? <Icon name={icon} size={20} color={danger ? t.c.danger : t.c.silver} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v="label" color={danger ? t.c.danger : t.c.text} numberOfLines={1}>
          {label}
        </T>
        {hint ? (
          <T v="caption" color={t.c.muted} numberOfLines={2} style={{ marginTop: 1, fontWeight: '400' }}>
            {hint}
          </T>
        ) : null}
      </View>
      {right}
      {chevron ? <Icon name="chevronRight" size={18} color={t.c.muted} /> : null}
      {external ? <Icon name="externalLink" size={17} color={t.c.muted} /> : null}
    </>
  );
  const base: ViewStyle = {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.dark ? 'rgba(191,197,206,0.08)' : t.c.border,
    backgroundColor: t.dark ? 'rgba(255,255,255,0.015)' : t.c.panelHi,
  };
  if (!onPress) return <View style={[base, { opacity: disabled ? 0.5 : 1 }]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [base, { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

export function EmptyState({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24, gap: 10 }}>
      <View style={{ width: 56, height: 56, borderRadius: 18, borderWidth: 1, borderColor: t.c.border, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={26} color={t.c.muted} />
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
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: t.c.borderStrong }, style]} />;
}

/** Softly pulsing dot shown while the microphone is listening. */
export function PulseDot({ color, size = 10 }: { color: string; size?: number }) {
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
