import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { reportTranslation, type ReportReason } from '../lib/api';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';
import { Icon } from './Icon';
import { useUI } from './overlays';
import { T } from './ui';

export const APP_VERSION_FOR_REPORTS = '1.0.0';

const REASONS: ReadonlyArray<{ key: ReportReason; label: string; hint: string }> = [
  { key: 'wrong', label: 'Hatalı çeviri', hint: 'Anlam yanlış, eksik veya bozuk' },
  { key: 'offensive', label: 'Rahatsız edici / uygunsuz', hint: 'Hakaret, nefret, cinsel veya zararlı içerik' },
  { key: 'other', label: 'Diğer', hint: 'Başka bir sorun' },
];

export interface ReportTarget {
  source: string;
  translated: string;
  sourceLang: string;
  targetLang: string;
}

/**
 * "Çeviriyi bildir" — in-app flagging of AI output without leaving the app (Google Play policy).
 * Sent to the developer's server; stored without IP/device id and deleted after 90 days.
 */
export function ReportSheet({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const t = useTheme();
  const app = useApp();
  const ui = useUI();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!reason || sending) return;
    setSending(true);
    setError(null);
    const res = await reportTranslation({
      baseUrl: app.apiUrl,
      appKey: app.appKey,
      reason,
      note,
      app: APP_VERSION_FOR_REPORTS,
      ...target,
    });
    setSending(false);
    if (res.ok) {
      onClose();
      ui.toast('Teşekkürler, bildiriminiz iletildi');
      return;
    }
    setError(res.code === 'NOT_CONFIGURED' || res.code === 'NOT_FOUND' ? 'Bildirim sunucusu henüz ayarlanmadı.' : res.message);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: t.c.overlay }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Kapat" />
      <View accessibilityViewIsModal style={[styles.card, { borderColor: t.c.borderStrong, backgroundColor: t.dark ? '#0E1217' : t.c.panel }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="flag" size={20} color={t.c.accent} />
          <T v="heading" style={{ flex: 1 }}>
            Çeviriyi bildir
          </T>
          <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={onClose} hitSlop={10}>
            <Icon name="x" size={22} color={t.c.silver} />
          </Pressable>
        </View>
        <T v="small" color={t.c.muted}>
          Bildiriminiz yapay zekâ çevirilerini iyileştirmek için incelenir. Kaynak metin ve çeviri, IP adresi veya cihaz kimliği olmadan iletilir ve 90 gün sonra silinir.
        </T>
        <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
          {REASONS.map((r) => {
            const active = reason === r.key;
            return (
              <Pressable
                key={r.key}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${r.label}. ${r.hint}`}
                onPress={() => setReason(r.key)}
                style={[styles.option, { borderColor: active ? t.c.accent : t.c.border, backgroundColor: active ? t.c.accentSoft : 'transparent' }]}
              >
                <View style={[styles.radio, { borderColor: active ? t.c.accent : t.c.silver }]}>{active ? <View style={[styles.dot, { backgroundColor: t.c.accent }]} /> : null}</View>
                <View style={{ flex: 1 }}>
                  <T v="label">{r.label}</T>
                  <T v="caption" color={t.c.muted} style={{ fontWeight: '400' }}>
                    {r.hint}
                  </T>
                </View>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          value={note}
          onChangeText={setNote}
          maxLength={500}
          multiline
          placeholder="Not ekleyin (isteğe bağlı)"
          placeholderTextColor={t.c.faint}
          accessibilityLabel="Bildirim notu"
          style={[styles.note, { color: t.c.text, borderColor: t.c.border, fontSize: t.fs(15) }]}
        />
        {error ? (
          <T v="small" color={t.c.danger} accessibilityRole="alert">
            {error}
          </T>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.btn, { borderColor: t.c.borderStrong, opacity: pressed ? 0.7 : 1 }]}>
            <T v="label">Vazgeç</T>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !reason || sending }}
            disabled={!reason || sending}
            onPress={send}
            style={({ pressed }) => [styles.btn, { borderColor: t.c.accent, backgroundColor: t.c.accentSoft, opacity: !reason ? 0.45 : pressed ? 0.7 : 1 }]}
          >
            {sending ? <ActivityIndicator color={t.c.text} /> : <T v="label" style={{ fontWeight: '700' }}>Gönder</T>}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', zIndex: 70 },
  card: { width: '90%', maxWidth: 420, borderRadius: 20, borderWidth: 1, padding: 18, gap: 12 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 12, padding: 10 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  note: { minHeight: 64, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, textAlignVertical: 'top' },
  btn: { flex: 1, height: 46, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
