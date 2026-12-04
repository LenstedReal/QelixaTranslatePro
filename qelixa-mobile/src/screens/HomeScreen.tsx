import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Keyboard, ScrollView, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useKeyboardVisible } from '../components/chrome';
import { HomeHero } from '../components/home/HomeHero';
import { FullscreenResult, LanguageBar, PanelIcon, R02, ShortcutTiles, TextAction, useHomeLayout, usePanelStyle } from '../components/home/HomeParts';
import { Icon } from '../components/Icon';
import { useUI } from '../components/overlays';
import { ReportSheet } from '../components/ReportSheet';
import { GlowButton, Input, PulseDot, T } from '../components/ui';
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
  const { width, height: winH } = useWindowDimensions();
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
      ui.toast('Otomatik algılama seçiliyken diller değiştirilemez. Önce kaynak dili seçin.');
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
          info = { text: `Algılanan dil: ${languageName(source)}${det.confidence === 'high' ? '' : ' (tahmini)'}` };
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
        info = { text: resolved === target ? 'Metin zaten hedef dilde görünüyor.' : `Algılanan dil: ${languageName(resolved)}` };
        setNotice(info);
      }
      const restored = restorePlaceholders(res.text, tokens);
      let recordId: string | null = null;
      if (!restored.integrityOk) {
        setNotice({ text: `Sözlük terimleri korunamadı (${restored.missing.join(', ')}). Çeviriyi kontrol edin; geçmişe kaydedilmedi.`, warn: true });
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
        ui.toast('Çeviri panoya kopyalandı.');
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
    ui.toast(joined.length > MAX_CHARS ? `Metin ${fmtCount(MAX_CHARS)} karaktere kısaltıldı.` : 'Görseldeki yazı eklendi.');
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
      ui.toast('Panoda yapıştırılacak metin yok.');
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
      ui.toast(fav ? 'Kaydedilenlere eklendi.' : 'Kaydedilenlerden çıkarıldı.');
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
    ui.toast('Kaydedilenlere eklendi.');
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

  const L = useHomeLayout(baseH);
  const panel = usePanelStyle();
  const p = t.px;
  const listening = dict.listening;
  const shownText = listening && livePreview !== null ? livePreview : draft.text;
  const inputCount = shownText.length;
  const speakingResult = speaker.isActive('home-result');
  const loadingVoice = speaker.isLoading('home-result');
  const srcRtl = shownText ? (draft.sourceLang === AUTO ? RTL_START.test(shownText) : isRtl(draft.sourceLang)) : false;
  const resRtl = isRtl(draft.targetLang);
  const showNotice = !settings.aiNoticeSeen;
  const hasResult = !!draft.result;

  const keepInputVisible = (h: number, force = false) => {
    const need = L.pillBottom + t.sp(8);
    if ((force || focusRef.current) && need > h) scrollRef.current?.scrollTo({ y: Math.max(0, Math.min(need - h, L.srcTop - t.sp(6))), animated: true });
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
    // Keyboard up (the root KeyboardAvoidingView shortened this area): keep the text box and "Çevir" in view.
    keepInputVisible(h);
  };

  let leftAction: ReactNode = null;
  if (error?.retryable && !busy) leftAction = <TextAction text="Tekrar Dene" onPress={() => void translate()} />;
  else if (!hasResult && showNotice && !error) leftAction = <TextAction text="Anladım" label="Anladım, bilgilendirmeyi kapat" onPress={() => app.updateSettings({ aiNoticeSeen: true })} />;
  else if (hasResult) leftAction = <TextAction text="Bildir" label="Çeviriyi bildir" icon="flag" tone="muted" onPress={report} />;

  return (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: L.bottomPad }}
      onLayout={onLayout}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <HomeHero height={L.headerH} origin={L.origin} width={width} />

      <View style={{ width: Math.min(width, p(941)), alignSelf: 'center' }}>
        <LanguageBar source={draft.sourceLang} target={draft.targetLang} onPick={(w) => void pick(w)} onSwap={swap} />

        {/* source panel */}
        <View style={[panel, { marginTop: p(R02.gapRowSrc), height: L.src }]}>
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
            placeholder={listening ? 'Konuşun…' : 'Çevirmek istediğiniz metni yazın'}
            multiline
            maxLength={MAX_CHARS}
            accessibilityLabel={`Kaynak metin, ${languageName(draft.sourceLang)}`}
            style={{
              flex: 1,
              paddingHorizontal: p(R02.padX),
              paddingTop: p(R02.padTop),
              paddingBottom: t.sp(4),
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
                marginHorizontal: p(30),
                marginTop: t.sp(4),
                paddingHorizontal: t.sp(10),
                minHeight: t.sp(28),
                borderRadius: t.radius.md,
                borderWidth: t.m.hair,
                borderColor: 'rgba(215,38,56,0.45)',
                backgroundColor: 'rgba(215,38,56,0.08)',
              }}
            >
              <PulseDot color={t.c.accent} size={t.sp(7)} />
              <T v="small" style={{ flex: 1 }} numberOfLines={1}>
                {dict.snap.status === 'starting' ? 'Mikrofon açılıyor…' : 'Dinleniyor'} · {languageName(dict.snap.lang ?? dictationLang())}
              </T>
              {draft.sourceLang === AUTO ? <TextAction text="Dili Değiştir" label="Konuşma dilini değiştir" onPress={() => void changeDictationLang()} /> : null}
            </View>
          ) : null}
          <View style={{ height: p(R02.barH), flexDirection: 'row', alignItems: 'center', paddingLeft: p(R02.srcFirstIcon - R02.toolPitch / 2), paddingRight: p(R02.resLastIcon - R02.toolPitch / 2) }}>
            <PanelIcon icon="image" label="Galeriden görsel çevir" loading={capturing === 'library'} disabled={!!capturing || listening} onPress={() => void fromImage('library')} />
            <PanelIcon icon="camera" label="Fotoğraf çekip çevir" loading={capturing === 'camera'} disabled={!!capturing || listening} onPress={() => void fromImage('camera')} />
            <PanelIcon icon={listening ? 'square' : 'mic'} label={listening ? 'Sesle yazmayı durdur' : 'Sesle yaz'} active={listening} onPress={toggleMic} />
            <PanelIcon icon="file" label="Belge çevir" disabled={listening} onPress={() => navigate('document')} />
            <View style={{ flex: 1 }} />
            {listening ? null : draft.text ? (
              <>
                <T v="caption" weight="regular" color={inputCount > MAX_CHARS * 0.9 ? t.c.warning : t.c.faint} numberOfLines={1}>
                  {fmtCount(inputCount)}/{fmtCount(MAX_CHARS)}
                </T>
                <PanelIcon icon="x" label="Metni temizle" onPress={clear} />
              </>
            ) : (
              <PanelIcon icon="paste" label="Panodan yapıştır" onPress={() => void paste()} />
            )}
          </View>
        </View>

        {/* translate */}
        <View style={{ marginTop: p(R02.gapSrcPill), height: p(R02.glowH), alignItems: 'center', justifyContent: 'center' }}>
          <GlowButton label={busy ? 'Çevriliyor' : 'Çevir'} icon="refresh" loading={busy} disabled={listening} onPress={() => void translate()} width={p(R02.glowW)} height={p(R02.glowH)} />
          {busy ? (
            <View style={{ position: 'absolute', left: (Math.min(width, p(941)) + p(R02.glowW)) / 2 + t.sp(10), top: 0, bottom: 0, justifyContent: 'center' }}>
              <TextAction text="İptal" label="Çeviriyi iptal et" tone="muted" onPress={cancel} />
            </View>
          ) : null}
        </View>

        {/* result panel */}
        <View style={[panel, { marginTop: p(R02.gapPillRes), height: L.res }]}>
          <ScrollView
            nestedScrollEnabled
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: p(R02.padX), paddingTop: p(R02.padTop), paddingBottom: t.sp(6), gap: t.sp(5) }}
            showsVerticalScrollIndicator={false}
          >
            {error ? (
              <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: t.sp(8) }}>
                <Icon name="alert" size={t.sp(16)} color={t.c.danger} />
                <T v="small" style={{ flex: 1 }}>
                  {error.message}
                </T>
              </View>
            ) : hasResult ? (
              <>
                {notice ? (
                  <T v="caption" weight="regular" color={notice.warn ? t.c.warning : t.c.muted}>
                    {notice.text}
                  </T>
                ) : null}
                <T
                  v="input"
                  selectable
                  accessibilityLabel={`Çeviri, ${languageName(draft.targetLang)}`}
                  style={{ opacity: stale ? 0.55 : 1, textAlign: resRtl ? 'right' : 'left', writingDirection: resRtl ? 'rtl' : 'ltr' }}
                >
                  {draft.result}
                </T>
              </>
            ) : busy ? (
              <T v="input" color={t.c.faint}>
                Çevriliyor…
              </T>
            ) : showNotice ? (
              <T v="small" color={t.c.silver}>
                Çeviriler yapay zekâ ile yapılır ve hata içerebilir. Tıbbi, hukuki veya resmî metinleri kullanmadan önce bir uzmana doğrulatın.
              </T>
            ) : (
              <T v="input" color={t.c.faint}>
                Çeviri burada görünecek
              </T>
            )}
          </ScrollView>
          <View style={{ height: p(R02.barH), flexDirection: 'row', alignItems: 'center', paddingLeft: p(R02.padX), paddingRight: p(R02.resLastIcon - R02.toolPitch / 2) }}>
            {leftAction}
            <View style={{ flex: 1 }} />
            {hasResult ? <PanelIcon icon="copy" label="Çeviriyi kopyala" onPress={() => void copyResult()} /> : null}
            <PanelIcon
              icon={speakingResult && !loadingVoice ? 'square' : 'volume'}
              label={speakingResult ? 'Durdur' : 'Çeviriyi dinle'}
              loading={loadingVoice}
              active={speakingResult && !loadingVoice}
              disabled={!hasResult}
              onPress={speak}
            />
            <PanelIcon icon="star" label={favorite ? 'Kaydedilenlerden çıkar' : 'Çeviriyi kaydet'} disabled={!hasResult} onPress={toggleFavorite} active={favorite} />
            <PanelIcon icon="maximize" label="Tam ekranda göster" disabled={!hasResult} onPress={fullscreen} />
          </View>
        </View>

        {/* always-visible AI disclaimer (owner + Google Play) */}
        <View style={{ height: L.capGap, justifyContent: 'center', paddingHorizontal: p(R02.panelSide) }}>
          <T v="caption" weight="regular" color={t.c.muted} numberOfLines={1} style={{ textAlign: 'center' }}>
            Yapay zekâ çevirisidir; önemli metinleri doğrulayın.
          </T>
        </View>

        <ShortcutTiles onOpen={(r) => navigate(r)} />
      </View>
    </ScrollView>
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
