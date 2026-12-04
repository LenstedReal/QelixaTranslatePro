import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader, useNavSpace } from '../components/chrome';
import { Icon, type IconName } from '../components/Icon';
import { useUI } from '../components/overlays';
import { OptionSheet } from '../components/tools/OptionSheet';
import { Card } from '../components/tools/Clean';
import { Input, PrimaryButton, ProgressBar, SecondaryButton, T } from '../components/ui';
import { translateText } from '../lib/api';
import { buildDocument, isAllowedDocument, MAX_DOC_BYTES, parseDocument, type DocLine } from '../lib/documentParser';
import { pickTextFile } from '../lib/files';
import { languageName } from '../lib/languages';
import { MAX_CHARS } from '../lib/validation';
import { useRouter } from '../navigation/router';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';

/** Ensures a message read from elsewhere ends like a sentence (§11). */
function sentence(m: string): string {
  const s = m.trim();
  return /[.…?]$/.test(s) ? s : `${s}.`;
}

type ToolKey = 'text' | 'voice' | 'image' | 'doc' | 'web' | 'batch';

/** The six tools, each with one short line (§14 clean grid). */
const TOOLS: ReadonlyArray<{ key: ToolKey; icon: IconName; label: string; hint: string }> = [
  { key: 'text', icon: 'fileText', label: 'Metin', hint: 'Yazarak çevirin' },
  { key: 'voice', icon: 'mic', label: 'Ses', hint: 'Konuşma ve sesle yazma' },
  { key: 'image', icon: 'image', label: 'Görsel', hint: 'Fotoğraftaki metni çevirin' },
  { key: 'doc', icon: 'file', label: 'Belge', hint: '.txt, .md, .srt, .vtt' },
  { key: 'web', icon: 'link', label: 'Web sayfası', hint: 'Bağlantıyı yapıştırın' },
  { key: 'batch', icon: 'layers', label: 'Toplu çeviri', hint: 'Satır satır, en fazla 50' },
];

