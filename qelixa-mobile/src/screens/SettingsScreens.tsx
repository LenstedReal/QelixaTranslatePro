import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Emblem, HeroBackdrop, Signature, Wordmark } from '../components/Brand';
import { NAV_HEIGHT, PageHeader } from '../components/chrome';
import { Icon } from '../components/Icon';
import { useUI } from '../components/overlays';
import { Badge, Chip, Row, Section, Segmented, SecondaryButton, T, Toggle } from '../components/ui';
import { useSpeaker } from '../hooks/useVoice';
import { checkHealth, type HealthResult } from '../lib/api';
import { languageName, MODEL_ID } from '../lib/languages';
import type { AccentKey, FontScale, ThemeMode } from '../lib/storage';
import { openAppSettings } from '../lib/stt';
import type { SpeechRate, TtsEngine, VoiceGender } from '../lib/voice';
import type { IconName } from '../components/Icon';
import { normalizeApiUrl } from '../lib/validation';
import { useRouter } from '../navigation/router';
import { useApp } from '../state/AppState';
import { ACCENTS, useTheme } from '../theme/theme';

export const APP_VERSION = '1.0.0';
const SCALES: readonly FontScale[] = [90, 100, 115, 130];

export function SettingsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const app = useApp();
  const ui = useUI();
  const { navigate, reset } = useRouter();
  const { settings, updateSettings } = app;
  const W = Math.min(width, 560);
  const heroH = Math.round(W * 0.47);

  const stepFont = (d: -1 | 1) => {
    const i = SCALES.indexOf(settings.fontScale);
    const next = SCALES[Math.max(0, Math.min(SCALES.length - 1, i + d))] ?? 100;
    updateSettings({ fontScale: next });
  };

  const pickDefaults = async () => {
    const s = await ui.pickLanguage({ title: 'Varsayılan kaynak dil', selected: settings.defaultSource, includeAuto: true });
    if (!s) return;
    const tg = await ui.pickLanguage({ title: 'Varsayılan hedef dil', selected: settings.defaultTarget });
    if (!tg) return;
    updateSettings({ defaultSource: s, defaultTarget: tg });
    app.setDraft({ sourceLang: s, targetLang: tg });
    ui.toast('Varsayılan diller kaydedildi');
  };

  const speaker = useSpeaker();
  const voiceHint = !app.apiUrl
    ? 'Sunucu ayarlanmadı; telefonun sesi kullanılır'
    : app.server?.features?.speak
      ? 'Microsoft Edge neural sesleri (ücretsiz)'
      : app.server
        ? 'Sunucuda kapalı; telefonun sesi kullanılır'
        : 'Sunucu kontrol ediliyor…';

  const wipe = async () => {
    const ok = await ui.confirm({
      title: 'Tüm verileriniz silinsin mi?',
      message: 'Bu telefondaki çeviri geçmişi, kaydedilenler, sözlük, ayarlar ve sesli okuma önbelleği kalıcı olarak silinir. Hesap olmadığı için sunucuda silinecek kişisel veri yoktur.',
      confirmText: 'Hepsini sil',
      destructive: true,
    });
    if (!ok) return;
    await app.wipeAll();
    ui.toast('Tüm veriler silindi');
  };

  const clearHistory = async () => {
    const ok = await ui.confirm({
      title: 'Çeviri geçmişi temizlensin mi?',
      message: 'Bu cihazdaki tüm çeviri geçmişi ve kaydedilenler kalıcı olarak silinecek.',
      confirmText: 'Tümünü sil',
      destructive: true,
    });
    if (ok) {
      app.clearHistory(false);
      ui.toast('Geçmiş temizlendi');
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: NAV_HEIGHT + Math.max(insets.bottom, 10) + 24 }}>
        <View style={{ height: insets.top + heroH, backgroundColor: t.dark ? 'transparent' : '#05070A', overflow: 'hidden' }}>
          <HeroBackdrop width={width} height={insets.top + heroH} mapTop={insets.top + 18} />
          <View style={{ position: 'absolute', top: insets.top + 4, left: 0, right: 0, alignItems: 'center' }}>
            <Emblem width={W * 0.34} />
            <Wordmark width={W * 0.36} />
            <View style={{ marginTop: 4 }}>
              <Signature width={W * 0.2} lineWidth={W * 0.16} />
            </View>
          </View>
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0 }}>
            <PageHeader title="Ayarlar" onBack={() => reset('home')} />
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, gap: 14, marginTop: 6 }}>
          <Section icon="palette" title="Görünüm">
            <Row
              icon="moon"
              label="Tema"
              right={
                <Segmented<ThemeMode>
                  value={settings.theme}
                  onChange={(theme) => updateSettings({ theme })}
                  options={[
                    { key: 'dark', icon: 'moon', label: 'Koyu tema' },
                    { key: 'light', icon: 'sun', label: 'Açık tema' },
                    { key: 'system', icon: 'smartphone', label: 'Sistem teması' },
                  ]}
                />
              }
            />
            <Row
              icon="layers"
              label="Renk Teması"
              right={
                <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="radiogroup">
                  {(Object.keys(ACCENTS) as AccentKey[]).map((k) => {
                    const active = settings.accent === k;
                    return (
                      <Pressable
                        key={k}
                        accessibilityRole="radio"
                        accessibilityLabel={`Vurgu rengi: ${ACCENTS[k].label}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => updateSettings({ accent: k })}
                        hitSlop={6}
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 8,
                          backgroundColor: ACCENTS[k].color,
                          borderWidth: active ? 2 : 1,
                          borderColor: active ? (t.dark ? '#FFFFFF' : '#10141A') : t.c.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {active ? <Icon name="check" size={16} color={k === 'silver' ? '#10141A' : '#FFFFFF'} strokeWidth={2.4} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              }
            />
            <Row
              icon="fontSize"
              label="Yazı Boyutu"
              right={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <StepBtn text="A−" label="Yazıyı küçült" onPress={() => stepFont(-1)} disabled={settings.fontScale === SCALES[0]} />
                  <T v="small" color={t.c.silver} style={{ minWidth: 42, textAlign: 'center' }}>
                    %{settings.fontScale}
                  </T>
                  <StepBtn text="A+" label="Yazıyı büyüt" onPress={() => stepFont(1)} disabled={settings.fontScale === SCALES[SCALES.length - 1]} />
                </View>
              }
            />
          </Section>

          <Section icon="globe" title="Çeviri Ayarları">
            <Row icon="languages" label="Varsayılan Diller" hint={`${languageName(settings.defaultSource)} → ${languageName(settings.defaultTarget)}`} chevron onPress={pickDefaults} />
            <Row
              icon="zap"
              label="Çeviri Motoru"
              hint={app.apiUrl ? 'Meta M2M100 1.2B · Cloudflare Workers AI' : 'Sunucu adresi ayarlanmadı'}
              right={app.apiUrl ? null : <Badge text="Ayarla" tone="accent" />}
              chevron
              onPress={() => navigate('engine')}
            />
            <Row icon="cloudDownload" label="Çevrimdışı Paketler" chevron onPress={() => navigate('offline')} />
          </Section>

          <Section icon="volume" title="Ses ve Konuşma">
            <ChoiceRow<VoiceGender>
              icon="user"
              label="Okuma sesi"
              value={settings.voiceGender}
              onChange={(voiceGender) => updateSettings({ voiceGender })}
              options={[
                { key: 'female', label: 'Kadın' },
                { key: 'male', label: 'Erkek' },
              ]}
            />
            <ChoiceRow<SpeechRate>
              icon="gauge"
              label="Okuma hızı"
              value={settings.speechRate}
              onChange={(speechRate) => updateSettings({ speechRate })}
              options={[
                { key: 'slow', label: 'Yavaş' },
                { key: 'normal', label: 'Normal' },
                { key: 'fast', label: 'Hızlı' },
              ]}
            />
            <ChoiceRow<TtsEngine>
              icon="volume"
              label="Ses kaynağı"
              hint={settings.ttsEngine === 'cloud' ? voiceHint : 'Her zaman telefonun kendi sesi'}
              value={settings.ttsEngine}
              onChange={(ttsEngine) => updateSettings({ ttsEngine })}
              options={[
                { key: 'cloud', label: 'Microsoft' },
                { key: 'device', label: 'Telefon' },
              ]}
            />
            <Row
              icon="play"
              label={speaker.isActive('settings-test') ? 'Durdur' : 'Sesi dene'}
              hint="Seçili sesle örnek bir cümle okur"
              chevron
              onPress={() => speaker.speak('settings-test', 'Merhaba! Qelixa çevirilerinizi bu sesle okuyacak.', 'tr')}
            />
            <Row icon="zap" label="Sesle veya fotoğrafla girince çevir" hint="Konuşma ya da fotoğraf metne dönünce hemen çevirir" right={<Toggle label="Otomatik çevir" value={settings.autoTranslateInput} onChange={(v) => updateSettings({ autoTranslateInput: v })} />} />
            <Row icon="messages" label="Sohbette çeviriyi sesli oku" right={<Toggle label="Sohbette otomatik oku" value={settings.conversationAutoSpeak} onChange={(v) => updateSettings({ conversationAutoSpeak: v })} />} />
            <Row icon="mic" label="Mikrofon ve kamera izinleri" hint="Telefon ayarlarından açıp kapatabilirsiniz" external onPress={openAppSettings} />
          </Section>

          <Section icon="bell" title="Uygulama">
            <Row icon="bell" label="Bildirimler" hint="Uygulama henüz bildirim göndermiyor" right={<Badge text="Yakında" />} disabled />
            <Row icon="refreshCcw" label="Otomatik Kopyalama" hint="Çeviri bitince panoya kopyalar" right={<Toggle label="Otomatik kopyalama" value={settings.autoCopy} onChange={(v) => updateSettings({ autoCopy: v })} />} />
            <Row icon="files" label="Çeviri Geçmişini Kaydet" right={<Toggle label="Çeviri geçmişini kaydet" value={settings.saveHistory} onChange={(v) => updateSettings({ saveHistory: v })} />} />
            <Row icon="bookOpen" label="Sözlük Terimlerini Koru" right={<Toggle label="Sözlük terimlerini koru" value={settings.useGlossary} onChange={(v) => updateSettings({ useGlossary: v })} />} />
            <Row icon="cloud" label="Veri Senkronizasyonu" hint="Hesap sistemi yok; veriler yalnızca bu cihazda" right={<Badge text="Yakında" />} disabled />
          </Section>

          <Section icon="shieldCheck" title="Gizlilik ve Güvenlik">
            <Row icon="shieldCheck" label="Gizlilik Politikası" chevron onPress={() => navigate('privacy')} />
            <Row icon="fileText" label="Kullanım Şartları" chevron onPress={() => navigate('terms')} />
            <Row icon="trash" label="Çeviri Geçmişini Temizle" chevron danger onPress={clearHistory} />
            <Row icon="trash" label="Tüm verilerimi sil" hint="Geçmiş, kaydedilenler, sözlük, ayarlar ve ses önbelleği" chevron danger onPress={wipe} />
          </Section>

          <Section icon="info" title="Hakkında">
            <Row
              icon="info"
              label="Qelixa Translate Pro"
              right={
                <T v="small" color={t.c.accent} style={{ fontWeight: '600' }}>
                  v{APP_VERSION} (2027)
                </T>
              }
              chevron
              onPress={() => navigate('about')}
            />
          </Section>
        </View>
      </ScrollView>
    </View>
  );
}

function ChoiceRow<K extends string>({
  icon,
  label,
  hint,
  value,
  options,
  onChange,
}: {
  icon: IconName;
  label: string;
  hint?: string;
  value: K;
  options: ReadonlyArray<{ key: K; label: string }>;
  onChange: (k: K) => void;
}) {
  const t = useTheme();
  return (
    <View style={[styles.choice, { borderColor: t.dark ? 'rgba(191,197,206,0.08)' : t.c.border, backgroundColor: t.dark ? 'rgba(255,255,255,0.015)' : t.c.panelHi }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name={icon} size={20} color={t.c.silver} />
        <View style={{ flex: 1 }}>
          <T v="label">{label}</T>
          {hint ? (
            <T v="caption" color={t.c.muted} style={{ fontWeight: '400' }}>
              {hint}
            </T>
          ) : null}
        </View>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 32 }}>
        {options.map((o) => (
          <Chip key={o.key} label={o.label} active={o.key === value} onPress={() => onChange(o.key)} />
        ))}
      </View>
    </View>
  );
}

function StepBtn({ text, label, onPress, disabled }: { text: string; label: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => ({
        minWidth: 42,
        height: 32,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: t.c.borderStrong,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
      })}
    >
      <T v="label">{text}</T>
    </Pressable>
  );
}

export function EngineScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const app = useApp();
  const ui = useUI();
  const [url, setUrl] = useState(app.settings.apiUrl);
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<HealthResult | null>(null);
  const normalized = normalizeApiUrl(url);

  const save = () => {
    if (url.trim() && !normalized) {
      ui.toast('Geçerli bir https:// adresi girin');
      return;
    }
    app.updateSettings({ apiUrl: normalized ?? '' });
    setHealth(null);
    ui.toast(normalized ? 'Sunucu adresi kaydedildi' : 'Uygulamadaki varsayılan adres kullanılacak');
  };

  const test = async () => {
    setChecking(true);
    setHealth(await checkHealth(normalized ?? app.apiUrl));
    setChecking(false);
    void app.refreshServer();
  };

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Çeviri Motoru" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 14, paddingBottom: insets.bottom + 28 }} keyboardShouldPersistTaps="handled">
        <Section icon="zap" title="Çeviri modeli">
          <Row icon="sparkles" label="Meta M2M100 1.2B" hint={MODEL_ID} />
          <Row icon="server" label="Cloudflare Workers AI" hint="Tüm çeviriler bu modelden geçer." />
        </Section>
        <Section icon="activity" title="Sunucu durumu">
          {app.server?.ok ? (
            <>
              <Row icon="checkCircle" label="Bağlantı" hint={`Çalışıyor${app.server.version ? ` · sürüm ${app.server.version}` : ''}`} right={<Badge text="Hazır" tone="success" />} />
              <Row
                icon="volume"
                label="Sesli okuma"
                hint={app.server.features?.speak ? `Microsoft ${(app.server.voice ?? []).includes('edge') ? 'Edge sesleri (Render)' : 'Azure'}` : 'Kapalı; telefonun sesi kullanılır'}
                right={<Badge text={app.server.features?.speak ? 'Açık' : 'Kapalı'} tone={app.server.features?.speak ? 'blue' : 'neutral'} />}
              />
              <Row icon="link" label="Web sayfası çevirisi" right={<Badge text={app.server.features?.extract ? 'Açık' : 'Kapalı'} tone={app.server.features?.extract ? 'blue' : 'neutral'} />} />
              <Row icon="flag" label="Çeviri bildirimleri" hint="MongoDB · 90 gün sonra otomatik silinir" right={<Badge text={app.server.features?.report ? 'Açık' : 'Kapalı'} tone={app.server.features?.report ? 'blue' : 'neutral'} />} />
            </>
          ) : (
            <Row icon="alert" label={app.apiUrl ? 'Sunucuya ulaşılamadı' : 'Sunucu adresi yok'} hint={app.server?.message ?? 'Aşağıdan adresi girip bağlantıyı test edin.'} />
          )}
        </Section>
        <Section icon="link" title="Sunucu (Worker) adresi">
          <T v="small" color={t.c.muted} style={{ paddingHorizontal: 6 }}>
            Uygulama çeviri için yalnızca bu adrese bağlanır. Boş bırakırsanız derleme sırasında verilen adres kullanılır
            {app.apiUrlSource === 'build' ? ' (şu an etkin).' : '.'}
          </T>
          <TextInput
            value={url}
            onChangeText={(v) => {
              setUrl(v);
              setHealth(null);
            }}
            placeholder="https://qelixa-api.hesabiniz.workers.dev"
            placeholderTextColor={t.c.faint}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            accessibilityLabel="Worker adresi"
            style={[styles.input, { color: t.c.text, borderColor: t.c.borderStrong, backgroundColor: t.c.panel, fontSize: t.fs(15) }]}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <SecondaryButton text="Kaydet" icon="check" onPress={save} style={{ flex: 1 }} />
            <SecondaryButton text={checking ? 'Deneniyor…' : 'Bağlantıyı test et'} icon="activity" onPress={test} disabled={checking || !(normalized ?? app.apiUrl)} style={{ flex: 1.4 }} />
          </View>
          {health ? (
            <View
              accessibilityLiveRegion="polite"
              style={[styles.status, { borderColor: health.ok ? 'rgba(76,195,138,0.5)' : 'rgba(215,38,56,0.5)', backgroundColor: health.ok ? 'rgba(76,195,138,0.08)' : 'rgba(215,38,56,0.08)' }]}
            >
              <Icon name={health.ok ? 'checkCircle' : 'alert'} size={18} color={health.ok ? t.c.success : t.c.danger} />
              <T v="small" style={{ flex: 1 }}>
                {health.message}
                {health.latencyMs ? ` (${health.latencyMs} ms)` : ''}
              </T>
            </View>
          ) : null}
        </Section>
        <Section icon="info" title="Kota">
          <T v="small" color={t.c.muted} style={{ paddingHorizontal: 6, lineHeight: t.fs(19) }}>
            Workers AI kullanımı "Neuron" ile ölçülür; günlük ücretsiz pay sabit bir çeviri sayısı değildir, metin uzunluğuna göre değişir. Kota dolduğunda uygulama bunu açıkça bildirir. Sesli okuma kullanılamazsa uygulama kendiliğinden telefonun sesine geçer.
          </T>
        </Section>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  choice: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 12 },
});
