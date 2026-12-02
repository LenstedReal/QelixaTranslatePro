import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NAV_HEIGHT, PageHeader } from '../components/chrome';
import { Icon, type IconName } from '../components/Icon';
import { useUI } from '../components/overlays';
import { GlowButton, Panel, SecondaryButton, T } from '../components/ui';
import { translateText } from '../lib/api';
import { buildDocument, isAllowedDocument, MAX_DOC_BYTES, parseDocument, type DocLine } from '../lib/documentParser';
import { pickTextFile } from '../lib/files';
import { languageName } from '../lib/languages';
import { MAX_CHARS } from '../lib/validation';
import { useRouter, type RouteName } from '../navigation/router';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';

type ToolAction = { route: RouteName } | { intent: 'dictate' | 'camera' | 'library' };

const TOOLS: ReadonlyArray<{ key: string; icon: IconName; label: string; hint: string; action: ToolAction; tint?: boolean }> = [
  { key: 'text', icon: 'fileText', label: 'Metin Çevirisi', hint: 'Yaz veya yapıştır', action: { route: 'home' }, tint: true },
  { key: 'voice', icon: 'messages', label: 'Sesli Sohbet', hint: 'Karşılıklı konuşma', action: { route: 'conversation' }, tint: true },
  { key: 'camera', icon: 'camera', label: 'Kamerayla Çeviri', hint: 'Fotoğraf çek', action: { intent: 'camera' } },
  { key: 'image', icon: 'image', label: 'Görselden Çeviri', hint: 'Galeriden seç', action: { intent: 'library' } },
  { key: 'mic', icon: 'mic', label: 'Sesle Yazma', hint: 'Konuş, yazıya dönsün', action: { intent: 'dictate' } },
  { key: 'url', icon: 'link', label: 'Web Sayfası', hint: 'Adres yapıştır', action: { route: 'url' } },
  { key: 'doc', icon: 'file', label: 'Belge Çevirisi', hint: '.txt .md .srt .vtt', action: { route: 'document' } },
  { key: 'batch', icon: 'layers', label: 'Toplu Çeviri', hint: 'Satır satır', action: { route: 'batch' } },
];

export function ToolsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { navigate, reset } = useRouter();
  const app = useApp();
  const { width } = useWindowDimensions();
  const tileW = (Math.min(width, 560) - 16 * 2 - 12) / 2;
  const open = (action: ToolAction) => {
    if ('route' in action) {
      if (action.route === 'home') reset('home');
      else navigate(action.route);
      return;
    }
    app.setDraft({ intent: { kind: action.intent, at: Date.now() } });
    reset('home');
  };
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Çeviri Araçları" onBack={() => reset('home')} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: NAV_HEIGHT + insets.bottom + 30 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {TOOLS.map((tool) => (
            <Pressable
              key={tool.key}
              accessibilityRole="button"
              accessibilityLabel={`${tool.label}. ${tool.hint}`}
              onPress={() => open(tool.action)}
              style={({ pressed }) => [
                styles.tool,
                { width: tileW, borderColor: t.c.borderStrong, backgroundColor: t.c.panel, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Icon name={tool.icon} size={32} color={tool.tint ? '#4F9BE0' : t.dark ? '#D5DAE1' : t.c.silver} strokeWidth={1.5} />
              <T v="label" style={{ textAlign: 'center' }}>
                {tool.label}
              </T>
              <T v="caption" color={t.c.muted} style={{ textAlign: 'center', fontWeight: '400' }} numberOfLines={1}>
                {tool.hint}
              </T>
            </Pressable>
          ))}
        </View>
        <T v="small" color={t.c.muted} style={{ marginTop: 18, lineHeight: t.fs(19) }}>
          Mikrofon ve kamera yalnızca ilgili araca dokunduğunuzda izin ister. Fotoğraflardaki yazı telefonda okunur; fotoğraf hiçbir yere gönderilmez.
        </T>
      </ScrollView>
    </View>
  );
}

