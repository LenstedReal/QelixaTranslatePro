import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Emblem, emblemComposition, HeroBackdrop, Signature, Wordmark } from '../components/Brand';
import { PageHeader, useNavSpace } from '../components/chrome';
import { Icon } from '../components/Icon';
import { useUI } from '../components/overlays';
import { SCard, SRadio, SRow, SSeg, SStepBtn, SSwatches, SwitchRow, useCardGap } from '../components/settings/kit';
import { Badge, Input, Row, Section, SecondaryButton, T } from '../components/ui';
import { useSpeaker } from '../hooks/useVoice';
import { checkHealth, type HealthResult } from '../lib/api';
import { languageName, MODEL_ID } from '../lib/languages';
import type { AccentKey, FontScale, ThemeMode } from '../lib/storage';
import { openAppSettings } from '../lib/stt';
import type { SpeechRate, VoiceGender } from '../lib/voice';
import { normalizeApiUrl } from '../lib/validation';
import { useRouter } from '../navigation/router';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';

/** App version shown in Ayarlar › Hakkında (same value as app.json "version"). */
export const APP_VERSION = '1.0.0';
const SCALES: readonly FontScale[] = [90, 100, 115, 130];
/** Swatch order of reference 06: graphite · silver · red · blue. */
const SWATCHES: readonly AccentKey[] = ['graphite', 'silver', 'red', 'blue'];

