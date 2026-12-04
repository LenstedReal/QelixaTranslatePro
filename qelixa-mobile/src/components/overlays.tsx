import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AUTO, LANGUAGES, languageName } from '../lib/languages';
import { useTheme } from '../theme/theme';
import { Icon } from './Icon';
import { SearchField, T } from './ui';

/* ---------- presence helper: keeps a node mounted while it animates out ---------- */
export function usePresence(open: boolean, duration = 220) {
  const anim = useRef(new Animated.Value(open ? 1 : 0)).current;
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
    Animated.timing(anim, {
      toValue: open ? 1 : 0,
      duration,
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
  }, [open, anim, duration]);
  return { mounted, anim };
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
}

interface PickOptions {
  title: string;
  selected: string;
  includeAuto?: boolean;
}

interface UIValue {
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  confirm: (o: ConfirmOptions) => Promise<boolean>;
  pickLanguage: (o: PickOptions) => Promise<string | null>;
  toast: (message: string) => void;
  /** Shows any full-screen node above the whole app (e.g. the full-screen translation). */
  present: (node: ReactNode | null) => void;
  /** Closes the top-most overlay. Returns true when something was closed (Android back button). */
  closeTop: () => boolean;
}

const UICtx = createContext<UIValue | null>(null);

export function useUI(): UIValue {
  const v = useContext(UICtx);
  if (!v) throw new Error('useUI must be used inside UIProvider');
  return v;
}

export function UIProvider({ children, drawer }: { children: ReactNode; drawer: (open: boolean, close: () => void) => ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [pickState, setPickState] = useState<(PickOptions & { resolve: (v: string | null) => void }) | null>(null);
  const [toastMsg, setToastMsg] = useState<{ id: number; text: string } | null>(null);
  const [presented, setPresented] = useState<ReactNode | null>(null);
  const present = useCallback((node: ReactNode | null) => setPresented(node), []);

  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setConfirmState({ ...o, resolve })), []);
  const pickLanguage = useCallback((o: PickOptions) => new Promise<string | null>((resolve) => setPickState({ ...o, resolve })), []);
  const toast = useCallback((text: string) => setToastMsg({ id: Date.now(), text }), []);

  const closeConfirm = useCallback((v: boolean) => {
    setConfirmState((s) => {
      s?.resolve(v);
      return null;
    });
  }, []);
  const closePick = useCallback((v: string | null) => {
    setPickState((s) => {
      s?.resolve(v);
      return null;
    });
  }, []);

  const stateRef = useRef({ drawerOpen, confirmState, pickState, presented });
  stateRef.current = { drawerOpen, confirmState, pickState, presented };
  const closeTop = useCallback(() => {
    const s = stateRef.current;
    if (s.confirmState) {
      closeConfirm(false);
      return true;
    }
    if (s.pickState) {
      closePick(null);
      return true;
    }
    if (s.presented) {
      setPresented(null);
      return true;
    }
    if (s.drawerOpen) {
      setDrawerOpen(false);
      return true;
    }
    return false;
  }, [closeConfirm, closePick]);

  const value = useMemo<UIValue>(
    () => ({ drawerOpen, setDrawerOpen, confirm, pickLanguage, toast, present, closeTop }),
    [drawerOpen, confirm, pickLanguage, toast, present, closeTop],
  );

  return (
    <UICtx.Provider value={value}>
      {children}
      {drawer(drawerOpen, () => setDrawerOpen(false))}
      {presented ? <View style={[StyleSheet.absoluteFill, { zIndex: 58 }]}>{presented}</View> : null}
      <LanguageSheet state={pickState} onClose={closePick} />
      <ConfirmDialog state={confirmState} onClose={closeConfirm} />
      <Toast msg={toastMsg} />
    </UICtx.Provider>
  );
}