export function LangPair({ source, target, onSource, onTarget }: { source: string; target: string; onSource: (c: string) => void; onTarget: (c: string) => void }) {
  const t = useTheme();
  const ui = useUI();
  const btn = (label: string, code: string, set: (c: string) => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${languageName(code)}`}
      onPress={async () => {
        const c = await ui.pickLanguage({ title: label, selected: code });
        if (c) set(c);
      }}
      style={[styles.lang, { borderColor: t.c.borderStrong, backgroundColor: t.c.panel }]}
    >
      <T v="label" style={{ flex: 1 }} numberOfLines={1}>
        {languageName(code)}
      </T>
      <Icon name="chevronDown" size={18} color={t.c.silver} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
      {btn('Kaynak dil', source, onSource)}
      <Icon name="chevronRight" size={18} color={t.c.muted} />
      {btn('Hedef dil', target, onTarget)}
    </View>
  );
}

export function useToolLangs() {
  const { settings } = useApp();
  const [source, setSource] = useState(settings.defaultSource === 'auto' ? 'en' : settings.defaultSource);
  const [target, setTarget] = useState(settings.defaultTarget);
  return { source, setSource, target, setTarget };
}

export function BatchScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const app = useApp();
  const ui = useUI();
  const { source, setSource, target, setTarget } = useToolLangs();
  const [input, setInput] = useState('');
  const [rows, setRows] = useState<Array<{ source: string; result?: string; error?: string }>>([]);
  const [running, setRunning] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const lines = input.split('\n').map((l) => l.trim()).filter(Boolean);
  const tooMany = lines.length > 50;

  const run = async () => {
    if (!lines.length || tooMany) return;
    if (source === target) {
      ui.toast('Kaynak ve hedef dil aynı');
      return;
    }
    const ctrl = new AbortController();
    abort.current = ctrl;
    setRunning(true);
    const out: Array<{ source: string; result?: string; error?: string }> = lines.map((l) => ({ source: l }));
    setRows([...out]);
    for (let i = 0; i < out.length; i++) {
      if (ctrl.signal.aborted) break;
      const item = out[i];
      if (!item) continue;
      const res = await translateText({ baseUrl: app.apiUrl, appKey: app.appKey, text: item.source.slice(0, MAX_CHARS), sourceLang: source, targetLang: target, signal: ctrl.signal });
      out[i] = res.ok ? { source: item.source, result: res.text } : { source: item.source, error: res.message };
      setRows([...out]);
      if (!res.ok && ['CONFIG_MISSING', 'QUOTA_EXCEEDED', 'NOT_FOUND', 'UNAUTHORIZED', 'CANCELLED'].includes(res.code)) break;
    }
    setRunning(false);
  };

  const done = rows.filter((r) => r.result).length;
  const copyAll = async () => {
    await Clipboard.setStringAsync(rows.map((r) => r.result ?? '').join('\n'));
    ui.toast('Sonuçlar kopyalandı');
  };

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Toplu Çeviri" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 14, paddingBottom: insets.bottom + 28 }} keyboardShouldPersistTaps="handled">
        <LangPair source={source} target={target} onSource={setSource} onTarget={setTarget} />
        <Panel padded={false}>
          <TextInput
            value={input}
            onChangeText={setInput}
            multiline
            textAlignVertical="top"
            placeholder={'Her satıra bir ifade yazın\nGood morning\nSee you tomorrow'}
            placeholderTextColor={t.c.faint}
            accessibilityLabel="Toplu çevrilecek satırlar"
            style={{ minHeight: 150, color: t.c.text, fontSize: t.fs(16), padding: 14 }}
          />
        </Panel>
        <T v="caption" color={tooMany ? t.c.danger : t.c.muted} style={{ fontWeight: '400' }}>
          {lines.length} satır {tooMany ? '— en fazla 50 satır gönderilebilir' : '· sırayla tek tek çevrilir'}
        </T>
        {running ? (
          <SecondaryButton text={`Durdur (${done}/${rows.length})`} icon="square" onPress={() => abort.current?.abort()} />
        ) : (
          <GlowButton label="Toplu çeviriyi başlat" text="Çevir" icon="refresh" onPress={run} disabled={!lines.length || tooMany} width="100%" />
        )}
        {rows.length > 0 ? (
          <View style={{ gap: 8 }}>
            {rows.map((r, i) => (
              <View key={i} style={[styles.result, { borderColor: t.c.border, backgroundColor: t.c.panel }]}>
                <T v="small" color={t.c.muted}>
                  {r.source}
                </T>
                {r.result ? <T v="bodyStrong">{r.result}</T> : r.error ? <T v="small" color={t.c.danger}>{r.error}</T> : <T v="small" color={t.c.faint}>Bekliyor…</T>}
              </View>
            ))}
            {done > 0 && !running ? <SecondaryButton text="Sonuçları kopyala" icon="copy" onPress={copyAll} /> : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const MAX_DOC_REQUESTS = 400;

export function DocumentScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const app = useApp();
  const ui = useUI();
  const { source, setSource, target, setTarget } = useToolLangs();
  const [name, setName] = useState('');
  const [lines, setLines] = useState<DocLine[]>([]);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const pausedRef = useRef(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const translatable = lines.filter((l) => l.translatable);
  const done = translatable.filter((l) => l.status === 'done').length;

  const pick = async () => {
    const res = await pickTextFile({
      types: ['text/plain', 'text/markdown', 'application/x-subrip', 'text/vtt', 'text/*', 'application/octet-stream'],
      maxBytes: MAX_DOC_BYTES,
      accept: isAllowedDocument,
      acceptLabel: '.txt, .md, .srt, .vtt',
    });
    if (!res.ok) {
      if (!res.cancelled) setProblem(res.message);
      return;
    }
    setProblem(null);
    setName(res.file.name);
    setLines(parseDocument(res.file.text));
  };

  const start = async () => {
    if (source === target) {
      ui.toast('Kaynak ve hedef dil aynı');
      return;
    }
    const work = [...lines];
    const todo = work.filter((l) => l.translatable && l.status !== 'done');
    if (todo.length > MAX_DOC_REQUESTS) {
      const ok = await ui.confirm({
        title: 'Uzun belge',
        message: `${todo.length} satır var. Her satır ayrı bir çeviri isteğidir ve günlük kotayı hızlı tüketir. İlk ${MAX_DOC_REQUESTS} satır çevrilsin mi?`,
        confirmText: 'Devam et',
      });
      if (!ok) return;
    }
    const ctrl = new AbortController();
    abort.current = ctrl;
    pausedRef.current = false;
    setPaused(false);
    setRunning(true);
    setProblem(null);
    let sent = 0;
    for (let i = 0; i < work.length; i++) {
      const line = work[i];
      if (!line || !line.translatable || line.status === 'done') continue;
      if (sent >= MAX_DOC_REQUESTS) break;
      while (pausedRef.current && !ctrl.signal.aborted) await new Promise((r) => setTimeout(r, 200));
      if (ctrl.signal.aborted) break;
      work[i] = { ...line, status: 'translating' };
      setLines([...work]);
      const res = await translateText({ baseUrl: app.apiUrl, appKey: app.appKey, text: line.source.slice(0, MAX_CHARS), sourceLang: source, targetLang: target, signal: ctrl.signal });
      sent++;
      if (res.ok) work[i] = { ...line, status: 'done', translated: res.text };
      else {
        work[i] = { ...line, status: res.code === 'CANCELLED' ? 'idle' : 'error', error: res.message };
        if (res.code !== 'CANCELLED') setProblem(res.message);
        if (['CONFIG_MISSING', 'QUOTA_EXCEEDED', 'NOT_FOUND', 'UNAUTHORIZED', 'CANCELLED', 'RATE_LIMITED'].includes(res.code)) {
          setLines([...work]);
          break;
        }
      }
      setLines([...work]);
    }
    setRunning(false);
  };

  const share = async (bilingual: boolean) => {
    await Share.share({ title: name, message: buildDocument(lines, bilingual) }).catch(() => undefined);
  };

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Belge Çevirisi" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 14, paddingBottom: insets.bottom + 28 }}>
        <LangPair source={source} target={target} onSource={setSource} onTarget={setTarget} />
        <SecondaryButton text={name ? `Dosya: ${name}` : 'Belge seç (.txt .md .srt .vtt)'} icon="upload" onPress={pick} disabled={running} />
        <T v="caption" color={t.c.muted} style={{ fontWeight: '400', lineHeight: t.fs(17) }}>
          Altyazı zaman damgaları, sıra numaraları, Markdown işaretleri ve kod blokları korunur; yalnızca metin satırları çevrilir. En fazla 1 MB.
        </T>
        {problem ? (
          <View style={[styles.result, { borderColor: 'rgba(215,38,56,0.5)', backgroundColor: 'rgba(215,38,56,0.08)' }]}>
            <T v="small">{problem}</T>
          </View>
        ) : null}
        {lines.length > 0 ? (
          <>
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T v="caption" color={t.c.silver}>
                  {done}/{translatable.length} satır çevrildi
                </T>
                <T v="caption" color={t.c.muted}>
                  toplam {lines.length} satır
                </T>
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: t.dark ? '#22272F' : t.c.surface, overflow: 'hidden' }}>
                <View style={{ height: 6, width: `${translatable.length ? (done / translatable.length) * 100 : 0}%`, backgroundColor: t.c.accent }} />
              </View>
            </View>
            {running ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <SecondaryButton
                  text={paused ? 'Devam et' : 'Duraklat'}
                  icon={paused ? 'play' : 'pause'}
                  style={{ flex: 1 }}
                  onPress={() => {
                    pausedRef.current = !pausedRef.current;
                    setPaused(pausedRef.current);
                  }}
                />
                <SecondaryButton text="Durdur" icon="square" style={{ flex: 1 }} onPress={() => abort.current?.abort()} />
              </View>
            ) : (
              <GlowButton
                label="Belgeyi çevir"
                text={done > 0 && done < translatable.length ? 'Kaldığı yerden devam et' : 'Belgeyi çevir'}
                icon="refresh"
                onPress={start}
                disabled={translatable.length === 0 || done === translatable.length}
                width="100%"
              />
            )}
            {done > 0 && !running ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <SecondaryButton text="Çeviriyi paylaş" icon="share" style={{ flex: 1 }} onPress={() => share(false)} />
                <SecondaryButton text="Çift dilli" icon="files" style={{ flex: 1 }} onPress={() => share(true)} />
              </View>
            ) : null}
            <View style={{ gap: 6 }}>
              {lines.slice(0, 120).map((l) => (
                <View key={l.index} style={[styles.line, { borderColor: t.c.border, opacity: l.translatable ? 1 : 0.55 }]}>
                  <T v="caption" color={t.c.faint} style={{ width: 34, fontWeight: '400' }}>
                    {l.index + 1}
                  </T>
                  <View style={{ flex: 1 }}>
                    <T v="small" color={l.translatable ? t.c.silver : t.c.muted}>
                      {l.source || ' '}
                    </T>
                    {l.translatable && l.translated ? <T v="small" style={{ fontWeight: '600' }}>{l.prefix}{l.translated}</T> : null}
                    {l.status === 'error' && l.error ? <T v="caption" color={t.c.danger} style={{ fontWeight: '400' }}>{l.error}</T> : null}
                  </View>
                </View>
              ))}
              {lines.length > 120 ? (
                <T v="caption" color={t.c.muted} style={{ textAlign: 'center', fontWeight: '400' }}>
                  Önizlemede ilk 120 satır gösteriliyor.
                </T>
              ) : null}
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tool: { aspectRatio: 1.15, borderWidth: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 10 },
  lang: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center' },
  result: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 4 },
  line: { flexDirection: 'row', gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
});
