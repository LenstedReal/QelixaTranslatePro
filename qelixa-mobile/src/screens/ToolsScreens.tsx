import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader, useNavSpace } from '../components/chrome';
import { Icon, type IconName } from '../components/Icon';
import { useUI } from '../components/overlays';
import { OptionSheet } from '../components/tools/OptionSheet';
import { GlowButton, Input, Panel, ProgressBar, SecondaryButton, T } from '../components/ui';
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

/** The six tiles of the "Araçlar" reference, in its order (2 × 3). Belge / Toplu icons are white there. */
const TOOLS: ReadonlyArray<{ key: ToolKey; icon: IconName; label: string; blue: boolean }> = [
  { key: 'text', icon: 'fileText', label: 'Metin Çevirisi', blue: true },
  { key: 'voice', icon: 'mic', label: 'Sesli Çeviri', blue: true },
  { key: 'image', icon: 'image', label: 'Görsel Çeviri', blue: true },
  { key: 'doc', icon: 'file', label: 'Belge Çevirisi', blue: false },
  { key: 'web', icon: 'link', label: 'Web Sayfası Çevirisi', blue: true },
  { key: 'batch', icon: 'layers', label: 'Toplu Çeviri', blue: false },
];

export function ToolsScreen() {
  const t = useTheme();
  const nav = useNavSpace();
  const ui = useUI();
  const { navigate, reset } = useRouter();
  const app = useApp();
  // Reference mini screen: tiles 114 × 79.5 px, 17.5 px apart, rows 14.5 px apart (aspect 1.43).
  const side = t.px(37);
  const tileW = Math.floor((Math.min(t.m.W, 560) - side * 2) / 2.155);
  const gap = Math.min(t.m.W, 560) - side * 2 - tileW * 2;
  const tileH = Math.round(tileW / 1.43);
  const rowGap = Math.round(tileH * 0.182);
  const blue = t.dark ? '#45C3EC' : t.c.blue;
  const white = t.dark ? '#E9ECF0' : t.c.silver;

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
            { key: 'camera', icon: 'camera', label: 'Fotoğraf Çek', hint: 'Kamerayla yazının fotoğrafını çekin.', onPress: () => handOff('camera') },
            { key: 'library', icon: 'image', label: 'Galeriden Seç', hint: 'Telefonunuzdaki bir görseli seçin.', onPress: () => handOff('library') },
          ]}
        />,
      );
    else
      ui.present(
        <OptionSheet
          title="Sesli Çeviri"
          onClose={close}
          options={[
            { key: 'conversation', icon: 'messages', label: 'Karşılıklı Konuşma', hint: 'İki kişi kendi dilinde konuşur; çeviri sesli okunur.', onPress: () => navigate('conversation') },
            { key: 'dictate', icon: 'mic', label: 'Sesle Yazma', hint: 'Konuşun; söyledikleriniz yazıya dönüşür ve çevrilir.', onPress: () => handOff('dictate') },
          ]}
        />,
      );
  };

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Araçlar" onBack={() => reset('home')} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: side, paddingTop: t.sp(10), paddingBottom: nav.total + t.sp(8) }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gap, rowGap }}>
          {TOOLS.map((tool) => (
            <Pressable
              key={tool.key}
              accessibilityRole="button"
              accessibilityLabel={tool.label}
              onPress={() => open(tool.key)}
              style={({ pressed }) => ({
                width: tileW,
                height: tileH,
                borderRadius: t.sp(13),
                borderWidth: t.m.hair,
                borderColor: t.c.borderStrong,
                backgroundColor: t.dark ? '#080C11' : t.c.panel,
                alignItems: 'center',
                justifyContent: 'center',
                gap: t.sp(9),
                paddingHorizontal: t.sp(8),
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Icon name={tool.icon} size={t.sp(34)} color={tool.blue ? blue : white} />
              <T v="label" weight="medium" numberOfLines={2} style={{ fontSize: t.fs(12.5), lineHeight: t.fs(16), textAlign: 'center' }}>
                {tool.label}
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
  const h = Math.max(t.px(76), t.sp(32));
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
        borderRadius: t.px(22),
        borderWidth: t.m.hair,
        borderColor: t.c.borderStrong,
        backgroundColor: t.c.panel,
        paddingHorizontal: t.sp(12),
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.sp(6),
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <T v="label" style={{ flex: 1 }} numberOfLines={1}>
        {languageName(code)}
      </T>
      <Icon name="chevronDown" size={t.sp(14)} color={t.c.silver} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.px(32) }}>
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
          width: Math.max(t.px(85), t.sp(34)),
          height: h,
          borderRadius: t.px(22),
          borderWidth: t.m.hair,
          borderColor: 'rgba(40,117,184,0.75)',
          backgroundColor: t.dark ? 'rgba(40,117,184,0.10)' : 'rgba(40,117,184,0.08)',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon name="swap" size={t.sp(17)} color={t.dark ? '#5AA7EA' : t.c.blue} />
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
      style={{ flexDirection: 'row', gap: t.sp(8), alignItems: 'flex-start', borderWidth: t.m.hair, borderColor: 'rgba(215,38,56,0.5)', backgroundColor: 'rgba(215,38,56,0.08)', borderRadius: t.radius.md, padding: t.sp(10) }}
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
        contentContainerStyle={{ paddingHorizontal: t.px(37), paddingTop: t.sp(10), gap: t.sp(12), paddingBottom: insets.bottom + t.sp(20) }}
        keyboardShouldPersistTaps="handled"
      >
        <LangPair source={source} target={target} onSource={setSource} onTarget={setTarget} />
        <Panel padded={false}>
          <Input
            value={input}
            onChangeText={setInput}
            multiline
            placeholder={'Her satıra bir metin yazın.\nHer satır ayrı çevrilir.'}
            accessibilityLabel="Çevrilecek satırlar"
            style={{ minHeight: t.sp(110), padding: t.sp(12) }}
          />
        </Panel>
        <T v="caption" color={tooMany ? t.c.danger : t.c.muted}>
          {tooMany ? `${lines.length} satır var. En fazla 50 satır çevrilebilir; fazla satırları silin.` : `${lines.length} satır · en fazla 50 satır`}
        </T>
        {running ? (
          <>
            <Progress done={done} total={rows.length} unit="satır" />
            <SecondaryButton text="Durdur" icon="square" onPress={() => abort.current?.abort()} />
          </>
        ) : (
          <GlowButton label="Satırları çevir" text="Çevir" icon="refresh" onPress={run} disabled={!lines.length || tooMany} style={{ alignSelf: 'center' }} />
        )}
        {rows.length > 0 ? (
          <Panel padded={false}>
            {rows.map((r, i) => (
              <View key={i} style={{ paddingHorizontal: t.sp(12), paddingVertical: t.sp(8), gap: t.sp(2), borderTopWidth: i === 0 ? 0 : t.m.hair, borderColor: t.c.border }}>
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
                    {running ? 'Sırada…' : 'Çevrilmedi.'}
                  </T>
                )}
              </View>
            ))}
          </Panel>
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
        message: `Bu belgede ${todo.length} satır var. Uzun belgeler günlük çeviri sınırını hızla doldurabilir. İlk ${MAX_DOC_REQUESTS} satır çevrilsin mi?`,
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
      <ScrollView contentContainerStyle={{ paddingHorizontal: t.px(37), paddingTop: t.sp(10), gap: t.sp(12), paddingBottom: insets.bottom + t.sp(20) }}>
        <LangPair source={source} target={target} onSource={setSource} onTarget={setTarget} />
        <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp(10) }}>
          <Icon name="file" size={t.sp(20)} color={t.c.silver} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="body" weight="medium" numberOfLines={1}>
              {name || 'Belge seçilmedi'}
            </T>
            <T v="caption" color={t.c.muted} numberOfLines={2}>
              {name ? `${lines.length} satır · ${translatable.length} satır çevrilecek` : '.txt, .md, .srt ve .vtt dosyaları, en fazla 1 MB.'}
            </T>
          </View>
          <SecondaryButton text={name ? 'Değiştir' : 'Belge Seç'} icon="upload" onPress={pick} disabled={running} />
        </Panel>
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
              <GlowButton
                label="Belgeyi çevir"
                text={done > 0 && done < translatable.length ? 'Devam Et' : 'Çevir'}
                icon="refresh"
                onPress={start}
                disabled={translatable.length === 0 || done === translatable.length}
                style={{ alignSelf: 'center' }}
              />
            )}
            {done > 0 && !running ? (
              <View style={{ flexDirection: 'row', gap: t.sp(10) }}>
                <SecondaryButton text="Paylaş" icon="share" style={{ flex: 1 }} onPress={() => share(false)} />
                <SecondaryButton text="Çift Dilli Paylaş" icon="files" style={{ flex: 1 }} onPress={() => share(true)} />
              </View>
            ) : null}
            <Panel padded={false}>
              {lines.slice(0, 120).map((l) => (
                <View
                  key={l.index}
                  style={{ flexDirection: 'row', gap: t.sp(8), paddingHorizontal: t.sp(10), paddingVertical: t.sp(5), borderTopWidth: l.index === 0 ? 0 : t.m.hair, borderColor: t.c.border, opacity: l.translatable ? 1 : 0.55 }}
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
            </Panel>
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