/* ---------- confirm dialog ---------- */
function ConfirmDialog({ state, onClose }: { state: ConfirmOptions | null; onClose: (v: boolean) => void }) {
  const t = useTheme();
  const last = useRef<ConfirmOptions | null>(null);
  if (state) last.current = state;
  const { mounted, anim } = usePresence(!!state, 180);
  const s = state ?? last.current;
  if (!mounted || !s) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: t.c.overlay, opacity: anim, zIndex: 60 }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => onClose(false)} accessibilityLabel="Kapat" />
      <Animated.View
        accessibilityRole="alert"
        style={{
          width: '86%',
          maxWidth: 360,
          maxHeight: '86%',
          borderRadius: t.radius.xl,
          borderWidth: t.m.hair,
          borderColor: t.c.borderStrong,
          backgroundColor: t.dark ? '#0B0F14' : t.c.panel,
          padding: t.sp(16),
          gap: t.sp(8),
          transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }],
        }}
      >
        <T v="heading" accessibilityRole="header">
          {s.title}
        </T>
        <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator={false}>
          <T v="small" color={t.c.silver}>
            {s.message}
          </T>
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: t.sp(8), marginTop: t.sp(6) }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onClose(false)}
            style={({ pressed }) => [styles.dialogBtn, { minHeight: t.sp(38), borderRadius: t.radius.md, borderWidth: t.m.hair, borderColor: t.c.borderStrong, opacity: pressed ? 0.7 : 1 }]}
          >
            <T v="label" numberOfLines={1}>
              {s.cancelText ?? 'İptal'}
            </T>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => onClose(true)}
            style={({ pressed }) => [
              styles.dialogBtn,
              { minHeight: t.sp(38), borderRadius: t.radius.md, borderWidth: t.m.hair, borderColor: s.destructive ? t.c.danger : t.c.accent, backgroundColor: s.destructive ? 'rgba(215,38,56,0.18)' : t.c.accentSoft, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <T v="label" weight="semibold" numberOfLines={1} color={s.destructive ? t.c.danger : t.c.text}>
              {s.confirmText ?? 'Tamam'}
            </T>
          </Pressable>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/* ---------- language picker (bottom sheet) ---------- */
function LanguageSheet({ state, onClose }: { state: PickOptions | null; onClose: (v: string | null) => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const last = useRef<PickOptions | null>(null);
  if (state) last.current = state;
  const { mounted, anim } = usePresence(!!state, 220);
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (state) setQuery('');
  }, [state]);
  const s = state ?? last.current;
  if (!mounted || !s) return null;
  const q = query.trim().toLocaleLowerCase('tr-TR');
  const items = [
    ...(s.includeAuto ? [{ code: AUTO, name: languageName(AUTO), native: 'Cihazda tahmin edilir' }] : []),
    ...LANGUAGES.map((l) => ({ code: l.code, name: l.name, native: l.native })),
  ].filter((l) => !q || l.name.toLocaleLowerCase('tr-TR').includes(q) || l.native.toLowerCase().includes(q) || l.code === q);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 55, opacity: anim }]}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: t.c.overlay }]} onPress={() => onClose(null)} accessibilityLabel="Kapat" />
      <Animated.View
        accessibilityViewIsModal
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          maxHeight: '86%',
          borderTopLeftRadius: t.radius.xl + t.sp(4),
          borderTopRightRadius: t.radius.xl + t.sp(4),
          borderWidth: t.m.hair,
          borderColor: t.c.borderStrong,
          backgroundColor: t.dark ? '#0B0F14' : t.c.panel,
          paddingTop: t.sp(8),
          paddingBottom: insets.bottom + t.sp(8),
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [height * 0.4, 0] }) }],
        }}
      >
        <View style={{ alignSelf: 'center', width: t.sp(36), height: 3, borderRadius: 2, backgroundColor: t.c.borderStrong, marginBottom: t.sp(8) }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.sp(16), marginBottom: t.sp(8) }}>
          <T v="heading" style={{ flex: 1 }} accessibilityRole="header">
            {s.title}
          </T>
          <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={() => onClose(null)} hitSlop={12}>
            <Icon name="x" size={t.sp(18)} color={t.c.silver} />
          </Pressable>
        </View>
        <SearchField value={query} onChangeText={setQuery} placeholder="Dil ara…" label="Dil ara" style={{ marginHorizontal: t.sp(14) }} />
        <ScrollView style={{ marginTop: t.sp(6), flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: t.sp(8), paddingBottom: t.sp(6) }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {items.map((l) => {
            const active = l.code === s.selected;
            return (
              <Pressable
                key={l.code}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={l.name}
                onPress={() => onClose(l.code)}
                style={({ pressed }) => ({
                  minHeight: t.sp(42),
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: t.sp(10),
                  paddingVertical: t.sp(4),
                  borderRadius: t.radius.md,
                  gap: t.sp(10),
                  backgroundColor: active ? t.c.accentSoft : pressed ? (t.dark ? 'rgba(255,255,255,0.04)' : t.c.bgAlt) : 'transparent',
                })}
              >
                <View style={{ width: t.sp(30) }}>
                  <T v="caption" color={t.c.muted}>
                    {l.code === AUTO ? 'OTO' : l.code.toUpperCase()}
                  </T>
                </View>
                <View style={{ flex: 1 }}>
                  <T v="label">{l.name}</T>
                  <T v="caption" weight="regular" color={t.c.muted}>
                    {l.native}
                  </T>
                </View>
                {active ? <Icon name="check" size={t.sp(17)} color={t.c.accent} /> : null}
              </Pressable>
            );
          })}
          {items.length === 0 ? (
            <T v="small" color={t.c.muted} style={{ textAlign: 'center', padding: 20 }}>
              Eşleşen dil bulunamadı.
            </T>
          ) : null}
        </ScrollView>
      </Animated.View>
    </Animated.View>
  );
}

/* ---------- toast ---------- */
function Toast({ msg }: { msg: { id: number; text: string } | null }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [text, setText] = useState('');
  const { mounted, anim } = usePresence(visible, 180);
  useEffect(() => {
    if (!msg) return undefined;
    setText(msg.text);
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 2300);
    return () => clearTimeout(timer);
  }, [msg]);
  if (!mounted) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: 24,
        right: 24,
        bottom: insets.bottom + 96,
        alignItems: 'center',
        zIndex: 70,
        opacity: anim,
        transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
      }}
    >
      <View style={{ paddingHorizontal: t.sp(14), paddingVertical: t.sp(8), borderRadius: 999, backgroundColor: t.dark ? '#1A1F26' : '#10141A', borderWidth: t.m.hair, borderColor: 'rgba(191,197,206,0.28)' }}>
        <T v="small" color="#E6EAF0" style={{ textAlign: 'center' }}>
          {text}
        </T>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  dialogBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
