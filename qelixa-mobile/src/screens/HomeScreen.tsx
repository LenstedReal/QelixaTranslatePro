import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Emblem, HeroBackdrop, Signature, Wordmark } from '../components/Brand';
import { HomeHeader, NAV_HEIGHT } from '../components/chrome';
import { Icon, type IconName } from '../components/Icon';
import { useUI } from '../components/overlays';
import { ReportSheet } from '../components/ReportSheet';
import { GlowButton, PulseDot, T } from '../components/ui';
import { useCapture, useDictation, useSpeaker } from '../hooks/useVoice';
import { translateText, type ApiErrorCode } from '../lib/api';
import { detectLanguage } from '../lib/detectLanguage';
import { applyPlaceholders, restorePlaceholders, type PlaceholderToken } from '../lib/glossary';
import { AUTO, isRtl, languageName } from '../lib/languages';
import { recoverPendingCapture, type OcrSource } from '../lib/ocr';
import { checkText, MAX_CHARS } from '../lib/validation';
import { appendTranscript, pickDictationLang } from '../lib/voice';
import { useRouter, type RouteName } from '../navigation/router';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';

interface ErrorState {
  message: string;
  code?: ApiErrorCode;
  retryable?: boolean;
}

export function HomeScreen() {
  const t = useTheme();
  const app = useApp();
  const ui = useUI();
  const { navigate } = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { draft, setDraft, settings } = app;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const speaker = useSpeaker();
  const dict = useDictation('home');
  const { capture, busy: capturing } = useCapture();
  /** Language picked for dictation while the source is "auto". */
  const [dictLang, setDictLang] = useState<string | null>(null);
  /** Language of the current text when it was dictated in one go (more reliable than guessing). */
  const [spokenLang, setSpokenLang] = useState<string | null>(null);
  const [livePreview, setLivePreview] = useState<string | null>(null);
  const baseTextRef = useRef('');
  const draftRef = useRef(draft);
  draftRef.current = draft;

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  // Requests from other screens (Tools › Camera / Gallery / Dictation).
  useEffect(() => {
    const intent = draft.intent;
    if (!intent) return;
    setDraft({ intent: null });
    if (intent.kind === 'dictate') {
      if (!dict.listening) toggleMic();
    } else void fromImage(intent.kind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.intent]);

  // Android can close the app while the camera is open; pick that photo up again.
  useEffect(() => {
    void recoverPendingCapture().then((r) => {
      if (r?.ok) applyCaptured(r.text);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const W = Math.min(width, 560);
  const favorite = draft.recordId ? (app.history.find((h) => h.id === draft.recordId)?.favorite ?? false) : false;
  const stale = !!draft.result && draft.resultFor !== draft.text.trim();

  const pick = async (which: 'source' | 'target') => {
    const selected = which === 'source' ? draft.sourceLang : draft.targetLang;
    const code = await ui.pickLanguage({
      title: which === 'source' ? 'Kaynak dil' : 'Hedef dil',
      selected,
      includeAuto: which === 'source',
    });
    if (!code || code === selected) return;
    setError(null);
    setDraft(which === 'source' ? { sourceLang: code } : { targetLang: code });
  };

  const swap = () => {
    if (draft.sourceLang === AUTO) {
      setError({ message: 'Otomatik algılama seçiliyken diller değiştirilemez. Önce kaynak dili seçin.' });
      return;
    }
    setError(null);
    setNotice(null);
    const hasResult = !!draft.result && !stale;
    setDraft({
      sourceLang: draft.targetLang,
      targetLang: draft.sourceLang,
      text: hasResult ? draft.result : draft.text,
      result: hasResult ? draft.text : '',
      resultFor: hasResult ? draft.result.trim() : '',
      resultSource: hasResult ? draft.targetLang : '',
      recordId: null,
    });
  };

  const translate = async (override?: { text?: string; spoken?: string | null }) => {
    Keyboard.dismiss();
    speaker.stop();
    const d = draftRef.current;
    const check = checkText(override?.text ?? d.text);
    if (!check.ok) {
      setError({ message: check.message });
      return;
    }
    const target = d.targetLang;
    let source = d.sourceLang;
    let hint: string | undefined;
    let info: string | null = null;
    const spoken = override && 'spoken' in override ? override.spoken : spokenLang;
    if (source === AUTO) {
      if (spoken) {
        source = spoken;
        info = `Konuşma dili: ${languageName(spoken)}`;
      } else {
        const det = detectLanguage(check.text);
        hint = det.language ?? undefined;
        if (app.server?.features?.autoDetect) source = AUTO; // Microsoft detects it on the server
        else if (det.language) {
          source = det.language;
          info = `Algılanan dil: ${languageName(source)}${det.confidence === 'high' ? '' : ' (tahmini)'}`;
        } else {
          setError({ message: det.reason });
          return;
        }
      }
    }
    if (source === target) {
      setError({ message: 'Kaynak ve hedef dil aynı. Farklı bir hedef dil seçin.' });
      return;
    }

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    setError(null);
    setNotice(info);
    try {
      let text = check.text;
      let tokens: PlaceholderToken[] = [];
      const glossaryLang = source === AUTO ? hint : source;
      if (settings.useGlossary && glossaryLang && app.glossary.length > 0) {
        const masked = applyPlaceholders(text, app.glossary, glossaryLang, target);
        text = masked.masked;
        tokens = masked.tokens;
      }
      let res = await translateText({
        baseUrl: app.apiUrl,
        appKey: app.appKey,
        text,
        sourceLang: source,
        sourceHint: hint,
        targetLang: target,
        signal: ctrl.signal,
      });
      // Server without its own detection (older Worker): retry once with the on-device guess.
      if (!res.ok && source === AUTO && res.code === 'UNSUPPORTED_LANGUAGE' && hint && hint !== target) {
        res = await translateText({ baseUrl: app.apiUrl, appKey: app.appKey, text, sourceLang: hint, targetLang: target, signal: ctrl.signal });
      }
      if (ctrl.signal.aborted) return;
      if (!res.ok) {
        if (res.code !== 'CANCELLED') setError({ message: res.message, code: res.code, retryable: res.retryable });
        return;
      }
      const resolved = res.sourceLang && res.sourceLang !== AUTO ? res.sourceLang : (hint ?? source);
      if (source === AUTO) {
        info = resolved === target ? 'Metin zaten hedef dilde görünüyor.' : `Algılanan dil: ${languageName(resolved)}`;
        setNotice(info);
      }
      const restored = restorePlaceholders(res.text, tokens);
      let recordId: string | null = null;
      if (!restored.integrityOk) {
        setNotice(`Sözlük terimleri korunamadı (${restored.missing.join(', ')}). Sonucu kontrol edin; geçmişe kaydedilmedi.`);
      } else if (settings.saveHistory) {
        recordId = app.addHistory({
          source: check.text,
          translated: restored.text,
          sourceLang: resolved,
          targetLang: target,
          favorite: false,
        }).id;
      }
      setDraft({ result: restored.text, resultFor: check.text, resultSource: resolved, recordId });
      if (settings.autoCopy) {
        await Clipboard.setStringAsync(restored.text);
        ui.toast('Çeviri panoya kopyalandı');
      }
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
      setBusy(false);
    }
  };

  /* ---------- microphone ---------- */
  const dictationLang = () =>
    draft.sourceLang !== AUTO
      ? draft.sourceLang
      : (dictLang ??
        pickDictationLang({
          source: draft.sourceLang,
          target: draft.targetLang,
          lastDetected: draft.resultSource || undefined,
          defaultSource: settings.defaultSource,
        }));

  const startDictation = async (lang: string) => {
    baseTextRef.current = draftRef.current.text;
    setError(null);
    setNotice(null);
    const ok = await dict.start(lang, {
      onPartial: (t) => setLivePreview(appendTranscript(baseTextRef.current, t)),
      onFinal: (t) => {
        setLivePreview(null);
        const whole = !baseTextRef.current.trim();
        const text = appendTranscript(baseTextRef.current, t).slice(0, MAX_CHARS);
        setDraft({ text });
        setSpokenLang(whole ? lang : null);
        if (settings.autoTranslateInput) void translate({ text, spoken: whole ? lang : null });
      },
      onError: (m) => {
        setLivePreview(null);
        setError({ message: m });
      },
    });
    if (!ok) setLivePreview(null);
  };

  const toggleMic = () => {
    if (dict.listening) {
      dict.stop();
      return;
    }
    Keyboard.dismiss();
    abortRef.current?.abort();
    void startDictation(dictationLang());
  };

  const changeDictationLang = async () => {
    const current = dict.snap.lang ?? dictationLang();
    dict.abort();
    setLivePreview(null);
    const code = await ui.pickLanguage({ title: 'Hangi dilde konuşacaksınız?', selected: current });
    if (!code) return;
    setDictLang(code);
    void startDictation(code);
  };

  /* ---------- camera / gallery ---------- */
  const applyCaptured = (text: string) => {
    const base = draftRef.current.text.trim();
    const joined = base ? `${base}\n\n${text}` : text;
    const next = joined.slice(0, MAX_CHARS);
    setDraft({ text: next, result: '', resultFor: '', resultSource: '', recordId: null });
    setSpokenLang(null);
    setError(null);
    setNotice(null);
    ui.toast(joined.length > MAX_CHARS ? `Metin ${MAX_CHARS} karaktere kısaltıldı` : 'Görseldeki yazı eklendi');
    if (settings.autoTranslateInput) void translate({ text: next, spoken: null });
  };

  const fromImage = async (source: OcrSource) => {
    if (dict.listening) dict.abort();
    const text = await capture(source);
    if (text) applyCaptured(text);
  };

  const cancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
  };

  const paste = async () => {
    const text = await Clipboard.getStringAsync().catch(() => '');
    if (!text) {
      ui.toast('Panoda metin yok');
      return;
    }
    setDraft({ text: text.slice(0, MAX_CHARS) });
    setSpokenLang(null);
    setError(null);
  };

  const clear = () => {
    if (dict.listening) dict.abort();
    speaker.stop();
    setDraft({ text: '', result: '', resultFor: '', resultSource: '', recordId: null });
    setSpokenLang(null);
    setLivePreview(null);
    setError(null);
    setNotice(null);
  };

  const copyResult = async () => {
    if (!draft.result) return;
    await Clipboard.setStringAsync(draft.result);
    ui.toast('Çeviri kopyalandı');
  };

  const speak = () => {
    if (!draft.result) return;
    speaker.speak('home-result', draft.result, draft.targetLang);
  };

  const toggleFavorite = () => {
    if (!draft.result) return;
    if (draft.recordId) {
      const fav = app.toggleFavorite(draft.recordId);
      ui.toast(fav ? 'Kaydedilenlere eklendi' : 'Kaydedilenlerden çıkarıldı');
      return;
    }
    const rec = app.addHistory({
      source: draft.resultFor || draft.text.trim(),
      translated: draft.result,
      sourceLang: draft.resultSource || (draft.sourceLang === AUTO ? 'en' : draft.sourceLang),
      targetLang: draft.targetLang,
      favorite: true,
    });
    setDraft({ recordId: rec.id });
    ui.toast('Kaydedilenlere eklendi');
  };

  const report = () => {
    if (!draft.result) return;
    ui.present(
      <ReportSheet
        target={{ source: draft.resultFor || draft.text, translated: draft.result, sourceLang: draft.resultSource || draft.sourceLang, targetLang: draft.targetLang }}
        onClose={() => ui.present(null)}
      />,
    );
  };

  const fullscreen = () => {
    if (!draft.result) return;
    ui.present(<FullscreenResult text={draft.result} lang={draft.targetLang} onClose={() => ui.present(null)} />);
  };

  const heroH = insets.top + 8 + Math.round(W * 0.5);
  const listening = dict.listening;
  const shownText = listening && livePreview !== null ? livePreview : draft.text;
  const inputCount = shownText.length;
  const speakingResult = speaker.isActive('home-result');
  const loadingVoice = speaker.isLoading('home-result');

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: NAV_HEIGHT + Math.max(insets.bottom, 10) + 18 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* brand hero */}
        <View style={{ height: heroH, backgroundColor: t.dark ? 'transparent' : '#05070A', borderBottomLeftRadius: t.dark ? 0 : 28, borderBottomRightRadius: t.dark ? 0 : 28, overflow: 'hidden' }}>
          <HeroBackdrop width={width} height={heroH} mapTop={insets.top + 27} />
          <View style={{ position: 'absolute', top: insets.top + 6, left: 0, right: 0, alignItems: 'center' }}>
            <Emblem width={W * 0.36} />
            <Wordmark width={W * 0.355} style={{ marginTop: 2 }} />
            <View style={{ marginTop: 4 }}>
              <Signature width={W * 0.205} lineWidth={W * 0.17} />
            </View>
          </View>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0 }}>
            <HomeHeader />
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, gap: 14, flexGrow: 1, marginTop: t.dark ? 4 : 16 }}>
          {!settings.aiNoticeSeen ? (
            <View accessibilityRole="summary" style={[styles.alert, { borderColor: 'rgba(40,117,184,0.45)', backgroundColor: 'rgba(40,117,184,0.10)' }]}>
              <Icon name="sparkles" size={18} color={t.c.blueText} />
              <View style={{ flex: 1, gap: 8 }}>
                <T v="small">
                  Çeviriler yapay zekâ ile yapılır ve hata içerebilir. Tıbbi, hukuki veya resmî metinleri kullanmadan önce bir uzmana doğrulatın.
                </T>
                <Pressable accessibilityRole="button" onPress={() => app.updateSettings({ aiNoticeSeen: true })} hitSlop={6}>
                  <T v="small" color={t.c.blueText} style={{ fontWeight: '700' }}>
                    Anladım
                  </T>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* language row */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <LanguageField label="Kaynak dil" code={draft.sourceLang} onPress={() => pick('source')} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dilleri değiştir"
              onPress={swap}
              style={({ pressed }) => [
                styles.swap,
                { borderColor: 'rgba(40,117,184,0.75)', backgroundColor: t.dark ? 'rgba(40,117,184,0.10)' : 'rgba(40,117,184,0.08)', opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Icon name="swap" size={22} color={t.dark ? '#5AA7EA' : t.c.blue} strokeWidth={1.9} />
            </Pressable>
            <LanguageField label="Hedef dil" code={draft.targetLang} onPress={() => pick('target')} />
          </View>

          {/* input panel */}
          <View style={[styles.panel, { minHeight: 150, borderColor: t.c.borderStrong, backgroundColor: t.c.panel }]}>
            <TextInput
              value={shownText}
              editable={!listening}
              onChangeText={(text) => {
                setDraft({ text });
                setSpokenLang(null);
                if (error) setError(null);
              }}
              placeholder={listening ? 'Konuşun…' : 'Çevirmek istediğiniz metni yazın'}
              placeholderTextColor={t.c.faint}
              multiline
              maxLength={MAX_CHARS}
              textAlignVertical="top"
              accessibilityLabel={`Kaynak metin, ${languageName(draft.sourceLang)}`}
              style={[
                styles.input,
                { color: listening ? t.c.silver : t.c.text, fontSize: t.fs(17), lineHeight: t.fs(24), writingDirection: isRtl(draft.sourceLang) ? 'rtl' : 'auto' },
              ]}
            />
            {listening ? (
              <View accessibilityLiveRegion="polite" style={[styles.listenStrip, { borderColor: 'rgba(215,38,56,0.45)', backgroundColor: 'rgba(215,38,56,0.08)' }]}>
                <PulseDot color={t.c.accent} />
                <T v="small" style={{ flex: 1 }} numberOfLines={1}>
                  {dict.snap.status === 'starting' ? 'Mikrofon açılıyor…' : 'Dinleniyor'} · {languageName(dict.snap.lang ?? dictationLang())}
                </T>
                {draft.sourceLang === AUTO ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Konuşma dilini değiştir" onPress={changeDictationLang} hitSlop={8}>
                    <T v="small" color={t.c.blueText} style={{ fontWeight: '600' }}>
                      Dili değiştir
                    </T>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <View style={styles.panelBar}>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                <PanelIcon icon="image" label="Görseldeki yazıyı çevir (galeri)" loading={capturing === 'library'} disabled={!!capturing || listening} onPress={() => fromImage('library')} />
                <PanelIcon icon="camera" label="Fotoğraf çekip yazıyı çevir" loading={capturing === 'camera'} disabled={!!capturing || listening} onPress={() => fromImage('camera')} />
                <PanelIcon
                  icon={listening ? 'square' : 'mic'}
                  label={listening ? 'Dinlemeyi bitir' : 'Sesle yaz'}
                  active={listening}
                  onPress={toggleMic}
                />
                <PanelIcon icon="file" label="Belge çevirisi" disabled={listening} onPress={() => navigate('document')} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                {listening ? null : draft.text ? (
                  <>
                    <T v="caption" color={inputCount > MAX_CHARS * 0.9 ? t.c.warning : t.c.faint} style={{ marginRight: 2 }}>
                      {inputCount}/{MAX_CHARS}
                    </T>
                    <PanelIcon icon="x" label="Metni temizle" onPress={clear} />
                  </>
                ) : (
                  <PanelIcon icon="paste" label="Panodan yapıştır" onPress={paste} />
                )}
              </View>
            </View>
          </View>

          {/* translate */}
          <View style={{ alignItems: 'center', gap: 8 }}>
            <GlowButton
              label={busy ? 'Çevriliyor' : 'Çevir'}
              icon="refresh"
              loading={busy}
              disabled={listening}
              onPress={() => void translate()}
              width={Math.round(W * 0.46)}
              height={54}
            />
            {busy ? (
              <Pressable accessibilityRole="button" onPress={cancel} hitSlop={8}>
                <T v="small" color={t.c.muted}>
                  İptal et
                </T>
              </Pressable>
            ) : null}
          </View>

          {error ? (
            <View accessibilityRole="alert" style={[styles.alert, { borderColor: 'rgba(215,38,56,0.5)', backgroundColor: 'rgba(215,38,56,0.10)' }]}>
              <Icon name="alert" size={18} color={t.c.danger} />
              <View style={{ flex: 1, gap: 8 }}>
                <T v="small">{error.message}</T>
                {error.code === 'CONFIG_MISSING' || error.code === 'NOT_FOUND' ? (
                  <Pressable accessibilityRole="button" onPress={() => navigate('engine')} hitSlop={6}>
                    <T v="small" color={t.c.blueText} style={{ fontWeight: '600' }}>
                      Sunucu ayarlarını aç
                    </T>
                  </Pressable>
                ) : error.retryable ? (
                  <Pressable accessibilityRole="button" onPress={() => void translate()} hitSlop={6}>
                    <T v="small" color={t.c.blueText} style={{ fontWeight: '600' }}>
                      Tekrar dene
                    </T>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {notice ? (
            <View style={[styles.alert, { borderColor: 'rgba(40,117,184,0.45)', backgroundColor: 'rgba(40,117,184,0.10)' }]}>
              <Icon name="info" size={18} color={t.c.blueText} />
              <T v="small" style={{ flex: 1 }}>
                {notice}
              </T>
            </View>
          ) : null}

          {/* output panel */}
          <View style={[styles.panel, { minHeight: 132, borderColor: t.c.borderStrong, backgroundColor: t.c.panel }]}>
            <View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 14 }}>
              {draft.result ? (
                <T
                  selectable
                  accessibilityLabel={`Çeviri, ${languageName(draft.targetLang)}`}
                  style={{ fontSize: t.fs(17), lineHeight: t.fs(24), opacity: stale ? 0.55 : 1, writingDirection: isRtl(draft.targetLang) ? 'rtl' : 'auto' }}
                >
                  {draft.result}
                </T>
              ) : (
                <T v="body" color={t.c.faint}>
                  {busy ? 'Çevriliyor…' : 'Çeviri burada görünecek'}
                </T>
              )}
            </View>
            <View style={[styles.panelBar, { justifyContent: 'flex-end' }]}>
              <View style={{ flex: 1 }}>
                <PanelIcon icon="flag" label="Çeviriyi bildir (hatalı veya uygunsuz)" disabled={!draft.result} dim onPress={report} />
              </View>
              <PanelIcon icon="copy" label="Çeviriyi kopyala" disabled={!draft.result} onPress={copyResult} />
              <PanelIcon
                icon={speakingResult && !loadingVoice ? 'square' : 'volume'}
                label={speakingResult ? 'Sesli okumayı durdur' : 'Çeviriyi sesli oku'}
                loading={loadingVoice}
                active={speakingResult && !loadingVoice}
                disabled={!draft.result}
                onPress={speak}
              />
              <PanelIcon
                icon="star"
                label={favorite ? 'Kaydedilenlerden çıkar' : 'Kaydedilenlere ekle'}
                disabled={!draft.result}
                onPress={toggleFavorite}
                active={favorite}
              />
              <PanelIcon icon="maximize" label="Tam ekran göster" disabled={!draft.result} onPress={fullscreen} />
            </View>
          </View>
          {draft.result ? (
            <T v="caption" color={t.c.faint} style={{ marginTop: -8, textAlign: 'center', fontWeight: '400' }}>
              Yapay zekâ çevirisi · önemli metinleri doğrulayın
            </T>
          ) : null}

          {/* quick shortcuts */}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(
              [
                { icon: 'history', label: 'Geçmiş', route: 'history' },
                { icon: 'star', label: 'Kaydedilenler', route: 'saved' },
                { icon: 'cloudDownload', label: 'Çevrimdışı', route: 'offline' },
                { icon: 'bookOpen', label: 'Sözlük', route: 'glossary' },
                { icon: 'grid', label: 'Araçlar', route: 'tools' },
              ] as Array<{ icon: IconName; label: string; route: RouteName }>
            ).map((q) => (
              <Pressable
                key={q.route}
                accessibilityRole="button"
                accessibilityLabel={q.label}
                onPress={() => navigate(q.route)}
                style={({ pressed }) => [
                  styles.tile,
                  { borderColor: t.c.borderStrong, backgroundColor: t.c.panel, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Icon name={q.icon} size={24} color={t.dark ? '#E6EAF0' : t.c.silver} strokeWidth={1.7} />
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function LanguageField({ label, code, onPress }: { label: string; code: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${languageName(code)}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.langField,
        { borderColor: t.c.borderStrong, backgroundColor: t.c.panel, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <T v="label" numberOfLines={1} style={{ flex: 1, fontSize: t.fs(15) }}>
        {languageName(code)}
      </T>
      <Icon name="chevronDown" size={18} color={t.c.silver} />
    </Pressable>
  );
}

function PanelIcon({
  icon,
  label,
  onPress,
  disabled,
  dim,
  active,
  loading,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  dim?: boolean;
  active?: boolean;
  loading?: boolean;
}) {
  const t = useTheme();
  const color = active ? t.c.accent : t.dark ? '#D5DAE1' : t.c.silver;
  const filled = active && icon !== 'square';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!active, busy: !!loading }}
      onPress={onPress}
      disabled={disabled && !loading}
      hitSlop={4}
      style={({ pressed }) => ({ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: disabled && !loading ? 0.3 : dim ? 0.55 : pressed ? 0.6 : 1 })}
    >
      {loading ? <ActivityIndicator size="small" color={color} /> : <Icon name={icon} size={22} color={color} fill={filled ? t.c.accent : 'none'} strokeWidth={1.7} />}
    </Pressable>
  );
}

function FullscreenResult({ text, lang, onClose }: { text: string; lang: string; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const speaker = useSpeaker();
  const active = speaker.isActive('home-result');
  return (
    <View style={{ flex: 1, backgroundColor: t.c.bg, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 12 }}>
        <T v="caption" color={t.c.muted} style={{ flex: 1 }}>
          {languageName(lang).toLocaleUpperCase('tr-TR')}
        </T>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={active ? 'Sesli okumayı durdur' : 'Sesli oku'}
          onPress={() => speaker.speak('home-result', text, lang)}
          hitSlop={10}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          {speaker.isLoading('home-result') ? (
            <ActivityIndicator color={t.c.text} />
          ) : (
            <Icon name={active ? 'square' : 'volume'} size={24} color={active ? t.c.accent : t.c.text} />
          )}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Tam ekranı kapat" onPress={onClose} hitSlop={10} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="x" size={26} color={t.c.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 22 }}>
        <T selectable style={{ fontSize: t.fs(30), lineHeight: t.fs(40), fontWeight: '600', writingDirection: isRtl(lang) ? 'rtl' : 'auto' }}>
          {text}
        </T>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  swap: { width: 48, height: 48, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  langField: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 12,
    gap: 6,
  },
  panel: { flexGrow: 1, borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  input: { flex: 1, minHeight: 96, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
  panelBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 6 },
  alert: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 },
  listenStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 10, marginBottom: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  tile: { flex: 1, aspectRatio: 1.08, maxHeight: 74, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