export function SettingsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const app = useApp();
  const ui = useUI();
  const nav = useNavSpace();
  const gap = useCardGap();
  const { navigate, reset } = useRouter();
  const { settings, updateSettings } = app;
  const heroH = insets.top + t.px(343);
  const emb = emblemComposition('overlap');
  const emblemW = t.px(104) * emb.widthInRadii;

  const stepFont = (d: -1 | 1) => {
    const i = SCALES.indexOf(settings.fontScale);
    const next = SCALES[Math.max(0, Math.min(SCALES.length - 1, i + d))] ?? 100;
    updateSettings({ fontScale: next });
  };

  const pickDefaults = async () => {
    const s = await ui.pickLanguage({ title: 'Kaynak Dil', selected: settings.defaultSource, includeAuto: true });
    if (!s) return;
    const tg = await ui.pickLanguage({ title: 'Hedef Dil', selected: settings.defaultTarget });
    if (!tg) return;
    updateSettings({ defaultSource: s, defaultTarget: tg });
    app.setDraft({ sourceLang: s, targetLang: tg });
    ui.toast('Diller kaydedildi.');
  };

  const wipe = async () => {
    const ok = await ui.confirm({
      title: 'Tüm verileriniz silinsin mi?',
      message: 'Geçmiş, kaydedilenler, sözlük, ayarlar ve kayıtlı okuma sesleri bu telefondan silinir. Bu işlem geri alınamaz.',
      confirmText: 'Tümünü Sil',
      cancelText: 'İptal',
      destructive: true,
    });
    if (!ok) return;
    await app.wipeAll();
    ui.toast('Tüm verileriniz silindi.');
  };

  const clearHistory = async () => {
    const ok = await ui.confirm({
      title: 'Geçmiş temizlensin mi?',
      message: 'Kaydedilenler dışındaki tüm çeviriler silinir.',
      confirmText: 'Temizle',
      cancelText: 'İptal',
      destructive: true,
    });
    if (!ok) return;
    app.clearHistory(true);
    ui.toast('Geçmiş temizlendi.');
  };

  const scaleIndex = SCALES.indexOf(settings.fontScale);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: nav.total }}>
        {/* Brand header of reference 06 (always on the dark artwork backdrop). */}
        <View style={{ height: heroH, backgroundColor: t.dark ? 'transparent' : '#05070A', overflow: 'hidden' }}>
          <HeroBackdrop width={width} height={heroH} mapTop={insets.top + t.px(40)} />
          {/* Globe of reference 06: centre (479,147) px, radius 104 px; seal overlapping the rim. */}
          <Emblem
            composition="overlap"
            width={emblemW}
            style={{ position: 'absolute', left: t.px(479) - (emblemW * emb.globe.cx) / 100, top: insets.top + t.px(147) - (emblemW / emb.aspect) * (emb.globe.cy / 100) }}
          />
          <View style={{ position: 'absolute', top: insets.top + t.px(222), left: 0, right: 0, alignItems: 'center' }}>
            <Wordmark width={t.px(250)} />
            <View style={{ marginTop: t.px(10) }}>
              <Signature width={t.px(142)} lineWidth={t.px(71)} />
            </View>
          </View>
          <View style={{ position: 'absolute', top: insets.top + t.px(26), left: t.px(38), right: t.px(37), flexDirection: 'row', alignItems: 'center', gap: t.px(30) }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Geri" onPress={() => reset('home')} hitSlop={14} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
              <Icon name="arrowLeft" size={t.px(44)} color="#F1F3F6" strokeWidth={1.8} />
            </Pressable>
            <T v="title" color="#F1F3F6" accessibilityRole="header" numberOfLines={1}>
              Ayarlar
            </T>
          </View>
        </View>

        <View style={{ gap }}>
          <SCard icon="languages" title="Çeviri">
            <SRow icon="globe" label="Varsayılan Diller" value={`${languageName(settings.defaultSource)} → ${languageName(settings.defaultTarget)}`} chevron onPress={() => void pickDefaults()} />
            <SwitchRow icon="zap" label="Otomatik Çevir" hint="Sesle yazınca ve fotoğraf çekince." value={settings.autoTranslateInput} onChange={(v) => updateSettings({ autoTranslateInput: v })} />
            <SwitchRow icon="files" label="Çeviriyi Otomatik Kopyala" value={settings.autoCopy} onChange={(v) => updateSettings({ autoCopy: v })} />
            <SwitchRow icon="bookOpen" label="Sözlüğü Uygula" value={settings.useGlossary} onChange={(v) => updateSettings({ useGlossary: v })} />
            <SRow icon="cloudDownload" label="Çevrimdışı Paketler" chevron onPress={() => navigate('offline')} />
          </SCard>

          <SCard icon="volume" title="Ses">
            <VoiceRows />
          </SCard>

          <SCard icon="palette" title="Görünüm">
            <SRow
              icon="moon"
              label="Tema"
              right={
                <SSeg<ThemeMode>
                  label="Tema"
                  value={settings.theme}
                  onChange={(theme) => updateSettings({ theme })}
                  options={[
                    { key: 'dark', icon: 'moon', label: 'Koyu' },
                    { key: 'light', icon: 'sun', label: 'Açık' },
                    { key: 'system', icon: 'smartphone', label: 'Telefonla aynı' },
                  ]}
                />
              }
            />
            <SRow icon="layers" label="Vurgu Rengi" right={<SSwatches keys={SWATCHES} value={settings.accent} onChange={(accent) => updateSettings({ accent })} />} />
            <SRow
              icon="fontSize"
              label="Yazı Boyutu"
              right={
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <SStepBtn text="A−" label="Yazıyı küçült" onPress={() => stepFont(-1)} disabled={scaleIndex <= 0} />
                  <T v="small" accessibilityLiveRegion="polite" accessibilityLabel={`Yazı boyutu yüzde ${settings.fontScale}`} style={{ width: t.px(118), textAlign: 'center', fontSize: t.fs(12) }}>
                    %{settings.fontScale}
                  </T>
                  <SStepBtn text="A+" label="Yazıyı büyüt" onPress={() => stepFont(1)} disabled={scaleIndex >= SCALES.length - 1} />
                </View>
              }
            />
          </SCard>

          <SCard icon="shieldCheck" title="Veriler ve Gizlilik">
            <SwitchRow icon="history" label="Geçmişi Kaydet" value={settings.saveHistory} onChange={(v) => updateSettings({ saveHistory: v })} />
            <SRow icon="eraser" label="Geçmişi Temizle" chevron onPress={() => void clearHistory()} />
            <SRow icon="mic" label="Mikrofon ve Kamera İzinleri" external onPress={openAppSettings} a11yLabel="Mikrofon ve kamera izinlerini telefon ayarlarında aç" />
            <SRow icon="lock" label="Gizlilik Politikası" chevron onPress={() => navigate('privacy')} />
            <SRow icon="fileText" label="Kullanım Şartları" chevron onPress={() => navigate('terms')} />
            <SRow icon="trash" label="Tüm Verilerimi Sil" danger chevron onPress={() => void wipe()} />
          </SCard>

          <SCard icon="info" title="Hakkında">
            <SRow
              icon="sparkles"
              label="Qelixa Translate Pro"
              value={APP_VERSION}
              a11yLabel={`Hakkında, sürüm ${APP_VERSION}`}
              chevron
              onPress={() => navigate('about')}
            />
          </SCard>
        </View>
      </ScrollView>
    </View>
  );
}

