import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import type { AccentKey } from '../../lib/model';
import { ACCENTS, useTheme } from '../../theme/theme';
import { Icon, type IconName } from '../Icon';
import { T } from '../ui';

/**
 * Settings kit — "Qelixa Clean" (brief §14): Google-style grouped lists. A small muted section title
 * sits above a single-surface card (radius 16, no border); rows are ≥ 52 dp, separated by hairline
 * dividers, with a muted 22-dp icon, a 16-sp label and the value / control / chevron on the right.
 */

/** Inner padding shared by cards and rows. */
function usePad() {
  const t = useTheme();
  return { t, pad: t.sp(16) };
}

/** Flattens fragments so dividers can be placed between the real rows. */
function rowsOf(children: ReactNode): ReactNode[] {
  const out: ReactNode[] = [];
  Children.forEach(children, (c) => {
    if (c === null || c === undefined || typeof c === 'boolean') return;
    if (isValidElement(c) && c.type === Fragment) out.push(...rowsOf((c.props as { children?: ReactNode }).children));
    else out.push(c);
  });
  return out;
}

/** Hairline between rows, inset to start under the label (Material list style). */
function RowDivider({ inset }: { inset: number }) {
  const t = useTheme();
  return <View style={{ height: t.m.hair, marginLeft: inset, backgroundColor: t.c.border }} />;
}

