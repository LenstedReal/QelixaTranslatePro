import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader } from '../components/chrome';
import { Icon } from '../components/Icon';
import { useUI } from '../components/overlays';
import { ReportSheet } from '../components/ReportSheet';
import { GlowButton, SecondaryButton, T } from '../components/ui';
import { useSpeaker } from '../hooks/useVoice';
import { ERROR_MESSAGES, extractUrl, translateText, type WebPage } from '../lib/api';
import { detectLanguage } from '../lib/detectLanguage';
import { isRtl, isSupported, languageName } from '../lib/languages';
import { chunkText, looksLikeUrl } from '../lib/text';
import { MAX_CHARS } from '../lib/validation';
import { useRouter } from '../navigation/router';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';
import { LangPair, useToolLangs } from './ToolsScreens';

/** Pieces sent per translation request (the server accepts 4000 characters). */
const PIECE_CHARS = 3500;
const STOP_CODES = new Set(['CONFIG_MISSING', 'QUOTA_EXCEEDED', 'NOT_FOUND', 'UNAUTHORIZED', 'CANCELLED']);

interface Piece {
  text: string;
  sep: string;
  result?: string;
  error?: string;
}

export function UrlScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const app = useApp();
  const ui = useUI();
  const { reset } = useRouter();
  const speaker = useSpeaker();
  const { source, setSource, target, setTarget } = useToolLangs();
  const [url, setUrl] = useState('');
  const [page, setPage] = useState<WebPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [running, setRunning] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const done = pieces.filter((p) => p.result !== undefined).length;
  const translated = pieces.map((p) => (p.result ?? '') + p.sep).join('').trim();
  const finished = pieces.length > 0 && done === pieces.length;

  const pasteUrl = async () => {
    const clip = (await Clipboard.getStringAsync().catch(() => '')).trim();
    if (!looksLikeUrl(clip)) {
      ui.toast('Panoda bir web adresi yok');
      return;
    }
    setUrl(clip);
    setProblem(null);
  };

  const load = async () => {
    Keyboard.dismiss();
    const u = url.trim();
    if (!looksLikeUrl(u)) {
      setProblem(ERROR_MESSAGES.INVALID_URL);
      return;
    }
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    speaker.stop();
    setLoading(true);
    setProblem(null);
    setPage(null);
    setPieces([]);
    const res = await extractUrl({ baseUrl: app.apiUrl, appKey: app.appKey, url: u, signal: ctrl.signal });
    if (ctrl.signal.aborted) return;
    setLoading(false);
    if (!res.ok) {
      setProblem(res.code === 'NOT_FOUND' ? 'Sunucunuz web sayfası çevirisini desteklemiyor. Worker’ı güncelleyin.' : res.message);
      return;
    }
    setPage(res.page);
    const guess = isSupported(res.page.lang) ? res.page.lang : detectLanguage(res.page.text.slice(0, 3000)).language;
    if (guess && guess !== target) setSource(guess);
    setPieces(chunkText(res.page.text, PIECE_CHARS).map((c) => ({ text: c.text, sep: c.sep })));
  };

  const run = async () => {
    if (source === target) {
      ui.toast('Kaynak ve hedef dil aynı');
      return;
    }
    const ctrl = new AbortController();
    abort.current = ctrl;
    setRunning(true);
    setProblem(null);
    const work = [...pieces];
    for (let i = 0; i < work.length; i++) {
      const piece = work[i];
      if (!piece || piece.result !== undefined) continue;
      if (ctrl.signal.aborted) break;
      const res = await translateText({ baseUrl: app.apiUrl, appKey: app.appKey, text: piece.text.slice(0, MAX_CHARS), sourceLang: source, targetLang: target, signal: ctrl.signal });
      if (res.ok) work[i] = { ...piece, result: res.text, error: undefined };
      else {
        work[i] = { ...piece, error: res.code === 'CANCELLED' ? undefined : res.message };
        if (res.code !== 'CANCELLED') setProblem(res.message);
        if (STOP_CODES.has(res.code)) {
          setPieces([...work]);
          break;
        }
      }
      setPieces([...work]);
    }
    setRunning(false);
  };

  const share = async () => {
    await Share.share({ title: page?.title || 'Çeviri', message: `${page?.title ? `${page.title}\n\n` : ''}${translated}\n\n${page?.url ?? ''}` }).catch(() => undefined);
  };

  const openInTranslator = () => {
    app.setDraft({ text: translated.slice(0, MAX_CHARS), sourceLang: target, targetLang: source === target ? 'en' : source, result: '', resultFor: '', resultSource: '', recordId: null });
    reset('home');
  };

  const host = page ? safeHost(page.url) : '';

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Web Sayfası Çevirisi" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 14, paddingBottom: insets.bottom + 28 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.urlBox, { borderColor: t.c.borderStrong, backgroundColor: t.c.panel }]}>
          <Icon name="link" size={20} color={t.c.silver} />
          <TextInput
            value={url}
            onChangeText={(v) => {
              setUrl(v);
              if (problem) setProblem(null);
            }}
            placeholder="https://ornek.com/haber"
            placeholderTextColor={t.c.faint}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="go"
            onSubmitEditing={() => void load()}
            accessibilityLabel="Web sayfası adresi"
            style={{ flex: 1, color: t.c.text, fontSize: t.fs(15), minHeight: 48 }}
          />
          {url ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Adresi temizle" onPress={() => setUrl('')} hitSlop={8}>
              <Icon name="x" size={18} color={t.c.muted} />
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Panodan adres yapıştır" onPress={pasteUrl} hitSlop={8}>
              <Icon name="paste" size={20} color={t.c.silver} />
            </Pressable>
          )}
        </View>
        <SecondaryButton text={loading ? 'Sayfa getiriliyor…' : 'Sayfayı getir'} icon="download" onPress={() => void load()} disabled={loading || !url.trim()} />
        <T v="caption" color={t.c.muted} style={{ fontWeight: '400', lineHeight: t.fs(17) }}>
          Sayfanın yazıları sunucu üzerinden alınır; menü, reklam ve kodlar ayıklanır. Giriş gerektiren sayfalar açılamaz.
        </T>

        {loading ? (
          <View style={{ alignItems: 'center', paddingVertical: 16 }}>
            <ActivityIndicator color={t.c.silver} />
          </View>
        ) : null}

        {problem ? (
          <View accessibilityRole="alert" style={[styles.card, { borderColor: 'rgba(215,38,56,0.5)', backgroundColor: 'rgba(215,38,56,0.08)' }]}>
            <T v="small">{problem}</T>
          </View>
        ) : null}

        {page ? (
          <>
            <View style={[styles.card, { borderColor: t.c.border, backgroundColor: t.c.panel }]}>
              <T v="bodyStrong" numberOfLines={3}>
                {page.title || host}
              </T>
              <T v="caption" color={t.c.muted} style={{ fontWeight: '400' }}>
                {host} · {page.text.length.toLocaleString('tr-TR')} karakter{page.truncated ? ' · uzun sayfa, ilk bölüm alındı' : ''}
              </T>
            </View>
            <LangPair source={source} target={target} onSource={setSource} onTarget={setTarget} />
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T v="caption" color={t.c.silver}>
                  {done}/{pieces.length} bölüm çevrildi
                </T>
                <T v="caption" color={t.c.muted}>
                  {languageName(source)} → {languageName(target)}
                </T>
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: t.dark ? '#22272F' : t.c.surface, overflow: 'hidden' }}>
                <View style={{ height: 6, width: `${pieces.length ? (done / pieces.length) * 100 : 0}%`, backgroundColor: t.c.accent }} />
              </View>
            </View>
            {running ? (
              <SecondaryButton text={`Durdur (${done}/${pieces.length})`} icon="square" onPress={() => abort.current?.abort()} />
            ) : (
              <GlowButton
                label="Sayfayı çevir"
                text={done > 0 && !finished ? 'Kaldığı yerden devam et' : 'Sayfayı çevir'}
                icon="refresh"
                onPress={() => void run()}
                disabled={finished || pieces.length === 0}
                width="100%"
              />
            )}
            {translated ? (
              <>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <SecondaryButton
                    text={speaker.isActive('url-result') ? 'Durdur' : 'Dinle'}
                    icon={speaker.isActive('url-result') ? 'square' : 'volume'}
                    style={{ flex: 1 }}
                    onPress={() => speaker.speak('url-result', translated, target)}
                  />
                  <SecondaryButton
                    text="Kopyala"
                    icon="copy"
                    style={{ flex: 1 }}
                    onPress={async () => {
                      await Clipboard.setStringAsync(translated);
                      ui.toast('Çeviri kopyalandı');
                    }}
                  />
                  <SecondaryButton text="Paylaş" icon="share" style={{ flex: 1 }} onPress={share} />
                </View>
                <View style={[styles.card, { borderColor: t.c.borderStrong, backgroundColor: t.c.panel }]}>
                  <T selectable style={{ fontSize: t.fs(16), lineHeight: t.fs(24), writingDirection: isRtl(target) ? 'rtl' : 'auto' }}>
                    {translated}
                  </T>
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <SecondaryButton text="Ana ekranda aç" icon="externalLink" style={{ flex: 1 }} onPress={openInTranslator} />
                  <SecondaryButton
                    text="Bildir"
                    icon="flag"
                    style={{ flex: 0.7 }}
                    onPress={() =>
                      ui.present(
                        <ReportSheet
                          target={{ source: pieces.map((p) => p.text + p.sep).join('').slice(0, 4000), translated: translated.slice(0, 6000), sourceLang: source, targetLang: target }}
                          onClose={() => ui.present(null)}
                        />,
                      )
                    }
                  />
                </View>
                <T v="caption" color={t.c.faint} style={{ textAlign: 'center', fontWeight: '400' }}>
                  Yapay zekâ çevirisi · önemli metinleri doğrulayın
                </T>
              </>
            ) : (
              <View style={[styles.card, { borderColor: t.c.border }]}>
                <T v="caption" color={t.c.muted} style={{ fontWeight: '400' }}>
                  Sayfa metni
                </T>
                <T v="small" color={t.c.silver} numberOfLines={14} style={{ writingDirection: isRtl(source) ? 'rtl' : 'auto' }}>
                  {page.text}
                </T>
              </View>
            )}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

function safeHost(u: string): string {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return u;
  }
}

const styles = StyleSheet.create({
  urlBox: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
  card: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 6 },
});
