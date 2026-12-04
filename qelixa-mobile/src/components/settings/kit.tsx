import type { ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import type { AccentKey } from '../../lib/model';
import { ACCENTS, useTheme } from '../../theme/theme';
import { Icon, type IconName } from '../Icon';
import { T } from '../ui';

/**
 * Settings kit measured on reference 06 (941-px artwork). Horizontal anchors are literal (t.px);
 * element sizes and the vertical rhythm use S = 1.22× the literal reference (density rule ≤ 1.25×),
 * so all five cards fit on a 393×873 phone while text stays ≥ 11 dp.
 */
export const S = 1.22;

function useV() {
  const t = useTheme();
  return { t, v: (n: number) => t.px(n * S) };
}

/** Card: x37–905, radius 16 px, icon (x62–92) · red bar (x112, 32 px tall) · title from x133. */
export function SCard({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  const { t, v } = useV();
  const ib = v(33);
  return (
    <View
      style={{
        marginHorizontal: t.px(37),
        borderWidth: t.m.hair,
        borderColor: t.dark ? 'rgba(160,176,196,0.5)' : t.c.borderStrong,
        borderRadius: v(16),
        backgroundColor: t.dark ? '#04080B' : t.c.panel,
        paddingHorizontal: t.px(15),
        paddingBottom: v(10),
        gap: v(2),
      }}
    >
      <View style={{ height: v(57), justifyContent: 'center' }}>
        <View style={{ position: 'absolute', left: t.px(25) - ib / 2, top: 0, bottom: 0, justifyContent: 'center' }}>
          <Icon name={icon} size={ib} color={t.c.silver} strokeWidth={1.6} />
        </View>
        <View style={{ position: 'absolute', left: t.px(60), width: Math.max(1.5, t.px(2.5)), height: v(32), borderRadius: 1, backgroundColor: t.c.accent }} />
        <T v="heading" weight="semibold" numberOfLines={1} accessibilityRole="header" style={{ marginLeft: t.px(81), fontSize: t.fs(14.5) }}>
          {title}
        </T>
      </View>
      {children}
    </View>
  );
}

type A11y = { role?: 'button' | 'switch' | 'radio' | 'link'; state?: { checked?: boolean; selected?: boolean; disabled?: boolean } };

/** Row: inset x53–888, 49 px (+2 px gap), icon centred at x92, label from x139, controls end at x872. */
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
  const { t, v } = useV();
  const ib = v(33);
  const ink = danger ? t.c.danger : t.c.text;
  const content = (
    <>
      <View style={{ width: t.px(86) }}>
        {icon ? (
          <View style={{ marginLeft: t.px(39) - ib / 2 }}>
            <Icon name={icon} size={ib} color={danger ? t.c.danger : t.c.silver} strokeWidth={1.6} />
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, paddingVertical: hint ? v(7) : v(3) }}>
        <T v="body" color={ink} numberOfLines={2} style={{ fontSize: t.fs(12) }}>
          {label}
        </T>
        {hint ? (
          <T v="caption" weight="regular" color={t.c.muted} style={{ fontSize: t.fs(11), marginTop: 1 }}>
            {hint}
          </T>
        ) : null}
      </View>
      {value ? (
        <T v="small" color={t.c.muted} numberOfLines={1} style={{ fontSize: t.fs(11.5), maxWidth: '46%' }}>
          {value}
        </T>
      ) : null}
      {right}
      {chevron ? <Icon name="chevronRight" size={v(32)} color={t.c.silver} strokeWidth={1.7} /> : null}
      {external ? <Icon name="externalLink" size={v(28)} color={t.c.silver} strokeWidth={1.6} /> : null}
    </>
  );
  const base: ViewStyle = {
    minHeight: Math.max(v(49), 44),
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.px(12),
    paddingRight: t.px(chevron || external ? 10 : 16),
    borderRadius: v(13),
    borderWidth: t.m.hair,
    borderColor: t.dark ? 'rgba(150,160,175,0.32)' : t.c.border,
    backgroundColor: t.dark ? 'rgba(255,255,255,0.008)' : t.c.panelHi,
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
      style={({ pressed }) => [base, { opacity: disabled ? 0.5 : pressed ? 0.65 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

/** Switch of reference 06: 55×31 px, blue track, white knob. Visual only — the whole row is the target. */
export function SSwitch({ value, disabled }: { value: boolean; disabled?: boolean }) {
  const { t, v } = useV();
  const w = v(55);
  const h = v(31);
  const pad = v(3);
  const knob = h - pad * 2;
  return (
    <View
      pointerEvents="none"
      style={{ width: w, height: h, borderRadius: h / 2, padding: pad, justifyContent: 'center', backgroundColor: value ? t.c.blue : t.dark ? '#3A3F47' : '#C9D0DA', opacity: disabled ? 0.45 : 1 }}
    >
      <View style={{ width: knob, height: knob, borderRadius: knob / 2, backgroundColor: '#FFFFFF', transform: [{ translateX: value ? w - pad * 2 - knob : 0 }] }} />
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

/** Segmented control of reference 06 (x660–883, 42 px tall, active segment blue). Options with an icon or a short text. */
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
  const { t, v } = useV();
  const h = v(38);
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', gap: v(3), padding: v(2), borderRadius: h / 2 + v(2), borderWidth: t.m.hair, borderColor: t.c.border, backgroundColor: t.dark ? '#06080B' : t.c.bgAlt, opacity: disabled ? 0.45 : 1 }}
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
            hitSlop={{ top: v(6), bottom: v(6) }}
            style={{
              minWidth: v(66),
              height: h,
              paddingHorizontal: o.text ? v(12) : 0,
              borderRadius: h / 2,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: active ? 0 : t.m.hair,
              borderColor: t.dark ? 'rgba(191,197,206,0.16)' : t.c.border,
              backgroundColor: active ? t.c.blue : t.dark ? '#0B0E12' : t.c.panel,
            }}
          >
            {o.icon ? <Icon name={o.icon} size={v(27)} color={active ? '#FFFFFF' : t.c.silver} strokeWidth={1.7} /> : null}
            {o.text ? (
              <T v="small" weight={active ? 'semibold' : 'regular'} color={active ? '#FFFFFF' : t.c.silver} numberOfLines={1} style={{ fontSize: t.fs(11.5) }}>
                {o.text}
              </T>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Outlined square button of the font stepper (62×41 px). */
export function SStepBtn({ text, label, onPress, disabled }: { text: string; label: string; onPress: () => void; disabled?: boolean }) {
  const { t, v } = useV();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      hitSlop={{ top: v(5), bottom: v(5), left: 4, right: 4 }}
      style={({ pressed }) => ({
        width: v(62),
        height: v(41),
        borderRadius: v(9),
        borderWidth: t.m.hair,
        borderColor: t.dark ? 'rgba(191,197,206,0.30)' : t.c.borderStrong,
        backgroundColor: t.dark ? '#1C1E21' : t.c.panel,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
      })}
    >
      <T v="label" weight="medium" style={{ fontSize: t.fs(12) }}>
        {text}
      </T>
    </Pressable>
  );
}

/**
 * Accent colour picker: compact round swatches. The selected one carries a thin ring and a check,
 * so the choice reads at a glance without a separate label.
 */
export function SSwatches({ keys, value, onChange }: { keys: readonly AccentKey[]; value: AccentKey; onChange: (k: AccentKey) => void }) {
  const { t, v } = useV();
  const d = v(30);
  const ring = Math.max(1.5, t.px(3));
  const outer = d + ring * 4;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Vurgu Rengi" style={{ flexDirection: 'row', alignItems: 'center', gap: v(4) }}>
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
            hitSlop={{ top: v(8), bottom: v(8), left: 2, right: 2 }}
            style={({ pressed }) => ({
              width: outer,
              height: outer,
              borderRadius: outer / 2,
              borderWidth: ring * 0.6,
              borderColor: active ? ACCENTS[k].color : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View
              style={{
                width: d,
                height: d,
                borderRadius: d / 2,
                backgroundColor: ACCENTS[k].color,
                borderWidth: t.m.hair,
                borderColor: t.dark ? 'rgba(255,255,255,0.18)' : 'rgba(16,20,26,0.18)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {active ? <Icon name="check" size={d * 0.6} color={light ? '#10141A' : '#FFFFFF'} strokeWidth={2.2} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Radio indicator for choice rows. */
export function SRadio({ selected }: { selected: boolean }) {
  const { t, v } = useV();
  const d = v(30);
  return (
    <View style={{ width: d, height: d, borderRadius: d / 2, borderWidth: 1.5, borderColor: selected ? t.c.blue : t.c.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
      {selected ? <View style={{ width: d * 0.5, height: d * 0.5, borderRadius: d / 4, backgroundColor: t.c.blue }} /> : null}
    </View>
  );
}

/** Vertical gap between cards (16 px on the reference). */
export function useCardGap(): number {
  const { v } = useV();
  return v(16);
}
