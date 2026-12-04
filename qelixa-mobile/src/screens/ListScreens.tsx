import { memo, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader } from '../components/chrome';
import { Icon } from '../components/Icon';
import { useUI } from '../components/overlays';
import { OptionSheet } from '../components/tools/OptionSheet';
import { Empty, RowDivider } from '../components/tools/Clean';
import { IconButton, SearchField, T } from '../components/ui';
import { languageName, shortCode } from '../lib/languages';
import type { HistoryItem } from '../lib/storage';
import { useRouter } from '../navigation/router';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const MONTHS_LONG = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const pad = (n: number) => String(n).padStart(2, '0');

/** "14:05" today, "Dün 14:05", "4 Ara 14:05" this year, "4 Ara 2025" before. */
function when(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (diff === 0) return time;
  if (diff === 1) return `Dün ${time}`;
  if (d.getFullYear() === now.getFullYear()) return `${d.getDate()} ${MONTHS[d.getMonth()]} ${time}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function whenLong(ts: number): string {
  const d = new Date(ts);
  return `${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const firstLine = (s: string) => s.trim().split('\n')[0] ?? '';

function useFiltered(items: HistoryItem[], query: string) {
  const q = useDeferredValue(query);
  return useMemo(() => {
    const k = q.trim().toLocaleLowerCase('tr-TR');
    if (!k) return items;
    return items.filter((i) => i.source.toLocaleLowerCase('tr-TR').includes(k) || i.translated.toLocaleLowerCase('tr-TR').includes(k));
  }, [items, q]);
}

/** One row of the History / Saved reference: languages · first source line · time, translation below, chevron or star. */
const EntryRow = memo(function EntryRow({
  item,
  trailing,
  onOpen,
  onMore,
  first,
  last,
}: {
  item: HistoryItem;
  first: boolean;
  last: boolean;
  trailing: ReactNode;
  onOpen: (item: HistoryItem) => void;
  onMore: (item: HistoryItem) => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${firstLine(item.source)}. Çeviri: ${firstLine(item.translated)}. ${languageName(item.sourceLang)}, ${languageName(item.targetLang)}. ${whenLong(item.createdAt)}`}
      accessibilityHint="Ana sayfada açar. Seçenekler için basılı tutun."
      accessibilityActions={[{ name: 'longpress', label: 'Seçenekler' }]}
      onAccessibilityAction={() => onMore(item)}
      onPress={() => onOpen(item)}
      onLongPress={() => onMore(item)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.sp(10),
        minHeight: t.sp(64),
        paddingLeft: t.sp(16),
        paddingRight: t.sp(10),
        paddingVertical: t.sp(12),
        borderTopLeftRadius: first ? t.sp(16) : 0,
        borderTopRightRadius: first ? t.sp(16) : 0,
        borderBottomLeftRadius: last ? t.sp(16) : 0,
        borderBottomRightRadius: last ? t.sp(16) : 0,
        backgroundColor: pressed ? t.c.panelHi : t.c.panel,
      })}
    >
      <View style={{ flex: 1, minWidth: 0, gap: t.sp(4) }}>
        <T v="body" numberOfLines={1} style={{ fontSize: t.fs(16) }}>
          {firstLine(item.translated)}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp(6) }}>
          <T v="caption" color={t.c.muted}>
            {shortCode(item.sourceLang)}
          </T>
          <Icon name="chevronRight" size={t.sp(10)} color={t.c.faint} />
          <T v="caption" color={t.c.muted}>
            {shortCode(item.targetLang)}
          </T>
          <T v="small" color={t.c.muted} numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: t.fs(13.5) }}>
            {firstLine(item.source)}
          </T>
          <T v="caption" weight="regular" color={t.c.faint}>
            {when(item.createdAt)}
          </T>
        </View>
      </View>
      {trailing}
    </Pressable>
  );
});

function useEntryActions() {
  const app = useApp();
  const ui = useUI();
  const { reset } = useRouter();
  const open = (item: HistoryItem) => {
    app.setDraft({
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
  const remove = async (item: HistoryItem) => {
    const ok = await ui.confirm({ title: 'Kayıt silinsin mi?', message: firstLine(item.source).slice(0, 120), confirmText: 'Sil', destructive: true });
    if (ok) {
      app.removeHistory(item.id);
      ui.toast('Kayıt silindi.');
    }
  };
  const more = (item: HistoryItem) =>
    ui.present(
      <OptionSheet
        title="Kayıt"
        onClose={() => ui.present(null)}
        options={[
          { key: 'open', icon: 'house', label: 'Ana Sayfada Aç', onPress: () => open(item) },
          {
            key: 'fav',
            icon: 'star',
            label: item.favorite ? 'Kaydedilenlerden Çıkar' : 'Kaydet',
            onPress: () => {
              const fav = app.toggleFavorite(item.id);
              ui.toast(fav ? 'Kaydedilenlere eklendi.' : 'Kaydedilenlerden çıkarıldı.');
            },
          },
          { key: 'delete', icon: 'trash', label: 'Sil', danger: true, onPress: () => void remove(item) },
        ]}
      />,
    );
  return { open, more };
}

function ListBody({ items, empty, trailing, query }: { items: HistoryItem[]; empty: ReactNode; trailing: (item: HistoryItem) => ReactNode; query: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { open, more } = useEntryActions();
  return (
    <FlatList
      data={items}
      keyExtractor={(i) => i.id}
      renderItem={({ item, index }) => <EntryRow item={item} first={index === 0} last={index === items.length - 1} onOpen={open} onMore={more} trailing={trailing(item)} />}
      ItemSeparatorComponent={() => (
        <View style={{ backgroundColor: t.c.panel }}>
          <RowDivider inset={t.sp(16)} />
        </View>
      )}
      ListEmptyComponent={<>{empty}</>}
      contentContainerStyle={{ paddingHorizontal: t.sp(16), paddingTop: t.sp(8), paddingBottom: insets.bottom + t.sp(24) }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      initialNumToRender={14}
      windowSize={9}
      removeClippedSubviews
      extraData={query}
    />
  );
}

export function HistoryScreen() {
  const t = useTheme();
  const app = useApp();
  const ui = useUI();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const items = useFiltered(app.history, query);

  const clearAll = async () => {
    const ok = await ui.confirm({
      title: 'Geçmiş temizlensin mi?',
      message: 'Kaydedilenler silinmez.',
      confirmText: 'Temizle',
      destructive: true,
    });
    if (ok) {
      app.clearHistory(true);
      ui.toast('Geçmiş temizlendi.');
    }
  };

  const empty = query.trim() ? (
    <Empty icon="search" text="Sonuç bulunamadı." />
  ) : !app.settings.saveHistory && app.history.length === 0 ? (
    <Empty icon="history" text="Geçmiş kaydı kapalı. Ayarlar’dan açabilirsiniz." />
  ) : (
    <Empty icon="history" text="Çevirileriniz burada görünür." />
  );

  return (
    <View style={{ flex: 1 }}>
      <PageHeader
        title="Geçmiş"
        right={
          <>
            <IconButton
              icon="search"
              label={searching ? 'Aramayı kapat' : 'Geçmişte ara'}
              variant="ghost"
              color={t.c.text}
              iconSize={t.sp(19)}
              active={searching}
              onPress={() => {
                setSearching((v) => !v);
                setQuery('');
              }}
            />
            <IconButton icon="trash" label="Geçmişi temizle" variant="ghost" color={t.c.text} iconSize={t.sp(18)} disabled={!app.history.some((h) => !h.favorite)} onPress={clearAll} />
          </>
        }
      />
      {searching ? <SearchField value={query} onChangeText={setQuery} placeholder="Geçmişte ara" label="Geçmişte ara" autoFocus style={{ marginHorizontal: t.sp(16), marginBottom: t.sp(8), minHeight: t.sp(48), borderRadius: t.sp(14), borderWidth: 0 }} /> : null}
      {items.length > 0 ? (
        <T v="caption" weight="regular" color={t.c.faint} style={{ paddingHorizontal: t.sp(20), paddingBottom: t.sp(4) }}>
          Kaydetmek veya silmek için kayda basılı tutun.
        </T>
      ) : null}
      <ListBody items={items} empty={empty} query={!!query} trailing={() => <Icon name="chevronRight" size={t.sp(18)} color={t.c.faint} />} />
    </View>
  );
}

export function SavedScreen() {
  const t = useTheme();
  const app = useApp();
  const ui = useUI();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const favorites = useMemo(() => app.history.filter((h) => h.favorite), [app.history]);
  const items = useFiltered(favorites, query);

  const empty = query.trim() ? (
    <Empty icon="search" text="Sonuç bulunamadı." />
  ) : (
    <Empty icon="star" text="Kaydetmek için çevirideki yıldıza dokunun." />
  );

  return (
    <View style={{ flex: 1 }}>
      <PageHeader
        title="Kaydedilenler"
        right={
          <IconButton
            icon="search"
            label={searching ? 'Aramayı kapat' : 'Kaydedilenlerde ara'}
            variant="ghost"
            color={t.c.text}
            iconSize={t.sp(19)}
            active={searching}
            onPress={() => {
              setSearching((v) => !v);
              setQuery('');
            }}
          />
        }
      />
      {searching ? (
        <SearchField value={query} onChangeText={setQuery} placeholder="Kaydedilenlerde ara…" label="Kaydedilenlerde ara" autoFocus style={{ marginHorizontal: t.sp(16), marginBottom: t.sp(8), minHeight: t.sp(48), borderRadius: t.sp(14), borderWidth: 0 }} />
      ) : null}
      <ListBody
        items={items}
        empty={empty}
        query={!!query}
        trailing={(item) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kaydedilenlerden çıkar"
            hitSlop={10}
            onPress={() => {
              app.toggleFavorite(item.id);
              ui.toast('Kaydedilenlerden çıkarıldı.');
            }}
            style={{ width: t.sp(40), height: t.sp(40), alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="star" size={t.sp(22)} color={t.c.accent} />
          </Pressable>
        )}
      />
    </View>
  );
}
