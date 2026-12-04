import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Keyboard, ScrollView, Share, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { HomeHeader, useKeyboardVisible, useNavSpace } from '../components/chrome';
import { FullscreenResult, LanguageBar, PanelIcon, TextAction, useCardStyle } from '../components/home/HomeParts';
import { Icon } from '../components/Icon';
import { useUI } from '../components/overlays';
import { ReportSheet } from '../components/ReportSheet';
import { Input, PrimaryButton, PulseDot, T } from '../components/ui';
import { useCapture, useDictation, useSpeaker } from '../hooks/useVoice';
import { translateText, type ApiErrorCode } from '../lib/api';
import { detectLanguage } from '../lib/detectLanguage';
import { applyPlaceholders, restorePlaceholders, type PlaceholderToken } from '../lib/glossary';
import { AUTO, isRtl, languageName } from '../lib/languages';
import { recoverPendingCapture, type OcrSource } from '../lib/ocr';
import { checkText, MAX_CHARS } from '../lib/validation';
import { appendTranscript, pickDictationLang } from '../lib/voice';
import { useRouter } from '../navigation/router';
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
  const { height: winH } = useWindowDimensions();
  const keyboard = useKeyboardVisible();
  const { draft, setDraft, settings } = app;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorState | null>(null);
  const [notice, setNotice] = useState<{ text: string; warn?: boolean } | null>(null);
  const [baseH, setBaseH] = useState(winH);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const focusRef = useRef(false);
  const kbRef = useRef(false);
  kbRef.current = keyboard;
  const lastH = useRef(winH);
  const layoutRef = useRef({ srcTop: 0, buttonBottom: 0 });
  const keepRef = useRef<(kbH: number) => void>(() => undefined);
  // Keyboard opened (the only field here is the source text): keep the text box and "Çevir" above it.
  useEffect(() => {
    let id: ReturnType<typeof setTimeout> | undefined;
    const sub = Keyboard.addListener('keyboardDidShow', (e) => {
      const kbH = e?.endCoordinates?.height ?? 0;
      id = setTimeout(() => keepRef.current(kbH), 90);
    });
    return () => {
      sub.remove();
      if (id) clearTimeout(id);
    };
  }, []);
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

  const favorite = draft.recordId ? (app.history.find((h) => h.id === draft.recordId)?.favorite ?? false) : false;
  const stale = !!draft.result && draft.resultFor !== draft.text.trim();

  const pick = async (which: 'source' | 'target') => {
    const selected = which === 'source' ? draft.sourceLang : draft.targetLang;
    const code = await ui.pickLanguage({
      title: which === 'source' ? 'Kaynak Dil' : 'Hedef Dil',
      selected,
      includeAuto: which === 'source',
    });
    if (!code || code === selected) return;
    setError(null);
    setDraft(which === 'source' ? { sourceLang: code } : { targetLang: code });
  };

  const swap = () => {
    if (draft.sourceLang === AUTO) {
      ui.toast('Dilleri değiştirmek için önce kaynak dili seçin.');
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
    let info: { text: string; warn?: boolean } | null = null;
    const spoken = override && 'spoken' in override ? override.spoken : spokenLang;
    if (source === AUTO) {
      if (spoken) {
        source = spoken;
        info = { text: `Konuşma dili: ${languageName(spoken)}` };
      } else {
        const det = detectLanguage(check.text);
        hint = det.language ?? undefined;
        if (app.server?.features?.autoDetect) source = AUTO; // Microsoft detects it on the server
        else if (det.language) {
          source = det.language;
          info = { text: `Algılanan dil: ${languageName(source)}` };
        } else {
          setError({ message: det.reason });
          return;
        }
      }
    }
    if (source === target) {
      setError({ message: 'Kaynak ve hedef dil aynı. Başka bir hedef dil seçin.' });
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
        info = { text: resolved === target ? 'Metin zaten hedef dilde.' : `Algılanan dil: ${languageName(resolved)}` };
        setNotice(info);
      }
      const restored = restorePlaceholders(res.text, tokens);
      let recordId: string | null = null;
      if (!restored.integrityOk) {
        setNotice({ text: `Bazı sözlük terimleri korunamadı: ${restored.missing.join(', ')}. Çeviriyi kontrol edin.`, warn: true });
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
        ui.toast('Çeviri kopyalandı.');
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
    const code = await ui.pickLanguage({ title: 'Konuşma Dili', selected: current });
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
    ui.toast(joined.length > MAX_CHARS ? `Metin ${fmtCount(MAX_CHARS)} karaktere kısaltıldı.` : 'Metin eklendi.');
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
      ui.toast('Panoda metin yok.');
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
    ui.toast('Çeviri kopyalandı.');
  };

  const speak = () => {
    if (!draft.result) return;
    speaker.speak('home-result', draft.result, draft.targetLang);
  };

  const toggleFavorite = () => {
    if (!draft.result) return;
    if (draft.recordId) {
      const fav = app.toggleFavorite(draft.recordId);
      ui.toast(fav ? 'Kaydedildi.' : 'Kaydedilenlerden kaldırıldı.');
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
    ui.toast('Kaydedildi.');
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
    ui.present(<FullscreenHost text={draft.result} lang={draft.targetLang} onClose={() => ui.present(null)} />);
  };

  const card = useCardStyle();
  const nav = useNavSpace();
  const listening = dict.listening;
  const shownText = listening && livePreview !== null ? livePreview : draft.text;
  const inputCount = shownText.length;
  const speakingResult = speaker.isActive('home-result');
  const loadingVoice = speaker.isLoading('home-result');
  const srcRtl = shownText ? (draft.sourceLang === AUTO ? RTL_START.test(shownText) : isRtl(draft.sourceLang)) : false;
  const resRtl = isRtl(draft.targetLang);
  const hasResult = !!draft.result;
  const big = { fontSize: t.fs(22), lineHeight: t.fs(30) };
  const cardMin = Math.max(t.sp(170), Math.min(t.sp(240), (baseH - t.sp(260)) / 2.4));

  const keepInputVisible = (h: number, force = false) => {
    const need = layoutRef.current.buttonBottom + t.sp(8);
    if ((force || focusRef.current) && need > h) scrollRef.current?.scrollTo({ y: Math.max(0, Math.min(need - h, layoutRef.current.srcTop - t.sp(6))), animated: true });
  };
  keepRef.current = (kbH: number) => {
    keepInputVisible(lastH.current < baseH - 1 ? lastH.current : baseH - kbH, true);
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    lastH.current = h;
    if (!kbRef.current) {
      if (Math.abs(h - baseH) > 0.5) setBaseH(h);
      return;
    }
    // Keyboard up (the root keyboard wrapper shortened this area): keep the text box and "Çevir" in view.
    keepInputVisible(h);
  };

  const share = async () => {
    if (!draft.result) return;
    await Share.share({ message: draft.result }).catch(() => undefined);
  };

  let leftAction: ReactNode = null;
  if (error?.retryable && !busy) leftAction = <TextAction text="Tekrar Dene" onPress={() => void translate()} />;
  else if (hasResult) leftAction = <TextAction text="Bildir" label="Çeviriyi bildir" icon="flag" tone="muted" onPress={report} />;

  return (
    <View style={{ flex: 1, backgroundColor: t.c.bg }}>
      <HomeHeader />
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: t.sp(4), paddingBottom: nav.total + t.sp(8), gap: t.sp(12) }}
        onLayout={onLayout}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', gap: t.sp(12) }}>
          <LanguageBar source={draft.sourceLang} target={draft.targetLang} onPick={(w) => void pick(w)} onSwap={swap} />

          {/* source card */}
          <View
            style={[card, { minHeight: cardMin }]}
            onLayout={(e) => {
              layoutRef.current.srcTop = e.nativeEvent.layout.y;
            }}
          >
            <Input
              v="input"
              value={shownText}
              editable={!listening}
              onChangeText={(text) => {
                setDraft({ text });
                setSpokenLang(null);
                if (error) setError(null);
              }}
              onFocus={() => {
                focusRef.current = true;
              }}
              onBlur={() => {
                focusRef.current = false;
              }}
              placeholder={listening ? 'Konuşun…' : 'Metin girin'}
              multiline
              maxLength={MAX_CHARS}
              accessibilityLabel={`Kaynak metin, ${languageName(draft.sourceLang)}`}
              style={{
                flex: 1,
                minHeight: cardMin - t.sp(60),
                paddingHorizontal: t.sp(16),
                paddingTop: t.sp(16),
                paddingBottom: t.sp(4),
                ...big,
                color: listening ? t.c.silver : t.c.text,
                textAlign: srcRtl ? 'right' : 'left',
                writingDirection: srcRtl ? 'rtl' : 'ltr',
              }}
            />
            {listening ? (
              <View
                accessibilityLiveRegion="polite"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: t.sp(8),
                  marginHorizontal: t.sp(12),
                  marginTop: t.sp(4),
                  paddingHorizontal: t.sp(10),
                  minHeight: t.sp(32),
                  borderRadius: t.sp(10),
                  backgroundColor: t.c.accentSoft,
                }}
              >
                <PulseDot color={t.c.accent} size={t.sp(7)} />
                <T v="small" style={{ flex: 1, fontSize: t.fs(13), lineHeight: t.fs(17) }} numberOfLines={1}>
                  {dict.snap.status === 'starting' ? 'Hazırlanıyor…' : 'Dinleniyor'} · {languageName(dict.snap.lang ?? dictationLang())}
                </T>
                {draft.sourceLang === AUTO ? <TextAction text="Dili Değiştir" label="Konuşma dilini değiştir" onPress={() => void changeDictationLang()} /> : null}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.sp(6), paddingVertical: t.sp(4) }}>
              <PanelIcon icon="image" label="Görselden çevir" loading={capturing === 'library'} disabled={!!capturing || listening} onPress={() => void fromImage('library')} />
              <PanelIcon icon="camera" label="Kamerayla çevir" loading={capturing === 'camera'} disabled={!!capturing || listening} onPress={() => void fromImage('camera')} />
              <PanelIcon icon={listening ? 'square' : 'mic'} label={listening ? 'Durdur' : 'Sesle Yazma'} active={listening} onPress={toggleMic} />
              <PanelIcon icon="file" label="Belge çevir" disabled={listening} onPress={() => navigate('document')} />
              <View style={{ flex: 1 }} />
              {listening ? null : draft.text ? (
                <>
                  <T v="caption" weight="regular" color={inputCount > MAX_CHARS * 0.9 ? t.c.warning : t.c.faint} numberOfLines={1} style={{ fontSize: t.fs(12), lineHeight: t.fs(15) }}>
                    {fmtCount(inputCount)}/{fmtCount(MAX_CHARS)}
                  </T>
                  <PanelIcon icon="x" label="Temizle" onPress={clear} />
                </>
              ) : (
                <PanelIcon icon="paste" label="Yapıştır" onPress={() => void paste()} />
              )}
            </View>
          </View>

          {/* translate */}
          <View
            style={{ marginHorizontal: t.sp(16), flexDirection: 'row', alignItems: 'center', gap: t.sp(12) }}
            onLayout={(e) => {
              layoutRef.current.buttonBottom = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
            }}
          >
            <PrimaryButton
              text={busy ? 'Çevriliyor' : 'Çevir'}
              loading={busy}
              disabled={listening}
              onPress={() => void translate()}
              style={{ flex: 1, minHeight: Math.max(48, t.sp(50)), borderRadius: t.sp(25), borderWidth: 0 }}
            />
            {busy ? <TextAction text="İptal" label="Çeviriyi iptal et" tone="muted" onPress={cancel} /> : null}
          </View>

          {/* result card */}
          <View style={[card, { minHeight: cardMin }]}>
            <View style={{ flex: 1, paddingHorizontal: t.sp(16), paddingTop: t.sp(16), paddingBottom: t.sp(6), gap: t.sp(6) }}>
              <T v="caption" weight="medium" color={t.c.muted} numberOfLines={1} style={{ fontSize: t.fs(13), lineHeight: t.fs(17) }}>
                {languageName(draft.targetLang)}
              </T>
              {error ? (
                <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: t.sp(8) }}>
                  <Icon name="alert" size={t.sp(18)} color={t.c.danger} />
                  <T v="body" style={{ flex: 1, fontSize: t.fs(15), lineHeight: t.fs(21) }}>
                    {error.message}
                  </T>
                </View>
              ) : hasResult ? (
                <>
                  <T
                    v="input"
                    selectable
                    accessibilityLabel={`Çeviri, ${languageName(draft.targetLang)}`}
                    style={{ ...big, opacity: stale ? 0.55 : 1, textAlign: resRtl ? 'right' : 'left', writingDirection: resRtl ? 'rtl' : 'ltr' }}
                  >
                    {draft.result}
                  </T>
                  {notice ? (
                    <T v="caption" weight="regular" color={notice.warn ? t.c.warning : t.c.muted} style={{ fontSize: t.fs(13), lineHeight: t.fs(17) }}>
                      {notice.text}
                    </T>
                  ) : null}
                </>
              ) : (
                <T v="input" color={t.c.faint} style={big}>
                  {busy ? 'Çevriliyor…' : 'Çeviri'}
                </T>
              )}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: t.sp(16), paddingRight: t.sp(6), paddingVertical: t.sp(4) }}>
              {leftAction}
              <View style={{ flex: 1 }} />
              <PanelIcon
                icon={speakingResult && !loadingVoice ? 'square' : 'volume'}
                label={speakingResult ? 'Durdur' : 'Çeviriyi dinle'}
                loading={loadingVoice}
                active={speakingResult && !loadingVoice}
                disabled={!hasResult}
                onPress={speak}
              />
              <PanelIcon icon="copy" label="Çeviriyi kopyala" disabled={!hasResult} onPress={() => void copyResult()} />
              <PanelIcon icon="star" label={favorite ? 'Kaydedilenlerden çıkar' : 'Çeviriyi kaydet'} disabled={!hasResult} onPress={toggleFavorite} active={favorite} />
              <PanelIcon icon="share" label="Paylaş" disabled={!hasResult} onPress={() => void share()} />
              <PanelIcon icon="maximize" label="Tam ekran" disabled={!hasResult} onPress={fullscreen} />
            </View>
          </View>

          {/* always-visible AI disclaimer (owner + Google Play) */}
          <T v="caption" weight="regular" color={t.c.muted} style={{ textAlign: 'center', paddingHorizontal: t.sp(16), fontSize: t.fs(12.5), lineHeight: t.fs(17) }}>
            Yapay zekâ hata yapabilir. Önemli metinleri kontrol edin.
          </T>
        </View>
      </ScrollView>
    </View>
  );
}

/** First strong character is Arabic/Hebrew script (auto-detect source typed in an RTL language). */
const RTL_START = /^[^A-Za-zÀ-ɏЀ-ӿ֐-ࣿ]*[֐-ࣿיִ-﷿ﹰ-﻿]/;

/** 5000 → "5.000" (Turkish digit grouping without relying on Intl). */
function fmtCount(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Full-screen translation with its own listen state (reads the shared speaker). */
function FullscreenHost({ text, lang, onClose }: { text: string; lang: string; onClose: () => void }) {
  const speaker = useSpeaker();
  return (
    <FullscreenResult
      text={text}
      lang={lang}
      speaking={speaker.isActive('home-result')}
      loading={speaker.isLoading('home-result')}
      onSpeak={() => speaker.speak('home-result', text, lang)}
      onClose={onClose}
    />
  );
}
