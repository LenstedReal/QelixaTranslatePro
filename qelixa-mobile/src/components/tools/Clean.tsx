import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/theme';
import { Icon, type IconName } from '../Icon';
import { T } from '../ui';

/** "Qelixa Clean" building blocks shared by the tool / list screens (§14). */

/** One flat surface card: radius 16, no border, padding 16. */
export function Card({ children, style, padded = true }: { children?: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const t = useTheme();
  return (
    <View style={[{ backgroundColor: t.c.panel, borderRadius: t.sp(16), padding: padded ? t.sp(16) : 0, overflow: 'hidden' }, style]}>
      {children}
    </View>
  );
}

/** Small muted caps title shown above a grouped card. */
export function SectionLabel({ text, right }: { text: string; right?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.sp(4), marginBottom: t.sp(-4) }}>
      <T v="caption" color={t.c.muted} accessibilityRole="header" style={{ flex: 1, letterSpacing: 0.6 }}>
        {text.toLocaleUpperCase('tr-TR')}
      </T>
      {right}
    </View>
  );
}

/** Hairline divider between rows of a grouped card, inset past the icon column. */
export function RowDivider({ inset = 0 }: { inset?: number }) {
  const t = useTheme();
  return <View style={{ height: t.m.hair, backgroundColor: t.c.border, marginLeft: inset }} />;
}

/** A grouped list card: children separated by hairlines. */
export function Group({ children, inset }: { children: ReactNode[]; inset?: number }) {
  const t = useTheme();
  const items = children.filter(Boolean);
  return (
    <Card padded={false}>
      {items.map((c, i) => (
        <View key={i}>
          {i > 0 ? <RowDivider inset={inset ?? t.sp(16)} /> : null}
          {c}
        </View>
      ))}
    </Card>
  );
}

/** List row ≥52dp: icon 22 muted · label 16 (· secondary line) · right slot / chevron. */
export function ListRow({
  icon,
  title,
  subtitle,
  right,
  onPress,
  onLongPress,
  chevron,
  label,
  numberOfLines = 1,
  danger,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  chevron?: boolean;
  label?: string;
  numberOfLines?: number;
  danger?: boolean;
}) {
  const t = useTheme();
  const body = (
    <>
      {icon ? <Icon name={icon} size={t.sp(22)} color={danger ? t.c.danger : t.c.muted} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: t.sp(2) }}>
        <T v="body" color={danger ? t.c.danger : t.c.text} numberOfLines={numberOfLines} style={{ fontSize: t.fs(16) }}>
          {title}
        </T>
        {subtitle ? (
          <T v="small" color={t.c.muted} numberOfLines={numberOfLines} style={{ fontSize: t.fs(13.5) }}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
      {chevron ? <Icon name="chevronRight" size={t.sp(18)} color={t.c.faint} /> : null}
    </>
  );
  const base: ViewStyle = { minHeight: t.sp(52), flexDirection: 'row', alignItems: 'center', gap: t.sp(14), paddingHorizontal: t.sp(16), paddingVertical: t.sp(10) };
  if (!onPress && !onLongPress) return <View style={base}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [base, { backgroundColor: pressed ? t.c.panelHi : 'transparent' }]}
    >
      {body}
    </Pressable>
  );
}

/** Calm empty state: muted icon + one line. */
export function Empty({ icon, text }: { icon: IconName; text: string }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={text} style={{ alignItems: 'center', paddingVertical: t.sp(56), paddingHorizontal: t.sp(24), gap: t.sp(14) }}>
      <Icon name={icon} size={t.sp(36)} color={t.c.faint} />
      <T v="body" color={t.c.muted} style={{ textAlign: 'center', fontSize: t.fs(15) }}>
        {text}
      </T>
    </View>
  );
}
