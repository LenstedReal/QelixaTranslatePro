import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader } from '../components/chrome';
import { Icon } from '../components/Icon';
import { useUI } from '../components/overlays';
import { Chip, EmptyState, GlowButton, IconButton, Input, SearchField, SecondaryButton, T } from '../components/ui';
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
      ui.toast(rows.length ? 'Dosyadaki terimler zaten sözlükte ya da dilleri desteklenmiyor.' : 'Dosyada terim bulunamadı. Her satırda önce terim, sonra karşılığı olmalı.');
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
      <ScrollView contentContainerStyle={{ paddingHorizontal: t.px(37), paddingTop: t.sp(10), gap: t.sp(14), paddingBottom: insets.bottom + t.sp(20) }} keyboardShouldPersistTaps="handled">
        <SearchField value={query} onChangeText={setQuery} placeholder="Terim veya not ara…" label="Sözlükte ara" />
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
              text={app.glossary.length ? 'Başka bir kelime veya tür deneyin.' : 'Eklediğiniz terimler, çevirilerde sizin belirlediğiniz karşılıkla yazılır. Eklemek için + düğmesine dokunun.'}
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
                  <T v="caption" color={t.c.muted} weight="regular" numberOfLines={1}>
                    {shortCode(g.sourceLang)} → {shortCode(g.targetLang)} · {FILTERS.find((f) => f.key === g.category)?.label ?? ''}
                    {g.note ? ` · ${g.note}` : ''}
                  </T>
                </View>
                <Icon name="pencil" size={t.sp(15)} color={t.c.muted} />
              </Pressable>
            ))
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <SecondaryButton text="İçe Aktar" icon="upload" onPress={importCsv} style={{ flex: 1 }} />
          <SecondaryButton text="Dışa Aktar" icon="share" onPress={exportCsv} disabled={app.glossary.length === 0} style={{ flex: 1 }} />
        </View>
        <T v="caption" weight="regular" color={t.c.muted}>
          Terimleri bir .csv dosyasından ekleyebilir veya sözlüğünüzü .csv dosyası olarak paylaşabilirsiniz. Her satır: terim, karşılığı, kaynak dil, hedef dil, tür, not.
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
      setError('Kaynak terim ve karşılığı boş olamaz.');
      return;
    }
    if (sourceLang === targetLang) {
      setError('Kaynak ve hedef dil farklı olmalı.');
      return;
    }
    app.upsertGlossary({ id: entry?.id, sourceTerm, targetTerm, sourceLang, targetLang, category, note });
    ui.toast(entry ? 'Terim güncellendi.' : 'Terim eklendi.');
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
      <Input
        value={value}
        onChangeText={(v) => {
          set(v);
          setError(null);
        }}
        placeholder={placeholder}
        accessibilityLabel={label}
        style={[styles.field, { minHeight: t.sp(40), borderWidth: t.m.hair, borderRadius: t.radius.md, paddingHorizontal: t.sp(11), borderColor: t.c.borderStrong, backgroundColor: t.c.panel }]}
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
      style={[styles.field, { flex: 1, minHeight: t.sp(36), borderWidth: t.m.hair, borderRadius: t.radius.md, paddingHorizontal: t.sp(11), flexDirection: 'row', alignItems: 'center', borderColor: t.c.borderStrong, backgroundColor: t.c.panel }]}
    >
      <T v="label" style={{ flex: 1 }} numberOfLines={1}>
        {languageName(code)}
      </T>
      <Icon name="chevronDown" size={t.sp(14)} color={t.c.silver} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.c.bg, paddingTop: insets.top + 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.px(30), gap: t.sp(8), minHeight: t.sp(44) }}>
        <IconButton icon="x" label="Kapat" variant="ghost" color={t.c.text} onPress={onClose} />
        <T v="title" style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">
          {entry ? 'Terimi Düzenle' : 'Yeni Terim'}
        </T>
        {entry ? <IconButton icon="trash" label="Terimi sil" variant="ghost" onPress={remove} color={t.c.danger} /> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Kaydet" onPress={save} hitSlop={10} style={({ pressed }) => ({ paddingHorizontal: t.sp(12), height: t.sp(30), borderRadius: 999, borderWidth: 1.2, borderColor: t.c.accent, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <T v="label" weight="semibold">Kaydet</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: t.px(37), paddingTop: t.sp(6), gap: t.sp(12), paddingBottom: insets.bottom + t.sp(20) }} keyboardShouldPersistTaps="handled">
        {field('Terim', sourceTerm, setSourceTerm, 'Çevrilecek terim')}
        {field('Karşılığı', targetTerm, setTargetTerm, 'Çeviride kullanılacak karşılık')}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {langBtn('Kaynak dil', sourceLang, setSourceLang)}
          {langBtn('Hedef dil', targetLang, setTargetLang)}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {FILTERS.filter((f) => f.key !== 'all').map((f) => (
            <Chip key={f.key} label={f.label} active={category === f.key} onPress={() => setCategory(f.key as GlossaryCategory)} />
          ))}
        </View>
        {field('Not (isteğe bağlı)', note, setNote, 'Bağlam veya açıklama')}
        {error ? (
          <T v="small" color={t.c.danger}>
            {error}
          </T>
        ) : null}
        <T v="caption" weight="regular" color={t.c.muted}>
          Tür, listeyi süzmenize yarar; çeviriyi etkilemez.
        </T>
        <GlowButton label="Kaydet" text="Kaydet" icon="check" onPress={save} style={{ alignSelf: 'center' }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  listPanel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, minHeight: 196, overflow: 'hidden' },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9 },
  field: {},
});
