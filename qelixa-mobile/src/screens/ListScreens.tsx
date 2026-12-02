import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader } from '../components/chrome';
import { Icon } from '../components/Icon';
import { useUI } from '../components/overlays';
import { EmptyState, IconButton, T } from '../components/ui';
import { shortCode } from '../lib/languages';
import { formatDate, type HistoryItem } from '../lib/storage';
import { useRouter } from '../navigation/router';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';

function useFiltered(items: HistoryItem[], query: string) {
  return useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (!q) return items;
    return items.filter(
      (i) => i.source.toLocaleLowerCase('tr-TR').includes(q) || i.translated.toLocaleLowerCase('tr-TR').includes(q),
    );
  }, [items, query]);
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const t = useTheme();
  return (
    <View style={[styles.search, { borderColor: t.c.borderStrong, backgroundColor: t.c.panel }]}>
      <Icon name="search" size={19} color={t.c.muted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={t.c.faint}
        autoFocus
        style={{ flex: 1, color: t.c.text, fontSize: t.fs(15), paddingVertical: 11 }}
        accessibilityLabel={placeholder}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Aramayı temizle" onPress={() => onChange('')} hitSlop={8}>
          <Icon name="x" size={18} color={t.c.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

function ItemCard({ item, trailing, onPress, onLongPress }: { item: HistoryItem; trailing: ReactNode; onPress: () => void; onLongPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.source} → ${item.translated}`}
      accessibilityHint="Çeviricide açar"
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.card, { borderColor: t.c.borderStrong, backgroundColor: t.c.panel, opacity: pressed ? 0.75 : 1 }]}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <T v="caption" color={t.c.muted}>
          {shortCode(item.sourceLang)} → {shortCode(item.targetLang)} · {formatDate(item.createdAt)}
        </T>
        <T v="small" color={t.c.silver} numberOfLines={1}>
          {item.source}
        </T>
        <T v="bodyStrong" numberOfLines={2}>
          {item.translated}
        </T>
      </View>
      {trailing}
    </Pressable>
  );
}

function useOpenInTranslator() {
  const { setDraft } = useApp();
  const { reset } = useRouter();
  return (item: HistoryItem) => {
    setDraft({
      sourceLang: item.sourceLang,
      targetLang: item.targetLang,
      text: item.source,
      result: item.translated,
      resultFor: item.source.trim(),
      resultSource: item.sourceLang,
      recordId: item.id,
    });
    reset('home');
  };
}

export function HistoryScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const app = useApp();
  const ui = useUI();
  const open = useOpenInTranslator();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const items = useFiltered(app.history, query);

  const clearAll = async () => {
    const ok = await ui.confirm({
      title: 'Geçmiş temizlensin mi?',
      message: 'Bu cihazdaki çeviri geçmişi silinecek. Kaydedilenler (yıldızlılar) korunur.',
      confirmText: 'Temizle',
      destructive: true,
    });
    if (ok) {
      app.clearHistory(true);
      ui.toast('Geçmiş temizlendi');
    }
  };

  const remove = async (item: HistoryItem) => {
    const ok = await ui.confirm({ title: 'Kayıt silinsin mi?', message: item.source.slice(0, 120), confirmText: 'Sil', destructive: true });
    if (ok) app.removeHistory(item.id);
  };

  return (
    <View style={{ flex: 1 }}>
      <PageHeader
        title="Geçmiş"
        right={
          <>
            <IconButton icon="search" label="Geçmişte ara" variant="ghost" active={searching} onPress={() => { setSearching((v) => !v); setQuery(''); }} />
            <IconButton icon="trash" label="Geçmişi temizle" variant="ghost" disabled={!app.history.some((h) => !h.favorite)} onPress={clearAll} />
          </>
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 10, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
        {searching ? <SearchBox value={query} onChange={setQuery} placeholder="Geçmişte ara" /> : null}
        {items.length === 0 ? (
          <EmptyState
            icon="history"
            title={query ? 'Eşleşen kayıt yok' : 'Henüz geçmiş yok'}
            text={query ? 'Farklı bir kelime deneyin.' : 'Yaptığınız çeviriler yalnızca bu cihazda saklanır.'}
          />
        ) : (
          items.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              onPress={() => open(item)}
              onLongPress={() => remove(item)}
              trailing={<Icon name="chevronRight" size={20} color={t.c.muted} />}
            />
          ))
        )}
        {items.length > 0 ? (
          <T v="caption" color={t.c.faint} style={{ textAlign: 'center', marginTop: 4, fontWeight: '400' }}>
            Silmek için kayda basılı tutun.
          </T>
        ) : null}
      </ScrollView>
    </View>
  );
}

export function SavedScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const app = useApp();
  const ui = useUI();
  const open = useOpenInTranslator();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const favorites = useMemo(() => app.history.filter((h) => h.favorite), [app.history]);
  const items = useFiltered(favorites, query);

  return (
    <View style={{ flex: 1 }}>
      <PageHeader
        title="Kaydedilenler"
        right={
          <IconButton icon="search" label="Kaydedilenlerde ara" variant="ghost" active={searching} onPress={() => { setSearching((v) => !v); setQuery(''); }} />
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 10, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
        {searching ? <SearchBox value={query} onChange={setQuery} placeholder="Kaydedilenlerde ara" /> : null}
        {items.length === 0 ? (
          <EmptyState
            icon="star"
            title={query ? 'Eşleşen kayıt yok' : 'Henüz kaydedilen yok'}
            text={query ? 'Farklı bir kelime deneyin.' : 'Çeviri sonucundaki yıldıza dokunarak sık kullandıklarınızı burada toplayın.'}
          />
        ) : (
          items.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              onPress={() => open(item)}
              trailing={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Kaydedilenlerden çıkar"
                  hitSlop={10}
                  onPress={() => {
                    app.toggleFavorite(item.id);
                    ui.toast('Kaydedilenlerden çıkarıldı');
                  }}
                  style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="star" size={21} color={t.c.accent} fill={t.c.accent} />
                </Pressable>
              }
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
  card: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
});