export function ToolsScreen() {
  const t = useTheme();
  const nav = useNavSpace();
  const ui = useUI();
  const { navigate, reset } = useRouter();
  const app = useApp();
  const side = t.sp(16);
  const gap = t.sp(12);
  const tileW = Math.floor((Math.min(t.m.W, 560) - side * 2 - gap) / 2);

  const handOff = (kind: 'dictate' | 'camera' | 'library') => {
    app.setDraft({ intent: { kind, at: Date.now() } });
    reset('home');
  };
  const close = () => ui.present(null);

  const open = (key: ToolKey) => {
    if (key === 'text') reset('home');
    else if (key === 'doc') navigate('document');
    else if (key === 'web') navigate('url');
    else if (key === 'batch') navigate('batch');
    else if (key === 'image')
      ui.present(
        <OptionSheet
          title="Görsel Çeviri"
          onClose={close}
          options={[
            { key: 'camera', icon: 'camera', label: 'Fotoğraf Çek', onPress: () => handOff('camera') },
            { key: 'library', icon: 'image', label: 'Galeriden Seç', onPress: () => handOff('library') },
          ]}
        />,
      );
    else
      ui.present(
        <OptionSheet
          title="Sesli Çeviri"
          onClose={close}
          options={[
            { key: 'conversation', icon: 'messages', label: 'Karşılıklı Konuşma', hint: 'İki dil arasında sesli sohbet.', onPress: () => navigate('conversation') },
            { key: 'dictate', icon: 'mic', label: 'Sesle Yazma', onPress: () => handOff('dictate') },
          ]}
        />,
      );
  };

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Araçlar" onBack={() => reset('home')} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: side, paddingTop: t.sp(12), paddingBottom: nav.total + t.sp(16) }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
          {TOOLS.map((tool) => (
            <Pressable
              key={tool.key}
              accessibilityRole="button"
              accessibilityLabel={tool.label}
              accessibilityHint={tool.hint}
              onPress={() => open(tool.key)}
              style={({ pressed }) => ({
                width: tileW,
                minHeight: t.sp(116),
                borderRadius: t.sp(16),
                backgroundColor: pressed ? t.c.panelHi : t.c.panel,
                padding: t.sp(16),
                gap: t.sp(6),
              })}
            >
              <Icon name={tool.icon} size={t.sp(24)} color={t.c.accent} />
              <View style={{ flex: 1 }} />
              <T v="heading" numberOfLines={1} style={{ fontSize: t.fs(16) }}>
                {tool.label}
              </T>
              <T v="small" color={t.c.muted} numberOfLines={2} style={{ fontSize: t.fs(13) }}>
                {tool.hint}
              </T>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

/** Language pills + swap of the home reference (pills 359 × 76 px, swap 85 px, r ≈ 22 px). */
export function LangPair({ source, target, onSource, onTarget }: { source: string; target: string; onSource: (c: string) => void; onTarget: (c: string) => void }) {
  const t = useTheme();
  const ui = useUI();
  const h = t.sp(48);
  const btn = (label: string, code: string, set: (c: string) => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${languageName(code)}`}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={async () => {
        const c = await ui.pickLanguage({ title: label, selected: code });
        if (c) set(c);
      }}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        height: h,
        borderRadius: t.sp(14),
        backgroundColor: pressed ? t.c.panelHi : t.c.panel,
        paddingHorizontal: t.sp(14),
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.sp(6),
      })}
    >
      <T v="label" style={{ flex: 1, fontSize: t.fs(15) }} numberOfLines={1}>
        {languageName(code)}
      </T>
      <Icon name="chevronDown" size={t.sp(14)} color={t.c.silver} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp(8) }}>
      {btn('Kaynak dil', source, onSource)}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dilleri değiştir"
        hitSlop={6}
        onPress={() => {
          onSource(target);
          onTarget(source);
        }}
        style={({ pressed }) => ({
          width: h,
          height: h,
          borderRadius: h / 2,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon name="swap" size={t.sp(20)} color={t.c.silver} />
      </Pressable>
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

/** Progress line of the UI kit: "3/10 satır çevrildi … %30" over the thin red bar. */
function Progress({ done, total, unit }: { done: number; total: number; unit: string }) {
  const t = useTheme();
  const v = total ? done / total : 0;
  return (
    <View style={{ gap: t.sp(6) }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T v="caption" color={t.c.silver}>
          {done}/{total} {unit} çevrildi
        </T>
        <T v="caption" color={t.c.muted}>
          %{Math.round(v * 100)}
        </T>
      </View>
      <ProgressBar value={v} />
    </View>
  );
}

function Notice({ text }: { text: string }) {
  const t = useTheme();
  return (
    <View
      accessibilityRole="alert"
      style={{ flexDirection: 'row', gap: t.sp(10), alignItems: 'flex-start', backgroundColor: t.dark ? 'rgba(255,90,102,0.10)' : 'rgba(200,30,48,0.07)', borderRadius: t.sp(12), padding: t.sp(14) }}
    >
      <Icon name="alert" size={t.sp(15)} color={t.c.danger} />
      <T v="small" style={{ flex: 1 }}>
        {text}
      </T>
    </View>
  );
}

const STOP_CODES = ['CONFIG_MISSING', 'QUOTA_EXCEEDED', 'NOT_FOUND', 'UNAUTHORIZED', 'CANCELLED', 'RATE_LIMITED'];
/** Consecutive failed lines after which a run stops instead of failing every remaining line. */
const MAX_FAILS_IN_A_ROW = 3;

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
      ui.toast('Kaynak ve hedef dil aynı. Farklı bir dil seçin.');
      return;
    }
    const ctrl = new AbortController();
    abort.current = ctrl;
    setRunning(true);
    const out: Array<{ source: string; result?: string; error?: string }> = lines.map((l) => ({ source: l }));
    setRows([...out]);
    let fails = 0;
    for (let i = 0; i < out.length; i++) {
      if (ctrl.signal.aborted) break;
      const item = out[i];
      if (!item) continue;
      const res = await translateText({ baseUrl: app.apiUrl, appKey: app.appKey, text: item.source.slice(0, MAX_CHARS), sourceLang: source, targetLang: target, signal: ctrl.signal });
      out[i] = res.ok ? { source: item.source, result: res.text } : { source: item.source, error: res.code === 'CANCELLED' ? undefined : res.message };
      setRows([...out]);
      fails = res.ok ? 0 : fails + 1;
      if (!res.ok && (STOP_CODES.includes(res.code) || fails >= MAX_FAILS_IN_A_ROW)) break;
    }
    setRunning(false);
  };

  const done = rows.filter((r) => r.result !== undefined).length;
  const results = rows.map((r) => r.result ?? '').join('\n');
  const copyAll = async () => {
    await Clipboard.setStringAsync(results);
    ui.toast('Çeviriler kopyalandı.');
  };

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Toplu Çeviri" />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: t.sp(16), paddingTop: t.sp(12), gap: t.sp(16), paddingBottom: insets.bottom + t.sp(20) }}
        keyboardShouldPersistTaps="handled"
      >
        <LangPair source={source} target={target} onSource={setSource} onTarget={setTarget} />
        <Card padded={false}>
          <Input
            value={input}
            onChangeText={setInput}
            multiline
            placeholder="Her satıra bir metin yazın"
            accessibilityLabel="Çevrilecek satırlar"
            style={{ minHeight: t.sp(140), padding: t.sp(16), fontSize: t.fs(17) }}
          />
        </Card>
        <T v="caption" color={tooMany ? t.c.danger : t.c.muted}>
          {tooMany ? `En fazla 50 satır çevrilebilir. ${lines.length - 50} satırı silin.` : `${lines.length} / 50 satır`}
        </T>
        {running ? (
          <>
            <Progress done={done} total={rows.length} unit="satır" />
            <SecondaryButton text="Durdur" icon="square" onPress={() => abort.current?.abort()} />
          </>
        ) : (
          <PrimaryButton text="Çevir" icon="refresh" onPress={run} disabled={!lines.length || tooMany} style={{ minHeight: t.sp(48), borderRadius: t.sp(14) }} />
        )}
        {rows.length > 0 ? (
          <Card padded={false}>
            {rows.map((r, i) => (
              <View key={i} style={{ paddingHorizontal: t.sp(16), paddingVertical: t.sp(12), minHeight: t.sp(52), gap: t.sp(4), borderTopWidth: i === 0 ? 0 : t.m.hair, borderColor: t.c.border }}>
                <T v="small" color={t.c.muted}>
                  {r.source}
                </T>
                {r.result !== undefined ? (
                  <T v="body" selectable>
                    {r.result}
                  </T>
                ) : r.error ? (
                  <T v="small" color={t.c.danger}>
                    {r.error}
                  </T>
                ) : (
                  <T v="small" color={t.c.faint}>
                    {running ? 'Sırada…' : 'Çevrilemedi.'}
                  </T>
                )}
              </View>
            ))}
          </Card>
        ) : null}
        {done > 0 && !running ? (
          <View style={{ flexDirection: 'row', gap: t.sp(10) }}>
            <SecondaryButton text="Kopyala" icon="copy" onPress={copyAll} style={{ flex: 1 }} />
            <SecondaryButton text="Paylaş" icon="share" onPress={() => void Share.share({ message: results }).catch(() => undefined)} style={{ flex: 1 }} />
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
      acceptLabel: '.txt, .md, .srt ve .vtt dosyaları',
    });
    if (!res.ok) {
      if (!res.cancelled) setProblem(sentence(res.message));
      return;
    }
    setProblem(null);
    setName(res.file.name);
    setLines(parseDocument(res.file.text));
  };

  const start = async () => {
    if (source === target) {
      ui.toast('Kaynak ve hedef dil aynı. Farklı bir dil seçin.');
      return;
    }
    const work = [...lines];
    const todo = work.filter((l) => l.translatable && l.status !== 'done');
    if (todo.length > MAX_DOC_REQUESTS) {
      const ok = await ui.confirm({
        title: 'Uzun Belge',
        message: `Bu belgede ${todo.length} satır var. İlk ${MAX_DOC_REQUESTS} satır çevrilsin mi?`,
        confirmText: 'Çevir',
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
    let fails = 0;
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
      if (res.ok) {
        fails = 0;
        work[i] = { ...line, status: 'done', translated: res.text };
      } else {
        fails++;
        work[i] = { ...line, status: res.code === 'CANCELLED' ? 'idle' : 'error', error: res.message };
        if (res.code !== 'CANCELLED') setProblem(res.message);
        if (STOP_CODES.includes(res.code) || fails >= MAX_FAILS_IN_A_ROW) {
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
      <ScrollView contentContainerStyle={{ paddingHorizontal: t.sp(16), paddingTop: t.sp(12), gap: t.sp(16), paddingBottom: insets.bottom + t.sp(20) }}>
        <LangPair source={source} target={target} onSource={setSource} onTarget={setTarget} />
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp(14) }}>
          <Icon name="file" size={t.sp(22)} color={t.c.muted} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="body" weight="medium" numberOfLines={1}>
              {name || 'Belge seçin'}
            </T>
            <T v="caption" color={t.c.muted} numberOfLines={2}>
              {name ? `${translatable.length} satır` : '.txt, .md, .srt ve .vtt dosyaları, en fazla 1 MB.'}
            </T>
          </View>
          <SecondaryButton text={name ? 'Değiştir' : 'Belge Seç'} icon="upload" onPress={pick} disabled={running} />
        </Card>
        <T v="caption" color={t.c.muted}>
          Altyazı zamanları, sıra numaraları, Markdown işaretleri ve kod blokları korunur; yalnızca metin satırları çevrilir.
        </T>
        {problem ? <Notice text={problem} /> : null}
        {lines.length > 0 ? (
          <>
            <Progress done={done} total={translatable.length} unit="satır" />
            {running ? (
              <View style={{ flexDirection: 'row', gap: t.sp(10) }}>
                <SecondaryButton
                  text={paused ? 'Devam Et' : 'Duraklat'}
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
              <PrimaryButton
                text={done > 0 && done < translatable.length ? 'Devam Et' : 'Çevir'}
                icon="refresh"
                onPress={start}
                disabled={translatable.length === 0 || done === translatable.length}
                style={{ minHeight: t.sp(48), borderRadius: t.sp(14) }}
              />
            )}
            {done > 0 && !running ? (
              <View style={{ flexDirection: 'row', gap: t.sp(10) }}>
                <SecondaryButton text="Paylaş" icon="share" style={{ flex: 1 }} onPress={() => share(false)} />
                <SecondaryButton text="Çift Dilli Paylaş" icon="files" style={{ flex: 1 }} onPress={() => share(true)} />
              </View>
            ) : null}
            <Card padded={false}>
              {lines.slice(0, 120).map((l) => (
                <View
                  key={l.index}
                  style={{ flexDirection: 'row', gap: t.sp(8), paddingHorizontal: t.sp(14), paddingVertical: t.sp(8), borderTopWidth: l.index === 0 ? 0 : t.m.hair, borderColor: t.c.border, opacity: l.translatable ? 1 : 0.55 }}
                >
                  <T v="caption" color={t.c.faint} style={{ width: t.sp(28) }}>
                    {l.index + 1}
                  </T>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T v="small" color={l.translatable ? t.c.silver : t.c.muted}>
                      {l.source || ' '}
                    </T>
                    {l.translatable && l.translated ? (
                      <T v="small" weight="semibold">
                        {l.prefix}
                        {l.translated}
                      </T>
                    ) : null}
                    {l.status === 'error' && l.error ? (
                      <T v="caption" color={t.c.danger}>
                        {l.error}
                      </T>
                    ) : null}
                  </View>
                </View>
              ))}
            </Card>
            {lines.length > 120 ? (
              <T v="caption" color={t.c.muted} style={{ textAlign: 'center' }}>
                Önizlemede ilk 120 satır gösteriliyor; paylaşılan belge tamamını içerir.
              </T>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
