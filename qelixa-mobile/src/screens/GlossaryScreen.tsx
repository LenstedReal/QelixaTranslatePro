import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader } from '../components/chrome';
import { Icon } from '../components/Icon';
import { useUI } from '../components/overlays';
import { Chip, EmptyState, GlowButton, IconButton, SecondaryButton, T } from '../components/ui';
import { pickTextFile } from '../lib/files';
import { csvToGlossary, glossaryToCsv, type GlossaryCategory, type GlossaryEntry } from '../lib/glossary';
import { languageName, shortCode } from '../lib/languages';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';

type Filter = 'all' | GlossaryCategory;
const FILTERS: ReadonlyArray<{ key: Filter; label: string }> = [
  { key: 'all', label: 'Tümü' },
  { key: 'word', label: 'Kelime' },
  { key: 'phrase', label: 'İfade' },
  { key: 'translation', label: 'Çeviri' },
];

export function GlossaryScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const app = useApp();
  const ui = useUI();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const items = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return app.glossary.filter((g) => {
      if (filter !== 'all' && g.category !== filter) return false;
      if (!q) return true;
      return [g.sourceTerm, g.targetTerm, g.note].some((v) => v.toLocaleLowerCase('tr-TR').includes(q));
    });
  }, [app.glossary, query, filter]);

  const edit = (entry?: GlossaryEntry) => ui.present(<GlossaryEditor entry={entry} onClose={() => ui.present(null)} />);

  const importCsv = async () => {
    const res = await pickTextFile({
      types: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel'],
      maxBytes: 512 * 1024,
      accept: (n) => /\.(csv|txt)$/i.test(n),
      acceptLabel: '.csv',
    });
    if (!res.ok) {
      if (!res.cancelled) ui.toast(res.message);
      return;
    }
    const rows = csvToGlossary(res.file.text, { sourceLang: app.settings.defaultSource === 'auto' ? 'en' : app.settings.defaultSource, targetLang: app.settings.defaultTarget });
    if (rows.length === 0) {
      ui.toast('CSV dosyasında terim bulunamadı');
      return;
    }
    const n = app.importGlossary(rows);
    ui.toast(`${n} terim içe aktarıldı`);
  };

  const exportCsv = async () => {
    if (app.glossary.length === 0) return;
    await Share.share({ title: 'qelixa-sozluk.csv', message: glossaryToCsv(app.glossary) }).catch(() => undefined);
  };

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Sözlük" right={<IconButton icon="plus" label="Terim ekle" variant="ghost" onPress={() => edit()} />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 12, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.search, { borderColor: t.c.borderStrong, backgroundColor: t.c.panel }]}>
          <Icon name="search" size={19} color={t.c.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Terim veya not ara"
            placeholderTextColor={t.c.faint}
            style={{ flex: 1, color: t.c.text, fontSize: t.fs(15), paddingVertical: 11 }}
            accessibilityLabel="Sözlükte ara"
          />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="tablist">
          {FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} />
          ))}
        </View>

        <View style={[styles.listPanel, { borderColor: t.dark ? 'rgba(40,117,184,0.45)' : t.c.borderStrong, backgroundColor: t.c.panel }]}>
          {items.length === 0 ? (
            <EmptyState
              icon="bookOpen"
              title={app.glossary.length ? 'Eşleşen terim yok' : 'Sözlüğünüz boş'}
              text="Eklediğiniz terimler çeviride korunur: Qelixa terimi modele göndermeden önce işaretler, sonra sizin karşılığınızı yerine koyar."
            />
          ) : (
            items.map((g, i) => (
              <Pressable
                key={g.id}
                accessibilityRole="button"
                accessibilityLabel={`${g.sourceTerm}, ${g.targetTerm}. Düzenle`}
                onPress={() => edit(g)}
                style={({ pressed }) => [
                  styles.entry,
                  { borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth, borderColor: t.c.borderStrong, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <T v="bodyStrong" numberOfLines={2}>
                    {g.sourceTerm} <T v="bodyStrong" color={t.c.muted}>→</T> {g.targetTerm}
                  </T>
                  <T v="caption" color={t.c.muted} style={{ fontWeight: '400' }} numberOfLines={1}>
                    {shortCode(g.sourceLang)} → {shortCode(g.targetLang)} · {FILTERS.find((f) => f.key === g.category)?.label}
                    {g.note ? ` · ${g.note}` : ''}
                  </T>
                </View>
                <Icon name="pencil" size={18} color={t.c.muted} />
              </Pressable>
            ))
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <SecondaryButton text="CSV içe aktar" icon="upload" onPress={importCsv} style={{ flex: 1 }} />
          <SecondaryButton text="CSV paylaş" icon="share" onPress={exportCsv} disabled={app.glossary.length === 0} style={{ flex: 1 }} />
        </View>
      </ScrollView>
    </View>
  );
}

function GlossaryEditor({ entry, onClose }: { entry?: GlossaryEntry; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const app = useApp();
  const ui = useUI();
  const [sourceTerm, setSourceTerm] = useState(entry?.sourceTerm ?? '');
  const [targetTerm, setTargetTerm] = useState(entry?.targetTerm ?? '');
  const [sourceLang, setSourceLang] = useState(entry?.sourceLang ?? (app.settings.defaultSource === 'auto' ? 'en' : app.settings.defaultSource));
  const [targetLang, setTargetLang] = useState(entry?.targetLang ?? app.settings.defaultTarget);
  const [category, setCategory] = useState<GlossaryCategory>(entry?.category ?? 'word');
  const [note, setNote] = useState(entry?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    if (!sourceTerm.trim() || !targetTerm.trim()) {
      setError('Kaynak terim ve karşılığı boş olamaz.');
      return;
    }
    if (sourceLang === targetLang) {
      setError('Kaynak ve hedef dil farklı olmalı.');
      return;
    }
    app.upsertGlossary({ id: entry?.id, sourceTerm, targetTerm, sourceLang, targetLang, category, note });
    ui.toast(entry ? 'Terim güncellendi' : 'Terim eklendi');
    onClose();
  };

  const remove = async () => {
    if (!entry) return;
    const ok = await ui.confirm({ title: 'Terim silinsin mi?', message: `${entry.sourceTerm} → ${entry.targetTerm}`, confirmText: 'Sil', destructive: true });
    if (ok) {
      app.removeGlossary(entry.id);
      onClose();
    }
  };

  const field = (label: string, value: string, set: (v: string) => void, placeholder: string) => (
    <View style={{ gap: 6 }}>
      <T v="caption" color={t.c.muted}>
        {label}
      </T>
      <TextInput
        value={value}
        onChangeText={(v) => {
          set(v);
          setError(null);
        }}
        placeholder={placeholder}
        placeholderTextColor={t.c.faint}
        accessibilityLabel={label}
        style={[styles.field, { color: t.c.text, borderColor: t.c.borderStrong, backgroundColor: t.c.panel, fontSize: t.fs(15) }]}
      />
    </View>
  );

  const langBtn = (label: string, code: string, set: (c: string) => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${languageName(code)}`}
      onPress={async () => {
        const c = await ui.pickLanguage({ title: label, selected: code });
        if (c) set(c);
      }}
      style={[styles.field, { flex: 1, flexDirection: 'row', alignItems: 'center', borderColor: t.c.borderStrong, backgroundColor: t.c.panel }]}
    >
      <T v="label" style={{ flex: 1 }} numberOfLines={1}>
        {languageName(code)}
      </T>
      <Icon name="chevronDown" size={18} color={t.c.silver} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.c.bg, paddingTop: insets.top + 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 }}>
        <IconButton icon="x" label="Kapat" variant="ghost" onPress={onClose} />
        <T v="title" style={{ flex: 1 }}>
          {entry ? 'Terimi düzenle' : 'Yeni terim'}
        </T>
        {entry ? <IconButton icon="trash" label="Terimi sil" variant="ghost" onPress={remove} color={t.c.danger} /> : null}
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
        {field('Kaynak terim', sourceTerm, setSourceTerm, 'örn. zero-trust')}
        {field('Hedef karşılık', targetTerm, setTargetTerm, 'örn. sıfır güven')}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {langBtn('Kaynak dil', sourceLang, setSourceLang)}
          {langBtn('Hedef dil', targetLang, setTargetLang)}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {FILTERS.filter((f) => f.key !== 'all').map((f) => (
            <Chip key={f.key} label={f.label} active={category === f.key} onPress={() => setCategory(f.key as GlossaryCategory)} />
          ))}
        </View>
        {field('Not (isteğe bağlı)', note, setNote, 'Bağlam, açıklama…')}
        {error ? (
          <T v="small" color={t.c.danger}>
            {error}
          </T>
        ) : null}
        <GlowButton label="Kaydet" text="Kaydet" icon="check" onPress={save} width="100%" />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
  listPanel: { borderWidth: 1, borderRadius: 18, minHeight: 220, overflow: 'hidden' },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  field: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
});
