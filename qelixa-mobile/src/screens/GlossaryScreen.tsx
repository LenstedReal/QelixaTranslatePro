import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader } from '../components/chrome';
import { Icon } from '../components/Icon';
import { useUI } from '../components/overlays';
import { Empty } from '../components/tools/Clean';
import { Chip, IconButton, Input, PrimaryButton, SearchField, SecondaryButton, T } from '../components/ui';
import { pickTextFile } from '../lib/files';
import { csvToGlossary, glossaryToCsv, parseCsv, type GlossaryCategory, type GlossaryEntry } from '../lib/glossary';
import { isSupported, languageName, shortCode } from '../lib/languages';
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
      acceptLabel: '.csv dosyaları',
    });
    if (!res.ok) {
      if (!res.cancelled) ui.toast(/[.…]$/.test(res.message.trim()) ? res.message : `${res.message.trim()}.`);
      return;
    }
    const rows = csvToGlossary(res.file.text, { sourceLang: app.settings.defaultSource === 'auto' ? 'en' : app.settings.defaultSource, targetLang: app.settings.defaultTarget });
    // Skip rows with unknown languages and terms that are already in the glossary (re-importing the same file).
    const key = (g: { sourceTerm: string; targetTerm: string; sourceLang: string; targetLang: string }) =>
      [g.sourceTerm, g.targetTerm, g.sourceLang, g.targetLang].map((v) => v.trim().toLocaleLowerCase('tr-TR')).join('\u0001');
    const known = new Set(app.glossary.map(key));
    const fresh = rows.filter((r) => isSupported(r.sourceLang) && isSupported(r.targetLang) && !known.has(key(r)));
    const dataRows = Math.max(0, parseCsv(res.file.text).length - (/^\s*\uFEFF?"?sourceterm/i.test(res.file.text) ? 1 : 0));
    const skipped = Math.max(0, dataRows - fresh.length);
    if (fresh.length === 0) {
      ui.toast(rows.length ? 'Dosyada eklenecek yeni terim yok.' : 'Dosyada terim bulunamadı. Her satıra bir terim ve karşılığını yazın.');
      return;
    }
    const n = app.importGlossary(fresh);
    ui.toast(skipped ? `${n} terim eklendi, ${skipped} satır atlandı.` : `${n} terim eklendi.`);
  };

  const exportCsv = async () => {
    if (app.glossary.length === 0) return;
    await Share.share({ title: 'qelixa-sozluk.csv', message: glossaryToCsv(app.glossary) }).catch(() => undefined);
  };

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Sözlük" right={<IconButton icon="plus" label="Terim ekle" variant="ghost" color={t.c.text} iconSize={t.sp(20)} onPress={() => edit()} />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: t.sp(16), paddingTop: t.sp(12), gap: t.sp(16), paddingBottom: insets.bottom + t.sp(20) }} keyboardShouldPersistTaps="handled">
        <SearchField value={query} onChangeText={setQuery} placeholder="Sözlükte ara" label="Sözlükte ara" style={{ minHeight: t.sp(48), borderRadius: t.sp(14), borderWidth: 0 }} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="tablist">
          {FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} />
          ))}
        </View>

        <View style={[styles.listPanel, { borderRadius: t.sp(16), backgroundColor: t.c.panel }]}>
          {items.length === 0 ? (
            <Empty icon="bookOpen" text={app.glossary.length ? 'Eşleşen terim yok.' : 'Eklediğiniz terimler çevirilerde sizin karşılığınızla yazılır.'} />
          ) : (
            items.map((g, i) => (
              <Pressable
                key={g.id}
                accessibilityRole="button"
                accessibilityLabel={`${g.sourceTerm}, ${g.targetTerm}. Düzenle`}
                onPress={() => edit(g)}
                style={({ pressed }) => [
                  styles.entry,
                  { minHeight: t.sp(56), paddingHorizontal: t.sp(16), paddingVertical: t.sp(12), gap: t.sp(12), borderTopWidth: i === 0 ? 0 : t.m.hair, borderColor: t.c.border, backgroundColor: pressed ? t.c.panelHi : 'transparent' },
                ]}
              >
                <View style={{ flex: 1, gap: t.sp(3) }}>
                  <T v="body" numberOfLines={2} style={{ fontSize: t.fs(16) }}>
                    {g.sourceTerm} → {g.targetTerm}
                  </T>
                  <T v="caption" color={t.c.muted} weight="regular" numberOfLines={1}>
                    {shortCode(g.sourceLang)}–{shortCode(g.targetLang)} · {FILTERS.find((f) => f.key === g.category)?.label ?? ''}
                    {g.note ? ` · ${g.note}` : ''}
                  </T>
                </View>
                <Icon name="chevronRight" size={t.sp(18)} color={t.c.faint} />
              </Pressable>
            ))
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <SecondaryButton text="İçe Aktar" icon="upload" onPress={importCsv} style={{ flex: 1 }} />
          <SecondaryButton text="Dışa Aktar" icon="share" onPress={exportCsv} disabled={app.glossary.length === 0} style={{ flex: 1 }} />
        </View>
        <T v="small" color={t.c.muted} style={{ paddingHorizontal: t.sp(4) }}>
          .csv satırı: terim, karşılığı, kaynak dil, hedef dil, tür, not.
        </T>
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
      setError('Terimi ve karşılığını yazın.');
      return;
    }
    if (sourceLang === targetLang) {
      setError('Farklı bir hedef dil seçin.');
      return;
    }
    app.upsertGlossary({ id: entry?.id, sourceTerm, targetTerm, sourceLang, targetLang, category, note });
    ui.toast(entry ? 'Terim güncellendi.' : 'Terim eklendi.');
    onClose();
  };

  const remove = async () => {
    if (!entry) return;
    const ok = await ui.confirm({ title: 'Terim silinsin mi?', message: `“${entry.sourceTerm}” sözlükten silinir.`, confirmText: 'Sil', destructive: true });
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
      <Input
        value={value}
        onChangeText={(v) => {
          set(v);
          setError(null);
        }}
        placeholder={placeholder}
        accessibilityLabel={label}
        style={[styles.field, { minHeight: t.sp(52), borderRadius: t.sp(14), paddingHorizontal: t.sp(16), fontSize: t.fs(16), backgroundColor: t.c.panel }]}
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
      style={({ pressed }) => [styles.field, { flex: 1, minHeight: t.sp(52), borderRadius: t.sp(14), paddingHorizontal: t.sp(16), flexDirection: 'row', alignItems: 'center', backgroundColor: pressed ? t.c.panelHi : t.c.panel }]}
    >
      <T v="label" style={{ flex: 1 }} numberOfLines={1}>
        {languageName(code)}
      </T>
      <Icon name="chevronDown" size={t.sp(14)} color={t.c.silver} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.c.bg, paddingTop: insets.top + 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.sp(8), gap: t.sp(8), minHeight: t.sp(56) }}>
        <IconButton icon="x" label="Kapat" variant="ghost" color={t.c.text} onPress={onClose} />
        <T v="title" style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">
          {entry ? 'Terimi Düzenle' : 'Yeni Terim'}
        </T>
        {entry ? <IconButton icon="trash" label="Terimi sil" variant="ghost" onPress={remove} color={t.c.danger} /> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Kaydet" onPress={save} hitSlop={10} style={({ pressed }) => ({ paddingHorizontal: t.sp(14), height: t.sp(36), borderRadius: 999, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <T v="label" weight="semibold" color={t.c.accent}>Kaydet</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: t.sp(16), paddingTop: t.sp(8), gap: t.sp(16), paddingBottom: insets.bottom + t.sp(20) }} keyboardShouldPersistTaps="handled">
        {field('Terim', sourceTerm, setSourceTerm, '')}
        {field('Karşılığı', targetTerm, setTargetTerm, '')}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {langBtn('Kaynak dil', sourceLang, setSourceLang)}
          {langBtn('Hedef dil', targetLang, setTargetLang)}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {FILTERS.filter((f) => f.key !== 'all').map((f) => (
            <Chip key={f.key} label={f.label} active={category === f.key} onPress={() => setCategory(f.key as GlossaryCategory)} />
          ))}
        </View>
        {field('Not (isteğe bağlı)', note, setNote, '')}
        {error ? (
          <T v="small" color={t.c.danger}>
            {error}
          </T>
        ) : null}
        <T v="caption" weight="regular" color={t.c.muted}>
          Tür, listeyi süzmenize yarar; çeviriyi etkilemez.
        </T>
        <PrimaryButton text="Kaydet" icon="check" onPress={save} style={{ minHeight: t.sp(48), borderRadius: t.sp(14) }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  listPanel: { overflow: 'hidden' },
  entry: { flexDirection: 'row', alignItems: 'center' },
  field: {},
});
