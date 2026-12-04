import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { reportTranslation, type ReportReason } from '../lib/api';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';
import { Icon } from './Icon';
import { useUI } from './overlays';
import { Input, Spinner, T } from './ui';

export const APP_VERSION_FOR_REPORTS = '1.0.0';

const REASONS: ReadonlyArray<{ key: ReportReason; label: string; hint: string }> = [
  { key: 'wrong', label: 'Hatalı Çeviri', hint: 'Anlam yanlış, eksik veya bozuk.' },
  { key: 'offensive', label: 'Rahatsız Edici veya Uygunsuz', hint: 'Hakaret, nefret söylemi, cinsel veya zararlı içerik.' },
  { key: 'other', label: 'Diğer', hint: 'Başka bir sorun.' },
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
      ui.toast('Teşekkürler, bildiriminiz iletildi.');
      return;
    }
    setError(res.code === 'NOT_CONFIGURED' || res.code === 'NOT_FOUND' ? 'Bildirim şu anda gönderilemiyor. Daha sonra tekrar deneyin.' : res.message);
  };

  return (
    <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: t.c.overlay, padding: t.sp(14) }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Kapat" />
      <View accessibilityViewIsModal style={[styles.card, { borderRadius: t.radius.xl, borderWidth: t.m.hair, borderColor: t.c.borderStrong, backgroundColor: t.dark ? '#0E1217' : t.c.panel }]}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: t.sp(16), gap: t.sp(11) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="flag" size={t.sp(16)} color={t.c.accent} />
          <T v="heading" style={{ flex: 1 }}>
            Çeviriyi Bildir
          </T>
          <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={onClose} hitSlop={12}>
            <Icon name="x" size={t.sp(18)} color={t.c.silver} />
          </Pressable>
        </View>
        <T v="small" color={t.c.muted}>
          Bildiriminiz çevirileri iyileştirmek için incelenir. Metin ve çevirisi, IP adresiniz ve cihaz kimliğiniz olmadan gönderilir; 90 gün sonra silinir.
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
                style={[styles.option, { borderRadius: t.radius.md, borderWidth: t.m.hair, padding: t.sp(9), gap: t.sp(10), borderColor: active ? t.c.accent : t.c.border, backgroundColor: active ? t.c.accentSoft : 'transparent' }]}
              >
                <View style={[styles.radio, { borderColor: active ? t.c.accent : t.c.silver }]}>{active ? <View style={[styles.dot, { backgroundColor: t.c.accent }]} /> : null}</View>
                <View style={{ flex: 1 }}>
                  <T v="label">{r.label}</T>
                  <T v="caption" weight="regular" color={t.c.muted}>
                    {r.hint}
                  </T>
                </View>
              </Pressable>
            );
          })}
        </View>
        <Input
          v="body"
          value={note}
          onChangeText={setNote}
          maxLength={500}
          multiline
          placeholder="Not ekleyin (isteğe bağlı)"
          accessibilityLabel="Bildirim notu"
          style={[styles.note, { borderColor: t.c.border, borderWidth: t.m.hair, borderRadius: t.radius.md, minHeight: t.sp(60), paddingHorizontal: t.sp(11), paddingVertical: t.sp(8) }]}
        />
        {error ? (
          <T v="small" color={t.c.danger} accessibilityRole="alert">
            {error}
          </T>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.btn, { height: t.sp(40), borderRadius: t.radius.md, borderWidth: t.m.hair, borderColor: t.c.borderStrong, opacity: pressed ? 0.7 : 1 }]}>
            <T v="label">İptal</T>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !reason || sending }}
            disabled={!reason || sending}
            onPress={send}
            style={({ pressed }) => [styles.btn, { height: t.sp(40), borderRadius: t.radius.md, borderWidth: t.m.hair, borderColor: t.c.accent, backgroundColor: t.c.accentSoft, opacity: !reason ? 0.45 : pressed ? 0.7 : 1 }]}
          >
            {sending ? <Spinner color={t.c.text} /> : <T v="label" weight="semibold">Gönder</T>}
          </Pressable>
        </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', zIndex: 70 },
  card: { width: '100%', maxWidth: 420, maxHeight: '100%', overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  note: { textAlignVertical: 'top' },
  btn: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
