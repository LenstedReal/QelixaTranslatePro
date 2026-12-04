import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader } from '../components/chrome';
import { Icon } from '../components/Icon';
import { useUI } from '../components/overlays';
import { ReportSheet } from '../components/ReportSheet';
import { EmptyState, IconButton, PulseDot, T } from '../components/ui';
import { useDictation, useSpeaker } from '../hooks/useVoice';
import { translateText } from '../lib/api';
import { AUTO, isRtl, languageName } from '../lib/languages';
import { newId } from '../lib/model';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';

type Side = 'a' | 'b';

interface Turn {
  id: string;
  side: Side;
  source: string;
  from: string;
  to: string;
  translated?: string;
  error?: string;
  pending: boolean;
}

/**
 * Face-to-face conversation: each person taps the button of their own language, speaks, and the
 * app writes the translation and reads it aloud in the other language.
 */
export function ConversationScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const app = useApp();
  const ui = useUI();
  const speaker = useSpeaker();
  const dict = useDictation('conversation');
  const initialA = app.settings.defaultTarget === 'tr' ? 'tr' : app.settings.defaultTarget;
  const initialB = app.settings.defaultSource !== AUTO && app.settings.defaultSource !== initialA ? app.settings.defaultSource : initialA === 'en' ? 'tr' : 'en';
  const [langA, setLangA] = useState(initialA);
  const [langB, setLangB] = useState(initialB);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [live, setLive] = useState<{ side: Side; text: string } | null>(null);
  const [activeSide, setActiveSide] = useState<Side | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  useEffect(() => {
    if (!dict.listening) setActiveSide(null);
  }, [dict.listening]);

  const update = (id: string, patch: Partial<Turn>) => setTurns((ts) => ts.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  const addTurn = async (side: Side, text: string, from: string, to: string) => {
    const id = newId();
    setTurns((ts) => [...ts, { id, side, source: text, from, to, pending: true }]);
    const res = await translateText({ baseUrl: app.apiUrl, appKey: app.appKey, text, sourceLang: from, targetLang: to });
    if (!alive.current) return;
    if (!res.ok) {
      update(id, { pending: false, error: res.message });
      return;
    }
    update(id, { pending: false, translated: res.text });
    if (app.settings.saveHistory) app.addHistory({ source: text, translated: res.text, sourceLang: from, targetLang: to, favorite: false });
    if (app.settings.conversationAutoSpeak) speaker.speak(`conv-${id}`, res.text, to);
  };

  const listen = async (side: Side) => {
    if (dict.listening) {
      if (activeSide === side) {
        dict.stop();
        return;
      }
      dict.abort();
    }
    speaker.stop();
    const from = side === 'a' ? langA : langB;
    const to = side === 'a' ? langB : langA;
    setActiveSide(side);
    setLive({ side, text: '' });
    const ok = await dict.start(from, {
      onPartial: (text) => setLive({ side, text }),
      onFinal: (text) => {
        setLive(null);
        setActiveSide(null);
        void addTurn(side, text, from, to);
      },
      onError: (m) => {
        setLive(null);
        setActiveSide(null);
        ui.toast(m);
      },
    });
    if (!ok) {
      setLive(null);
      setActiveSide(null);
    }
  };

  const pick = async (side: Side) => {
    const current = side === 'a' ? langA : langB;
    const code = await ui.pickLanguage({ title: side === 'a' ? 'Birinci kişinin dili' : 'İkinci kişinin dili', selected: current });
    if (!code || code === current) return;
    const other = side === 'a' ? langB : langA;
    if (code === other) {
      // picking the other person's language swaps the pair
      setLangA(side === 'a' ? code : current);
      setLangB(side === 'a' ? current : code);
      return;
    }
    if (side === 'a') setLangA(code);
    else setLangB(code);
  };

  const clear = async () => {
    if (!turns.length) return;
    const ok = await ui.confirm({ title: 'Konuşma temizlensin mi?', message: 'Bu ekrandaki konuşma silinir. Geçmişe kaydedilen çeviriler kalır.', confirmText: 'Temizle', destructive: true });
    if (ok) {
      speaker.stop();
      setTurns([]);
    }
  };

  const copy = async (text: string) => {
    await Clipboard.setStringAsync(text);
    ui.toast('Kopyalandı.');
  };

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Karşılıklı Konuşma" right={<IconButton icon="trash" label="Konuşmayı temizle" variant="ghost" color={t.c.text} iconSize={t.sp(18)} onPress={clear} disabled={!turns.length} />} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.px(32), paddingHorizontal: t.px(37), paddingTop: t.sp(4), paddingBottom: t.sp(8) }}>
        <LangButton code={langA} tone="blue" onPress={() => pick('a')} label="Birinci kişinin dili" />
        <IconButton
          icon="swap"
          label="Dilleri değiştir"
          onPress={() => {
            setLangA(langB);
            setLangB(langA);
          }}
          size={Math.max(t.px(85), t.sp(34))}
          color={t.dark ? '#5AA7EA' : t.c.blue}
        />
        <LangButton code={langB} tone="red" onPress={() => pick('b')} label="İkinci kişinin dili" />
      </View>

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: t.px(37), paddingVertical: t.sp(10), gap: t.sp(10), flexGrow: 1 }}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {turns.length === 0 && !live ? (
          <EmptyState
            icon="messages"
            title="Konuşmaya başlayın"
            text="Sırası gelen kişi kendi dilinin düğmesine dokunup konuşur. Çeviri yazılır ve karşı tarafın dilinde sesli okunur."
          />
        ) : null}
        {turns.map((turn) => {
          const key = `conv-${turn.id}`;
          const playing = speaker.isActive(key);
          return (
            <View key={turn.id} style={[styles.bubble, turn.side === 'a' ? styles.left : styles.right, bubbleColors(t, turn.side)]}>
              <T v="caption" color={t.c.muted} weight="regular">
                {languageName(turn.from)} → {languageName(turn.to)}
              </T>
              <T v="small" color={t.c.silver} style={{ writingDirection: isRtl(turn.from) ? 'rtl' : 'auto' }}>
                {turn.source}
              </T>
              {turn.pending ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator size="small" color={t.c.silver} />
                  <T v="small" color={t.c.muted}>
                    Çevriliyor…
                  </T>
                </View>
              ) : turn.error ? (
                <T v="small" color={t.c.danger}>
                  {turn.error}
                </T>
              ) : (
                <>
                  <T selectable v="input" weight="medium" style={{ fontSize: t.fs(15.5), lineHeight: t.fs(22), writingDirection: isRtl(turn.to) ? 'rtl' : 'auto' }}>
                    {turn.translated}
                  </T>
                  <View style={{ flexDirection: 'row', gap: 6, alignSelf: turn.side === 'a' ? 'flex-start' : 'flex-end' }}>
                    <IconButton
                      icon={playing && !speaker.isLoading(key) ? 'square' : 'volume'}
                      label={playing ? 'Okumayı durdur' : 'Çeviriyi dinle'}
                      size={t.sp(26)}
                      variant="ghost"
                      active={playing}
                      onPress={() => turn.translated && speaker.speak(key, turn.translated, turn.to)}
                    />
                    <IconButton icon="copy" label="Çeviriyi kopyala" size={t.sp(26)} variant="ghost" onPress={() => turn.translated && copy(turn.translated)} />
                    <IconButton
                      icon="flag"
                      label="Çeviriyi bildir"
                      size={t.sp(26)}
                      variant="ghost"
                      onPress={() =>
                        ui.present(
                          <ReportSheet
                            target={{ source: turn.source, translated: turn.translated ?? '', sourceLang: turn.from, targetLang: turn.to }}
                            onClose={() => ui.present(null)}
                          />,
                        )
                      }
                    />
                  </View>
                </>
              )}
            </View>
          );
        })}
        {live ? (
          <View style={[styles.bubble, live.side === 'a' ? styles.left : styles.right, bubbleColors(t, live.side), { opacity: 0.9 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <PulseDot color={t.c.accent} />
              <T v="caption" color={t.c.muted}>
                {dict.snap.status === 'starting' ? 'Mikrofon açılıyor…' : `Dinleniyor · ${languageName(live.side === 'a' ? langA : langB)}`}
              </T>
            </View>
            <T v="body">{live.text || '…'}</T>
          </View>
        ) : null}
      </ScrollView>

      <View style={{ paddingHorizontal: t.px(37), paddingTop: t.sp(8), paddingBottom: insets.bottom + t.sp(8), gap: t.sp(6) }}>
        <View style={{ flexDirection: 'row', gap: t.sp(10) }}>
          <MicButton code={langA} tone="blue" active={activeSide === 'a'} onPress={() => listen('a')} />
          <MicButton code={langB} tone="red" active={activeSide === 'b'} onPress={() => listen('b')} />
        </View>
        <T v="caption" color={t.c.faint} weight="regular" style={{ textAlign: 'center' }}>
          Çeviriler yapay zekâ ile yapılır; önemli metinleri doğrulayın.
        </T>
      </View>
    </View>
  );
}

function bubbleColors(t: ReturnType<typeof useTheme>, side: Side) {
  return side === 'a'
    ? { borderColor: 'rgba(40,117,184,0.45)', backgroundColor: t.dark ? 'rgba(40,117,184,0.10)' : 'rgba(40,117,184,0.07)' }
    : { borderColor: 'rgba(215,38,56,0.45)', backgroundColor: t.dark ? 'rgba(215,38,56,0.09)' : 'rgba(215,38,56,0.06)' };
}

function LangButton({ code, tone, onPress, label }: { code: string; tone: 'blue' | 'red'; onPress: () => void; label: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${languageName(code)}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.lang,
        { minHeight: Math.max(t.px(76), t.sp(32)), borderRadius: t.px(22), paddingHorizontal: t.sp(12), borderWidth: t.m.hair, borderColor: tone === 'blue' ? 'rgba(40,117,184,0.6)' : 'rgba(215,38,56,0.6)', backgroundColor: t.c.panel, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <T v="label" numberOfLines={1} style={{ flex: 1 }}>
        {languageName(code)}
      </T>
      <Icon name="chevronDown" size={t.sp(14)} color={t.c.silver} />
    </Pressable>
  );
}

function MicButton({ code, tone, active, onPress }: { code: string; tone: 'blue' | 'red'; active: boolean; onPress: () => void }) {
  const t = useTheme();
  const color = tone === 'blue' ? '#2875B8' : '#D72638';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={active ? 'Dinlemeyi bitir' : `${languageName(code)} konuş`}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.mic,
        { height: t.sp(56), borderRadius: t.radius.xl, gap: t.sp(4), borderColor: color, backgroundColor: active ? color : t.dark ? 'rgba(255,255,255,0.03)' : t.c.panel, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Icon name={active ? 'square' : 'mic'} size={t.sp(20)} color={active ? '#FFFFFF' : color} strokeWidth={1.9} />
      <T v="label" color={active ? '#FFFFFF' : t.c.text} numberOfLines={1}>
        {active ? 'Bitir' : languageName(code)}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lang: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  bubble: { maxWidth: '88%', borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9, gap: 4 },
  left: { alignSelf: 'flex-start', borderTopLeftRadius: 6 },
  right: { alignSelf: 'flex-end', borderTopRightRadius: 6 },
  mic: { flex: 1, borderWidth: 1.2, alignItems: 'center', justifyContent: 'center' },
});