/** Voice rows (Ayarlar › Ses): voice source, tone, speed, a test phrase and conversation read-aloud. */
function VoiceRows() {
  const app = useApp();
  const speaker = useSpeaker();
  const { settings, updateSettings } = app;
  const cloudReady = !!app.apiUrl && app.server?.features?.speak !== false;
  const natural = settings.ttsEngine === 'cloud';
  const playing = speaker.isActive('settings-test');
  return (
    <>
      <SRow
        icon="sparkles"
        label="Doğal ses"
        hint={cloudReady ? undefined : 'Şu an kullanılamıyor.'}
        onPress={() => updateSettings({ ttsEngine: 'cloud' })}
        a11y={{ role: 'radio', state: { selected: natural } }}
        right={<SRadio selected={natural} />}
      />
      <SRow
        icon="smartphone"
        label="Telefonun sesi"
        onPress={() => updateSettings({ ttsEngine: 'device' })}
        a11y={{ role: 'radio', state: { selected: !natural } }}
        right={<SRadio selected={!natural} />}
      />
      {natural ? (
        <SRow
          icon="user"
          label="Ses Tonu"
          right={
            <SSeg<VoiceGender>
              label="Ses Tonu"
              value={settings.voiceGender}
              onChange={(voiceGender) => updateSettings({ voiceGender })}
              options={[
                { key: 'female', label: 'Kadın sesi', text: 'Kadın' },
                { key: 'male', label: 'Erkek sesi', text: 'Erkek' },
              ]}
            />
          }
        />
      ) : null}
      <SRow
        icon="gauge"
        label="Okuma Hızı"
        right={
          <SSeg<SpeechRate>
            label="Okuma Hızı"
            value={settings.speechRate}
            onChange={(speechRate) => updateSettings({ speechRate })}
            options={[
              { key: 'slow', label: 'Yavaş', text: 'Yavaş' },
              { key: 'normal', label: 'Normal', text: 'Normal' },
              { key: 'fast', label: 'Hızlı', text: 'Hızlı' },
            ]}
          />
        }
      />
      <SRow
        icon={playing ? 'square' : 'play'}
        label={playing ? 'Durdur' : 'Sesi Dinle'}
        onPress={() => speaker.speak('settings-test', 'Merhaba. Çevirileriniz bu sesle okunacak.', 'tr')}
      />
      <SwitchRow icon="messages" label="Sohbette Sesli Oku" value={settings.conversationAutoSpeak} onChange={(v) => updateSettings({ conversationAutoSpeak: v })} />
    </>
  );
}