/** Group: small muted section title + one card holding the rows (with dividers). `icon` is kept for callers. */
export function SCard({ title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  const { t, pad } = usePad();
  const rows = rowsOf(children);
  const inset = pad + t.sp(22) + t.sp(16);
  return (
    <View style={{ marginHorizontal: t.sp(16) }}>
      <T
        v="caption"
        weight="semibold"
        color={t.c.muted}
        accessibilityRole="header"
        numberOfLines={1}
        style={{ fontSize: t.fs(13), letterSpacing: 0.6, textTransform: 'uppercase', paddingHorizontal: pad, marginBottom: t.sp(8) }}
      >
        {title}
      </T>
      <View style={{ borderRadius: 16, backgroundColor: t.c.panel, overflow: 'hidden' }}>
        {rows.map((r, i) => (
          <Fragment key={i}>
            {i > 0 ? <RowDivider inset={inset} /> : null}
            {r}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

type A11y = { role?: 'button' | 'switch' | 'radio' | 'link'; state?: { checked?: boolean; selected?: boolean; disabled?: boolean } };

/** List row: icon · label (+ hint) · value / control · chevron. No border; the card draws the dividers. */
export function SRow({
  icon,
  label,
  hint,
  value,
  right,
  onPress,
  chevron,
  external,
  danger,
  disabled,
  a11y,
  a11yLabel,
}: {
  icon?: IconName;
  label: string;
  hint?: string;
  value?: string;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  external?: boolean;
  danger?: boolean;
  disabled?: boolean;
  a11y?: A11y;
  a11yLabel?: string;
}) {
  const { t, pad } = usePad();
  const ink = danger ? t.c.danger : t.c.text;
  const content = (
    <>
      {icon ? <Icon name={icon} size={t.sp(22)} color={danger ? t.c.danger : t.c.muted} strokeWidth={1.7} /> : null}
      <View style={{ flex: 1, minWidth: 0, paddingVertical: t.sp(12) }}>
        <T v="body" color={ink} numberOfLines={2} style={{ fontSize: t.fs(16), lineHeight: t.fs(21) }}>
          {label}
        </T>
        {hint ? (
          <T v="small" color={t.c.muted} style={{ fontSize: t.fs(13.5), lineHeight: t.fs(18), marginTop: 2 }}>
            {hint}
          </T>
        ) : null}
      </View>
      {value ? (
        <T v="small" color={t.c.muted} numberOfLines={1} style={{ fontSize: t.fs(14), maxWidth: '46%' }}>
          {value}
        </T>
      ) : null}
      {right}
      {chevron ? <Icon name="chevronRight" size={t.sp(20)} color={t.c.faint} strokeWidth={1.8} /> : null}
      {external ? <Icon name="externalLink" size={t.sp(18)} color={t.c.faint} strokeWidth={1.7} /> : null}
    </>
  );
  const base: ViewStyle = {
    minHeight: Math.max(t.sp(54), 52),
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.sp(16),
    paddingHorizontal: pad,
  };
  if (!onPress) return <View style={[base, { opacity: disabled ? 0.5 : 1 }]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole={a11y?.role ?? 'button'}
      accessibilityLabel={a11yLabel ?? (value ? `${label}: ${value}` : label)}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, ...a11y?.state }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: t.c.border }}
      style={({ pressed }) => [base, { opacity: disabled ? 0.5 : 1, backgroundColor: pressed ? t.c.panelHi : 'transparent' }]}
    >
      {content}
    </Pressable>
  );
}

/** Switch (Material-like): accent track when on. Visual only — the whole row is the target. */
export function SSwitch({ value, disabled }: { value: boolean; disabled?: boolean }) {
  const t = useTheme();
  const w = t.sp(44);
  const h = t.sp(26);
  const pad = 3;
  const knob = h - pad * 2;
  return (
    <View
      pointerEvents="none"
      style={{ width: w, height: h, borderRadius: h / 2, padding: pad, justifyContent: 'center', backgroundColor: value ? t.c.accent : t.c.surface, opacity: disabled ? 0.45 : 1 }}
    >
      <View style={{ width: knob, height: knob, borderRadius: knob / 2, backgroundColor: value ? t.c.onAccent : t.dark ? '#8A93A1' : '#FFFFFF', transform: [{ translateX: value ? w - pad * 2 - knob : 0 }] }} />
    </View>
  );
}

/** Row with a switch: tapping anywhere on the row toggles it. */
export function SwitchRow({ icon, label, hint, value, onChange, disabled }: { icon: IconName; label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <SRow
      icon={icon}
      label={label}
      hint={hint}
      disabled={disabled}
      onPress={() => onChange(!value)}
      a11y={{ role: 'switch', state: { checked: value } }}
      a11yLabel={label}
      right={<SSwitch value={value} disabled={disabled} />}
    />
  );
}

/** Compact segmented control: one tinted track, the active segment is a raised surface chip. */
export function SSeg<K extends string>({
  options,
  value,
  onChange,
  label,
  disabled,
}: {
  options: ReadonlyArray<{ key: K; label: string; icon?: IconName; text?: string }>;
  value: K;
  onChange: (k: K) => void;
  label: string;
  disabled?: boolean;
}) {
  const t = useTheme();
  const h = t.sp(32);
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', padding: 2, borderRadius: 10, backgroundColor: t.c.surface, opacity: disabled ? 0.45 : 1 }}
    >
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: active, disabled: !!disabled }}
            disabled={disabled}
            onPress={() => onChange(o.key)}
            hitSlop={{ top: 8, bottom: 8 }}
            style={{
              minWidth: o.text ? undefined : t.sp(40),
              height: h,
              paddingHorizontal: o.text ? t.sp(10) : t.sp(8),
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: active ? t.c.panel : 'transparent',
            }}
          >
            {o.icon ? <Icon name={o.icon} size={t.sp(18)} color={active ? t.c.accent : t.c.muted} strokeWidth={1.8} /> : null}
            {o.text ? (
              <T v="small" weight={active ? 'semibold' : 'regular'} color={active ? t.c.text : t.c.muted} numberOfLines={1} style={{ fontSize: t.fs(13.5) }}>
                {o.text}
              </T>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Small round stepper button (font size). */
export function SStepBtn({ text, label, onPress, disabled }: { text: string; label: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  const d = t.sp(34);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      style={({ pressed }) => ({
        width: d,
        height: d,
        borderRadius: d / 2,
        backgroundColor: t.c.surface,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
      })}
    >
      <T v="label" weight="medium" style={{ fontSize: t.fs(13.5) }}>
        {text}
      </T>
    </Pressable>
  );
}

/** Accent colour picker: compact round swatches; the selected one carries a thin ring and a check. */
export function SSwatches({ keys, value, onChange }: { keys: readonly AccentKey[]; value: AccentKey; onChange: (k: AccentKey) => void }) {
  const t = useTheme();
  const d = t.sp(24);
  const outer = d + 8;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Vurgu Rengi" style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp(4) }}>
      {keys.map((k) => {
        const active = value === k;
        const light = k === 'silver';
        return (
          <Pressable
            key={k}
            accessibilityRole="radio"
            accessibilityLabel={ACCENTS[k].label}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(k)}
            hitSlop={{ top: 10, bottom: 10, left: 2, right: 2 }}
            style={({ pressed }) => ({
              width: outer,
              height: outer,
              borderRadius: outer / 2,
              borderWidth: 1.5,
              borderColor: active ? ACCENTS[k].color : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: ACCENTS[k].color, alignItems: 'center', justifyContent: 'center' }}>
              {active ? <Icon name="check" size={d * 0.6} color={light ? '#10141A' : '#FFFFFF'} strokeWidth={2.4} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Radio indicator for choice rows. */
export function SRadio({ selected }: { selected: boolean }) {
  const t = useTheme();
  const d = t.sp(22);
  return (
    <View style={{ width: d, height: d, borderRadius: d / 2, borderWidth: 2, borderColor: selected ? t.c.accent : t.c.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
      {selected ? <View style={{ width: d * 0.5, height: d * 0.5, borderRadius: d / 4, backgroundColor: t.c.accent }} /> : null}
    </View>
  );
}

/** Vertical gap between groups. */
export function useCardGap(): number {
  const t = useTheme();
  return t.sp(24);
}