/** Kept for existing imports: the same voice options as a full page. Settings itself shows them inline. */
export function VoiceSettingsPage({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const gap = useCardGap();
  return (
    <View style={{ flex: 1, backgroundColor: t.c.bg }}>
      <PageHeader title="Ses" onBack={onClose} />
      <ScrollView contentContainerStyle={{ gap, paddingTop: t.sp(4), paddingBottom: insets.bottom + t.sp(24) }}>
        <SCard icon="volume" title="Ses">
          <VoiceRows />
        </SCard>
      </ScrollView>
    </View>
  );
}

/**
 * "Geliştirici Seçenekleri" (route `engine`): points the app at a test backend. Not linked from
 * any screen; opened only by tapping the version row in Hakkında seven times.
 */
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
      ui.toast('Geçerli bir https:// adresi girin.');
      return;
    }
    app.updateSettings({ apiUrl: normalized ?? '' });
    setHealth(null);
    ui.toast(normalized ? 'Sunucu adresi kaydedildi.' : 'Derlemedeki varsayılan adres kullanılacak.');
  };

  const test = async () => {
    setChecking(true);
    setHealth(await checkHealth(normalized ?? app.apiUrl ?? ''));
    setChecking(false);
    void app.refreshServer();
  };

  const on = (v: boolean | undefined) => <Badge text={v ? 'Açık' : 'Kapalı'} tone={v ? 'blue' : 'neutral'} />;

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Geliştirici Seçenekleri" />
      <ScrollView contentContainerStyle={{ padding: t.sp(14), paddingTop: t.sp(4), gap: t.sp(12), paddingBottom: insets.bottom + t.sp(24) }} keyboardShouldPersistTaps="handled">
        <Section icon="activity" title="Sunucu Durumu">
          {app.server?.ok ? (
            <>
              <Row icon="checkCircle" label="Bağlantı" hint={`Çalışıyor${app.server.version ? ` · sürüm ${app.server.version}` : ''}`} right={<Badge text="Hazır" tone="success" />} />
              <Row icon="volume" label="Doğal ses" right={on(app.server.features?.speak)} />
              <Row icon="link" label="Web sayfası çevirisi" right={on(app.server.features?.extract)} />
              <Row icon="flag" label="Çeviri bildirimleri" right={on(app.server.features?.report)} />
              <Row icon="sparkles" label="Model" hint={MODEL_ID} />
            </>
          ) : (
            <Row icon="alert" label={app.apiUrl ? 'Sunucuya ulaşılamadı' : 'Sunucu adresi yok'} hint={app.server?.message ?? 'Adresi girip bağlantıyı test edin.'} />
          )}
        </Section>
        <Section icon="link" title="Sunucu Adresi">
          <T v="small" color={t.c.muted} style={{ paddingHorizontal: t.sp(6) }}>
            Boş bırakırsanız derlemedeki adres kullanılır{app.apiUrlSource === 'build' ? ' (şu an etkin).' : '.'}
          </T>
          <Input
            value={url}
            onChangeText={(v) => {
              setUrl(v);
              setHealth(null);
            }}
            placeholder="https://…workers.dev"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            accessibilityLabel="Sunucu adresi"
            style={[styles.input, { borderColor: t.c.borderStrong, backgroundColor: t.c.panel }]}
          />
          <View style={{ flexDirection: 'row', gap: t.sp(10) }}>
            <SecondaryButton text="Kaydet" icon="check" onPress={save} style={{ flex: 1 }} />
            <SecondaryButton text={checking ? 'Deneniyor…' : 'Bağlantıyı Test Et'} icon="activity" onPress={() => void test()} disabled={checking || !(normalized ?? app.apiUrl)} style={{ flex: 1.4 }} />
          </View>
          {health ? (
            <View accessibilityLiveRegion="polite" style={[styles.status, { borderColor: health.ok ? 'rgba(76,195,138,0.5)' : 'rgba(215,38,56,0.5)' }]}>
              <Icon name={health.ok ? 'checkCircle' : 'alert'} size={t.sp(16)} color={health.ok ? t.c.success : t.c.danger} />
              <T v="small" style={{ flex: 1 }}>
                {health.message}
                {health.latencyMs ? ` (${health.latencyMs} ms)` : ''}
              </T>
            </View>
          ) : null}
        </Section>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 44, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 10 },
});
